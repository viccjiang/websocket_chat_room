export const CHAT_LANGUAGE_NOTICE = '訊息含有不雅字詞，請修改後再送出。'
export const NAME_LANGUAGE_NOTICE = '暱稱含有不雅字詞，請換一個。'

const CHINESE_PROFANITY = /[他她你][媽妈]的|你他[媽妈]|[幹干操肏]你[娘媽妈]|王八蛋|狗娘[養养]的|婊子/
// 單獨使用的感嘆詞也攔截，保留「幹部」、「樹幹」等一般詞彙。
const STANDALONE_EXPLETIVE = /(?:^|[\s\p{P}])幹(?:$|[\s\p{P}])/u
const ENGLISH_PROFANITY = /(?<![\p{Script=Latin}\p{N}\p{M}])(?:fuck(?:s|er|ers|ed|ing)?|motherfuck(?:er|ers|ing)?|shit(?:s|ty|head|heads)?|bullshit|bitch(?:es|ing)?|assholes?|cunts?|dickheads?)(?![\p{Script=Latin}\p{N}\p{M}])/u

export function hasProfanity(text: string): boolean {
  const normalized = text.normalize('NFKC').toLowerCase().replace(/\p{Default_Ignorable_Code_Point}/gu, '')
  return CHINESE_PROFANITY.test(normalized) || STANDALONE_EXPLETIVE.test(normalized) || ENGLISH_PROFANITY.test(normalized)
}
