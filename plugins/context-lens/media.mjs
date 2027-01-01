import { createReadStream } from 'node:fs'
import { createZstdDecompress } from 'node:zlib'
import { createHash } from 'node:crypto'

// 在原始字节上划分行。UTF-8 多字节字符、不同换行符、空行或损坏行都不影响后续定位。
export async function* logRecords(file, signal, { start = 0, digest } = {}) {
  if (start && file.endsWith('.zst')) throw new RangeError('压缩日志必须从头扫描。')
  const stream = createReadStream(file, { signal, start })
  const input = file.endsWith('.zst') ? stream.pipe(createZstdDecompress()) : stream
  if (input !== stream) stream.on('error', error => input.destroy(error))
  let position = start
  const pending = []
  try {
    for await (const chunk of input) {
      digest?.update(chunk)
      let from = 0
      let cr = chunk.indexOf(13), lf = chunk.indexOf(10)
      while (cr >= 0 || lf >= 0) {
        const i = cr < 0 ? lf : lf < 0 ? cr : Math.min(cr, lf)
        if (i === cr) cr = chunk.indexOf(13, i+1)
        else lf = chunk.indexOf(10, i+1)
        const end = position + i
        if (end > start) {
          const tail = chunk.subarray(from, i)
          const data = pending.length ? Buffer.concat([...pending, tail]) : tail
          pending.length = 0
          yield { line:data.toString('utf8'), source:{ file, start, end } }
        }
        from = i + 1
        start = end + 1
      }
      if (from < chunk.length) pending.push(chunk.subarray(from))
      position += chunk.length
    }
    if (pending.length) yield { line:Buffer.concat(pending).toString('utf8'), source:{ file, start, end:position } }
  } finally {
    stream.destroy()
  }
}

export function imageUrl(block) {
  return block?.image_url?.url || block?.image_url || block?.url
}

export function imageKey(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 24)
}

// 位置只在服务端扫描时创建。普通日志直接定位，压缩日志按解压后的字节区间流式读取。
export async function readRecord({ file, start, end, digest }) {
  const compressed = file.endsWith('.zst')
  const stream = createReadStream(file, compressed ? {} : { start, end:end-1 })
  const input = compressed ? stream.pipe(createZstdDecompress()) : stream
  if (compressed) stream.on('error', error => input.destroy(error))
  const parts = []
  let position = compressed ? 0 : start
  try {
    for await (const chunk of input) {
      const next = position + chunk.length
      if (next > start) parts.push(chunk.subarray(Math.max(0, start-position), end-position))
      if (next >= end) {
        const line = Buffer.concat(parts).toString('utf8')
        if (digest && imageKey(line) !== digest) throw new Error('执行记录已变化，请刷新会话。')
        return JSON.parse(line)
      }
      position = next
    }
  } finally {
    stream.destroy()
  }
}

export async function readImage(source, key) {
  try {
    const record = await readRecord(source)
    const item = source.historyIndex == null ? record.payload : record.payload.replacement_history[source.historyIndex]
    const content = item.type.endsWith('_call_output') ? item.output : item.content
    const block = Array.isArray(content) ? content[source.part] : content
    const url = imageUrl(block)
    if (typeof url === 'string' && imageKey(url) === key) return { image:url }
  } catch { /* 日志可能在浏览期间被替换、截断或移除。 */ }
  throw new Error('图片记录已变化或无法读取，请刷新会话。')
}
