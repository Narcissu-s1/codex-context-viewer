import { createHash } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'
import { tokens } from './tokenizer.mjs'

// 仅手动展开分析时扫描。缓存只保留指纹和计数，跨模型统一比较同一份文本。
const cache = new Map()
const maxBlocks = 12000
const maxPairMatches = 250000
const maxPairs = 500
const digest = text => createHash('sha256').update(text).digest('base64')

async function scan(thread) {
  const blocks = new Map()
  const seen = new Set()
  let repeated = 0, partial = false

  function collect(item, target, snapshot = false) {
    if (!item || typeof item.type !== 'string') return
    const output = item.type.endsWith('_call_output')
    if (!output && item.type !== 'agent_message' && !(item.type === 'message' && item.role !== 'assistant')) return
    const content = output ? item.output : item.content
    for (const part of Array.isArray(content) ? content : [content]) {
      const text = typeof part === 'string' ? part : part?.text
      if (typeof text !== 'string' || !text.trim()) continue
      if (text.length > 131072) { partial = true; continue }
      const key = digest(text)
      const previous = target.get(key)
      if (previous) {
        if (target === blocks && !snapshot) repeated += previous.n
        continue
      }
      if (target.size >= maxBlocks) { partial = true; return }
      target.set(key, { n:tokens(text, 'o200k_base'), inherited:target !== blocks })
    }
  }

  for (const file of new Set(thread.files)) {
    const stream = createReadStream(file)
    const source = file.endsWith('.zst') ? stream.pipe(createZstdDecompress()) : stream
    if (source !== stream) stream.on('error', error => source.destroy(error))
    let ordinal = -1, boundary = 0, created
    const prefix = new Map()
    function finishPrefix() {
      for (const [key, block] of prefix) {
        if (blocks.size >= maxBlocks) { partial = true; break }
        if (!blocks.has(key)) blocks.set(key, block)
      }
      prefix.clear()
    }
    for await (const line of createInterface({input:source, crlfDelay:Infinity})) {
      if (!line.trim()) continue
      ordinal++
      // 只跳过已知的非内容记录，不能假设任意版本的 type 一定排在长 payload 前。
      const head = line.slice(0, 512)
      if (ordinal && /"type"\s*:\s*"(?:event_msg|token_usage_record|turn_context|world_state)"/.test(head) &&
          !(ordinal <= boundary && line.includes('task_started'))) continue
      let event
      try { event = JSON.parse(line) } catch { partial = true; continue }
      const p = event?.payload
      if (!p) { partial = true; continue }
      if (!ordinal && event.type === 'session_meta') {
        const count = p.subagent_history_start_ordinal
        if (Number.isSafeInteger(count) && count > 0) boundary = count
        created = Math.floor(Date.parse(p.timestamp) / 1000)
        continue
      }
      // 与委派树一致，部分压缩日志的继承行号越过了子线程的实际开轮点。
      if (ordinal <= boundary && p.type === 'task_started' && thread.id[14] === '7' &&
          p.turn_id?.[14] === '7' && p.turn_id > thread.id && p.started_at >= created) boundary = 0
      const inherited = ordinal <= boundary && boundary > 0
      if (!inherited && prefix.size) finishPrefix()
      if (!inherited && p.thread_id && p.thread_id !== thread.id) continue
      const target = inherited ? prefix : blocks
      if (event.type === 'compacted') {
        // 继承前被收起的内容并未传给该节点。自身压缩则只补记此前未见的内容。
        if (inherited) prefix.clear()
        if (Array.isArray(p.replacement_history)) {
          for (const item of p.replacement_history) collect(item, target, true)
        }
      } else if (event.type === 'response_item') {
        if (p.type !== 'message' && p.type !== 'agent_message' && !String(p.type).endsWith('_call_output')) continue
        const id = p.id || p.call_id || event.id || (event.timestamp && digest(line))
        if (id) {
          const key = p.type + ':' + id
          if (seen.has(key)) continue
          if (seen.size >= 50000) { partial = true; break }
          seen.add(key)
        }
        collect(p, target)
      }
    }
    finishPrefix()
  }
  return {blocks, repeated, partial}
}

async function read(thread) {
  const revision = thread.files.map(file => {
    const s = statSync(file)
    return file + ':' + s.size + ':' + s.mtimeMs
  }).join('|')
  if (!thread.files.length) throw new Error('没有会话文件')
  const previous = cache.get(thread.id)
  if (previous?.revision === revision) return previous.job
  if (cache.size >= 32) cache.delete(cache.keys().next().value)
  const job = scan(thread)
  cache.set(thread.id, {revision, job})
  try { return await job } catch (error) {
    if (cache.get(thread.id)?.job === job) cache.delete(thread.id)
    throw error
  }
}

export async function duplicateStats(threads, nodes) {
  const owners = new Map(), pairs = new Map()
  const ids = new Set(nodes.map(node => node.id))
  let inherited = 0, repeated = 0, cross = 0, partial = false, matches = 0
  for (const id of ids) {
    let stats
    try { stats = await read(threads.get(id)) } catch { partial = true; continue }
    repeated += stats.repeated
    partial ||= stats.partial
    for (const [key, block] of stats.blocks) {
      if (block.inherited) inherited += block.n
      const others = owners.get(key) || []
      // 跨 N 个线程的相同内容只算 N−1 份。每对代理的交集只用来定位来源。
      if (others.length) cross += block.n
      for (const other of others) {
        if (matches++ >= maxPairMatches) { partial = true; break }
        const pairKey = other.id + ':' + id
        const pair = pairs.get(pairKey) || {a:other.id, b:id, tokens:0, blocks:0, inherited:0}
        pair.tokens += block.n
        pair.blocks++
        if (block.inherited || other.inherited) pair.inherited += block.n
        pairs.set(pairKey, pair)
      }
      others.push({id, inherited:block.inherited})
      owners.set(key, others)
    }
  }
  const ranked = [...pairs.values()].sort((a,b) => b.tokens - a.tokens)
  return { inherited, repeated, cross, partial:partial || ranked.length > maxPairs, pairs:ranked.slice(0,maxPairs) }
}
