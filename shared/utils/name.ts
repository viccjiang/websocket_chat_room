// 前後端共用的暱稱規則
const MAX_NAME_LENGTH = 20

// 看不見的字元：控制字元、格式字元、私用區、Unicode 定義為可忽略的字元，以及兩個空白圖形
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800\u{1D159}]/gu

// 去掉看不見的字元與多餘空白，並限制長度
export function cleanName(name: string): string {
  const visible = name.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  return Array.from(visible).slice(0, MAX_NAME_LENGTH).join('').trim()
}

// 用來比對是否為同一個暱稱：大小寫、全形半形視為相同
export function nameKey(name: string): string {
  return cleanName(name).normalize('NFKC').toLowerCase()
}
