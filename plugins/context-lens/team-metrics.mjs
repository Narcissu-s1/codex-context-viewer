// 同一份求和规则也注入面板。缺少分项时只累计已知部分，不从其他请求倒推。
export function sumUsage(rows) {
  const sum = { steps:0, partial:false }
  for (const key of ['input','cached','uncached','output','reasoning','total']) {
    let value = null
    for (const row of rows) {
      if (Number.isSafeInteger(row[key]) && row[key] >= 0) value = (value ?? 0) + row[key]
      else sum.partial = true
    }
    sum[key] = Number.isSafeInteger(value) ? value : null
    if (value !== sum[key]) sum.partial = true
  }
  for (const row of rows) {
    sum.steps += row.steps
    if (row.partial) sum.partial = true
  }
  return sum
}

const number = value => Number.isSafeInteger(value) && value >= 0 ? value : null
const fields = ['input','output','cached','reasoning','total']

export function normalizeUsage(u) {
  if (!u) return
  const input = number(u.input_tokens ?? u.inputTokens)
  const output = number(u.output_tokens ?? u.outputTokens)
  const inputDetails = u.input_tokens_details ?? u.inputTokensDetails
  const outputDetails = u.output_tokens_details ?? u.outputTokensDetails
  let cached = number(u.cached_input_tokens ?? u.cachedInputTokens ?? inputDetails?.cached_tokens ?? inputDetails?.cachedTokens)
  let reasoning = number(u.reasoning_output_tokens ?? u.reasoningOutputTokens ??
    outputDetails?.reasoning_tokens ?? outputDetails?.reasoningTokens)
  if (input != null && cached > input) cached = null
  if (output != null && reasoning > output) reasoning = null
  const reported = number(u.total_tokens ?? u.totalTokens)
  const total = input != null && output != null ? number(input + output)
    : reported != null && reported >= (input ?? output ?? 0) ? reported : null
  if ([input, output, cached, reasoning, total].every(n => n == null)) return
  const uncached = input != null && cached != null ? input - cached : null
  return { input, output, cached, reasoning, uncached, total, steps:1,
    partial:[input, output, cached, reasoning, total].some(n => n == null) || (reported != null && reported !== total) }
}

function delta(current, previous) {
  if (!previous) return current
  const diff = key => current[key] == null || previous[key] == null ? null : current[key] - previous[key]
  // 计数器重置后，第一份快照是新起点，不能用负差抵扣旧窗口。
  if (['input','output','total'].some(key => diff(key) < 0)) return current
  return normalizeUsage({ input_tokens:diff('input'), output_tokens:diff('output'), cached_input_tokens:diff('cached'),
    reasoning_output_tokens:diff('reasoning'), total_tokens:diff('total') })
}

export function usageLedger() {
  const seen = new Set(), directTurns = new Set(), records = []
  let model = '', effort = '', turn = '', counters
  function configure(p) {
    if (p.turn_id && p.turn_id !== turn) effort = ''
    if (typeof p.model === 'string' && p.model && p.model !== model) {
      model = p.model
      effort = ''
    }
    if (p.turn_id) turn = p.turn_id
    const level = p.effort ?? p.reasoning_effort ?? p.reasoning?.effort
    if (typeof level === 'string') effort = level
  }

  // 旧子线程可能沿用父线程累计值。继承段只提供差分基准，不生成请求。
  function inherit(info) {
    const snapshot = normalizeUsage(info?.total_token_usage ?? info?.totalTokenUsage)
    if (snapshot) counters = snapshot
  }

  function record(p, direct, timestamp) {
    const info = p.info || p
    const key = p.turn_id || turn
    const response = p.response_id || info.response_id
    const id = response || p.event_id
    const cumulative = !direct && normalizeUsage(info.total_token_usage ?? info.totalTokenUsage)
    let row = normalizeUsage(direct ? p.usage : info.last_token_usage ?? info.lastTokenUsage)
    if (!cumulative && !row) return
    // 先去重再推进差分基准，否则重播早期快照会使下一次差值虚高。
    const identity = (direct ? 'record:' : 'count:') + (id || JSON.stringify([key,timestamp,row,cumulative]))
    if (seen.has(identity)) return
    seen.add(identity)
    if (cumulative) {
      const previous = counters
      counters = cumulative
      if (previous && fields.every(key => cumulative[key] === previous[key])) return
      if (previous && cumulative.total != null && cumulative.total === previous.total) return
      row ||= delta(cumulative, previous)
    }
    if (!row) return
    configure(p)
    if (direct) directTurns.add(key)
    records.push({ ...row, direct, turn:key, response, timestamp, model:model || '未知', effort:effort || '未知' })
  }

  function finish(series) {
    const groups = new Map()
    let lastInput = null
    for (const row of records) {
      // 按原始事件顺序保留每轮逐请求数据。无响应 ID 的快照不能可靠地与同轮逐请求记录相加。
      if (!row.direct && (row.response ? seen.has('record:' + row.response) : directTurns.has(row.turn))) continue
      lastInput = row.input
      const key = JSON.stringify([row.model,row.effort])
      if (!groups.has(key)) groups.set(key, {index:groups.size, rows:[]})
      const group = groups.get(key)
      group.rows.push(row)
      // 只保存去重后的时间、输入和分组下标。NaN 占位避免把缺失用量当成零。
      series?.push(Date.parse(row.timestamp), row.input ?? NaN, group.index)
    }
    const distribution = Array.from(groups.values(), ({rows}) => ({
      model:rows[0].model, effort:rows[0].effort, ...sumUsage(rows)
    }))
    const usage = sumUsage(distribution)
    return { groups:distribution, usage, input:lastInput, total:usage.total, steps:usage.steps, model, effort }
  }
  return { configure, inherit, record, finish }
}

// 增量以本节点上一次可见输入为基准，之后再进行模型、强度或时段筛选。
export function pulsePoints(series, groups) {
  const points = []
  let previous = 0
  for (let i = 0; i < series.length; i += 3) {
    const time = Number.isFinite(series[i]) ? series[i] : null
    const input = Number.isFinite(series[i+1]) ? series[i+1] : null
    const {model, effort} = groups[series[i+2]]
    const delta = input == null ? null : Math.max(0, input - previous)
    if (input != null) previous = input
    points.push({time, input, delta, model, effort})
  }
  return points
}

export function mergeIntervals(intervals) {
  const merged = []
  for (const [a,b] of intervals.sort((x,y) => x[0]-y[0])) {
    const previous = merged.at(-1)
    if (previous && previous[1] >= a) previous[1] = Math.max(previous[1],b)
    else merged.push([a,b])
  }
  return merged
}

// 一个节点内先取并集，即使出现重复结束事件，同一毫秒也只属于这个节点一次。
export function taskClock() {
  const intervals = [], open = new Map(), ended = new Set()
  let incomplete = 0
  function record(p, time, previous) {
    const key = p.turn_id || (open.size === 1 && p.type !== 'task_started' ? open.keys().next().value : '')
    if (p.type === 'task_started') {
      if (open.has(key) || ended.has(key)) return
      // 若上一轮丢失结束事件，不能将下一轮之前的离线空档也算入运行时间。
      // 如果之后收到显式结束事件，仍按真实端点合并同节点的重叠区间。
      for (const pending of open.values()) pending.until ??= previous
      open.set(key, { start:time })
      return
    }
    const endKey = key || ('end:' + time)
    if (ended.has(endKey)) return
    ended.add(endKey)
    let start = open.get(key)?.start
    open.delete(key)
    if (start == null && number(p.duration_ms) != null) start = time - p.duration_ms
    if (start == null && number(p.started_at) != null) start = p.started_at * 1000
    if (start != null && time >= start) intervals.push([start,time])
    else incomplete++
  }
  function finish(last) {
    for (const {start,until} of open.values()) {
      const end = until ?? last
      if (end >= start) intervals.push([start,end])
      incomplete++
    }
    const merged = mergeIntervals(intervals)
    return { intervals:merged, incomplete, ms:merged.reduce((sum,[a,b]) => sum+b-a,0) }
  }
  return { record, finish }
}

export function efficiency(intervals) {
  const changes = new Map()
  for (const [start,end] of intervals) {
    if (end <= start) continue
    changes.set(start,(changes.get(start) || 0) + 1)
    changes.set(end,(changes.get(end) || 0) - 1)
  }
  const times = [...changes.keys()].sort((a,b) => a-b)
  let previous = times[0], active = 0, peak = 0, agentMs = 0, wallMs = 0, overlapMs = 0
  for (const time of times) {
    const elapsed = time - previous
    agentMs += elapsed * active
    if (active) wallMs += elapsed
    if (active >= 2) overlapMs += elapsed
    active += changes.get(time)
    peak = Math.max(peak,active)
    previous = time
  }
  const spanMs = times.length ? times.at(-1)-times[0] : 0
  return { wallMs, agentMs, overlapMs, spanMs, peak,
    parallelism:wallMs ? agentMs/wallMs : null, utilization:spanMs ? wallMs/spanMs : null }
}
