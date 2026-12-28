import { usageLedger, taskClock, efficiency, sumUsage, mergeIntervals, pulsePoints } from './team-metrics.mjs'
import { createHash } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { createZstdDecompress } from 'node:zlib'

// 只读取所选线程的委派树，缓存轻量统计，不在每次刷新时扫描全部压缩会话。
const summaries = new Map()
const activityRow = /"(?:token_usage_record|turn_context|token_count|task_started|task_complete|turn_aborted|collab_agent_spawn_end|collab_agent_wait_end|SubAgentActivity|CollabAgentToolCall)"/

function shortText(value) {
  return typeof value === 'string' ? value.slice(0, 400).replace(/\s+/g,' ').trim().slice(0, 180) : ''
}

async function summarize(thread) {
  const result = {
    id: thread.id, title: thread.title || '未命名会话 ' + thread.id.slice(0,8), parent: null, path: '', model: '', effort: '',
    status: 'unknown', time: null, limit: null, input: null, total: 0, steps: 0, ms: 0,
  }
  const children = new Map()
  const clock = taskClock()
  const ledger = usageLedger()
  const edges = new Set()
  const relations = new Map()
  const compactions = new Map()
  function recordCompaction(time, line) {
    // 无时间的压缩按原始记录去重，避免不同的压缩都挤到同一个空键。
    const key = Number.isFinite(time) ? time : createHash('sha256').update(line).digest('hex')
    compactions.set(key, Number.isFinite(time) ? time : null)
  }
  let parentHint, inheritedHistory = false
  result.skipped = 0

  function recordSpawn(child, time, {id, batch, summary} = {}) {
    if (typeof child !== 'string' || !child || child === thread.id) return
    const edge = children.get(child) || { messages:0 }
    edge.started = true
    if (Number.isFinite(time)) edge.time = Math.min(edge.time ?? time, time)
    if (typeof id === 'string' && id) edge.id ??= id
    if (batch) edge.batch = batch
    if (summary) edge.summary ??= summary
    children.set(child, edge)
  }

  function recordRelation(kind, child, time, id, summary) {
    if (typeof child !== 'string' || !child || child === thread.id) return
    const source = child
    const target = kind === 'report' ? thread.id : null
    const eventId = JSON.stringify([kind, thread.id, child, id || (Number.isFinite(time) ? time : null)])
    if (!relations.has(eventId)) {
      const event = {kind,eventId,source,target,time:Number.isFinite(time)?time:null,summary}
      if (typeof id === 'string' && id) event.recordId = id
      relations.set(eventId,event)
    }
  }

  function recordWait(statuses, time, id) {
    if (!statuses || typeof statuses !== 'object' || Array.isArray(statuses)) return
    // 等待工具明确返回了子代理结果，才标记为接收方可见的回报。
    for (const [child,status] of Object.entries(statuses)) {
      if (!status || typeof status !== 'object') continue
      if (Object.hasOwn(status,'completed') || status.status === 'completed') {
        recordRelation('report',child,time,id,shortText(status.completed ?? status.message) || '等待工具返回完成结果')
      }
    }
  }

  for (const file of new Set(thread.files)) {
    const stream = createReadStream(file)
    const source = file.endsWith('.zst') ? stream.pipe(createZstdDecompress()) : stream
    if (source !== stream) stream.on('error', error => source.destroy(error))
    let ordinal = -1, inherited = 0, created
    for await (const line of createInterface({ input: source, crlfDelay: Infinity })) {
      if (!line.trim()) continue
      ordinal++
      const head = line.slice(0, 512)
      const kind = head.match(/"type"\s*:\s*"([^"]+)"/)?.[1]
      const skipEvent = kind === 'event_msg' && !activityRow.test(head) && (line.length <= 512 || !activityRow.test(line))
      if (ordinal && (kind === 'response_item' || kind === 'compacted' || skipEvent)) {
        // 未完成任务只算到最后可见事件，避免为一张图片解析整行。
        if ((result.status === 'running' || kind === 'compacted') && ordinal > inherited) {
          const header = kind === 'compacted' ? head.split('"replacement_history"',1)[0] : head
          const t = Date.parse(header.match(/"timestamp"\s*:\s*"([^"]+)"/)?.[1])
          const owner = header.match(/"thread_id"\s*:\s*"([^"]+)"/)?.[1]
          if (!owner || owner === thread.id) {
            if (kind === 'compacted') recordCompaction(t, line)
            if (result.status === 'running' && Number.isFinite(t)) result.time = Math.max(result.time ?? t,t)
          }
        }
        continue
      }
      let row
      try { row = JSON.parse(line) } catch { result.skipped++; continue }
      const p = row?.payload
      if (!p || typeof p !== 'object') { result.skipped++; continue }
      if (!ordinal && row.type === 'session_meta') {
        inherited = Number.isSafeInteger(p.subagent_history_start_ordinal) ? p.subagent_history_start_ordinal : 0
        if (inherited > 0) inheritedHistory = true
        created = Math.floor(Date.parse(p.timestamp) / 1000)
        parentHint ||= p.parent_thread_id
        const spawn = p.source?.subagent?.thread_spawn
        const path = p.agent_path || spawn?.agent_path
        // 审核器也有 parent_thread_id，只把实际委派的子代理作为网络节点。
        if (spawn || path || inherited > 0) {
          result.parent = p.parent_thread_id || spawn?.parent_thread_id || result.parent
          if (typeof path === 'string') result.path = path
          result.title = String(path || '').split('/').at(-1) || p.agent_nickname || result.title
        }
        continue
      }
      if (ordinal > 0 && ordinal <= inherited) {
        if (p.type === 'token_count') ledger.inherit(p.info)
        // 旧压缩日志的继承行号可能覆盖整份文件。UUIDv7 与开始时间都晚于建线程时才提前恢复。
        if (p.type !== 'task_started' || thread.id[14] !== '7' || p.turn_id?.[14] !== '7'
          || !(p.turn_id > thread.id && p.started_at >= created)) continue
        inherited = 0
      }
      if (p.thread_id && p.thread_id !== thread.id) continue
      const previous = result.time
      const time = Date.parse(row.timestamp)
      if (Number.isFinite(time)) result.time = Math.max(result.time ?? time,time)
      if (row.type === 'compacted') {
        recordCompaction(time, line)
      } else if (row.type === 'token_usage_record') {
        if (!p.usage) result.skipped++
        else ledger.record(p,true,row.timestamp)
      } else if (row.type === 'turn_context') {
        ledger.configure(p)
      } else if (row.type === 'event_msg') {
        if (p.type === 'token_count' && p.info) {
          result.limit = p.info.model_context_window || result.limit
          ledger.record(p,false,row.timestamp)
        } else if (['task_started','task_complete','turn_aborted'].includes(p.type)) {
          if (p.type === 'task_started') {
            result.limit = p.model_context_window || result.limit
            ledger.configure(p)
            result.status = 'running'
          } else result.status = p.type === 'task_complete' ? 'done' : 'aborted'
          const stamp = p.type === 'task_started' ? p.started_at : p.completed_at
          const at = Number.isFinite(time) ? time : Number.isFinite(stamp) ? stamp * 1000 : NaN
          if (Number.isFinite(at)) clock.record(p,at,previous)
          else result.skipped++
        } else if (p.type === 'collab_agent_spawn_end' && p.new_thread_id) {
          recordSpawn(p.new_thread_id, time, {id:p.call_id,summary:shortText(p.prompt)})
        } else if (p.type === 'collab_agent_wait_end' && (!p.sender_thread_id || p.sender_thread_id === thread.id)) {
          recordWait(p.statuses,time,p.call_id)
        } else if (p.type === 'item_completed') {
          const item = p.item
          if (item?.type === 'SubAgentActivity' && typeof item.agent_thread_id === 'string' && item.agent_thread_id) {
            const child = item.agent_thread_id
            const key = JSON.stringify([item.id || row.timestamp,child,item.kind])
            if (edges.has(key)) continue
            edges.add(key)
            if (item.kind === 'started') recordSpawn(child, time, {id:item.id,summary:shortText(item.prompt)})
            else {
              const edge = children.get(child) || { started:false, messages:0 }
              if (item.kind === 'interacted') edge.messages++
              children.set(child, edge)
              if (item.kind === 'completed') recordRelation('complete', child, time, item.id, '子代理任务已完成')
            }
          } else if (item?.type === 'CollabAgentToolCall' && /^spawn(?:_?agent)?$/i.test(item.tool)) {
            if (!Array.isArray(item.receiver_thread_ids)) continue
            for (const child of item.receiver_thread_ids) {
              recordSpawn(child, time, {id:item.id, batch:item.receiver_thread_ids.length > 1 ? item.id : undefined,
                summary:shortText(item.prompt)})
            }
          } else if (item?.type === 'CollabAgentToolCall' && /^wait(?:_?agent)?$/i.test(item.tool)) {
            recordWait(item.agents_states,time,item.id)
          }
        }
      }
    }
  }
  const { intervals, ms, incomplete } = clock.finish(result.time)
  const series = []
  Object.assign(result, ledger.finish(series), { ms, incomplete })
  if (result.skipped) result.usage.partial = true
  return { result, children, intervals, parentHint, inheritedHistory, compactions, relations, series:Float64Array.from(series) }
}

async function readThread(thread) {
  const fileVersion = thread.files.map(f => {
    const stat = statSync(f)
    return stat.size + ':' + stat.mtimeMs
  }).join('|')
  const revision = thread.files.join('|') + ':' + fileVersion + ':' + thread.title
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

async function familyFor(threads, id) {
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
    const parent = entry?.result.parent || entry?.parentHint
    if (!parent || ancestors.has(parent)) break
    const owner = await find(parent)
    if (!owner) {
      if (entry.result.parent) missing.add(parent)
      break
    }
    if (!entry.result.parent && !owner.children.get(root)?.started) break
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
    if (!result.parent) node.title = threads.get(key)?.title || '未命名会话 ' + key.slice(0, 8)
    else node.title ||= '子代理 ' + key.slice(0, 8)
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
  // 子会话可独立追加，运行状态也会随时间过期。只比较主日志版本会漏掉这些变化。
  const hash = createHash('sha256').update(String(missing.size))
  for (const node of nodes) {
    hash.update(JSON.stringify([node.id,node.parent,node.title,node.fileVersion,node.status,node.messages]))
  }
  return {version:hash.digest('base64url'), nodes, missing:missing.size, family}
}

export async function networkFor(threads, id, previousVersion) {
  const {version, nodes, missing, family} = await familyFor(threads, id)
  if (previousVersion === version) return { unchanged:true }
  const usage = sumUsage(nodes.map(n => n.usage))
  if (missing) usage.partial = true
  return {
    version, nodes, missing, usage, main:nodes[0]?.usage,
    children:sumUsage(nodes.slice(1).map(n => n.usage)),
    efficiency:efficiency(nodes.flatMap(n => family.get(n.id).intervals))
  }
}

// 与团队摘要复用同一次轻量扫描。只有打开时间线才展开每步的输入和事件。
export async function pulseFor(threads, id, previousVersion) {
  const {version, nodes, missing, family} = await familyFor(threads, id)
  if (previousVersion === version) return { unchanged:true }
  const tracks = nodes.map(({id, parent, title, groups}) => {
    const {series, intervals, inheritedHistory, compactions, children, relations} = family.get(id)
    const events = Array.from(compactions, ([key,time]) => ({kind:'compact', time, source:id, target:null,
      eventId:JSON.stringify(['compact',id,key]),summary:'压缩上下文'}))
    for (const [child, edge] of children) {
      if (!edge.started) continue
      const event = {kind:'spawn', child, source:id, target:child, time:edge.time ?? null,
        eventId:JSON.stringify(['spawn',id,child]),summary:edge.summary || '创建子代理'}
      if (edge.id) event.recordId = edge.id
      if (edge.batch) event.batch = edge.batch
      events.push(event)
    }
    events.push(...relations.values())
    events.sort((a,b) => (a.time ?? Infinity) - (b.time ?? Infinity))
    return {id, parent, title, inherited:inheritedHistory, intervals, events, points:pulsePoints(series, groups)}
  })
  const intervals = mergeIntervals(tracks.flatMap(node => node.intervals))
  return {version, missing, intervals, nodes:tracks}
}
