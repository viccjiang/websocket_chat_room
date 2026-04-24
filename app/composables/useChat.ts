import { ref, onBeforeUnmount } from 'vue'
import type { ChatMessage, OutgoingMessage } from '../types/chat'

export function useChat() {
  const username = ref('')
  const joined = ref(false)
  const connected = ref(false)
  const online = ref(0)
  const messages = ref<ChatMessage[]>([])

  let ws: WebSocket | null = null

  function connect() {
    if (!import.meta.client) return
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    ws = new WebSocket(`${proto}://${location.host}/_ws`)

    ws.onopen = () => { connected.value = true }
    ws.onclose = () => { connected.value = false }
    ws.onerror = () => { connected.value = false }

    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as ChatMessage
        messages.value.push(data)
        if (typeof data.online === 'number') online.value = data.online
      } catch {}
    }
  }

  function join(name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    username.value = trimmed
    joined.value = true
    connect()
  }

  function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed || !ws || ws.readyState !== WebSocket.OPEN) return false
    const payload: OutgoingMessage = { type: 'chat', user: username.value, text: trimmed }
    ws.send(JSON.stringify(payload))
    return true
  }

  function leave() {
    ws?.close()
    ws = null
    joined.value = false
    connected.value = false
    messages.value = []
    online.value = 0
    username.value = ''
  }

  onBeforeUnmount(() => { ws?.close() })

  return { username, joined, connected, online, messages, join, send, leave }
}
