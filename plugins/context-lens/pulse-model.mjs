// 此函数也随面板注入浏览器。时间轴由全队共用，筛选不改变增量基准和时段边界。
export function buildPulse(network, current, filters, count, useActive) {
  let start = Infinity, end = -Infinity, duration = 0
  const spans = []
  for (const [a,b] of network.intervals) {
    if (b <= a) continue
    spans.push({a,b,offset:duration})
    duration += b - a
    start = Math.min(start,a)
    end = Math.max(end,b)
  }
  function activeTime(time) {
    let lo = 0, hi = spans.length
    while (lo < hi) {
      const k = (lo+hi) >>> 1
      if (spans[k].b < time) lo = k+1
      else hi = k
    }
    const span = spans[lo]
    return span && time >= span.a ? span.offset + time - span.a : null
  }
  let covered = duration > 0
  function include(time) {
    if (!Number.isFinite(time)) return
    start = Math.min(start,time)
    end = Math.max(end,time)
    if (covered && activeTime(time) == null) covered = false
  }
  for (const node of network.nodes) {
    for (const point of node.points) include(point.time)
    for (const event of node.events) include(event.time)
  }
  const active = useActive && covered
  if (!active) duration = end >= start ? end-start : 0
  count = Math.min(count, Math.max(1, duration))
  const indexOf = time => {
    const offset = active ? activeTime(time) : time-start
    if (offset == null || time < start || time > end) return null
    return duration ? Math.min(count-1,Math.max(0,Math.floor(offset*count/duration))) : 0
  }
  const buckets = Array.from({length:count},(_,i)=>({
    from:i*duration/count,to:(i+1)*duration/count,lanes:[0,0],agents:[],events:[],spawn:0,compacted:0,peak:0
  }))
  const totals = [0,0], changes = new Map()
  let missing = 0, untimed = 0, timed = 0
  for (const node of network.nodes) {
    for (const [a,b] of node.intervals) {
      if (b <= a) continue
      changes.set(a,(changes.get(a) || 0)+1)
      changes.set(b,(changes.get(b) || 0)-1)
    }
    const selected = !filters.agent || filters.agent === node.id || filters.agent === (node.parent ? 'children' : 'main')
    for (const event of node.events) {
      const toSelected = event.child && (event.child === filters.agent || filters.agent === 'children')
      if (!Number.isFinite(event.time) || (!selected && !toSelected)) continue
      const bucket = buckets[indexOf(event.time)]
      bucket.events.push({...event, id:node.id})
      if (event.kind === 'spawn') bucket.spawn++
      if (event.kind === 'compact') bucket.compacted++
    }
    if (!selected) continue
    const lane = node.id === current ? 0 : 1
    const grouped = new Map()
    for (const [step,point] of node.points.entries()) {
      if (filters.model && filters.model !== point.model || filters.effort && filters.effort !== point.effort) continue
      if (!Number.isFinite(point.delta)) { missing++; continue }
      if (!Number.isFinite(point.time)) { untimed++; continue }
      const bucket = buckets[indexOf(point.time)]
      let row = grouped.get(bucket)
      if (!row) {
        row = {id:node.id,steps:0,delta:0,first:point.time,last:point.time,inherited:node.inherited && step === 0}
        grouped.set(bucket,row)
        bucket.agents.push(row)
      }
      row.first = Math.min(point.time,row.first)
      row.last = Math.max(point.time,row.last)
      row.steps++
      row.delta += point.delta
      bucket.lanes[lane] += point.delta
      totals[lane] += point.delta
      timed++
    }
  }
  // 按半开区间扫描真实并行峰值。同一格内先后完成的两位代理不会被当作并行。
  let previous, running = 0
  for (const time of [...changes.keys()].sort((a,b)=>a-b)) {
    if (running > 0 && time > previous) {
      const endOffset = active ? activeTime(time) : time-start
      const last = Math.ceil(endOffset*count/duration)-1
      for (let i=indexOf(previous); i<=last; i++) buckets[i].peak = Math.max(buckets[i].peak,running)
    }
    running += changes.get(time)
    previous = time
  }
  if (!Number.isFinite(start)) start = end = null
  return {buckets,totals,start,end,duration,active,covered,missing,untimed,timed,indexOf}
}
