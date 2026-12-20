// Nitro WebSocket route: ws://<host>/_ws
import { defineWebSocketHandler } from 'h3'
import type { Peer, Message } from 'crossws'
import type { ServerError } from '../../app/types/chat'
import { CHAT_LANGUAGE_NOTICE, NAME_LANGUAGE_NOTICE, hasProfanity } from '#shared/utils/chat-language'
import { cleanName, nameKey } from '#shared/utils/name'
import { clientIp } from '../utils/ip'
import { MAX_PAYLOAD } from '../utils/limits'

const MAX_PEERS = 100 // 聊天室人數上限
const MAX_PEERS_PER_IP = 10 // 同一個 IP 的同時連線數上限；公司或學校可能多人共用一個 IP，不宜太低
const RATE_WINDOW = 10_000 // 發言頻率的計算區間（毫秒）
const MAX_MESSAGES = 10 // 區間內最多可發言幾則
const MAX_DROPPED = 20 // 區間內被擋下幾則就斷線
const RESERVED_NAMES = ['你', '系統', '匿名'] // 會和介面用語混淆的暱稱

interface Rate { sent: number[]; dropped: number[]; kicked: boolean }

// 以下只存短期狀態，清空也不影響聊天（Cloudflare 休眠後記憶體會清空）
const rates = new Map<string, Rate>()
const hidden = new Set<string>() // 已拒絕或被取代、正在關閉的連線

// 正在關閉的連線不能再收發訊息。對方可能故意不配合關閉，所以除了 hidden 也要看連線狀態，
// 後者在休眠清空記憶體後仍然有效
function isActive(peer: Peer): boolean {
  return !hidden.has(peer.id) && peer.websocket.readyState === 1
}

// 來源 IP 存在連線本身；Cloudflare 休眠後會清空記憶體，只有 attachment 會保留
interface IpStore { ip?: string; serializeAttachment?: (data: unknown) => void; deserializeAttachment?: () => { ip?: string } | null }
const ipStoreOf = (peer: Peer) => (peer as unknown as { _internal: { ws: IpStore } })._internal.ws

function saveIp(peer: Peer, ip: string) {
  const ws = ipStoreOf(peer)
  if (ws.serializeAttachment) ws.serializeAttachment({ ...ws.deserializeAttachment?.(), ip })
  else ws.ip = ip
}

function ipOf(peer: Peer): string {
  const ws = ipStoreOf(peer)
  return (ws.deserializeAttachment ? ws.deserializeAttachment()?.ip : ws.ip) ?? ''
}

// 連線名單每次都向平台取得，不自行保存，休眠喚醒後才不會失效
function othersOf(peer: Peer): Peer[] {
  return [...peer.peers].filter(p => p.id !== peer.id && isActive(p))
}

// 身分綁在連線網址上，不採用訊息自稱的暱稱；休眠喚醒後仍讀得到
function identityOf(peer: Peer) {
  // 不用 new URL()：格式錯誤的 Host 標頭會讓它丟出例外，連帶影響其他人
  const query = new URLSearchParams(peer.request?.url?.split('?')[1])
  const name = cleanName(query.get('name') ?? '')
  return { name, key: nameKey(name), client: query.get('client') ?? '' }
}

// 瀏覽器一定會帶 Origin，用來擋下其他網站的網頁；非瀏覽器程式可以任意偽造，擋了沒有意義
function isAllowedOrigin(headers: Headers): boolean {
  const origin = headers.get('origin')
  if (!origin) return true
  const host = headers.get('x-forwarded-host') ?? headers.get('host')
  return URL.canParse(origin) && new URL(origin).host === host
}

function broadcast(targets: Peer[], data: unknown) {
  const payload = JSON.stringify(data)
  for (const p of targets) {
    try { p.send(payload) } catch {}
  }
}

function sendError(peer: Peer, code: ServerError['code'], text: string) {
  broadcast([peer], { type: 'error', code, text, time: Date.now() })
}

// 告知原因後關閉連線，並且不再算在聊天室人數內
function refuse(peer: Peer, code: ServerError['code'], text: string) {
  hidden.add(peer.id)
  sendError(peer, code, text)
  peer.close(4001, code)
}

// 回傳這則訊息是否可以轉發；超過限制時通知發言者，持續洗版則斷線
function allowMessage(peer: Peer): boolean {
  const now = Date.now()
  const recent = (times: number[]) => times.filter(t => now - t < RATE_WINDOW)
  const rate = rates.get(peer.id) ?? { sent: [], dropped: [], kicked: false }
  rates.set(peer.id, rate)
  if (rate.kicked) return false

  rate.sent = recent(rate.sent)
  rate.dropped = recent(rate.dropped)
  if (rate.sent.length < MAX_MESSAGES) {
    rate.sent.push(now)
    return true
  }

  rate.dropped.push(now)
  if (rate.dropped.length >= MAX_DROPPED) {
    rate.kicked = true
    sendError(peer, 'flood', '短時間內發送太多訊息，已中斷連線。請稍後再重新連線。')
    peer.close(4002, 'flood')
  } else {
    // 每則被擋下的都要回覆，否則前端會誤以為伺服器沒有回應
    sendError(peer, 'rate_limited', '發言太快了，剛才的訊息沒有送出，請稍等幾秒再試。')
  }
  return false
}

function sizeOf(message: Message): number {
  const raw = message.rawData as string | ArrayBuffer | Uint8Array
  return typeof raw === 'string' ? raw.length : raw.byteLength
}

export default defineWebSocketHandler({
  upgrade(request) {
    if (!isAllowedOrigin(new Headers(request.headers))) return new Response('Forbidden', { status: 403 })
  },

  open(peer: Peer) {
    if (hidden.has(peer.id)) return

    const me = identityOf(peer)
    if (hasProfanity(me.name)) {
      refuse(peer, 'name_blocked', NAME_LANGUAGE_NOTICE)
      return
    }

    const others = othersOf(peer)
    const sameName = others.filter(p => identityOf(p).key === me.key)
    const isSameClient = me.client !== '' && sameName.every(p => identityOf(p).client === me.client)

    if (!me.name || RESERVED_NAMES.includes(me.key) || (sameName.length > 0 && !isSameClient)) {
      refuse(peer, 'name_taken', '這個暱稱已經有人使用或無法使用，請換一個。')
      return
    }

    // 同一個瀏覽器重新連線時，舊連線可能還沒斷乾淨，由新連線取代
    for (const p of sameName) {
      refuse(p, 'replaced', '你已在其他分頁用同一個暱稱登入，這裡已中斷連線。')
    }

    const rest = others.filter(p => !sameName.includes(p))
    if (rest.length >= MAX_PEERS) {
      refuse(peer, 'room_full', `聊天室已滿（上限 ${MAX_PEERS} 人），請稍後再試。`)
      return
    }

    const ip = clientIp(peer)
    if (ip && rest.filter(p => ipOf(p) === ip).length >= MAX_PEERS_PER_IP) {
      refuse(peer, 'ip_limit', `同一個網路的連線數已達上限（${MAX_PEERS_PER_IP} 個），請先關閉其他分頁再試。`)
      return
    }
    saveIp(peer, ip)

    const all = [peer, ...rest]
    broadcast(all, {
      type: 'system',
      text: `使用者 ${peer.id.slice(0, 6)} 加入聊天室`,
      online: all.length,
      members: all.map(p => identityOf(p).name),
      time: Date.now()
    })
  },

  message(peer: Peer, message: Message) {
    if (!isActive(peer) || !allowMessage(peer)) return

    // 要在解析之前檢查，超大的 JSON 解析後會耗盡記憶體
    if (sizeOf(message) > MAX_PAYLOAD) {
      peer.close(4003, 'too_large')
      return
    }

    let data: any
    try {
      data = JSON.parse(message.text())
    } catch {
      return
    }

    // 只接受字串，避免異常格式讓其他人的畫面出錯
    if (data?.type !== 'chat' || typeof data.text !== 'string') return
    const text = data.text.slice(0, 500)
    if (hasProfanity(text)) {
      sendError(peer, 'language_blocked', CHAT_LANGUAGE_NOTICE)
      return
    }
    broadcast([peer, ...othersOf(peer)], {
      type: 'chat',
      user: identityOf(peer).name,
      text,
      peerId: peer.id,
      time: Date.now()
    })
  },

  close(peer: Peer) {
    rates.delete(peer.id)
    if (hidden.delete(peer.id)) return // 不算在人數內，不用通知其他人

    const others = othersOf(peer)
    broadcast(others, {
      type: 'system',
      text: `使用者 ${peer.id.slice(0, 6)} 離開聊天室`,
      online: others.length,
      members: others.map(p => identityOf(p).name),
      time: Date.now()
    })
  },

  error(peer: Peer, error: Error) {
    console.error('[ws error]', peer.id, error)
  }
})
