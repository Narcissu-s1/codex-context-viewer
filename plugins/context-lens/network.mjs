import { createReadStream, statSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'

// 只读取所选线程的委派树，缓存轻量统计，不在每次刷新时扫描全部压缩会话。
const summaries = new Map()
const activityRow = /"(?:token_usage_record|turn_context|token_count|task_started|task_complete|turn_aborted|SubAgentActivity|CollabAgentToolCall)"/

async function summarize(thread) {
  const result = {
    id: thread.id, title: thread.title, parent: null, path: '', model: '', effort: '',
    status: 'unknown', time: null, limit: null, input: null, total: 0, steps: 0, ms: 0,
  }
  const children = new Map()
  const seen = new Set()
  let start = null
  let previousTotal
  let directUsage = false

  function usage(value) {
    if (!Number.isFinite(value?.input_tokens)) return
    result.input = value.input_tokens
    result.steps++
    result.total += value.input_tokens + (value.output_tokens || 0)
  }

  for (const file of thread.files) {
    const stream = createReadStream(file)
    const source = file.endsWith('.zst') ? stream.pipe(createZstdDecompress()) : stream
    if (source !== stream) stream.on('error', error => source.destroy(error))
    let ordinal = -1, inherited = 0, created
    for await (const line of createInterface({ input: source, crlfDelay: Infinity })) {
      if (!line) continue
      ordinal++
      if (ordinal && !activityRow.test(line.slice(0, 420))) continue
      let row
      try { row = JSON.parse(line) } catch { continue }
      const p = row.payload
      if (!p) continue
      if (!ordinal && row.type === 'session_meta') {
        inherited = p.subagent_history_start_ordinal || 0
        created = Math.floor(Date.parse(p.timestamp) / 1000)
        const spawn = p.source?.subagent?.thread_spawn
        const path = p.agent_path || spawn?.agent_path
        // 审核器也有 parent_thread_id，只把实际委派的子代理作为网络节点。
        if (spawn || path) {
          result.parent = p.parent_thread_id || spawn?.parent_thread_id || result.parent
          result.path = path || result.path
          result.title = path?.split('/').at(-1) || p.agent_nickname || result.title
        }
        continue
      }
      if (ordinal <= inherited) {
        // 旧压缩日志的继承行号可能覆盖整份文件。UUIDv7 与开始时间都晚于建线程时才提前恢复。
        if (p.type !== 'task_started' || thread.id[14] !== '7' || p.turn_id?.[14] !== '7'
          || !(p.turn_id > thread.id && p.started_at >= created)) continue
        inherited = 0
      }
      if (p.thread_id && p.thread_id !== thread.id) continue
      const time = Date.parse(row.timestamp)
      if (Number.isFinite(time)) result.time = time
      if (row.type === 'token_usage_record') {
        if (p.response_id && seen.has(p.response_id)) continue
        if (p.response_id) seen.add(p.response_id)
        directUsage = true
        result.model = p.model || result.model
        usage(p.usage)
      } else if (row.type === 'turn_context') {
        result.model = p.model || result.model
        result.effort = p.effort || ''
      } else if (row.type === 'event_msg') {
        if (p.type === 'token_count' && p.info) {
          result.limit = p.info.model_context_window || result.limit
          const total = p.info.total_token_usage?.total_tokens
          if (!directUsage && (total == null || total !== previousTotal)) usage(p.info.last_token_usage)
          previousTotal = total
        } else if (p.type === 'task_started') {
          result.limit = p.model_context_window || result.limit
          result.status = 'running'
          start = result.time
        } else if (p.type === 'task_complete' || p.type === 'turn_aborted') {
          result.status = p.type === 'task_complete' ? 'done' : 'aborted'
          result.ms += p.duration_ms ?? (start ? Math.max(0, result.time - start) : 0)
          start = null
        } else if (p.type === 'item_completed') {
          const item = p.item
          if (item?.type === 'SubAgentActivity' && item.agent_thread_id) {
            const child = item.agent_thread_id
            const edge = children.get(child) || { started: false, messages: 0 }
            if (item.kind === 'started') edge.started = true
            if (item.kind === 'interacted') edge.messages++
            children.set(child, edge)
          } else if (item?.type === 'CollabAgentToolCall' && /spawn/i.test(item.tool)) {
            for (const child of item.receiver_thread_ids || []) children.set(child, { started: true, messages: 0 })
          }
        }
      }
    }
  }
  if (start) result.ms += Math.max(0, result.time - start)
  return { result, children }
}

async function readThread(thread) {
  const fileVersion = thread.files.map(f => {
    const stat = statSync(f)
    return stat.size + ':' + stat.mtimeMs
  }).join('|')
  const revision = thread.files.join('|') + ':' + fileVersion
  const cached = summaries.get(thread.id)
  if (cached?.revision === revision) return cached.job
  if (summaries.size >= 512) summaries.delete(summaries.keys().next().value)
  const job = summarize(thread).then(info => {
    // 运行中的工具可能只追加了文件记录，此时请求计数仍然不变。
    info.result.fileVersion = fileVersion
    return info
  })
  summaries.set(thread.id, { revision, job })
  try { return await job } catch (error) {
    if (summaries.get(thread.id)?.job === job) summaries.delete(thread.id)
    throw error
  }
}

export async function networkFor(threads, id) {
  const family = new Map()
  const missing = new Set()
  async function find(key) {
    if (family.has(key)) return family.get(key)
    if (!threads.has(key)) return null
    try {
      const info = await readThread(threads.get(key))
      family.set(key, info)
      return info
    } catch {
      missing.add(key)
      return null
    }
  }
  // 从子线程打开时先沿父链回溯，避免切换后丢失兄弟线程。
  let root = id
  const ancestors = new Set()
  while (!ancestors.has(root)) {
    ancestors.add(root)
    const entry = await find(root)
    const parent = entry?.result.parent
    if (!parent || ancestors.has(parent) || !await find(parent)) break
    root = parent
  }
  const nodes = []
  const visited = new Set()
  async function visit(key, parent, edge) {
    if (visited.has(key)) return
    const info = await find(key)
    if (!info) {
      if (edge?.started) missing.add(key)
      return
    }
    const { result, children } = info
    if (parent && (result.parent ? result.parent !== parent : !edge?.started)) return
    visited.add(key)
    const node = { ...result, parent, messages: edge?.messages || 0 }
    if (node.status === 'running' && Date.now() - node.time > 300000) node.status = 'stale'
    nodes.push(node)
    // 父日志可能在创建子会话后才补写 started 事件。
    const links = new Map(children)
    for (const ancestor of ancestors) {
      if (family.get(ancestor)?.result.parent === key && !links.has(ancestor)) links.set(ancestor, { started: true })
    }
    for (const [child, link] of links) await visit(child, key, link)
  }
  await visit(root, null)
  return { nodes, missing: missing.size }
}
