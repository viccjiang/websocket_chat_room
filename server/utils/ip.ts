import type { Peer } from 'crossws'

const PRIVATE_IP = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0:0:0:0$|f[cd]|fe[89ab])/

// 統一格式。同一個使用者通常擁有整段 IPv6 /64，所以只取前 4 組
function normalize(ip: string): string {
  const v4 = ip.match(/^(?:.*:)?(\d+(?:\.\d+){3})(?::\d+)?$/)?.[1]
  if (v4) return v4

  const [head = '', tail] = ip.trim().toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length)
  return [...left, ...Array<string>(zeros).fill('0'), ...right]
    .slice(0, 4)
    .map(group => group.replace(/^0+(?=.)/, ''))
    .join(':')
}

// 取得連線的來源 IP，只在連線建立時可靠；無法判斷或來自內部網路時回傳空字串
export function clientIp(peer: Peer): string {
  const headers = new Headers(peer.request?.headers)
  let ip: string
  if (import.meta.preset?.startsWith('cloudflare')) {
    ip = normalize(headers.get('cf-connecting-ip') ?? '') // 由 Cloudflare 填寫，使用者無法偽造
  } else {
    ip = normalize(peer.remoteAddress ?? '')
    // 從內部網路連來，代表前面有代理伺服器。只採用它附加的最後一筆，前面的可能是使用者偽造的
    if (!ip || PRIVATE_IP.test(ip)) ip = normalize(headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? '')
  }
  return PRIVATE_IP.test(ip) ? '' : ip
}
