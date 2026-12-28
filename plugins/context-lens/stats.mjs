import { tokens } from './tokenizer.mjs'
import { blockText } from './calls.mjs'

const tools = new Set(['CommandExecution', 'McpToolCall', 'Extension', 'WebSearch', 'FileChange', 'ImageView', 'CollabAgentToolCall'])

// 用量记录没有把工具参数与回复正文分开，同时出现时用可见回复估算差额。
function callOutput(events, request) {
  if (!events.some(e => e.type === 'response_item' && e.payload.type.endsWith('_call'))) return 0
  if (request.output == null || request.reasoning == null) return null
  const available = request.output - request.reasoning
  let messages = 0
  for (const { type, payload: p } of events) {
    if (type !== 'response_item' || p.role !== 'assistant' || p.type !== 'message') continue
    for (const block of Array.isArray(p.content) ? p.content : [p.content]) {
      messages += tokens(blockText(block), request.encoding)
    }
  }
  return Math.max(0, available - messages)
}

// 同一次请求常并发多个工具。把时间切成互斥的区间，每毫秒只计算一次。
function partition(start, end, intervals) {
  const cuts = new Set([start, end])
  for (const [a,b] of intervals) {
    if (a > start && a < end) cuts.add(a)
    if (b > start && b < end) cuts.add(b)
  }
  const spans = []
  let cursor = start
  for (const t of [...cuts].sort((a,b) => a-b)) {
    if (t <= cursor) continue
    const key = intervals.find(([a,b]) => a <= cursor && b >= t)?.[2] || 'other'
    if (spans.at(-1)?.[0] === key) spans.at(-1)[1] += t - cursor
    else spans.push([key, t - cursor])
    cursor = t
  }
  return spans
}

export function timingFor(events, request, previous) {
  const time = Date.parse(request.time)
  const recorded = Number.isFinite(time) ? time : null
  let start = previous?.turn === request.turn ? previous.timing?.end : null
  let end = recorded
  let ready, firstBlock, lastBlock, callEnd
  const explicit = [], envelopes = [], calls = new Map()
  for (const {type, payload: p, timestamp} of events) {
    const t = Date.parse(timestamp)
    if (!Number.isFinite(t)) continue
    end = Math.max(end ?? t, t)
    if (type === 'response_item') {
      if (p.type.endsWith('_call')) {
        callEnd = t
        calls.set(p.call_id, t)
      } else if (p.type.endsWith('_call_output') && calls.has(p.call_id)) {
        envelopes.push([calls.get(p.call_id), t, 'tool'])
      } else if (p.role === 'user' && !firstBlock && !callEnd) {
        ready = t
      }
    }
    if (type !== 'event_msg') continue
    if (p.type === 'task_started') start = t
    if (p.type !== 'item_completed') continue
    const kind = p.item?.type
    if (kind === 'UserMessage' && !firstBlock && !callEnd) ready = t
    const a = p.started_at_ms, b = p.completed_at_ms
    if (!Number.isFinite(a) || !Number.isFinite(b) || a >= b) continue
    if (kind === 'AgentMessage' || kind === 'Reasoning') {
      explicit.push([a, b, kind === 'AgentMessage' ? 'reply' : 'thinking'])
      firstBlock = Math.min(firstBlock ?? a, a)
      lastBlock = Math.max(lastBlock ?? b, b)
    } else if (tools.has(kind)) explicit.push([a, b, 'tool'])
  }

  start ??= ready
  const outputCalls = callOutput(events, request)
  if (!Number.isFinite(start) || !(end > start)) {
    return { ms:null, toolMs:null, modelMs:null, speed:null, end, outputCalls, spans:[] }
  }
  const modelStart = Math.max(start, ready ?? start)
  const intervals = [...explicit, ...envelopes]
  // 没有首个内容块开始时间时，不把工具参数的生成时长误报为模型等待。
  if (firstBlock != null) intervals.push([modelStart, firstBlock, 'wait'])
  if (lastBlock && callEnd > lastBlock) intervals.push([lastBlock, callEnd, 'args'])
  if (firstBlock == null) intervals.push([modelStart, callEnd ?? recorded, 'model'])
  const spans = partition(start, end, intervals)
  let toolMs = 0, modelMs = 0
  for (const [kind, duration] of spans) {
    if (kind === 'tool') toolMs += duration
    else if (kind !== 'other') modelMs += duration
  }
  const speed = modelMs > 0 && request.output != null ? Math.round(request.output * 10000 / modelMs) / 10 : null
  return { ms:end-start, toolMs, modelMs, speed, end, outputCalls, spans }
}
