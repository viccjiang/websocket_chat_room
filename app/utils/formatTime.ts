export function formatTime(t: number): string {
  const d = new Date(t)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function isSameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

export function formatDay(t: number): string {
  const d = new Date(t)
  return isSameDay(t, Date.now()) ? '今天' : `${d.getMonth() + 1} 月 ${d.getDate()} 日`
}
