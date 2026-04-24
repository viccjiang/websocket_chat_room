const COLORS = [
  'linear-gradient(135deg, #5b5bf5, #8a8af7)',
  'linear-gradient(135deg, #2bb673, #4ed19a)',
  'linear-gradient(135deg, #f5a623, #f7c45e)',
  'linear-gradient(135deg, #e05252, #f07878)',
  'linear-gradient(135deg, #9b51e0, #bf85ec)',
  'linear-gradient(135deg, #2d9cdb, #5fb8e6)',
  'linear-gradient(135deg, #eb5757, #f08080)',
  'linear-gradient(135deg, #219653, #4fb573)'
]

export function initials(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  const parts = trimmed.split(/\s+/)
  if (parts.length === 1) return trimmed.slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function avatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0
  }
  return COLORS[Math.abs(hash) % COLORS.length]
}
