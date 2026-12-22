import { ref, onBeforeUnmount } from 'vue'
import type { ChatMessage, ChatNotice, OutgoingMessage, ReactionEvent, ServerEvent } from '../types/chat'
import { cleanName } from '#shared/utils/name'
import type { Reaction } from '#shared/utils/reactions'

const MAX_RETRIES = 5 // 自動重連次數，間隔為 1、2、4、8、16 秒
const REPLY_TIMEOUT = 5000 // 送出後多久沒回應就提醒
const NOTICE_DURATION = 5000 // 短暫提示的顯示時間
const TYPING_INTERVAL = 3000 // 持續打字時，多久通知一次其他人
const TYPING_DURATION = 5000 // 多久沒收到通知就視為停止輸入，要比上面的間隔長

type Timer = ReturnType<typeof setTimeout> | undefined

// 這個瀏覽器的隨機識別碼，斷線重連時用來證明暱稱是自己的
function getClientId(): string {
  const key = 'pulse-chat-client'
  const create = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
  try {
    const id = localStorage.getItem(key) ?? create()
    localStorage.setItem(key, id)
    return id
  } catch {
    return create() // 瀏覽器禁用儲存空間
  }
}

export function useChat() {
  const username = ref('')
  const joined = ref(false)
  const connected = ref(false)
  const online = ref(0)
  const members = ref<string[]>([])
  const messages = ref<ChatMessage[]>([])
  const typing = ref<string[]>([])
  const notice = ref<ChatNotice | null>(null)
  const joinError = ref('')

  let ws: WebSocket | null = null
  let retries = 0
  let reconnectTimer: Timer
  let replyTimer: Timer
  let noticeTimer: Timer
  let lastTypingSent = 0
  const typingTimers = new Map<string, Timer>()

  function setNotice(value: ChatNotice | null, duration = 0) {
    clearTimeout(noticeTimer)
    noticeTimer = undefined
    notice.value = value
    if (duration) noticeTimer = setTimeout(() => setNotice(null), duration)
  }

  function clearReplyTimer() {
    clearTimeout(replyTimer)
    replyTimer = undefined
  }

  function showTyping(user: string) {
    clearTimeout(typingTimers.get(user))
    typingTimers.set(user, setTimeout(() => hideTyping(user), TYPING_DURATION))
    if (!typing.value.includes(user)) typing.value.push(user)
  }

  function hideTyping(user: string) {
    clearTimeout(typingTimers.get(user))
    typingTimers.delete(user)
    typing.value = typing.value.filter(name => name !== user)
  }

  function applyReaction({ id, emoji, user, on }: ReactionEvent) {
    const message = messages.value.findLast(m => m.id === id)
    if (!message) return // 加入聊天室之前的訊息
    const users = (message.reactions?.[emoji] ?? []).filter(name => name !== user)
    if (on) users.push(user)
    message.reactions = { ...message.reactions, [emoji]: users }
  }

  function connect() {
    if (!import.meta.client) return
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const query = new URLSearchParams({ name: username.value, client: getClientId() })
    const socket = new WebSocket(`${proto}://${location.host}/_ws?${query}`)
    ws = socket

    socket.onmessage = (e) => {
      if (socket !== ws) return
      let data: ServerEvent
      try { data = JSON.parse(e.data) } catch { return }
      clearReplyTimer()

      if (data.type === 'error') {
        if (data.code === 'rate_limited' || data.code === 'language_blocked') {
          setNotice({ level: 'warning', text: data.text }, NOTICE_DURATION)
        } else if (data.code === 'name_taken' || data.code === 'name_blocked') backToLogin(data.text)
        else refuse(data.text)
        return
      }

      // 收到正常訊息才算真的連上
      connected.value = true
      retries = 0
      if (!noticeTimer) setNotice(null)

      if (data.type === 'typing') showTyping(data.user)
      else if (data.type === 'reaction') applyReaction(data)
      else if (data.type === 'chat' || data.type === 'system') {
        messages.value.push(data)
        if (data.user) hideTyping(data.user)
        if (typeof data.online === 'number') online.value = data.online
        if (data.members) {
          members.value = data.members
          // 離開的人不會再送出訊息，直接移除
          typing.value.filter(name => !data.members!.includes(name)).forEach(hideTyping)
        }
      }
    }

    // 連線失敗時瀏覽器也會觸發 close，所以統一在這裡處理
    socket.onclose = () => {
      if (socket !== ws) return
      disconnect()

      if (retries >= MAX_RETRIES) {
        setNotice({
          level: 'error',
          text: '聊天室暫時無法使用，可能是伺服器忙碌或今日使用量已達上限，請稍後再試。',
          canRetry: true
        })
      } else {
        retries++
        setNotice({ level: 'warning', text: `目前連不上聊天室，正在重新連線…（第 ${retries} 次，共 ${MAX_RETRIES} 次）` })
        reconnectTimer = setTimeout(connect, 1000 * 2 ** (retries - 1))
      }
    }
  }

  function disconnect() {
    clearTimeout(reconnectTimer)
    clearReplyTimer()
    setNotice(null)
    connected.value = false
    online.value = 0
    members.value = []
    typing.value.forEach(hideTyping)
    lastTypingSent = 0
    const socket = ws
    ws = null // 先清掉，onclose 才不會當成意外斷線而重連
    socket?.close()
  }

  // 暱稱不能用：回到登入畫面，保留輸入過的暱稱讓使用者修改
  function backToLogin(text: string) {
    disconnect()
    joined.value = false
    messages.value = []
    joinError.value = text
  }

  // 伺服器主動拒絕（洗版、人數已滿、在其他分頁登入）：直接顯示原因，不自動重連
  // 不等 onclose，因為 Cloudflare 上它可能很晚才觸發
  function refuse(text: string) {
    disconnect()
    setNotice({ level: 'error', text, canRetry: true })
  }

  function retry() {
    disconnect()
    retries = 0
    connect()
  }

  function join(name: string) {
    const cleaned = cleanName(name)
    if (!cleaned) return
    username.value = cleaned
    joinError.value = ''
    joined.value = true
    retry()
  }

  function transmit(payload: OutgoingMessage) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(payload))
    return true
  }

  // 每次按鍵都會呼叫，在這裡限制頻率；只有自己在線時不用通知
  function sendTyping() {
    const now = Date.now()
    if (members.value.length < 2 || now - lastTypingSent < TYPING_INTERVAL) return
    if (transmit({ type: 'typing' })) lastTypingSent = now
  }

  function react(id: string, emoji: Reaction, on: boolean) {
    transmit({ type: 'reaction', id, emoji, on })
  }

  function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed || !transmit({ type: 'chat', text: trimmed })) return false
    lastTypingSent = 0 // 對方收到訊息後提示就消失，接著打下一則時要立刻再通知
    // 伺服器會把訊息傳回給發言者，所以沒收到任何回應就代表可能沒送出
    replyTimer ??= setTimeout(() => {
      replyTimer = undefined
      setNotice({ level: 'warning', text: '伺服器沒有回應，剛才的訊息可能沒有送出，請稍後再試。' })
    }, REPLY_TIMEOUT)
    return true
  }

  function leave() {
    disconnect()
    joined.value = false
    messages.value = []
    username.value = ''
    joinError.value = ''
  }

  onBeforeUnmount(disconnect)

  return { username, joined, connected, online, members, messages, typing, notice, joinError, join, send, sendTyping, react, retry, leave }
}
