import type { Reaction } from '#shared/utils/reactions'

export interface ChatMessage {
  type: 'chat' | 'system'
  id?: string // 聊天訊息的編號，由伺服器產生，表情回應用它指定訊息
  user?: string
  text: string
  peerId?: string
  time: number
  online?: number
  members?: string[] // 目前在線的暱稱，有人進出時由伺服器更新
  reactions?: Partial<Record<Reaction, string[]>> // 每種表情有哪些人按，只存在目前的畫面
}

// 有人正在輸入
export interface TypingEvent {
  type: 'typing'
  user: string
}

// 有人加上（on）或取消表情回應
export interface ReactionEvent {
  type: 'reaction'
  id: string
  emoji: Reaction
  user: string
  on: boolean
}

export interface ServerError {
  type: 'error'
  code: 'rate_limited' | 'language_blocked' | 'flood' | 'room_full' | 'ip_limit' | 'name_taken' | 'name_blocked' | 'replaced'
  text: string
  time: number
}

export type ServerEvent = ChatMessage | TypingEvent | ReactionEvent | ServerError

export type OutgoingMessage =
  | { type: 'chat'; text: string }
  | { type: 'typing' }
  | { type: 'reaction'; id: string; emoji: Reaction; on: boolean }

// 顯示在聊天室上方的提示
export interface ChatNotice {
  level: 'warning' | 'error'
  text: string
  canRetry?: boolean
}
