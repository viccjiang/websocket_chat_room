// Nitro WebSocket route: ws://<host>/_ws
import { defineWebSocketHandler } from 'h3'
import type { Peer, Message } from 'crossws'

// 保存所有連線，用於廣播
const peers = new Set<Peer>()

function broadcast(data: unknown) {
  const payload = JSON.stringify(data)
  for (const p of peers) {
    try { p.send(payload) } catch {}
  }
}

export default defineWebSocketHandler({
  open(peer: Peer) {
    peers.add(peer)
    broadcast({
      type: 'system',
      text: `使用者 ${peer.id.slice(0, 6)} 加入聊天室`,
      online: peers.size,
      time: Date.now()
    })
  },

  message(peer: Peer, message: Message) {
    let data: any
    try {
      data = JSON.parse(message.text())
    } catch {
      return
    }

    if (data.type === 'chat') {
      broadcast({
        type: 'chat',
        user: data.user || '匿名',
        text: String(data.text || '').slice(0, 500),
        peerId: peer.id,
        time: Date.now()
      })
    }
  },

  close(peer: Peer) {
    peers.delete(peer)
    broadcast({
      type: 'system',
      text: `使用者 ${peer.id.slice(0, 6)} 離開聊天室`,
      online: peers.size,
      time: Date.now()
    })
  },

  error(peer: Peer, error: Error) {
    console.error('[ws error]', peer.id, error)
  }
})
