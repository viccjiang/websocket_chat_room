export interface ChatMessage {
  type: 'chat' | 'system'
  user?: string
  text: string
  peerId?: string
  time: number
  online?: number
  members?: string[] // 目前在線的暱稱，有人進出時由伺服器更新
}

export interface ServerError {
  type: 'error'
  code: 'rate_limited' | 'language_blocked' | 'flood' | 'room_full' | 'ip_limit' | 'name_taken' | 'name_blocked' | 'replaced'
  text: string
  time: number
}

export interface OutgoingMessage {
  type: 'chat'
  text: string
}

// 顯示在聊天室上方的提示
export interface ChatNotice {
  level: 'warning' | 'error'
  text: string
  canRetry?: boolean
}
