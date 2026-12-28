import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
let cl100k, o200k

// 对照 OpenAI tiktoken/model.py。没有公开映射时单独标出近似值。
export function tokenizer(model = '') {
  const name = String(model).toLowerCase().split('/').at(-1)
  if (/^(?:gpt-4|gpt-3\.5|gpt-35-turbo)(?:-|$)/.test(name)) return { encoding:'cl100k_base', fallback:false }
  const known = /^(?:gpt-5(?:[.-]|$)|(?:gpt-4o|chatgpt-4o|gpt-4\.1|gpt-4\.5|o1|o3|o4-mini)(?:-|$))/.test(name)
  return { encoding:'o200k_base', fallback:!known }
}

// 只缓存摘要与计数，长会话追加一行时不必重新分词全部工具输出。
const counts = new Map()
const specials = { disallowedSpecial: new Set() }

export function tokens(text, encoding) {
  if (typeof text !== 'string' || !text) return 0
  // 握手、目录查询和团队摘要不需要词表，第一次精确计数时才加载相应编码。
  const count = encoding === 'cl100k_base'
    ? (cl100k ??= require('./vendor/gpt-tokenizer/esm/encoding/cl100k_base.js').countTokens)
    : (o200k ??= require('./vendor/gpt-tokenizer/esm/encoding/o200k_base.js').countTokens)
  if (text.length < 120) return count(text, specials)
  const key = encoding + createHash('sha256').update(text).digest('base64')
  if (counts.has(key)) return counts.get(key)
  let n = 0
  // 普通文本整段分词。超长输入优先沿换行拆开，避免切断单词和代理对。
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + 131072)
    if (end < text.length) {
      const newline = text.lastIndexOf('\n', end - 1)
      if (newline > start + 65536) end = newline + 1
      else if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    }
    n += count(text.slice(start, end), specials)
    start = end
  }
  if (counts.size >= 15000) counts.delete(counts.keys().next().value)
  counts.set(key, n)
  return n
}
