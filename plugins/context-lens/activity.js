;(() => {
  const fileKinds = {all:'全部',read:'读取',write:'写入',search:'搜索',image:'图片'}
  const fileSort = {count:'按次数',lines:'按行数',recent:'按最新',path:'按路径',name:'按文件名'}
  const cmdKinds = {all:'全部',failed:'失败',slow:'慢',bg:'后台'}
  const kindLabels = {add:'新增',update:'修改',delete:'删除'}
  const slowMs = 10000
  const esc = text => String(text ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const duration = ms => ms == null ? '—' : ms < 1000 ? ms+'ms' : ms < 60000 ? (ms/1000).toFixed(1)+'s' : Math.floor(ms/60000)+'m'+Math.floor(ms%60000/1000)+'s'
  const time = ms => Number.isFinite(ms) ? new Date(ms).toLocaleTimeString('zh-CN',{hour12:false}) : '时间未知'
  const amount = (items,k) => items.reduce((n,x) => n+(x[k] || 0),0)
  const counts = (kinds,items,test) => Object.fromEntries(Object.keys(kinds).map(key=>[key,items.filter(x=>test(x,key)).length]))
  const commandTest = (c,k) => k==='all' || (k==='failed' && c.status==='failed') || (k==='slow' && c.ms>=slowMs) || (k==='bg' && c.bg)
  const locationLabel = row => `T${row.turn} S${row.seq} · ${time(row.time)}`
  const delta = row => (row.added ? `<span class="act-plus">+${row.added}</span>` : '') + (row.removed ? `<span class="act-minus">−${row.removed}</span>` : '')
  const icon = path => `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
  const folderIcon = icon('M1.5 3h5l2 2h6v8h-13z M5 8h6m-6 2.5h4')
  const fileIcon = icon('M3 1.5h6l4 4v9H3z M9 1.5v4h4M5 8h6m-6 2.5h4')
  const termIcon = icon('M2 3l5 5-5 5m6-1h6')
  function buttons(kind,options,chosen) {
    return '<div class="seg">'+Object.entries(options).map(([key,text]) =>
      `<button type="button" data-${kind}="${key}" class="act-${key} ${chosen===key?'on':''}" aria-pressed="${chosen===key}" ${key==='slow'?'title="耗时至少 10 秒"':''}>${text}</button>`
    ).join('')+'</div>'
  }
  function selectButtons(root, state, labels, stats) {
    for (const button of root.querySelectorAll('[data-filter],[data-sort]')) {
      const {filter,sort} = button.dataset
      const active = filter ? filter===state.filter : sort===state.sort
      if (filter) button.textContent = labels[filter]+' '+stats[filter]
      button.classList.toggle('on',active)
      button.setAttribute('aria-pressed',active)
    }
  }
  function search(placeholder,value) {
    return `<input type="search" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(value)}">`
  }
  function groupFiles(files) {
    const grouped = new Map()
    for (const row of files) {
      const key = row.groupPath || row.path
      if (!grouped.has(key)) grouped.set(key,[])
      grouped.get(key).push(row)
    }
    return Array.from(grouped,([path,rows])=>({
      path, display:rows[0].displayPath || rows[0].path, rows:rows.reverse(), count:rows.length, name:path.split('/').at(-1),
      added:amount(rows,'added'),removed:amount(rows,'removed'), recent:rows[0].time
    }))
  }
  function fileMark(name) {
    const ext = name.split('.').at(-1).toLowerCase()
    const badge = {ps1:'SH',cmd:'SH',sh:'SH',bat:'SH',py:'PY',mjs:'JS',js:'JS',ts:'TS',css:'CSS',json:'{}',md:'MD'}[ext]
    return typeof badge==='string' ? `<i class="act-file-icon" data-ext="${badge}">${badge}</i>` : fileIcon
  }
  // 只挂载视口附近的行。保留已测行高，路径换行、展开详情时按可见的首行校正滚动位置。
  const disposeLists = []
  function windowList(list, estimate, empty) {
    let rows = [], offsets, heights, draw, visible = false, frame = 0
    let atEnd = false
    const margin = list.classList.contains('act-programs') ? 1 : 2
    function measure(from) {
      for (let i=from; i<rows.length; i++) offsets[i+1] = offsets[i] + heights[i]
    }
    function indexAt(y) {
      let lo = 0, hi = rows.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (offsets[mid+1] <= y) lo = mid + 1
        else hi = mid
      }
      return lo
    }
    const resize = new ResizeObserver(changes => {
      const top = list.scrollTop
      let shift = 0, from = rows.length
      for (const {target, borderBoxSize} of changes) {
        if (target === list || target.parentNode !== list) continue
        const i = Number(target.dataset.slot)
        const size = borderBoxSize[0].blockSize + margin
        if (size <= margin || heights[i] === size) continue
        if (offsets[i+1] <= top) shift += size - heights[i]
        heights[i] = size
        from = Math.min(from, i)
      }
      measure(from)
      if (atEnd && from < rows.length) list.scrollTop = list.scrollHeight
      else if (shift) list.scrollTop = top + shift
      schedule()
    })
    function schedule() {
      if (!frame && visible) frame = requestAnimationFrame(render)
    }
    function remove(row) {
      resize.unobserve(row)
      row.remove()
    }
    function insert(i, before) {
      list.insertAdjacentHTML(before?'afterbegin':'beforeend', draw(rows[i]))
      const row = before ? list.firstElementChild : list.lastElementChild
      row.dataset.slot = i
      resize.observe(row)
    }
    function render() {
      if (frame) cancelAnimationFrame(frame)
      frame = 0
      if (!rows.length) return
      const top = list.scrollTop
      atEnd = top > 0 && top + list.clientHeight >= list.scrollHeight - 1
      // 起始位置对齐交替底色和程序列表的五种颜色。
      const start = visible ? Math.floor(indexAt(top - 120) / 10) * 10 : 0
      const end = visible ? Math.min(rows.length,indexAt(top + list.clientHeight + 120) + 1) : 0
      while (list.firstElementChild && Number(list.firstElementChild.dataset.slot) < start) remove(list.firstElementChild)
      while (list.lastElementChild && Number(list.lastElementChild.dataset.slot) >= end) remove(list.lastElementChild)
      if (list.firstElementChild) {
        for (let i=Number(list.firstElementChild.dataset.slot)-1; i>=start; i--) insert(i,true)
      }
      const next = list.lastElementChild ? Number(list.lastElementChild.dataset.slot)+1 : start
      for (let i=next; i<end; i++) insert(i,false)
      list.style.setProperty('--before',offsets[start]+'px')
      list.style.setProperty('--after',(offsets[rows.length]-offsets[end])+'px')
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!list.isConnected) return
      visible = entry.isIntersecting
      render()
    },{rootMargin:'200px'})
    observer.observe(list)
    resize.observe(list)
    list.onscroll = schedule
    disposeLists.push(() => {
      observer.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      list.onscroll = null
    })
    return (items, renderRow, top = 0) => {
      rows = items
      draw = renderRow
      heights = new Float64Array(rows.length).fill(estimate)
      offsets = new Float64Array(rows.length+1)
      measure(0)
      resize.disconnect()
      resize.observe(list)
      list.innerHTML = rows.length || !empty ? '' : '<div class="empty">'+empty+'</div>'
      list.style.setProperty('--before','0px')
      list.style.setProperty('--after',offsets[rows.length]+'px')
      list.scrollTop = top
      render()
    }
  }
  // 子会话独立更新。只在团队面板可见时请求文件行，新的一批加载完成后一次替换。
  function teamLoader(id, root) {
    const team = {scope:'current', chosen:null, search:'', network:null, cache:new Map(), errors:new Map()}
    let visible = false, active, lastVersion, disposed = false
    const versionOf = node => node.fileVersion || [node.time, node.steps, node.status].join(':')
    const wanted = node => node.id !== id && (!team.chosen || team.chosen.has(node.id))
    const teamVersion = network => network && JSON.stringify([network.missing,
      network.nodes.filter(wanted).map(node=>[node.id, versionOf(node)])])
    const observer = new IntersectionObserver(([entry]) => {
      if (disposed) return
      visible = entry.isIntersecting
      load(visible)
    })
    observer.observe(root)
    function stop() {
      active?.abort()
      active = null
      team.loading = false
    }
    window.stopTeamFiles = stop
    window.teamFilesVisible = () => visible && team.scope === 'team'
    team.dispose = () => {
      disposed = true
      observer.disconnect()
      visible = false
      stop()
      window.stopTeamFiles = window.refreshTeamFiles = window.teamFilesVisible = window.focusTeamFiles = undefined
    }
    window.refreshTeamFiles = (thread, network, error) => {
      if (thread !== id) return
      if (!network) {
        if (team.scope === 'team') {
          team.error = error
          team.update()
        }
        return
      }
      const changed = team.error || team.network?.version !== network.version
      team.error = ''
      team.network = network
      if (changed && team.scope === 'team' && visible) team.update()
      load()
    }
    team.select = chosen => {
      stop()
      team.chosen = chosen
      team.update()
      load()
    }
    team.load = load
    async function load(retry = false) {
      if (!visible || team.scope !== 'team') {
        stop()
        return
      }
      if (active) return
      if (!retry && lastVersion && teamVersion(team.network) === lastVersion) return
      const controller = active = new AbortController()
      const {signal} = controller
      let snapshot
      team.loading = true
      team.update()
      try {
        if (!team.network || retry) {
          const network = await window.queryTeamNetwork(id)
          if (signal.aborted) return
          team.network = network
          team.update()
        }
        team.error = ''
        const nodes = team.network.nodes
        snapshot = teamVersion(team.network)
        // 未选中的节点保留缓存，恢复全选时只需补齐缺失或已变化的记录。
        const members = new Set(nodes.map(node => node.id))
        const next = new Map([...team.cache].filter(([key]) => members.has(key)))
        const errors = new Map([...team.errors].filter(([key]) => members.has(key)))
        const queue = nodes.filter(wanted)
        async function worker() {
          while (!signal.aborted && queue.length) {
            const node = queue.shift()
            const old = team.cache.get(node.id)
            const version = versionOf(node)
            if (old?.version === version && !team.errors.has(node.id)) continue
            try {
              const {files, version:fileVersion} = await window.queryLens({op:'files', id:node.id}, {signal})
              next.set(node.id, {version, files:files.map(row => ({...row, threadId:node.id, fileVersion}))})
              errors.delete(node.id)
            } catch (error) {
              errors.set(node.id, error.message)
            }
          }
        }
        await Promise.all([worker(), worker()])
        if (signal.aborted) return
        lastVersion = snapshot
        team.cache = next
        team.errors = errors
      } catch (error) {
        if (!signal.aborted) team.error = error.message
      } finally {
        if (active === controller) {
          active = null
          team.loading = false
          team.update()
          if (snapshot && snapshot !== teamVersion(team.network)) load()
        }
      }
    }
    return team
  }
  function filesPanel(root, files, state, selected, locate, data) {
    const team = state.team
    root.innerHTML = `<div class="card-head">
        <h2>${folderIcon} 文件活动 <small class="muted" title="终端活动按可辨识路径估算，搜索可含目录及通配符。仅补丁统计行数。"></small></h2>
        ${buttons('filter',fileKinds,state.filter)}
      </div>
      <div class="act-scope">${buttons('scope',{current:'当前会话',team:'整个团队'},team.scope)}
        <span class="muted" role="status"></span></div>
      <div class="act-agents">
        <div class="act-controls">${search('搜索 Agent…',team.search)}
          <button data-all="yes">全选</button><button data-all="no">清空</button></div>
        <div class="act-choices"></div>
      </div>
      <div class="act-controls act-path">${search('按路径过滤…',state.search)}${buttons('sort',fileSort,state.sort)}</div>
      <div class="act-scroll"></div>`
    const list = root.querySelector('.act-scroll')
    const showFiles = windowList(list,40,'没有匹配的文件活动')
    const picker = root.querySelector('.act-agents')
    const options = picker.querySelector('.act-choices')
    const status = root.querySelector('[role=status]')
    let limit, cutoff, rows, agents, entries
    function fileHistory(f) {
      const grouped = team.scope === 'team'
      return f.rows.map(r=>`<div class="act-entry">
          ${grouped ? `<span class="act-author" title="${esc(agents.get(r.threadId))}">${esc(agents.get(r.threadId))}</span>` : ''}
          <button type="button" class="act-log act-jump" data-file="${r.key}" title="查看对应的工具结果">
          <span class="act-op">${kindLabels[r.op] || fileKinds[r.kind]}</span>
          ${r.status==='failed'?'<span class="act-failed">失败</span>':r.op && r.status==='unknown'?'<span class="muted">未确认</span>':''}
          ${r.op==='delete' && r.status==='ok' && r.removed==null?'<span class="muted">删除行数未知</span>':''}
          ${r.hits?r.hits+' 次命中':''}${delta(r)}<time>${locationLabel(r)}</time></button>
          <button class="act-jump act-peek" data-peek="${r.key}">预览</button></div>`).join('')
    }
    list.addEventListener('toggle',e=>{
      const box = e.target
      if (!box.isConnected || !box.matches('details')) return
      const body = box.querySelector('.act-info')
      if (box.open) {
        state.open.add(box.dataset.key)
        if (!body.childElementCount) body.innerHTML = fileHistory(entries[Number(box.dataset.slot)])
      } else {
        state.open.delete(box.dataset.key)
        body.replaceChildren()
      }
    },true)
    function choices() {
      const needle = team.search.trim().toLowerCase()
      const top = options.scrollTop
      options.innerHTML = Array.from(agents, ([id,name]) => {
        if (!name.toLowerCase().includes(needle)) return ''
        const checked = !team.chosen || team.chosen.has(id)
        const error = team.errors.get(id)
        return `<button data-agent="${esc(id)}" title="${esc(error || name)}" aria-pressed="${checked}">${checked?'✓ ':''}${esc(name)}${error?' ⚠':''}</button>`
      }).join('') || '<small class="muted">没有匹配的 Agent</small>'
      options.scrollTop = top
    }
    function update() {
      const grouped = team.scope === 'team'
      picker.hidden = !grouped
      for (const button of root.querySelectorAll('[data-scope]')) {
        const on = button.dataset.scope === team.scope
        button.classList.toggle('on', on)
        button.setAttribute('aria-pressed', on)
      }
      agents = new Map()
      rows = files
      status.textContent = ''
      if (grouped) {
        for (const node of team.network?.nodes || []) {
          const name = !node.parent ? '主 Agent' : node.path?.replace(/^\/root\//,'') || node.title || node.id.slice(-6)
          agents.set(node.id, name + (node.id === data.id ? ' · 当前' : ''))
        }
        if (!agents.has(data.id)) agents.set(data.id,'当前会话')
        const selected = [...agents.keys()].filter(id => !team.chosen || team.chosen.has(id))
        const failed = selected.filter(id => team.errors.has(id)).length + (team.chosen ? 0 : team.network?.missing || 0)
        status.textContent = team.loading ? '正在同步…' : team.error ? '团队读取失败' :
          failed ? `${failed} 个未更新` : `${selected.length} / ${agents.size} 个 Agent`
        status.title = team.error || ''
        if (!team.loading && (failed || team.error)) status.insertAdjacentHTML('beforeend','<button class="act-jump" data-retry>重试</button>')
        choices()
        rows = selected.flatMap(id => id === data.id ? files : team.cache.get(id)?.files || [])
        rows.sort((a,b)=>(a.time || 0)-(b.time || 0))
      }
      paint(true)
    }
    function paint(keepPosition = false) {
      const top = keepPosition ? list.scrollTop : 0
      const needle = state.search.trim().toLowerCase().replaceAll('\\','/')
      const grouped = team.scope === 'team'
      const matching = []
      for (const [key,row] of rows.entries()) {
        if (row.threadId === data.id ? row.index > limit : cutoff !== Infinity && !(row.time > 0 && row.time <= cutoff)) continue
        const path = grouped ? row.absolutePath || row.path : row.path
        if (!path.toLowerCase().includes(needle)) continue
        // Windows 盘符路径不区分大小写。缺少工作目录的相对路径不跨线程合并。
        let groupPath = path
        if (grouped && /^[a-z]:\//i.test(path)) groupPath = path.toLowerCase()
        else if (grouped && !row.absolutePath && !path.startsWith('/')) groupPath = row.threadId + ':' + path
        matching.push({...row,key,path,groupPath,displayPath:grouped ? path : row.displayPath})
      }
      const stats = counts(fileKinds,matching,(row,k)=>k==='all'||row.kind===k)
      selectButtons(root,state,fileKinds,stats)
      entries = groupFiles(matching.filter(f=>state.filter==='all'||f.kind===state.filter))
      const total = {added:amount(entries,'added'),removed:amount(entries,'removed')}
      root.querySelector('h2 small').innerHTML = `${entries.length} 个文件 ${delta(total)}`
      const k = state.sort
      entries.sort((a,b)=>{
        if (k==='path' || k==='name') return a[k].localeCompare(b[k],'zh-CN',{numeric:true}) || a.path.localeCompare(b.path)
        if (k==='lines') return (b.added+b.removed)-(a.added+a.removed) || b.recent-a.recent
        return b[k]-a[k] || b.recent-a.recent
      })
      showFiles(entries,f=>{
        const badges = Object.entries(fileKinds).map(([kind,title])=>{
          const n = f.rows.filter(x=>x.kind===kind).length
          return n ? `<span class="act-badge act-${kind}" title="${title} ${n} 次">● ${n}</span>` : ''
        }).join('')
        const owners = new Set(f.rows.map(r=>r.threadId))
        const source = grouped ? (owners.size === 1 ? agents.get(f.rows[0].threadId) : owners.size+' 个 Agent') : ''
        const split = f.display.lastIndexOf('/') + 1
        return `<details data-key="${esc(f.path)}" ${state.open.has(f.path)?'open':''}>
          <summary>${fileMark(f.name)}<span class="act-name" title="${esc(f.path)}"><span class="muted">${esc(f.display.slice(0,split))}</span>${esc(f.display.slice(split))}</span>
          ${source ? `<span class="act-author" title="${esc(source)}">${esc(source)}</span>` : ''}${badges}${delta(f)}<time>${time(f.recent)}</time></summary>
          <div class="act-info">${state.open.has(f.path)?fileHistory(f):''}</div></details>`
      },top)
    }
    root.querySelector('.act-path input').oninput = e => {state.search = e.target.value; paint()}
    picker.querySelector('input').oninput = e => {team.search = e.target.value; choices()}
    window.focusTeamFiles = (agentId = '') => {
      team.scope = 'team'
      state.filter = 'all'
      team.search = picker.querySelector('input').value = ''
      state.search = root.querySelector('.act-path input').value = ''
      team.select(agentId ? new Set([agentId]) : null)
      list.scrollTop = 0
      root.scrollIntoView({block:'start'})
    }
    root.onclick = e => {
      const button = e.target.closest('button')
      if (!button) return
      const {file,peek,filter,sort,agent,scope,all,retry} = button.dataset
      if (file != null) return locate(rows[Number(file)])
      if (peek != null) {
        const row = rows[Number(peek)]
        return window.previewFile(row, agents.get(row.threadId))
      }
      if (retry != null) return team.load(true)
      if (scope) {
        team.scope = scope
        update()
        return team.load(true)
      }
      if (all || agent) {
        if (all) return team.select(all === 'yes' ? null : new Set())
        const chosen = new Set(team.chosen || agents.keys())
        if (chosen.has(agent)) chosen.delete(agent)
        else chosen.add(agent)
        return team.select(chosen)
      }
      if (filter) state.filter = state.filter === filter ? 'all' : filter
      else if (sort) state.sort = sort
      else return
      paint()
    }
    function preview(index) {
      const end = index ?? Infinity
      const until = end === Infinity || (following && end === data.requests.length-1) ? Infinity : Date.parse(data.requests[end]?.time)
      if (end===limit && until===cutoff) return
      limit = end
      cutoff = until
      if (rows) paint(true)
    }
    team.update = update
    preview(selected)
    update()
    return preview
  }
  function programsOf(commands) {
    const all = new Map()
    for (const c of commands) {
      const seen = new Set()
      for (const name of c.programs) {
        if (!all.has(name)) all.set(name,{name,count:0,records:0,failed:0})
        const p = all.get(name)
        p.count++
        if (!seen.has(name)) {
          p.records++
          if (c.status==='failed') p.failed++
          seen.add(name)
        }
      }
    }
    return [...all.values()].sort((a,b)=>b.count-a.count)
  }
  function mostRepeated(commands) {
    const counts = new Map()
    let best
    for (const c of commands) {
      if (!c.signature || !c.preview) continue
      const count = (counts.get(c.signature) || 0)+1
      counts.set(c.signature,count)
      if (count>(best?.count || 1)) best = {command:c,count}
    }
    return best
  }
  function previewScript(text) {
    return text.split(/("(?:[^"\n]|"")*"|'(?:[^'\n]|'')*'|\$[\w:]+|\b[\w]+-[\w]+\b)/g).map((token,i)=>{
      if (i%2===0) return esc(token)
      const cls = token.startsWith('$') ? 'var' : /^['"]/.test(token) ? 'string' : 'verb'
      return `<span class="act-${cls}">${esc(token)}</span>`
    }).join('')
  }
  function commandRow(c, open) {
    const status = {failed:'失败',ok:'完成',unknown:'状态未知'}[c.status]
    const names = [...new Set(c.programs)].map(esc).join(' · ')
    const cls = c.status==='failed'?'failed':c.status==='ok'?'ok':'unknown'
    return `<div class="act-command">
      <details data-key="${c.key}" ${open.has(c.key)?'open':''}><summary>
        <span class="act-${cls}" title="${status}">${cls==='failed'?'×':cls==='ok'?'✓':'○'}</span>
        <span class="act-main">
          <b class="act-name">${names}${c.target?' · '+esc(c.target):''}</b>
          <span class="act-preview"><span class="act-op">${esc(c.shell)}</span> ${previewScript(c.preview) || names}</span>
        </span>
        <span class="act-meta"><time class="${c.ms>=slowMs?'act-slow':''}">${duration(c.ms)}</time>
          <small>${c.bg?'<span class="act-bg">后台</span> ':''}${c.lines?c.lines+' 行':''}</small></span>
        </summary>
        <div class="act-info">${status} · 退出码 ${c.exit ?? '—'}${c.bg?' · 后台线索':''}
          <button data-result="${c.key}" class="act-jump">查看工具结果</button><pre></pre></div>
      </details>
      <button class="act-jump" data-request="${c.index}" title="跳转到第 ${c.turn} 轮第 ${c.seq} 次请求">${locationLabel(c)}</button>
    </div>`
  }
  function commandsPanel(root, commands, state, jump, locate) {
    const stats = counts(cmdKinds,commands,commandTest)
    const programs = programsOf(commands)
    const failure = programs.filter(x=>x.failed).sort((a,b)=>b.failed-a.failed)[0]
    const longest = commands.filter(x=>x.ms>=slowMs).sort((a,b)=>b.ms-a.ms)[0]
    const repeat = mostRepeated(commands)
    const known = commands.filter(x=>x.status!=='unknown').length
    const elapsed = commands.some(c=>c.ms!=null) ? duration(amount(commands,'ms')) : '—'
    const ratio = known ? (100*stats.failed/known).toFixed(1)+'%' : '—'
    const suggestions = []
    function suggest(label, title, value, color, settings) {
      const i = suggestions.push(settings)-1
      return `<button class="act-program act-notice" data-notice="${i}" style="--ink:${color}" title="${esc(title || label)}">
        <span>${label}</span><b>${esc(title)}</b><span>${value}</span></button>`
    }
    const notices = [
      longest && suggest('最慢',longest.preview,duration(longest.ms),'var(--orange)',{query:longest.preview,exact:longest.signature,sort:'slowest'}),
      failure && suggest('失败最多',failure.name,'×'+failure.failed,'var(--red)',{query:failure.name,program:failure.name,filter:'failed'}),
      repeat && suggest('重复最多',repeat.command.preview,'×'+repeat.count,'#a13fe7',{query:repeat.command.preview,exact:repeat.command.signature}),
      stats.bg && suggest('后台任务','','×'+stats.bg,'#00b9a6',{filter:'bg'})
    ].filter(Boolean).join('')
    root.innerHTML = `<div class="card-head"><h2>${termIcon} 命令执行</h2>${buttons('filter',cmdKinds,state.filter)}</div>
      <div class="act-layout">
        <div class="act-overall">
          <h3>摘要</h3>
          <div class="act-summary">
            <button data-summary="all"><b>${stats.all}</b>运行记录</button>
            <button data-summary="slowest" title="按耗时降序查看全部命令，合计包含并行与后台运行时长"><b class="act-read">${elapsed}</b>合计耗时</button>
            <button data-summary="failed"><b class="act-failed">${stats.failed}</b>失败 · ${ratio}</button>
            <button data-summary="bg"><b class="act-bg">${stats.bg}</b>后台</button>
          </div>
          ${notices?'<h3 title="失败按关联执行记录统计，管道中各程序的退出状态可能不同。">值得注意</h3>'+notices:''}
          <h3 class="act-find-program">程序 · ${programs.length}${search('过滤程序…',state.programSearch)}</h3>
          <div class="act-programs"></div>
        </div>
        <div class="act-history">
          <div class="act-controls">${search('过滤命令…',state.search)}${buttons('sort',{recent:'最新',slowest:'最慢'},state.sort)}</div>
          <div class="act-scroll"></div>
        </div>
      </div>`
    const input = root.querySelector('.act-history input')
    const programInput = root.querySelector('.act-find-program input')
    const list = root.querySelector('.act-scroll')
    const showCommands = windowList(list,53,'没有匹配的执行记录')
    const programList = root.querySelector('.act-programs')
    const showPrograms = windowList(programList,30)
    list.addEventListener('toggle',e=>{
      const box = e.target
      if (!box.isConnected || !box.matches('details')) return
      if (box.open) {
        state.open.add(box.dataset.key)
        loadCommand(box)
      } else {
        state.open.delete(box.dataset.key)
        box.querySelector('pre').replaceChildren()
      }
    },true)
    const noticeButtons = [...root.querySelectorAll('[data-notice]')]
    function filterPrograms() {
      const q = programInput.value.trim().toLowerCase()
      showPrograms(programs.filter(p=>p.name.toLowerCase().includes(q)),p=>`<button class="act-program ${p.name===state.program?'on':''}" data-program="${esc(p.name)}"
            style="--share:${100*p.count/programs[0].count}%"><b>${esc(p.name)}</b><span>×${p.count} · ${p.records} 条记录</span></button>`, programList.scrollTop)
    }
    function paint() {
      const q = state.search.trim().toLowerCase()
      const candidates = commands.filter(c=>{
        if (state.program) return c.programs.includes(state.program)
        if (state.exact) return c.signature===state.exact
        return !q || [c.shell,c.preview || '',...c.programs].some(x=>x.toLowerCase().includes(q))
      })
      const matched = candidates.filter(c=>commandTest(c,state.filter))
      matched.sort((a,b)=>(state.sort==='slowest' ? (b.ms??-1)-(a.ms??-1) : 0) || b.time-a.time)
      selectButtons(root,state,cmdKinds,counts(cmdKinds,candidates,commandTest))
      for (const b of programList.querySelectorAll('[data-program]')) b.classList.toggle('on',b.dataset.program===state.program)
      for (const b of noticeButtons) {
        const suggestion = suggestions[b.dataset.notice]
        const active = (suggestion.filter || 'all')===state.filter && (suggestion.query || '')===state.search &&
          (suggestion.sort || 'recent')===state.sort
        b.classList.toggle('on',active)
      }
      showCommands(matched,c=>commandRow(c,state.open))
    }
    function apply({query='',program,exact,sort='recent',filter='all'}) {
      input.value = query
      Object.assign(state,{search:query,program,exact,sort,filter})
      paint()
    }
    root.onclick = e => {
      const button = e.target.closest('button')
      if (!button) return
      const {request,result,filter,sort,program,summary,notice} = button.dataset
      if (request != null) return jump(Number(request))
      if (result != null) return locate(commands.find(c=>c.key===result))
      if (notice != null) return apply(suggestions[notice])
      if (summary) return apply(summary==='slowest' ? {sort:summary} : {filter:summary})
      if (program) return apply(state.program===program ? {} : {program,query:program})
      if (filter) state.filter = filter
      else if (sort) state.sort = sort
      else return
      paint()
    }
    input.oninput = () => {state.search = input.value; state.program = state.exact = null; paint()}
    programInput.oninput = () => {state.programSearch = programInput.value; filterPrograms()}
    filterPrograms()
    paint()
  }

  let previous, rendered, fileState, commandState, preview
  window.disposeActivity = () => {
    for (const dispose of disposeLists.splice(0)) dispose()
    fileState?.team.dispose()
    previous = rendered = fileState = commandState = preview = undefined
    for (const id of ['files','commands']) {
      const root = document.getElementById(id)
      root.onclick = null
      root.replaceChildren()
    }
  }
  window.previewActivity = index => preview?.(index)
  async function loadCommand(box) {
    const pre = box.querySelector('pre')
    if (!pre || pre.textContent) return
    const [request,piece] = box.dataset.key.split('-').map(Number)
    pre.textContent = '正在加载…'
    try {
      const result = await window.queryLens({op:'command',id:previous,version:rendered.version,request,piece})
      if (!pre.isConnected || !box.open) return
      pre.textContent = result.text+(result.truncated?'\n…仅显示前 24,000 字符':'')
    } catch(error) { if (pre.isConnected && box.open) pre.textContent = error.message }
  }
  window.renderActivity = (data, jump, selected = Infinity) => {
    if (rendered===data) return preview(selected)
    for (const dispose of disposeLists.splice(0)) dispose()
    rendered = data
    const same = previous === data.id
    if (!same) {
      fileState?.team.dispose()
      fileState = {team:teamLoader(data.id,document.getElementById('files')),filter:'all',sort:'lines',search:'',open:new Set()}
      commandState = {filter:'all',sort:'recent',search:'',programSearch:'',open:new Set()}
      previous = data.id
    }
    const files = [], commands = []
    for (const r of data.requests) {
      const meta = {index:r.index,turn:r.turn,seq:r.seq,fileVersion:data.version}
      const targets = new Map()
      for (const [fileIndex,f] of (r.files || []).entries()) {
        files.push({...f,...meta,threadId:data.id,fileIndex,time:f.time||Date.parse(r.time)})
        if (f.command!=null && !targets.has(f.command)) targets.set(f.command,f.path.split('/').at(-1))
      }
      for (const [i,c] of (r.commands || []).entries()) {
        commands.push({...c,...meta,key:r.index+'-'+i,target:targets.get(i),time:c.time||Date.parse(r.time)})
      }
    }
    function locate(row) {
      if (window.openActivityResult) window.openActivityResult(row)
      else jump(row.index)
    }
    function mount(id, render) {
      const root = document.getElementById(id)
      const focus = same && root.querySelector('input:focus')
      const positions = same ? [...root.querySelectorAll('.act-scroll,.act-programs')].map(x=>x.scrollTop) : []
      render(root)
      root.querySelectorAll('.act-scroll,.act-programs').forEach((x,i)=>x.scrollTop=positions[i]||0)
      if (focus) {
        const input = root.querySelector('input[placeholder="'+focus.placeholder+'"]')
        input.focus({preventScroll:true})
        input.setSelectionRange(focus.selectionStart,focus.selectionEnd)
      }
    }
    mount('files',root=>{preview = filesPanel(root,files,fileState,selected,locate,data)})
    mount('commands',root=>commandsPanel(root,commands,commandState,jump,locate))
  }
})();

