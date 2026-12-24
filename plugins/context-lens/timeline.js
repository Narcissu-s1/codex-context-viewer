let view = 'auto', granularity = 'step', displayMode = 'full', zoom = 1
let series = [], pitch = 1, hover = -1, hoverTimer, paintFrame
let focusedCategory = null, litCategory = null
let previewIndex = null, pointer = null
let followScroll = true
let paneWidth = 0, trackWidth = 0, savedLeft = 0
const canvas = $('chart')
const scroller = $('scroller')
const chartTop = 40, chartBottom = 152, chartHeight = 176
const faded = new Map()

function overlayValue(r) {
  switch ($('overlay').value) {
    case 'output': return r.output
    case 'cache': return r.cached == null || !r.input ? null : 100*r.cached/r.input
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
function renderTimeline(scroll = false) {
  const steps = filterTurn ? roundMap.get(filterTurn) : data.requests
  const points = granularity === 'step' ? steps : [...roundMap.values()].map(a => a.at(-1))
  const flags = new Map()
  for (const event of eventRows) {
    const key = granularity === 'turn' ? data.requests[event.index].turn : event.index
    const existing = flags.get(key)
    if (!existing || event.kind === '压缩' || existing.kind === '注入' ||
        (event.kind === '计划' && existing.kind !== '压缩')) flags.set(key, event)
  }
  series = points.map((r, i) => {
    const prev = points[i-1] || data.requests[r.index-1]
    const parts = grouped(r.parts)
    if (displayMode === 'delta' && prev) {
      for (const [key,n] of Object.entries(grouped(prev.parts))) parts[key] = (parts[key] || 0) - n
    }
    let positive = 0, negative = 0
    for (const [key, n] of Object.entries(parts)) {
      if (focusedCategory && focusedCategory !== key) continue
      if (n > 0) positive += n
      else negative += n
    }
    const y = overlayValue(r)
    return { r, parts, y, positive, negative, flag:flags.get(granularity==='turn' ? r.turn : r.index) }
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
    const { r, parts, flag, positive, negative } = series[i]
    const cx = px(i)
    const alpha = alphas.get(r.turn)
    const bar = (key, from, to) => {
      if (from === to || (focusedCategory && key !== focusedCategory)) return
      ctx.globalAlpha = alpha * (litCategory && litCategory !== key && !focusedCategory ? .29 : 1)
      ctx.fillStyle = colors[key][1]
      ctx.fillRect(cx-bw/2,py(to),bw,py(from)-py(to)+.16)
    }
    if (view === 'dna' && displayMode === 'full' && !focusedCategory) {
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
  const delta = previous ? r.input-previous.input : r.input
  const title=data.turns[r.turn-1].title
  const summaries = r.callSummaries || []
  const otherCalls = r.calls.filter(c => !summaries.some(label => label.startsWith(c.name + ' · ')))
  const calls = [...new Set([...summaries, ...otherCalls.map(c => c.name === c.action ? c.name : c.name+' · '+c.action)])]
  const summary = (name,value,k,req=r.index) => `<button class="summaryRow" data-ref="${k}" data-n="${req}" title="${esc(value)}"><span>${name}</span><b>${esc(value||'—')}</b></button>`
  const tag = (key,value,hint='') => `<span title="${esc(hint)}">${key} <b>${value}</b></span>`
  $('brief').innerHTML=`<div class="split stepHead">
    <button id="prev" aria-label="上一步" ${r.index?'':'disabled'}>${icon('left')}</button>
    <b>第 ${r.turn} 轮 · 第 ${r.seq} 步（共 ${items.length} 步）</b>
    <button id="next" aria-label="下一步" ${r.index<data.requests.length-1?'':'disabled'}>${icon('right')}</button>
    <small>${stamp(r.time)}</small></div>
    <div class="metrics">${tag('实际',short(r.input),fmt(r.input)+' 输入 Token')}${tag('输出',short(r.output),fmt(r.output)+' · 其中推理 '+fmt(r.reasoning))}${tag('缓存',pct(r.cached,r.input),r.cached==null?'缓存未知':'缓存 '+fmt(r.cached)+' · 未缓存 '+fmt(r.input-r.cached))}
    ${tag('吞吐',r.timing.speed==null?'—':r.timing.speed+' tok/s')}${tag('耗时',seconds(r.timing.ms))}${tag('变化',signedShort(delta))}</div>
    ${summary('用户',title,'user')}
    ${summary('输入',r.additions.join('、') || '沿用前步',r.additions.some(x=>x.includes('返回'))?'results':'injected')}
    ${summary('回复',[r.reply,...calls].filter(Boolean).join(' · '),'assistant',r.index+1)}
    ${ratioBar(grouped(r.parts),r.input)}${partsList(r)}
    <button id="estimateDetail" class="totals" title="查看分词方式和差额来源">估算 ${short(r.raw)} · ${esc(r.encoding)}${r.fallback?'（近似）':''} · ${r.input>r.raw?'未归因 '+pct(r.input-r.raw,r.input):r.input<r.raw?'已缩放':'与实测一致'}</button>
    <div class="muted totals">本轮累计输入 ${fmt(sum(items,'input'))} · 输出 ${fmt(sum(items,'output'))} · 峰值 ${short(Math.max(...items.map(x=>x.input)))}</div>`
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
    for (let i=target.end-1; i>=start; i--) {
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
  if (v==='dna') { displayMode='full';modeButtons('displayMode','full') }
  renderTimeline(true)
})
changeView('displayMode',v=>{
  displayMode=v
  if (v==='delta' && view==='dna') { view='auto';modeButtons('view','auto') }
  renderTimeline(true)
})
changeView('granularity',v=>{
  granularity=v
  if (v==='turn') {
    filterTurn=0
    $('turnPicker').value=0
  }
  renderTimeline(true)
})
$('overlay').onchange=()=>renderTimeline()

function pointAt(e) {
  const rect = canvas.getBoundingClientRect()
  const index = Math.floor((e.clientX-rect.left+scroller.scrollLeft)/pitch)
  return series[index] && e.clientY>=rect.top && e.clientY<=rect.bottom-3 ? index : -1
}
function showTip(index) {
  const { r, flag, positive, negative, y } = series[index]
  const tip = $('tooltip')
  const rect = canvas.getBoundingClientRect()
  const value = displayMode === 'delta' ? signedShort(positive+negative) : short(positive)
  const category = focusedCategory ? colors[focusedCategory][0] : '合计'
  const overlay = $('overlay')
  const duration = Number.isFinite(r.timing?.ms) ? `<div>步骤耗时 ${seconds(r.timing.ms)}</div>` : ''
  const amount = ['off','ms'].includes(overlay.value) ? '' : `<div>${overlay.selectedOptions[0].textContent} ${axisText(y)}${overlay.value==='speed'?' tok/s':''}</div>`
  tip.innerHTML = `<b>第 ${r.turn} 轮 · 第 ${r.seq} 步（共 ${roundMap.get(r.turn).length} 步）</b>
    <div>${category} ${focusedCategory?'≈':''}${value}</div>${duration}${amount}
    ${flag ? `<div class="tipEvent" style="color:${eventStyles[flag.kind][1]}">${esc(flag.name)}</div>` : ''}`
  tip.hidden = false
  const center = rect.left+(index+.5)*pitch-scroller.scrollLeft
  const left = Math.max(5,Math.min(innerWidth-tip.offsetWidth-5, center-tip.offsetWidth/2))
  const top = Math.max(4,Math.min(innerHeight-tip.offsetHeight-5, rect.top-tip.offsetHeight+13))
  tip.style.left = left+'px'
  tip.style.top = top+'px'
}
function previewStep(e) {
  const index = pointAt(e)
  if (index < 0) return clearHover()
  if (hover === index) return
  hover = index
  const r = series[index].r
  showTip(index)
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
  $('tooltip').hidden = true
  if (restore && previewIndex != null && data?.requests.length) {
    renderBrief()
    renderBrowser()
    window.previewActivity?.(selected)
  }
  previewIndex = null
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
  const index = pointAt(e)
  if (dragged || index < 0) return
  const {r,flag} = series[index]
  const drill = granularity === 'turn'
  clearHover(false)
  if (drill) {
    granularity = 'step'
    modeButtons('granularity','step')
    filterTurn = r.turn
  }
  if (flag && e.offsetY <= 17) return revealEvent(flag)
  selectRequest(r.index,drill)
  if (!drill && e.pointerType !== 'touch') previewStep(e)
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

