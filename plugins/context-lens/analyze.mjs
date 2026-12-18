import { createReadStream } from 'node:fs'
import { createZstdDecompress } from 'node:zlib'
import { createInterface } from 'node:readline'
import { Context, attribute, messageKind } from './context.mjs'
import { extractCalls } from './calls.mjs'
import { activityFor } from './activity.mjs'
import { timingFor } from './stats.mjs'

const shortTitle = text => text?.replace(/^[\s#]*Files mentioned by the user:[\s\S]*?## My request:\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 110)

function isOutput(p) {
  return p.role === 'assistant' || p.type === 'reasoning' || p.type.endsWith('_call')
}

export async function analyze(files, id) {
  const requests = [], turns = [], snapshots = []
  const seen = new Set()
  let context = new Context()
  let turn, model, limit, base, before, pending
  let events = [], skipped = 0, lastTotal, hasRecords = false
  let compressed = false, effort, provider
  const tracks = []
  const results = new Map()
  function indexResults(pieces, start, end) {
    for (let i = start; i < end; i++) {
      const { callId, kind } = pieces[i]
      if (callId && !results.has(callId)) results.set(callId, { request: requests.length, piece: i, kind })
    }
  }
  const skillNames = new Set()

  function begin(turnId, status = 'running') {
    if (turn && turn.id === turnId) return
    turn = { id: turnId, n: turns.length + 1, title: '', status, count: 0 }
    turns.push(turn)
  }

  function finish() {
    if (pending) {
      pending.calls = extractCalls(events)
      pending.timing = timingFor(events, pending, requests[pending.index - 1])
      Object.assign(pending, activityFor(events, context.cwd))
      const summaries = []
      for (const { type, payload } of events) {
        if (type !== 'response_item' || !payload.type.endsWith('_call')) continue
        const call = context.names.get(payload.call_id)
        if (call?.summary) summaries.push(call.name + ' · ' + call.summary)
      }
      if (summaries.length) pending.callSummaries = summaries
      const replies = events.filter(e => e.type === 'response_item' && e.payload.role === 'assistant')
      pending.reply = shortTitle(replies.flatMap(e => e.payload.content || []).map(c => c.text).filter(Boolean).join(' '))
      pending = null
    }
    events = []
    before = null
  }

  function record(p, time, source) {
    const u = p.usage
    if (!Number.isFinite(u?.input_tokens) || (p.response_id && seen.has(p.response_id))) return
    if (p.response_id) seen.add(p.response_id)
    if (!turn || (p.turn_id && turn.id !== p.turn_id)) begin(p.turn_id)
    const snap = before || context.snapshot()
    const { parts } = attribute(snap, u.input_tokens)
    const last = snapshots.at(-1)
    const start = last?.pieces === snap.pieces ? last.end : 0
    if (last?.pieces !== snap.pieces) tracks.push([])
    const track = tracks.at(-1)
    indexResults(snap.pieces, start, snap.end)
    const additions = new Set()
    const injections = []
    for (let i = start; i < snap.end; i++) {
      const piece = snap.pieces[i]
      const labeled = ['calls','results','skill','rules','memory','summary','agent'].includes(piece.kind)
      const label = piece.summary ? piece.label + ' · ' + piece.summary : piece.label
      track.push(labeled ? [piece.kind, piece.n, label] : [piece.kind, piece.n])
      additions.add(label)
      if (['rules','catalog','memory','skill','summary'].includes(piece.kind) ||
          (piece.kind === 'system' && piece.label === '工作环境')) {
        injections.push({ name:piece.label, n:piece.n, kind:piece.kind, piece:i })
      }
    }
    pending = {
      index: requests.length, turn: turn.n, seq: ++turn.count, time, model: p.model || model || '',
      input: u.input_tokens, cached: u.cached_input_tokens ?? null,
      output: u.output_tokens ?? 0, reasoning: u.reasoning_output_tokens ?? null,
      limit: limit || null, parts, source, compressed, compact: false, calls: [],
      effort, track:tracks.length-1, end:snap.end, additions:[...additions].slice(-6), injections
    }
    compressed = false
    requests.push(pending)
    snapshots.push(snap)
  }

  for (const file of files) {
    const stream = createReadStream(file)
    const source = file.endsWith('.zst') ? stream.pipe(createZstdDecompress()) : stream
    if (stream !== source) stream.on('error', error => source.destroy(error))
    const lines = createInterface({ input: source, crlfDelay: Infinity })
    let ordinal = -1, inherited = 0, created
    for await (const line of lines) {
      if (!line.trim()) continue
      ordinal++
      let event
      try { event = JSON.parse(line) } catch { skipped++; continue }
      const { type, payload: p, timestamp } = event
      if (!p) continue
      if (type === 'session_meta') {
        if (!ordinal) {
          inherited = p.subagent_history_start_ordinal || 0
          created = Math.floor(Date.parse(p.timestamp)/1000)
        }
        base = p.base_instructions?.text || base
        provider ||= p.model_provider
        context.cwd = p.cwd || context.cwd
        continue
      }
      // 子会话继承的原文参与输入估算，调用、轮次和用量只计当前线程。
      // 部分旧版压缩日志的继承行号覆盖了整个子线程，按实际开轮时间校正。
      if (ordinal <= inherited && p.type === 'task_started' && id[14] === '7' &&
          p.turn_id?.[14] === '7' && p.turn_id > id && p.started_at >= created) inherited = 0
      const own = ordinal > inherited
      if (type === 'compacted') {
        if (own && (pending || requests.length)) (pending || requests.at(-1)).compact = true
        if (own) finish()
        for (const name of context.catalog) skillNames.add(name)
        context = Object.assign(new Context(), { cwd: context.cwd })
        context.step = requests.length
        for (const item of p.replacement_history || []) context.ingest(item)
        if (!p.replacement_history?.length) context.add('summary', '压缩摘要', p.message)
        compressed = true
        continue
      }
      if (type === 'response_item') {
        if (own && pending && isOutput(p)) finish()
        if (own && isOutput(p) && !before) before = context.snapshot()
        if (p.type === 'message' && p.role === 'user' && own && turn && !turn.title) {
          for (const part of p.content || []) {
            if (part.text && messageKind('user', part.text)[0] === 'user') {
              turn.title = shortTitle(part.text)
              break
            }
          }
        }
        // 旧版本没有把基础指令重写为 developer 消息。
        if (base && p.type === 'message') {
          if (!p.content?.some?.(c => c.text === base) && !context.parts.system) context.add('system', '基础指令', base)
          base = null
        }
        context.step = before && !pending ? requests.length + 1 : requests.length
        if (p.type.endsWith('_call_output')) {
          context.skillReads = extractCalls(events).filter(c => c.kind === 'skill' && c.status === 'ok').map(c => c.name)
        }
        context.ingest(p)
        if (own) events.push(event)
        continue
      }
      if (!own) continue
      if (type === 'turn_context') {
        if (p.turn_id && turn?.id !== p.turn_id) { finish(); begin(p.turn_id) }
        context.cwd = p.cwd || context.cwd
        model = p.model || model
        effort = p.effort || effort
      } else if (type === 'token_usage_record' && (!p.thread_id || p.thread_id === id)) {
        hasRecords = true
        if (pending) finish()
        events.push(event)
        record(p, timestamp, 'usage')
      } else if (type === 'event_msg') {
        if (p.type === 'task_started') {
          finish()
          begin(p.turn_id)
          limit = p.model_context_window || limit
          events.push(event)
        } else if (p.type === 'item_completed') {
          if (turn && p.item?.type === 'UserMessage' && !turn.title) {
            turn.title = shortTitle(p.item.content?.find(c => c.text)?.text) || ''
          }
          events.push(event)
        } else if (p.type === 'token_count' && p.info) {
          events.push(event)
          const info = p.info
          limit = info.model_context_window || limit
          const total = info.total_token_usage?.total_tokens
          if (!hasRecords && before && info.last_token_usage && (total == null || total !== lastTotal)) {
            record({ usage: info.last_token_usage }, timestamp, 'count')
          }
          lastTotal = total
          // 执行证据通常在用量记录之后、token_count 之前到达。
          if (pending) { pending.limit ||= limit; finish() }
        } else if (['task_complete', 'turn_aborted'].includes(p.type)) {
          if (turn) turn.status = p.type === 'task_complete' ? 'done' : 'aborted'
          finish()
        }
      }
    }
  }
  finish()
  for (const name of context.catalog) skillNames.add(name)
  const latest = context.snapshot()
  const last = snapshots.at(-1)
  indexResults(latest.pieces, last?.pieces === latest.pieces ? last.end : 0, latest.end)
  // 工具结果一般进入下一步输入。按调用 ID 匹配，兼容并行执行和最后一步尚未发送的内容。
  for (const r of requests) {
    for (const row of [...r.files, ...r.commands]) {
      row.result = results.get(row.callId)
      delete row.callId
    }
  }
  return { requests, turns, snapshots, latest, tracks, provider, skills: [...skillNames].sort(), skipped }
}
