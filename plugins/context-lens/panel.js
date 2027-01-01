'use strict'
const $ = id => document.getElementById(id)
const icons = {
  chat:'M4 4h16v12H9l-5 4z',down:'m6 9 6 6 6-6',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
  refresh:'M21 4v6h-6M3 20v-6h6M4 9a8.5 8.5 0 0 1 15-3l2 4M3 14l2 4a8.5 8.5 0 0 0 15-3',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14m0 3h.01',
  chart:'M4 20V10m6 10V4m6 16v-7m5 7H2',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  gauge:'M4 19a10 10 0 1 1 16 0M12 14l5-6M13 14a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  list:'M8 6h13M3 6h.2M8 12h13M3 12h.2M8 18h13M3 18h.2',
  book:'M5 3h14v18H5zM8 8h8M8 12h5',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6M4 14v6h6',
  close:'M5 5l14 14m0-14L5 19'
}
function icon(name) {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon))
const colors = {
  system:['系统提示词','#625cff'],definitions:['工具定义','#ff9900'],user:['用户消息','#00bd59'],
  injected:['注入内容','#ac47ff'],catalog:['技能目录','#ba7d26'],skill:['技能注入','#ff6900'],assistant:['助手消息','#2f80ff'],
  image:['图片','#168aa9'],results:['工具结果','#00b9a6'],other:['未归因','#91a1bd']
}
const aliases = { memory:'injected',rules:'injected',summary:'injected',agent:'injected',calls:'assistant' }
const groupKey = k => aliases[k] || k
const groups = {...colors}
for (const [k,v] of Object.entries(aliases)) groups[k] = colors[v]
const grouped = parts => {
  const result = {}
  for (const [key,n] of Object.entries(parts)) result[groupKey(key)] = (result[groupKey(key)] || 0) + n
  return result
}
const short = n => n == null ? '—' : Math.abs(n) < 1000 ? String(Math.round(n)) :
  Math.abs(n) < 1e6 ? (n/1000).toFixed(1)+'k' : (n/1e6).toFixed(2)+'M'
const signedShort = n => (n>0?'+':'') + short(n)
const seconds = ms => ms == null ? '—' : ms < 1000 ? Math.round(ms)+'ms' : (ms/1000).toFixed(1)+'s'
const stamp = time => new Date(time).toLocaleTimeString('zh-CN',{hour12:false})
const kinds = {skill:'Skill',plugin:'插件',app:'应用',mcp:'MCP',agent:'子代理',tool:'工具'}
const statuses = {ok:'已确认',seen:'有线索',pending:'未见结果',failed:'失败'}
const bodyStatuses = {full:'完整正文',partial:'部分正文',ambiguous:'正文归属不明',missing:'未见正文传回'}
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const fmt = n => n == null ? '—' : n.toLocaleString('en-US')
const pct = (n, total) => n == null || !total ? '—' : (n / total * 100).toFixed(1) + '%'
const signed = n => (n > 0 ? '+' : '') + fmt(n)
const when = (time, date = false) => new Date(time).toLocaleString('zh-CN', { ...(date && {month:'2-digit',day:'2-digit'}), hour:'2-digit',minute:'2-digit',hour12:false })
const sum = (requests, field) => requests.reduce((n,r) => n + r[field],0)
const dot = key => `<i class="dot" style="background:${groups[key][1]}"></i>`
const label = key => `<span class="name">${dot(key)}${groups[key][0]}</span>`
const option = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`
const empty = text => `<div class="empty">${esc(text)}</div>`
const main = document.querySelector('main')
const dialog = $('dialog')
let data, selected = 0, following = true, live = true
let scope = 'turn', activeId, generation = 0, polling = false
let rows = [], allCalls = [], roundMap
const current = () => data.requests[selected]
const round = () => roundMap.get(current().turn)
const modeButtons = (parent, value) => $(parent).querySelectorAll('button').forEach(b => b.classList.toggle('on', Object.values(b.dataset)[0] === value))


let filterTurn = 0, browserIndex = 0, eventKind = '全部', eventRows = []
function ratioBar(parts, total, extra = '') {
  return `<div class="ratio ${extra}">${Object.keys(colors).filter(k=>parts[k]).map(k=>
    `<i data-part="${k}" aria-label="${colors[k][0]} · ${fmt(parts[k])}" style="width:${parts[k]/Math.max(1,total)*100}%;background:${colors[k][1]}"></i>`).join('')}</div>`
}
function partsList(r) {
  const parts = grouped(r.parts)
  return `<div class="parts">${Object.keys(colors).filter(k=>parts[k]).map(k=>
    `<button class="part" data-category="${k}" data-req="${r.index}" aria-label="查看${colors[k][0]} · 约 ${fmt(parts[k])} Token">
    ${label(k)}<span>≈${short(parts[k])}</span><small>${r.input > 0 ? Math.round(parts[k]*100/r.input)+'%' : '—'}</small></button>`).join('')}</div>`
}
function renderCapacity() {
  const r = data.requests.at(-1)
  $('model').textContent = [data.provider, r.model].filter(Boolean).join(' · ') + (r.effort ? ' ('+r.effort+')' : '')
  $('usage').innerHTML = `<div class="split capacityLine"><div title="${fmt(r.input)} / ${fmt(r.limit)}"><strong>${short(r.input)}</strong> / ${short(r.limit)} tokens</div>
    <div><strong>${pct(r.input,r.limit)}</strong> 窗口已用</div></div>
    ${ratioBar(grouped(r.parts),r.limit || r.input,'windowBar')}
    ${partsList(r)}
    <div class="split muted latest">最近请求 · 第 ${r.turn} 轮 #${r.seq}<span>剩余 ${r.limit && r.input != null ? fmt(Math.max(0,r.limit-r.input)) : '—'} tokens</span></div>`
}
function selectRequest(index, scroll = true) {
  if (!data?.requests[index]) return
  clearHover(false)
  selected = browserIndex = index
  following = false
  scope = 'request'
  if (filterTurn && current().turn !== filterTurn) filterTurn = 0
  draw(scroll)
}
function jump(index) {
  selectRequest(index)
  scrollToCard('timeline')
}

function scrollToCard(id) {
  const target = $(id)
  const rect = target.getBoundingClientRect()
  if (rect.top >= 40 && rect.top < innerHeight*.38 && rect.bottom > innerHeight*.55) return
  target.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    block: 'start'
  })
}
function revealCategory(index, key, piece, itemId) {
  if (key === 'other') return showDetail(data.requests[index])
  browserIndex = index
  following = false
  $('follow').classList.remove('on')
  $('stepPicker').value = index
  openCategory(key, piece, itemId)
  scrollToCard('browser')
}
function revealEvent(event) {
  if (!event) return
  selectRequest(event.index)
  if (event.cat) return revealCategory(event.index, event.cat, event.piece)
  if (event.result) {
    const {request,kind,piece} = event.result
    return revealCategory(request, groupKey(kind), piece)
  }
  if (event.kind === '压缩' && data.requests[event.index+1]?.compressed) {
    return revealCategory(event.index+1, 'injected')
  }
  scrollToCard('timeline')
}
async function openActivityResult(row) {
  if (row.threadId && row.threadId !== data?.id) {
    await openSession(row.threadId)
    if (data?.id !== row.threadId) return
  }
  const request = data?.requests[row.index]
  if (!request) return
  const source = row.fileIndex == null ? row : request.files[row.fileIndex]
  if (!source || (row.path && row.path !== source.path) || (row.fileVersion && row.fileVersion !== data.version)) {
    return notice('文件记录已变化，请刷新。')
  }
  selectRequest(row.index)
  const target = source.result || request.commands[source.command]?.result
  if (target) {
    revealCategory(target.request, groupKey(target.kind), target.piece)
  } else {
    scrollToCard('timeline')
  }
}

async function previewFile(row, agent) {
  const id = row.threadId || data.id
  modal('历史文件活动', `<div class="filePath">${esc(row.absolutePath || row.path)}</div>
    ${agent ? `<div class="muted fileOwner">${esc(agent)}</div>` : ''}
    <div class="split"><span class="muted">第 ${row.turn} 轮 · 第 ${row.seq} 步</span>
    <button id="fileJump">定位到来源请求 ${icon('right')}</button></div>
    <div id="fileContent">${empty('正在读取日志…')}</div>`)
  const box = $('fileContent')
  $('fileJump').onclick = () => { dialog.close(); openActivityResult(row) }
  try {
    const result = await queryLens({ op:'filePreview', id, request:row.index, piece:row.fileIndex, version:row.fileVersion ?? (id === data.id ? data.version : undefined) })
    if (!dialog.open || !box.isConnected) return
    if (result.path !== row.path) throw new Error('文件记录已变化，请刷新。')
    const preview = result.preview
    if (!preview?.text) {
      box.textContent = '日志仅记录了这次操作，没有可预览的文本。可定位到来源请求查看上下文。'
      return
    }
    box.innerHTML = `<div class="muted">${esc(preview.label)} · 日志快照${preview.truncated ? ' · 已截断' : ''}</div><pre></pre>`
    const pre = box.querySelector('pre')
    if (row.kind === 'write' && /^([+-]|@@)/m.test(preview.text)) {
      for (const line of preview.text.split('\n')) {
        const span = document.createElement('span')
        span.className = line.startsWith('+') ? 'addedLine' : line.startsWith('-') ? 'removedLine' : ''
        span.textContent = line + '\n'
        pre.appendChild(span)
      }
    } else pre.textContent = preview.text
  } catch (error) { box.textContent = error.message }
}

function followLive() {
  clearHover(false)
  filterTurn = 0
  selected = data.requests.length-1
  browserIndex = selected+1
  following = true
  scope = 'turn'
  draw(true)
}
function buildEvents() {
  eventRows = []
  for (const r of data.requests) {
    const prev = data.requests[r.index-1], next = data.requests[r.index+1]
    const add = (kind,name,n,cat,piece,result) => eventRows.push({kind,name,n,cat,piece,result,index:r.index,id:eventRows.length})
    if (!r.compressed) {
      for (const x of r.injections) add('注入',x.name,x.n,groupKey(x.kind),x.piece)
    }
    if (r.compact) add('压缩','上下文压缩',next?.input != null && r.input != null ? next.input-r.input : null)
    for (const name of r.milestones || []) add('计划',name)
    if (prev && r.model !== prev.model) add('模型',prev.model + ' → ' + r.model)
    if (prev?.input != null && r.input != null && !r.compressed && prev.input > r.input) add('回落','输入减少 · 原因未记录',r.input-prev.input)
    for (const c of r.calls) {
      if (c.kind === 'agent') add('协作', c.action+' · '+c.name)
      if (/request_user_input/.test(c.action)) add('提问','向用户提问')
      if (c.kind === 'skill' && c.status === 'ok' && c.action.includes('读取')) {
        const title = ['Skill',skillName(c),bodyStatuses[c.bodyStatus]].filter(Boolean).join(' · ')
        add('读取',title,null,null,null,c.result)
      }
    }
  }
}
const eventStyles = {
  '注入':['+','#a443ff'],'压缩':['↘','#ff535b'],'回落':['↓','#9163fc'],'模型':['⇄','#5470ff'],
  '协作':['◇','#008ac4'],'读取':['↳','#ff7900'],'提问':['?','#db8800'],'计划':['≡','#008c75']
}
function renderEvents() {
  const options = ['全部', '注入','压缩','回落','模型','协作','读取','提问','计划'].filter(k => ['全部','注入','压缩','模型'].includes(k) || eventRows.some(x=>x.kind===k))
  if (!options.includes(eventKind)) eventKind = '全部'
  $('eventFilter').innerHTML = options.map(k=>`<button style="--ink:${eventStyles[k]?.[1]||'var(--blue)'}" data-event="${k}">${k} ${k==='全部'?eventRows.length:eventRows.filter(x=>x.kind===k).length}</button>`).join('')
  renderEventList()
}
function renderEventList() {
  for (const button of $('eventFilter').children) {
    const active = button.dataset.event === eventKind
    button.classList.toggle('on', active)
    button.setAttribute('aria-pressed', active)
  }
  $('eventList').innerHTML = eventRows.filter(x=>eventKind==='全部'||x.kind===eventKind).reverse().map(x=>{
    const r = data.requests[x.index]
    const [symbol,ink] = eventStyles[x.kind]
    return `<button class="eventRow" style="--ink:${ink}" data-event-id="${x.id}" title="${esc(x.name)}">
      <b>${symbol}</b><span>${x.kind}</span><strong>${esc(x.name)}</strong><small>T${r.turn} S${r.seq}</small>
      ${x.n==null?'':`<em class="${x.n<0?'minus':''}">${signedShort(x.n)}</em>`}<small>${stamp(r.time)}</small></button>`
  }).join('') || empty('没有匹配的上下文事件')
}
function skillName(c) {
  return c.catalogName || (c.provider && !c.name.includes(':') ? c.provider + ':' + c.name : c.name)
}
function renderCalls() {
  modeButtons('callScope', scope)
  const r = current()
  rows = allCalls.filter(c => scope === 'all' || (scope === 'request' ? c.index === selected : c.turn === r.turn))
  const known = [...new Set(rows.filter(c => c.kind === 'skill' && c.status === 'ok').map(skillName))]
  $('skillSummary').innerHTML = `<div class="skillrow"><span>${known.length ? '已读取或注入 · <b>'+known.map(esc).join('、')+'</b>' : '未发现已读取或注入的 Skill'}</span><button id="skills">核对 Skill ${icon('right')}</button></div>`
  $('skills').onclick = checkSkills
  const tools = rows.filter(c => c.counted)
  const programs = rows.filter(c => c.program).length
  const summary = `<div class="callMetrics"><strong>工具调用 ${tools.length}</strong>${
    Object.entries(statuses).map(([status,label]) => {
      const count = tools.filter(c => c.status === status).length
      return count ? `<span class="${status}">${label} ${count}</span>` : ''
    }).join('')}<span title="有派发记录时仅统计实际派发，程序单独列出">程序 ${programs} 次</span></div>`
  const totals = new Map()
  for (const c of rows) {
    const sources = c.sources || { [c.kind]:c.kind === 'skill' ? skillName(c) : c.name }
    for (const [kind, name] of Object.entries(sources)) {
      const key = kind + '/' + name
      if (!totals.has(key)) totals.set(key, {kind, name, n:0, ok:0})
      const total = totals.get(key)
      total.n++
      if (c.status === 'ok') total.ok++
    }
  }
  const byName = [...totals.values()].sort((a,b) => b.n-a.n)
  $('callCounts').innerHTML = summary + (byName.length ? '<small>各类证据 · 已确认 / 全部记录</small><div class="callNames">' +
    byName.map(c => `<button data-kind="${c.kind}" data-name="${esc(c.name)}" title="筛选${kinds[c.kind]} · ${esc(c.name)}">${esc(c.name)} <b>${c.ok}/${c.n}</b></button>`).join('') + '</div>' : '')
  filterCalls()
}
function filterCalls() {
  const q = $('callSearch').value.trim().toLowerCase()
  const kind = $('kind').value
  $('callCounts').querySelectorAll('button').forEach(b => b.classList.toggle('on',b.dataset.kind === kind && b.dataset.name.toLowerCase() === q))
  const results = rows.filter(c => (!kind || kind === c.kind || c.sources?.[kind]) &&
    [c.kind === 'skill' ? skillName(c) : c.name,c.action,c.evidence,c.path,...Object.values(c.sources || {})]
      .some(x=>x?.toLowerCase().includes(q)))
  $('callList').innerHTML = results.slice().reverse().map(c => {
    const name = c.kind === 'skill' ? skillName(c) : c.name
    const title = name === c.action ? esc(name) : esc(name)+' · '+esc(c.action)
    const jumpTo = (target, label) => target ?
      `<button data-category="${groupKey(target.kind)}" data-req="${target.request}" data-fragment="${target.piece}"
        data-dispatch="${esc(c.itemId)}" title="定位到片段 #${target.piece+1}">${label} ${icon('right')}</button>` : ''
    const links = c.hint ? jumpTo(c.parameter,'脚本') :
      jumpTo(c.parameter,'参数') + jumpTo(c.result,c.result?.kind === 'skill' ? '正文' : '返回')
    const detail = [c.evidence,bodyStatuses[c.bodyStatus],!c.counted && c.kind !== 'skill' && '不另计次数'].filter(Boolean)
    return `<div class="call"><span class="tag ${c.kind}">${c.program ? '程序' : kinds[c.kind]}</span><div>
      <b>${title}</b><span class="status ${c.status}">${statuses[c.status]}</span>
      <small>${detail.map(esc).join(' · ')}</small>${links ? '<div class="callTargets">'+links+'</div>' : ''}</div>
      <button data-jump="${c.index}" title="定位到第 ${c.turn} 轮第 ${c.seq} 次请求">${c.turn} 轮 #${c.seq}</button></div>`
  }).join('') || empty(rows.length ? '没有符合筛选条件的记录' : '此范围内没有调用记录')
}
function draw(scroll = false) {
  if (!data?.requests.length) return
  const top = $('callList').scrollTop
  $('turnPicker').value = filterTurn
  $('stepPicker').value = browserIndex
  $('follow').classList.toggle('on',following)
  renderTimeline(scroll)
  renderBrief()
  renderBrowser()
  renderCalls()
  renderActivity(data, jump, selected)
  $('callList').scrollTop = scroll ? 0 : top
}
function renderSession(change) {
  const turns = data.turns.filter(t => t.count)
  $('turnPicker').innerHTML = option(0, '全部 '+turns.length+' 轮') + turns.map(t => option(t.n, `第 ${t.n} 轮 · ${t.title||'无文字输入'} · ${t.count} 步`)).join('')
  $('stepPicker').innerHTML = option(data.requests.length, '当前') + data.requests.map(r => option(r.index, `T${r.turn} · S${r.seq}`)).join('')
  $('skillCount').textContent = ' · '+new Set(allCalls.filter(c=>c.kind==='skill' && c.status==='ok').map(skillName)).size+' Skill'
  const reqs = data.requests
  const usage = window.teamMath.sumUsage(reqs)
  $('footer').textContent = `${turns.length} 轮 · ${reqs.length} 次请求 · ${usage.partial ? '已知用量' : '累计用量'} 输入 ${fmt(usage.input)} · 输出 ${fmt(usage.output)} · ${when(reqs.at(-1).time,true)} 更新。分类与耗时按本地记录估算。` + (data.skipped ? ` 跳过 ${data.skipped} 条不完整记录。` : '')
  buildEvents()
  const eventTop = $('eventList').scrollTop
  renderEvents()
  if (!change) $('eventList').scrollTop = eventTop
  renderStats(data,jump)
  renderCapacity()
  renderNetwork(data, openSession)
  browserIndex = following ? data.requests.length : Math.min(browserIndex, data.requests.length)
  draw(change || (following && followScroll))
}
function openSession(id, push = true) {
  if (window.parent === window && push && id !== activeId) {
    const url = new URL(location.href)
    url.searchParams.set('thread',id)
    history.pushState(null,'',url)
  }
  window.scrollTo(0,0)
  return update(id)
}
if (window.parent === window) {
  window.addEventListener('popstate', () => {
    const id = new URL(location.href).searchParams.get('thread')
    if (id) openSession(id,false)
  })
}
function modal(title, html) {
  $('modalTitle').textContent = title
  $('modalBody').innerHTML = html
  $('modalBody').scrollTop = 0
  if (!dialog.open) dialog.showModal()
}
function searchField(hint) {
  return `<label>${icon('search')}<input id="lookup" placeholder="${hint}" aria-label="${hint}" autocomplete="off"></label>`
}
async function checkSkills() {
  const range = scope === 'turn' ? round() : scope === 'request' ? [current()] : data.requests
  const query = {op:'skills',id:data.id,version:data.version,request:range.at(-1).index,compare:range[0].index}
  const evidence = rows.filter(c => c.kind === 'skill')
  modal('核对 Skill · ' + ({request:'所选请求',turn:'所选轮次',all:'全会话'})[scope],
    `<p>目录显示所选范围内可用的技能。展开查看读取或注入记录，点击轮次可回到对应请求。日志无法证明模型是否遵循了技能指令。</p>
    <div id="skillAudit">${empty('正在核对技能目录…')}</div>`)
  const box = $('skillAudit')
  try {
    const {skills} = await queryLens(query)
    if (!box.isConnected || !dialog.open) return
    showSkills(box, skills, evidence, true)
    box.querySelector('input').focus({preventScroll:true})
  } catch (error) {
    box.textContent = error.message
  }
}
async function showDetail(r = current()) {
  modal(`输入来源 · 第 ${r.turn} 轮 #${r.seq}`,empty('正在计算…'))
  try {
    const info = await queryLens({op:'detail',id:data.id,request:r.index,version:data.version})
    if (!dialog.open || $('lookup')) return
    const gap = r.input == null ? null : r.input - info.raw
    const adjustment = gap == null ? '实测输入未知，下表显示可见内容的估算。' : gap > 0
      ? `未归因 <b>${fmt(gap)}</b>（${pct(gap,r.input)}）。日志没有逐项用量，差额可能来自请求封装、未记录内容或估算偏差。`
      : gap < 0 ? `估值高出 ${fmt(-gap)}，下表已按原值的 ${pct(info.scale,1)} 等比缩小。上下文浏览器保留原值。` : '估算合计与实测输入一致。'
    const images = info.images ? `图片 ${info.images} 张，估算 ≈ ${fmt(info.imageTokens)} Token${r.model === 'gpt-6.3-astra' ? '，参照 gpt-6-astra 规则' : ''}。` : ''
    const unknown = info.media - info.images
    $('modalBody').innerHTML = `<div class="metrics"><span>实测输入 <b>${fmt(r.input)}</b></span><span>可见估算 <b>${fmt(info.raw)}</b></span><span>估算 / 实测 <b>${pct(info.raw,r.input)}</b></span></div>
      <p>${adjustment}<br>文本分词 · ${esc(info.encoding)}${info.fallback ? '（当前模型无公开映射，使用近似编码）' : ''}<br>${images}${unknown ? unknown+' 个媒体项缺少适用规则或尺寸，未计入估值。' : ''}</p>
      <p>已缓存 ${fmt(r.cached)} · 未缓存 ${fmt(r.uncached)}<br>输出 ${fmt(r.output)} · 其中推理 ${fmt(r.reasoning)}<br>${info.reset?'本次从初始记录或压缩快照开始。':'新增列统计上次请求之后进入上下文的内容，包括上次输出及工具返回。'}</p>
      <table><thead><tr><th>来源</th><th>条目</th><th>估算占用</th><th>新增估算</th></tr></thead><tbody>
      ${info.items.map(x=>`<tr><td>${dot(x.kind)} ${esc(x.label)}</td><td>${fmt(x.count)}</td><td>${x.unparsed || (x.kind === 'image' && !x.total && !info.scaled) ? '—' : fmt(x.total)}</td><td>${x.added?'+'+fmt(x.added):'—'}</td></tr>`).join('')}</tbody></table>`
  } catch (e) { $('modalBody').textContent = e.message }
}
function chooseSession() {
  modal('切换会话',`<div class="filters">${searchField('搜索标题或会话 ID')}<select id="showGroup" aria-label="会话分类"><option value="main">主会话</option><option value="agent">子代理</option><option value="all">全部记录</option></select></div>
    <div id="sessionPages" class="split" hidden><button id="prevPage">上一页</button><small></small><button id="nextPage">下一页</button></div>
    <div id="matches"></div>`)
  const field = $('lookup'), group = $('showGroup'), list = $('matches'), pages = $('sessionPages')
  const limit = 40
  let ticket = 0, timer
  async function search(offset = 0, refresh = false) {
    const key = ++ticket
    if (!list.isConnected) return
    try {
      const result = await queryLens({op:'sessions',id:activeId,group:group.value,query:field.value,offset,limit,refresh})
      if (key !== ticket || !list.isConnected) return
      const { sessions, total } = result
      if (!sessions.length && offset) return search()
      pages.hidden = total <= limit
      pages.querySelector('small').textContent = `${offset+1}–${offset+sessions.length} / ${total}`
      $('prevPage').disabled = offset === 0
      $('nextPage').disabled = offset + limit >= total
      $('prevPage').onclick = () => search(offset-limit)
      $('nextPage').onclick = () => search(offset+limit)
      list.innerHTML = sessions.map(s => `<button class="result ${s.id===activeId?'on':''}" data-id="${s.id}"><span>${esc(s.title)}<br><small>${s.id.slice(0,8)}</small></span><small>${when(s.time,true)}</small></button>`).join('') || empty('没有匹配的会话')
      $('modalBody').scrollTop = 0
    } catch (e) {
      if (key === ticket) list.textContent = e.message
    }
  }
  field.oninput = () => {
    ++ticket
    clearTimeout(timer)
    timer = setTimeout(search, 140)
  }
  group.onchange = () => { clearTimeout(timer); search() }
  field.focus()
  search(0, true)
}
function notice(text) {
  $('notice').textContent = text
  $('notice').hidden = !text
}
function disposeSession() {
  clearHover(false)
  window.disposeActivity?.()
  window.disposeNetwork?.()
  data = null
  allCalls = []
  rows = []
  eventRows = []
  series = []
  roundMap = null
  resetBrowser()
  if ($('browser').classList.contains('expanded')) expandBrowser(false)
  for (const id of ['tokens','timing','usage','turnPicker','stepPicker','brief','browseTitle','eventList',
                    'skillSummary','callCounts','callList','footer','skillCount']) $(id).replaceChildren()
  following = followScroll = true
  eventKind = '全部'
  scope = 'turn'
  focusedCategory = litCategory = null
  faded.clear()
  $('callSearch').value = ''
  $('kind').value = ''
}
async function update(id, force = false, initial = false) {
  if (!id && !initial) return
  const change = activeId !== id || !data
  const ticket = ++generation
  activeId = id
  polling = true
  if (change) {
    disposeSession()
    main.hidden = true
    notice('正在分析本地会话…')
    $('currentTitle').textContent = '正在读取会话'
  }
  try {
    const result = await queryLens({op:'inspect',id,initial,version:force?undefined:data?.version})
    if (generation !== ticket) return
    if (result.empty) {
      activeId = null
      $('currentTitle').textContent = '选择会话'
      notice('本机尚未找到 Codex 会话记录。')
      return
    }
    if (initial) {
      activeId = result.id
      if (window.parent === window && result.id !== id) {
        const url = new URL(location.href)
        url.searchParams.set('thread', result.id)
        history.replaceState(null, '', url)
      }
    }
    if (result.unchanged) {
      if (data?.requests.length) notice('')
      if (data) renderNetwork(data, openSession)
      return
    }
    clearHover(false)
    if (data?.requests.length && !result.requests.length) disposeSession()
    if (data?.version !== result.version) browseTracks.clear()
    data = result
    $('currentTitle').textContent = data.title
    main.classList.toggle('teamOnly', !data.requests.length)
    if (!data.requests.length) {
      main.hidden = false
      notice('会话暂无可展开的逐请求记录，以下仅展示可读取的团队数据。')
      renderNetwork(data, openSession)
      return
    }
    main.hidden = false
    notice('')
    allCalls = data.requests.flatMap(r => r.calls.map(c => ({ ...c, index:r.index,turn:r.turn,seq:r.seq })))
    roundMap = new Map()
    for (const r of data.requests) {
      if (!roundMap.has(r.turn)) roundMap.set(r.turn,[])
      roundMap.get(r.turn).push(r)
    }
    selected = following ? data.requests.length-1 : Math.min(selected,data.requests.length-1)
    renderSession(change)
  } catch (e) {
    if (ticket === generation) {
      if (change) $('currentTitle').textContent = '选择会话'
      notice('读取失败 · ' + e.message)
    }
  } finally {
    if (ticket === generation) polling = false
  }
}
async function init() {
  try {
    const thread = await lensThread
    if (!activeId) await update(thread, false, true)
  } catch (e) { notice(e.message) }
}
$('kind').innerHTML = option('','全部类型') + Object.entries(kinds).map(([k,v]) => option(k,v)).join('')
$('callSearch').oninput = filterCalls
$('kind').onchange = filterCalls
$('callCounts').onclick = e => {
  const b = e.target.closest('button')
  if (!b) return
  const clear = b.classList.contains('on')
  $('kind').value = clear ? '' : b.dataset.kind
  $('callSearch').value = clear ? '' : b.dataset.name
  filterCalls()
}
dialog.addEventListener('close', () => {
  if (!dialog.open) $('modalBody').replaceChildren()
})
$('close').onclick = () => dialog.close()
$('choose').onclick = chooseSession
$('eventFilter').onclick = e => {
  const kind = e.target.dataset.event
  if (!kind) return
  eventKind = kind === eventKind ? '全部' : kind
  renderEventList()
}
$('eventList').onclick = e => {
  const row = e.target.closest('[data-event-id]')
  if (!row) return
  $('eventList').querySelector('.selected')?.classList.remove('selected')
  row.classList.add('selected')
  revealEvent(eventRows[Number(row.dataset.eventId)])
}
$('callsLink').onclick = () => $('activity').scrollIntoView({block:'start'})
$('turnPicker').onchange = e => {
  granularity = 'step'
  modeButtons('granularity','step')
  filterTurn = Number(e.target.value)
  if (!filterTurn) return followLive()
  selectRequest(roundMap.get(filterTurn).at(-1).index)
  scope = 'turn'
  renderCalls()
}
$('stepPicker').onchange = e => {
  const index = Number(e.target.value)
  if (index === data.requests.length) followLive()
  else selectRequest(index)
}
$('callScope').onclick = e => {
  if (!e.target.dataset.scope) return
  scope = e.target.dataset.scope
  renderCalls()
  $('callList').scrollTop = 0
}
$('follow').onclick = followLive
$('showDetail').onclick = () => showDetail()
document.addEventListener('click',e => {
  const target = e.target.closest('[data-jump]')
  const session = e.target.closest('[data-id]')
  if (target) {
    if (dialog.open) {
      $('callSearch').value = ''
      $('kind').value = ''
    }
    dialog.close()
    jump(Number(target.dataset.jump))
  }
  const category = e.target.closest('[data-category]')
  if (category) {
    const index = Number(category.dataset.req)
    if (selected !== index || following) selectRequest(index,selected !== index)
    revealCategory(index, category.dataset.category, Number(category.dataset.fragment), category.dataset.dispatch)
  }
  if (session) {
    dialog.close()
    openSession(session.dataset.id)
  }
})
$('refresh').onclick = () => activeId ? update(activeId,true) : init()
$('live').onclick = () => {
  live = !live
  $('live').setAttribute('aria-pressed',String(live))
  $('live').querySelector('span').textContent = live ? '自动刷新' : '已暂停'
  if (live) $('refresh').click()
}
$('help').onclick = () => modal('统计说明',`
  <b>统计卡片</b><p>左侧色带按累计 Token 展示输入条目和生成内容，右侧按活跃时长排列。两条色带的短刻线都表示轮次结束，悬停可查看轮次和步数。悬停思考、回复或工具调用可对照两张卡，点击色带定位请求。重复输入按同类条目大小分摊，位置对应条目首次出现的步骤。</p>
  <b>时间线和浏览器</b><p>步骤对应一次模型请求，轮次取末次输入。净变化按相邻两根柱的分类差值绘制。点击事件标记可查看同一步或同一轮的全部记录。悬停预览整轮和该步的摘要、上下文与文件，移开还原。点击柱子固定，左右键换步。展开右侧分类只看该类的变化，合上还原。总览可以滚轮缩放，在步骤下选 DNA 模式和新增片段，可按顺序查看新增内容的估值。压缩或换轨时退回净变化。浏览器单独选择比前步或比前轮，绿色为新增，红色为移除。</p>
  <b>实测与估算</b><p>当前上下文卡显示最近一次请求的输入量，缺少实测值时显示「—」。浏览器的“当前”包含该请求之后的工具返回和消息，展示下一次输入的可见内容估值。按模型选择 o200k_base 或 cl100k_base，缺少映射时使用前者近似。图片按尺寸和模型规则估算。估值超出实测时等比缩放，缺口列为未归因。点击时间线下的估算按钮查看详情。缓存已包含在输入，推理已包含在输出。</p>
  <b>事件与计时</b><p>输入回落不一定代表剪枝。仅日志明确标记时记录压缩。模型请求与工具按日志时间估算，缺失阶段不拆算。不按未知的代理费率估价。</p>
  <b>功能调用</b><p>工具调用包含失败和未见结果的请求。程序有实际派发时按派发次数统计，无派发时按程序本身计一次。脚本中的方法名、同一调用的其他身份和 Skill 证据不另计次数。核对 Skill 可按名称、说明或路径搜索，展开查看读取或注入依据。目录仅表示可用。</p>
  <b>团队文件活动</b><p>切换到整个团队后可按 Agent 筛选。选中历史步骤时按时间对齐其他线程。展开文件可查看日志中保留的工具输出或补丁，也可跳到来源会话。预览不读取磁盘当前版本。</p>
  <b>本机数据</b><p>只读本机 Codex 会话日志，展开条目时再加载其记录内容。不读取未记录的思考过程，也不会主动访问附件链接。</p>`)
setInterval(() => {
  if (live && !polling && hover < 0 && !document.hidden && !dialog.open && activeId) update(activeId)
},5000)

