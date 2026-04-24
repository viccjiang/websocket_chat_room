export interface ChatMessage {
  type: 'chat' | 'system'
  user?: string
  text: string
  peerId?: string
  time: number
  online?: number
}

export interface OutgoingMessage {
  type: 'chat'
  user: string
  text: string
}
