let view = 'auto', granularity = 'step', displayMode = 'full', zoom = 1
let series = [], pitch = 1, hover = -1, hoverPiece, hoverTimer, paintFrame
let painted
let focusedCategory = null, litCategory = null
let previewIndex = null, pointer = null
let followScroll = true
let paneWidth = 0, trackWidth = 0, savedLeft = 0
const canvas = $('chart')
const scroller = $('scroller')
const chartTop = 40, chartBottom = 152, chartHeight = 176
const faded = new Map()
const outputSpeedHint = '按模型侧耗时计算，含模型侧等待，扣除工具执行时间'
const injectionTypes = {rules:'规则',skill:'Skill 注入',catalog:'技能目录',memory:'记忆',summary:'压缩摘要',system:'工作环境'}

function overlayValue(r) {
  switch ($('overlay').value) {
    case 'output': return r.output
    case 'cache': return r.cached == null || !r.input ? null : 100*r.cached/r.input
    case 'speed': return r.output == null || !Number.isFinite(r.timing?.speed) ? null : r.timing.speed
    case 'off': return null
    default: return r.timing?.[$('overlay').value]
  }
}
function axisText(n) {
  if (n == null) return '—'
  switch ($('overlay').value) {
    case 'ms': case 'toolMs': return n ? seconds(n) : '0'
    case 'cache': return Math.round(n)+'%'
    case 'speed': return Math.round(n)+''
    default: return short(n)
  }
}
function axis(id, format) {
  const nodes = $(id).children
  if (!nodes.length) {
    for (let i = 0; i <= 4; i++) {
      const tick = document.createElement('span')
      tick.style.top = chartTop+(chartBottom-chartTop)*i/4+'px'
      $(id).append(tick)
    }
  }
  Array.from(nodes).forEach((node, i) => {
    const value = format(i/4)
    if (value !== node.textContent) node.textContent = value
  })
}

function highlightTimelineCategory(key) {
  if (litCategory === key) return
  litCategory = key
  requestPaint()
}
function focusTimelineCategory(key) {
  if (focusedCategory === key) return
  focusedCategory = key
  if (data?.requests.length) renderTimeline()
}
function requestPaint() {
  if (!paintFrame) paintFrame = requestAnimationFrame(paintChart)
}
function findSelected() {
  return series.findIndex(s => granularity === 'turn' ? s.r.turn === current().turn : s.r.index === selected)
}
const orderedDelta = () => view === 'dna' && displayMode === 'delta' && granularity === 'step'
const inputChange = (r, prev) => r.input == null || (prev && prev.input == null) ? null : r.input - (prev?.input ?? 0)

function addedDna(r, prev) {
  if (r.compressed) return {reason:'上下文已压缩'}
  if (prev && prev.track !== r.track) return {reason:'上下文轨道已切换'}
  if (r.input == null) return {reason:'实测输入未知'}
  const track = data.tracks[r.track]
  const start = prev ? prev.end : 0
  if (!track || !Number.isInteger(start) || !Number.isInteger(r.end) ||
      start < 0 || start > r.end || r.end > track.length) return {reason:'缺少可靠的片段边界'}
  const pieces = []
  for (let i = start; i < r.end; i++) {
    const [kind, n, name] = track[i]
    if (n > 0) pieces.push({key:groupKey(kind), n, name, index:i})
  }
  return {pieces, initial:!prev}
}

// 用同一组像素边界绘制和定位。短柱至少保留一半高度用于片段本身。
function layoutDna(pieces, height, baseline) {
  if (!pieces.length) return []
  const total = pieces.reduce((sum, piece) => sum + piece.n, 0)
  const gaps = pieces.length-1
  const gap = gaps ? Math.min(.5, height/(2*gaps)) : 0
  const scale = (height-gap*gaps)/total
  let bottom = baseline
  return pieces.map(piece => {
    const top = bottom-piece.n*scale
    const segment = {piece, top, bottom}
    bottom = top-gap
    return segment
  })
}

function eventSummary(event) {
  const r = data.requests[event.index]
  const injection = event.kind === '注入' && r.injections.find(x => x.piece === event.piece)
  return {...event, type:injectionTypes[injection?.kind] || event.kind, seq:r.seq}
}

function tipEvents(events, flag) {
  const first = flag?.kind === '压缩' ? [flag] : []
  const seen = new Set(first.map(event => event.type))
  for (const event of events) {
    if (first.length === 4) break
    if (seen.has(event.type)) continue
    seen.add(event.type)
    first.push(event)
  }
  for (const event of events) {
    if (first.length === 4) break
    if (!first.includes(event)) first.push(event)
  }
  return first
}

function eventValue(event) {
  if (event.n == null) return ''
  return event.kind === '注入' ? ' ≈ ' + fmt(event.n) + ' Token' : ' · ' + signedShort(event.n) + ' Token'
}

function eventButtons(events) {
  return `<div class="stepEventList">${events.map((event, i) => `<button class="stepEvent" data-timeline-event="${i}" style="--ink:${eventStyles[event.kind][1]}">
    <span>${esc(event.type)}</span><strong>${esc(event.name || event.type)}</strong><small>第 ${event.seq} 步${eventValue(event)}</small></button>`).join('')}</div>`
}

function bindTimelineEvents(box, events, beforeJump) {
  box.querySelectorAll('[data-timeline-event]').forEach((button, i) => {
    button.onclick = () => {
      beforeJump?.()
      revealEvent(events[i])
    }
  })
}

function dnaText(dna, positive) {
  if (dna.reason) return {label:'只显示净变化', value:dna.reason}
  if (dna.initial) return {label:'初始输入估值', value:'≈ ' + short(positive)}
  return {label:'新增片段估值', value:positive ? '≈ ' + short(positive) : '无新增'}
}

function timelineTotal(items, field) {
  const known = items.filter(x => x[field] != null)
  return known.length ? fmt(sum(known,field)) + (known.length < items.length ? '（已知小计）' : '') : '—'
}

function renderTimeline(scroll = false) {
  const steps = filterTurn ? roundMap.get(filterTurn) : data.requests
  const points = granularity === 'step' ? steps : [...roundMap.values()].map(a => a.at(-1))
  const eventsByPoint = new Map()
  for (const row of eventRows) {
    const event = eventSummary(row)
    const key = granularity === 'turn' ? data.requests[event.index].turn : event.index
    if (!eventsByPoint.has(key)) eventsByPoint.set(key, {events:[], flag:null})
    const point = eventsByPoint.get(key)
    point.events.push(event)
    const existing = point.flag
    if (!existing || event.kind === '压缩' || existing.kind === '注入' ||
        (event.kind === '计划' && existing.kind !== '压缩')) point.flag = event
  }
  series = points.map((r, i) => {
    const prev = points[i-1] || data.requests[r.index-1]
    const change = inputChange(r, prev)
    const unknown = displayMode === 'delta' ? change == null : r.input == null
    const parts = unknown ? {} : grouped(r.parts)
    if (displayMode === 'delta' && prev && !unknown) {
      for (const [key,n] of Object.entries(grouped(prev.parts))) parts[key] = (parts[key] || 0) - n
    }
    const dna = orderedDelta() ? addedDna(r, prev) : null
    const pieces = dna?.pieces?.filter(piece => !focusedCategory || focusedCategory === piece.key)
    let positive = 0, negative = 0
    if (pieces) positive = pieces.reduce((sum, piece) => sum + piece.n, 0)
    else for (const [key, n] of Object.entries(parts)) {
      if (focusedCategory && focusedCategory !== key) continue
      if (n > 0) positive += n
      else negative += n
    }
    const y = overlayValue(r)
    const events = eventsByPoint.get(granularity==='turn' ? r.turn : r.index)
    return {r, parts, y, positive, negative, unknown, dna, pieces, change, ...events}
  })
  const width = scroller.clientWidth
  if (!width || !series.length) return
  const length = view === 'fit' ? Math.ceil(width*zoom) : series.length*16
  const resized = paneWidth > 0 && paneWidth !== width && view === 'fit' && zoom > 1
  pitch = length / series.length
  $('chartTrack').style.width = Math.max(width,length)+'px'
  canvas.style.width = width+'px'
  const pan = $('pan')
  pan.max = Math.max(0, length-width)
  pan.disabled = length <= width
  pan.style.setProperty('--thumb-size',Math.min(width,Math.max(22,width*width/length))+'px')
  const ratio = Math.min(3, devicePixelRatio || 1)
  const pixels = Math.round(width*ratio)
  if (canvas.width !== pixels || canvas.height !== Math.round(chartHeight*ratio)) {
    canvas.width = pixels
    canvas.height = Math.round(chartHeight*ratio)
  }
  if (scroll) {
    const index = findSelected()
    if (index >= 0) scroller.scrollLeft = (index+.5)*pitch-width/2
    followScroll = following
  } else if (resized) {
    const atEnd = savedLeft + paneWidth >= trackWidth - 3
    scroller.scrollLeft = atEnd ? length - width : savedLeft * length / trackWidth
  }
  trackWidth = length
  paneWidth = width
  savedLeft = scroller.scrollLeft
  pan.value = scroller.scrollLeft
  requestPaint()
}

// 画布宽度只取可视区域。左右拖动时，两个纵轴随当前可见的柱重新定标。
function paintChart() {
  paintFrame = 0
  const width = scroller.clientWidth
  if (!width || !series.length || !data?.requests.length) return
  const offset = scroller.scrollLeft
  const start = Math.max(0,Math.floor(offset / pitch))
  const end = Math.min(series.length, Math.ceil((offset+width) / pitch))
  const span = chartBottom - chartTop
  let max = 0, min = 0, right = 1
  for (let i = start; i < end; i++) {
    max = Math.max(max,series[i].positive)
    min = Math.min(min,series[i].negative)
    right = Math.max(right,series[i].y || 0)
  }
  if (max === min) max = 1
  const ctx = canvas.getContext('2d')
  ctx.setTransform(canvas.width / width,0,0,canvas.height / chartHeight,0,0)
  ctx.clearRect(0,0,width,chartHeight)
  const theme = getComputedStyle(document.documentElement)
  const ink = theme.getPropertyValue('--muted')
  const dark = theme.getPropertyValue('--text')
  const bg = theme.getPropertyValue('--panel')
  const line = theme.getPropertyValue('--line')
  const px = i => (i+.5)*pitch-offset
  const py = n => chartBottom - span*(n-min)/(max-min)
  painted = {series, width, offset, pitch, segments:new Map(), flags:[]}
  const lineAt = y => {
    ctx.beginPath()
    ctx.moveTo(0,y+.5)
    ctx.lineTo(width,y+.5)
    ctx.stroke()
  }
  axis('axis', f => short(max - (max-min)*f))
  if ($('overlay').value === 'off') $('axisR').replaceChildren()
  else axis('axisR', f => axisText(right*(1-f)))
  ctx.lineWidth = 1
  ctx.strokeStyle = line
  ctx.setLineDash([3,2])
  for (let i=0; i<=4; i++) lineAt(chartTop+i*span/4)
  ctx.setLineDash([])
  ctx.textAlign = 'center'
  ctx.font = '11px ' + theme.fontFamily
  const hoverTurn = series[hover]?.r.turn
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const alphas = new Map()
  for (let i=start; i<end; i++) {
    const { turn } = series[i].r
    if (alphas.has(turn)) continue
    const target = hoverTurn && hoverTurn !== turn ? .31 : 1
    const previous = faded.get(turn) ?? 1
    let alpha = target
    if (motion && Math.abs(target-previous) > .025) {
      alpha = previous+(target-previous)*.45
      requestPaint()
    }
    alphas.set(turn,alpha)
    faded.set(turn,alpha)
  }
  const bw = view === 'fit' ? pitch+.3 : pitch-1
  let lastFlag = -20, left = start
  const interval = Math.max(5,Math.ceil(7/pitch)*5)
  for (let i=start; i<end; i++) {
    const { r, parts, flag, positive, negative, pieces, unknown } = series[i]
    const cx = px(i)
    const alpha = alphas.get(r.turn)
    const fill = (key, top, height) => {
      ctx.globalAlpha = alpha * (litCategory && litCategory !== key && !focusedCategory ? .29 : 1)
      ctx.fillStyle = colors[key][1]
      ctx.fillRect(cx-bw/2,top,bw,height)
    }
    const bar = (key, from, to) => {
      if (from !== to) fill(key,py(to),py(from)-py(to)+.16)
    }
    if (pieces) {
      const segments = layoutDna(pieces, py(0)-py(positive), py(0))
      painted.segments.set(i, segments)
      for (const {piece, top, bottom} of segments) fill(piece.key, top, bottom-top)
    } else if (!unknown && view === 'dna' && displayMode === 'full' && !focusedCategory && data.tracks[r.track]) {
      const track = data.tracks[r.track]
      let raw = 0, pos = 0
      for (let j=0; j<r.end; j++) raw += track[j][1]
      const scale = Math.min(1,r.input/(raw||1))
      for (let j=0; j<r.end; j++) {
        const [key,n] = track[j]
        const next = pos+n*scale
        bar(groupKey(key),pos,next)
        pos = next
      }
      if (pos < r.input) bar('other',pos,r.input)
    } else {
      let pos=0, neg=0
      for (const k of Object.keys(colors)) {
        const n = parts[k]
        if (!n || (focusedCategory && focusedCategory !== k)) continue
        if (n>0) { bar(k,pos,pos+n); pos+=n }
        else { bar(k,neg+n,neg); neg+=n }
      }
    }
    ctx.globalAlpha = alpha
    const pinned = !following && (granularity === 'turn' ? r.turn === current().turn : r.index === selected)
    if (pinned || i === hover) {
      const outline = Math.max(3,bw+1)
      const top = py(positive)-2
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(cx-outline/2,top,outline,py(negative)-top+2,2)
      ctx.strokeStyle = bg
      ctx.lineWidth = pinned ? 3 : 1.6
      ctx.stroke()
      ctx.strokeStyle = pinned ? dark : ink
      ctx.setLineDash(pinned ? [] : [2,2])
      ctx.lineWidth = pinned ? 1.8 : 1
      ctx.stroke()
      ctx.restore()
    }
    if (flag && (cx-lastFlag >= 16 || flag.kind === '压缩')) {
      painted.flags.push({index:i, x:cx})
      const [symbol,color] = eventStyles[flag.kind]
      lastFlag = cx
      ctx.strokeStyle = color
      ctx.setLineDash([2,3])
      ctx.beginPath()
      ctx.moveTo(cx,15)
      ctx.lineTo(cx,chartBottom)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = bg
      ctx.fillRect(cx-5.5,3,11,11)
      ctx.strokeRect(cx-5.5,3,11,11)
      ctx.fillStyle = color
      ctx.fillText(symbol,cx,12)
    }
    const number = granularity === 'turn' ? r.turn : r.index+1
    if (number%interval === 0) {
      const size = ctx.measureText(number).width+5
      ctx.strokeStyle = line
      ctx.fillStyle = bg
      ctx.fillRect(cx-size/2,21,size,12)
      ctx.strokeRect(cx-size/2,21,size,12)
      ctx.fillStyle = ink
      ctx.fillText(number,cx,31)
    }
    if (series[i+1]?.r.turn !== r.turn || i === end-1) {
      const x = Math.max(0,left*pitch-offset)
      const segment = Math.min(width,(i+1)*pitch-offset)-x
      ctx.fillStyle = ink
      ctx.globalAlpha = alpha*(r.turn%2 ? .11 : .21)
      ctx.fillRect(x,chartBottom+4,Math.max(1,segment-1),14)
      ctx.globalAlpha = alpha
      ctx.fillStyle = r.turn === hoverTurn ? dark : ink
      if (segment>=ctx.measureText(r.turn).width+2) ctx.fillText(r.turn,x+segment/2,chartBottom+15)
      left = i+1
    }
  }
  ctx.globalAlpha = 1
  ctx.strokeStyle = line
  lineAt(py(0))
  if ($('overlay').value !== 'off') {
    const curve = new Path2D()
    let drawing = false
    for (let i=Math.max(0,start-1); i<Math.min(series.length,end+1); i++) {
      const { y } = series[i]
      if (y==null) { drawing=false; continue }
      const cy = chartBottom-(y/right)*span
      if (!drawing) curve.moveTo(px(i),cy)
      else curve.lineTo(px(i),cy)
      drawing = true
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(0,chartTop-1,width,span+2)
    ctx.clip()
    const trace = () => {
      ctx.strokeStyle = bg
      ctx.lineWidth = 3
      ctx.stroke(curve)
      ctx.strokeStyle = ink
      ctx.lineWidth = 1.4
      ctx.stroke(curve)
    }
    if (hoverTurn && alphas.size>1) {
      ctx.globalAlpha = .35
      trace()
      const first = series.findIndex(s => s.r.turn === hoverTurn)
      const count = granularity === 'turn' ? 1 : roundMap.get(hoverTurn).length
      ctx.beginPath()
      ctx.rect(first*pitch-offset,chartTop-1,count*pitch,span+2)
      ctx.clip()
      ctx.globalAlpha = 1
    }
    trace()
    ctx.restore()
  }
}

function renderBrief(index = selected) {
  const r = data.requests[index], previous = data.requests[index-1]
  const items = roundMap.get(r.turn)
  const delta = inputChange(r, previous)
  const title=data.turns[r.turn-1].title
  const summaries = r.callSummaries || []
  const otherCalls = r.calls.filter(c => !summaries.some(label => label.startsWith(c.name + ' · ')))
  const calls = [...new Set([...summaries, ...otherCalls.map(c => c.name === c.action ? c.name : c.name+' · '+c.action)])]
  const summary = (name,value,k,req=r.index) => `<button class="summaryRow" data-ref="${k}" data-n="${req}" title="${esc(value)}"><span>${name}</span><b>${esc(value||'—')}</b></button>`
  const tag = (key,value,hint='') => `<span title="${esc(hint)}">${key} <b>${value}</b></span>`
  const speed = r.output == null ? null : r.timing?.speed
  const knownInputs = items.map(x => x.input).filter(n => n != null)
  const events = index === selected && previewIndex == null ? eventRows.filter(event => event.index === index).map(eventSummary) : []
  const dna = orderedDelta() ? addedDna(r, previous) : null
  const summarizeDna = dna ? dnaText(dna, dna.pieces?.reduce((total, piece) => total+piece.n, 0)) : ''
  $('brief').innerHTML=`<div class="split stepHead">
    <button id="prev" aria-label="上一步" ${r.index?'':'disabled'}>${icon('left')}</button>
    <b>第 ${r.turn} 轮 · 第 ${r.seq} 步（共 ${items.length} 步）</b>
    <button id="next" aria-label="下一步" ${r.index<data.requests.length-1?'':'disabled'}>${icon('right')}</button>
    <small>${stamp(r.time)}</small></div>
    <div class="metrics">${tag('实际',short(r.input),r.input==null?'实测输入未知':fmt(r.input)+' 输入 Token')}${tag('输出',short(r.output),fmt(r.output)+' · 其中推理 '+fmt(r.reasoning))}${tag('缓存',pct(r.cached,r.input),r.cached==null?'缓存未知':'缓存 '+fmt(r.cached)+' · 未缓存 '+fmt(r.uncached ?? (r.input==null?null:r.input-r.cached)))}
    ${tag('输出速度',Number.isFinite(speed)?speed+' tok/s':'—',outputSpeedHint)}${tag('耗时',seconds(r.timing?.ms))}${tag('净变化',signedShort(delta))}${summarizeDna ? tag(summarizeDna.label,summarizeDna.value) : ''}</div>
    ${summary('用户',title,'user')}
    ${summary('输入',r.additions.join('、') || '沿用前步',r.additions.some(x=>x.includes('返回'))?'results':'injected')}
    ${summary('回复',[r.reply,...calls].filter(Boolean).join(' · '),'assistant',r.index+1)}
    ${events.length ? `<details id="stepEvents" class="stepEvents"${following?'':' open'}><summary>步骤事件（${events.length}）</summary>${eventButtons(events)}</details>` : ''}
    ${r.input==null?'':ratioBar(grouped(r.parts),r.input)+partsList(r)}
    <button id="estimateDetail" class="totals" title="查看分词方式和差额来源">估算 ${short(r.raw)} · ${esc(r.encoding)}${r.fallback?'（近似）':''} · ${r.input==null?'实测输入未知':r.input>r.raw?'未归因 '+pct(r.input-r.raw,r.input):r.input<r.raw?'已缩放':'与实测一致'}</button>
    <div class="muted totals">本轮累计输入 ${timelineTotal(items,'input')} · 输出 ${timelineTotal(items,'output')} · 峰值 ${knownInputs.length?short(Math.max(...knownInputs)):'—'}</div>`
  bindTimelineEvents($('brief'), events)
  $('estimateDetail').onclick=()=>showDetail(r)
  $('prev').onclick=()=>selectRequest(selected-1)
  $('next').onclick=()=>selectRequest(selected+1)
  $('brief').querySelectorAll('[data-ref]').forEach(b=>b.onclick=()=>{
    const request = Number(b.dataset.n)
    const category = b.dataset.ref
    const target = data.requests[request]
    if (!target) return revealCategory(request,category)
    const track = data.tracks[target.track]
    const first = data.requests[request-1]
    const start = category === 'user' || first?.track !== target.track ? 0 : first.end
    for (let i=Math.min(target.end,track?.length || 0)-1; i>=start; i--) {
      const key = groupKey(track[i][0])
      if (key === category || (category === 'injected' && key !== 'assistant')) {
        return revealCategory(request,key,i)
      }
    }
    revealCategory(request,category)
  })
}

function changeView(id, fn) {
  $(id).onclick = e => {
    const value = e.target.dataset.v
    if (!value) return
    modeButtons(id,value)
    fn(value)
  }
}
changeView('view',v=>{
  view=v;zoom=1
  renderTimelineMode()
})
changeView('displayMode',v=>{
  displayMode=v
  renderTimelineMode()
})
changeView('granularity',v=>{
  granularity=v
  if (v==='turn') {
    filterTurn=0
    $('turnPicker').value=0
  }
  renderTimelineMode()
})
$('overlay').onchange=()=>renderTimeline()

function updateTimelineModeLabel() {
  const button = $('displayMode').querySelector('[data-v="delta"]')
  const ordered = view === 'dna' && granularity === 'step'
  button.textContent = ordered ? '新增片段' : '净变化'
  button.title = ordered ? '按进入顺序展示输入片段的估值' : '按类别显示输入 Token 的净变化'
}
function renderTimelineMode() {
  updateTimelineModeLabel()
  renderTimeline(true)
  renderBrief()
}

function pointAt(e) {
  const rect = canvas.getBoundingClientRect()
  const x = e.clientX-rect.left, y = e.clientY-rect.top
  const index = Math.floor((x+scroller.scrollLeft)/pitch)
  if (x < 0 || x >= scroller.clientWidth || y < 0 || y > chartHeight-3) return null
  const currentPaint = painted?.series === series && painted.offset === scroller.scrollLeft &&
    painted.width === scroller.clientWidth && painted.pitch === pitch
  if (currentPaint && y <= 17) {
    const flag = painted.flags.findLast(flag => Math.abs(flag.x-x) <= 5.5)
    if (flag) return {index:flag.index, marker:true}
  }
  if (!series[index]) return null
  const segment = currentPaint && Math.abs((index+.5)*pitch-scroller.scrollLeft-x) <= (pitch-1)/2
    ? painted.segments.get(index)?.find(segment => y >= segment.top && y < segment.bottom) : null
  return {index, piece:segment?.piece}
}
function showTip(index, piece) {
  const { r, flag, events = [], positive, negative, y, unknown, dna, change } = series[index]
  const tip = $('tooltip')
  const rect = canvas.getBoundingClientRect()
  const category = focusedCategory ? colors[focusedCategory][0] : ''
  const value = displayMode === 'delta' ? signedShort(unknown ? null : (category ? positive+negative : change)) : short(unknown ? null : positive)
  const brief = dna ? dnaText(dna, positive) : null
  const total = dna?.pieces ? '净变化 '+signedShort(change) : [displayMode === 'delta' ? '净变化' : '输入', category, value].filter(Boolean).join(' ')
  const overlay = $('overlay')
  const duration = Number.isFinite(r.timing?.ms) ? `<div>步骤耗时 ${seconds(r.timing.ms)}</div>` : ''
  const amount = ['off','ms'].includes(overlay.value) ? '' : `<div>${overlay.selectedOptions[0].textContent} ${axisText(y)}${overlay.value==='speed' && y!=null?' tok/s':''}</div>`
  const steps = roundMap.get(r.turn).length
  const heading = granularity === 'turn' ? `第 ${r.turn} 轮（共 ${steps} 步）` : `第 ${r.turn} 轮 · 第 ${r.seq} 步（共 ${steps} 步）`
  const shown = tipEvents(events, flag)
  tip.innerHTML = `<b>${heading}</b><div>${total}</div>
    ${brief ? `<div>${brief.label} ${category} ${brief.value}</div>` : ''}
    ${piece ? `<div class="tipEvent">${esc(piece.name || colors[piece.key][0])} ≈ ${fmt(piece.n)} Token</div>` : ''}
    ${duration}${amount}${overlay.value === 'speed' ? `<div>${outputSpeedHint}</div>` : ''}
    ${shown.map(event => `<div class="tipEvent" style="color:${eventStyles[event.kind][1]}">
      ${granularity==='turn'?'第 '+event.seq+' 步 · ':''}${esc(event.type)}${event.name && event.name!==event.type?' · '+esc(event.name):''}${eventValue(event)}</div>`).join('')}
    ${shown.length < events.length ? `<div>另有 ${events.length-shown.length} 项</div>` : ''}`
  tip.hidden = false
  const center = rect.left+(index+.5)*pitch-scroller.scrollLeft
  const left = Math.max(5,Math.min(innerWidth-tip.offsetWidth-5, center-tip.offsetWidth/2))
  const top = Math.max(4,Math.min(innerHeight-tip.offsetHeight-5, rect.top-tip.offsetHeight+13))
  tip.style.left = left+'px'
  tip.style.top = top+'px'
}
function previewStep(e) {
  const hit = pointAt(e)
  if (!hit) return clearHover()
  const {index, piece} = hit
  if (hover === index && hoverPiece === piece) return
  hoverPiece = piece
  showTip(index, piece)
  if (hover === index) return
  hover = index
  const r = series[index].r
  requestPaint()
  clearTimeout(hoverTimer)
  // 扫过一连串柱子时只查询停留的那一步，避免慢返回覆盖新预览。
  hoverTimer = setTimeout(() => {
    if (hover !== index) return
    previewIndex = r.index
    renderBrief(previewIndex)
    renderBrowser(previewIndex)
    window.previewActivity?.(previewIndex)
  }, 65)
}
function clearHover(restore = true) {
  clearTimeout(hoverTimer)
  if (hover === -1 && previewIndex == null) return
  hover = -1
  hoverPiece = undefined
  $('tooltip').hidden = true
  const wasPreviewing = previewIndex != null
  previewIndex = null
  if (restore && wasPreviewing && data?.requests.length) {
    renderBrief()
    renderBrowser()
    window.previewActivity?.(selected)
  }
  requestPaint()
}
function scrollChart(left) {
  scroller.scrollLeft = left
  savedLeft = scroller.scrollLeft
  followScroll = savedLeft + paneWidth >= trackWidth - 3
}
canvas.onwheel = e => {
  if (view !== 'fit' || e.shiftKey || !e.deltaY) return
  const z = Math.min(12,Math.max(1,zoom*(e.deltaY<0?1.35:1/1.35)))
  if (z === zoom) return
  e.preventDefault()
  clearHover()
  const x = e.clientX-scroller.getBoundingClientRect().left
  const fraction = (scroller.scrollLeft+x)/scroller.scrollWidth
  zoom = z
  renderTimeline()
  scrollChart(fraction*scroller.scrollWidth-x)
}
canvas.onpointerdown = e => {
  if (e.button !== 0 || e.pointerType === 'touch') return
  pointer = {x:e.clientX, left:scroller.scrollLeft, moved:false}
}
canvas.onpointermove = e => {
  if (e.pointerType === 'touch') return
  if (pointer && e.buttons === 1 && scroller.scrollWidth > scroller.clientWidth) {
    const dx = e.clientX-pointer.x
    if (Math.abs(dx)>4 || pointer.moved) {
      if (!pointer.moved) {
        pointer.moved = true
        canvas.setPointerCapture(e.pointerId)
        canvas.classList.add('dragging')
        clearHover()
      }
      scrollChart(pointer.left-dx)
      return
    }
  }
  previewStep(e)
}
canvas.onpointerup = () => canvas.classList.remove('dragging')
canvas.onpointercancel = () => {
  pointer = null
  canvas.classList.remove('dragging')
  clearHover()
}
canvas.onpointerleave = () => {
  if (!pointer?.moved) pointer = null
  clearHover()
}
$('pan').oninput = e => scrollChart(Number(e.target.value))
scroller.onscroll = () => {
  // 调宽面板时浏览器可能先截断滚动位置，等新图表尺寸生效后再记录。
  if (scroller.clientWidth !== paneWidth) return
  savedLeft = scroller.scrollLeft
  $('pan').value = scroller.scrollLeft
  followScroll = scroller.scrollLeft+scroller.clientWidth >= scroller.scrollWidth-3
  if (hover >= 0) clearHover()
  requestPaint()
}
window.addEventListener('scroll', () => { if (hover >= 0) clearHover() }, {passive:true})
canvas.onclick = e => {
  const dragged = pointer?.moved
  pointer = null
  if (dragged) return
  const hit = pointAt(e)
  if (!hit) return
  const {r,flag,events} = series[hit.index]
  const drill = granularity === 'turn'
  clearHover(false)
  if (drill) {
    granularity = 'step'
    modeButtons('granularity','step')
    updateTimelineModeLabel()
    filterTurn = r.turn
  }
  selectRequest(hit.marker ? flag.index : r.index,drill)
  if (hit.marker && drill) {
    modal(`第 ${r.turn} 轮 · 上下文事件`, eventButtons(events))
    bindTimelineEvents($('modalBody'), events, () => dialog.close())
  } else if (hit.marker) {
    $('stepEvents').querySelector('summary').focus({preventScroll:true})
  } else if (hit.piece) {
    revealCategory(r.index, hit.piece.key, hit.piece.index)
  }
}
canvas.onkeydown = e => {
  if (e.key === 'Escape') { clearHover(); followLive(); return }
  if (!['ArrowRight','ArrowLeft'].includes(e.key)) return
  e.preventDefault()
  const index = findSelected()+(e.key === 'ArrowRight'?1:-1)
  if (!series[index]) return
  clearHover(false)
  selectRequest(series[index].r.index, false)
  const x = index*pitch
  if (x < scroller.scrollLeft) scrollChart(x)
  else if (x+pitch > scroller.scrollLeft+scroller.clientWidth) scrollChart(x+pitch-scroller.clientWidth)
}
new ResizeObserver(() => {
  if (data?.requests.length) renderTimeline(view !== 'fit' && following && followScroll)
}).observe(scroller)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', requestPaint)

