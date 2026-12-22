import { randomBytes } from 'node:crypto'
import { connect as connectTcp } from 'node:net'
import { test as base, expect, type Page } from '@playwright/test'

export { expect }

export interface ServerMessage {
  type: 'chat' | 'system' | 'error' | 'typing' | 'reaction'
  id?: string
  emoji?: string
  on?: boolean
  code?: string
  user?: string
  text: string
  online?: number
  members?: string[]
}

export interface Client {
  ws: WebSocket
  messages: ServerMessage[]
  say: (text: string) => void
  send: (data: unknown) => void
  heard: (text: string) => ServerMessage | undefined
  errorCode: () => string | undefined
}

// ip：模擬代理伺服器或 Cloudflare 告知的來源位址
interface ConnectOptions { path?: string; origin?: string; client?: string; ip?: string }

// 完全不遵守協定的連線：不理會關閉要求，也可以送出任意標頭
export interface HostileClient {
  received: () => string
  send: (text: string) => void
}

export const chat = (text: string) => JSON.stringify({ type: 'chat', text })

let clientCount = 0

export const test = base.extend<{
  connect: (name: string, options?: ConnectOptions) => Promise<Client>
  connectHostile: (path: string, host?: string) => Promise<HostileClient>
}>({
  // 不透過畫面、直接連到伺服器的使用者；連線被拒絕時會丟出例外
  connect: async ({ baseURL }, use) => {
    const opened: WebSocket[] = []
    await use(async (name, { path = '/_ws', origin, client = `client-${++clientCount}`, ip } = {}) => {
      const url = `${baseURL!.replace('http', 'ws')}${path}?${new URLSearchParams({ name, client })}`
      const headers = { ...(origin && { Origin: origin }), ...(ip && { 'X-Forwarded-For': ip, 'CF-Connecting-IP': ip.split(',').at(-1)!.trim() }) }
      // Node 的 WebSocket 可以自訂標頭，瀏覽器的型別定義沒有這個參數
      const ws = new WebSocket(url, { headers } as never)
      ws.binaryType = 'arraybuffer'
      opened.push(ws)
      const messages: ServerMessage[] = []
      ws.onmessage = e => messages.push(JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()))
      await new Promise<void>((resolve, reject) => {
        ws.onopen = () => resolve()
        ws.onerror = () => reject(new Error('連線被拒絕'))
      })
      return {
        ws,
        messages,
        say: text => ws.send(chat(text)),
        send: data => ws.send(JSON.stringify(data)),
        heard: text => messages.find(m => m.type === 'chat' && m.text === text),
        errorCode: () => messages.find(m => m.type === 'error')?.code
      }
    })
    opened.forEach(ws => ws.close())
  },

  connectHostile: async ({ baseURL }, use) => {
    const { hostname, port } = new URL(baseURL!)
    const sockets: ReturnType<typeof connectTcp>[] = []
    await use((path, host = `${hostname}:${port}`) => new Promise((resolve) => {
      const socket = connectTcp(Number(port), hostname)
      sockets.push(socket)
      let received = ''
      socket.write([
        `GET ${path} HTTP/1.1`, `Host: ${host}`, 'Upgrade: websocket', 'Connection: Upgrade',
        'Sec-WebSocket-Version: 13', `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`, '', ''
      ].join('\r\n'))
      const client: HostileClient = {
        received: () => received,
        send(text) {
          const body = Buffer.from(text)
          const header = Buffer.alloc(14) // 1 + 1 + 8 位元組長度 + 4 位元組遮罩（全為 0）
          header[0] = 0x81
          header[1] = 0xff
          header.writeBigUInt64BE(BigInt(body.length), 2)
          if (!socket.destroyed) socket.write(Buffer.concat([header, body]))
        }
      }
      socket.on('data', (data) => { received += data.toString(); resolve(client) })
      socket.on('error', () => resolve(client))
      socket.on('close', () => resolve(client))
    }))
    sockets.forEach(socket => socket.destroy())
  }
})

export async function join(page: Page, name: string) {
  await page.goto('/')
  await submitName(page, name)
}

export async function submitName(page: Page, name: string) {
  const button = page.getByRole('button', { name: '進入聊天室' })
  // 頁面是靜態檔，要等 Vue 接手後輸入才有作用
  await expect(async () => {
    await page.getByLabel('顯示名稱').fill('')
    await page.getByLabel('顯示名稱').fill(name)
    await expect(button).toBeEnabled({ timeout: 500 })
  }).toPass()
  await button.click()
}

export async function expectConnected(page: Page) {
  // 手機寬度不顯示連線狀態，輸入框可以使用就代表已連線
  await expect(page.getByPlaceholder('傳訊息到')).toBeEnabled()
}

export async function say(page: Page, text: string) {
  await page.getByPlaceholder('傳訊息到').fill(text)
  await page.getByRole('button', { name: '送出' }).click()
}

export const messageText = (page: Page, text: string) => page.locator('.text').getByText(text, { exact: true })
export const memberNames = (page: Page) => page.getByRole('list', { name: '在線成員' }).getByRole('listitem').locator('.label')
export const onlineCount = (page: Page) => page.locator('.chat-header .online')
export const notice = (page: Page) => page.locator('.notice')
