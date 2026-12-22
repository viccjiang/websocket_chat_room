// 可以使用的表情回應，前端的選單與伺服器的檢查共用這份清單
export const REACTIONS = ['👍', '❤️', '😂', '🎉', '😮', '😢'] as const

export type Reaction = typeof REACTIONS[number]

export function isReaction(value: unknown): value is Reaction {
  return (REACTIONS as readonly unknown[]).includes(value)
}
