;(() => {
  const phases = { running: '运行中', done: '已完成', aborted: '已中止', stale: '未见结束', unknown: '未记录' }
  const categories = [
    ['系统提示词', '#625cff', ['system']],
    ['工具定义', '#ff9900', ['definitions']],
    ['用户消息', '#00c85c', ['user']],
    ['注入内容', '#b445ff', ['injected', 'memory', 'rules', 'summary', 'agent']],
    ['技能目录', '#ba7d26', ['catalog']],
    ['技能注入', '#ff6900', ['skill']],
    ['图片', '#168aa9', ['image']],
    ['助手消息', '#2f80ff', ['assistant', 'calls']],
    ['工具结果', '#00b9a6', ['results']],
    ['未归因', '#91a1bd', ['other']],
  ]
  const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const fmt = n => n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M'
    : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n)
  const duration = ms => ms > 0 ? (ms >= 60000 ? Math.floor(ms / 60000) + 'm' : '') + Math.floor(ms % 60000 / 1000) + 's' : '—'
  const pressure = n => n.limit && n.input != null ? (100 * n.input / n.limit).toFixed(1) + '%' : '—'
  const swatch = color => `<i style="background:${color}"></i>`
  const icon = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="8" cy="3" r="2"/><circle cx="3" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><path d="M7 5l-3 5m5-5 3 5M5 12h6"/></svg>'

  let active, runningOnly = false
  const preference = 'context-lens.network.runningOnly'
  let defaultRunning = false
  try { defaultRunning = localStorage.getItem(preference) === 'true' } catch { /* 内嵌面板可能禁用存储 */ }

  function paint(container, data, network, openSession, link) {
    const { nodes, missing } = network
    const current = nodes.find(n => n.id === data.id)
    if (!current) {
      container.innerHTML = '<div class="card-head"><h2>Agent 网络</h2></div><div class="empty">暂无可读取的线程关系</div>'
      return
    }
    const byId = new Map(nodes.map(n => [n.id, n]))
    const running = nodes.filter(n => n.status === 'running')
    const selected = runningOnly ? running : nodes
    const known = selected.filter(n => n.input != null)
    const allInput = known.reduce((s,n) => s + n.input, 0)
    const currentRequest = data.last
    const legendFor = parts => categories.map(([name, color, keys]) => ({
      name, color, amount: keys.reduce((n, k) => n + (parts[k] || 0), 0),
    })).filter(c => c.amount)
    const legend = legendFor(currentRequest?.parts || {})
    const children = new Map()
    for (const node of selected) {
      const parent = runningOnly ? null : node.parent
      if (!children.has(parent)) children.set(parent, [])
      children.get(parent).push(node)
    }

    function bar(n, groups = n.id === data.id && n.input === currentRequest?.input ? legend : []) {
      const bands = groups.length ? groups : [{ name: '输入', color: 'var(--blue)', amount: n.input || 0 }]
      const total = Math.max(n.limit || 0, n.input || 0, 1)
      return `<span class="net-meter" title="末次输入 ${fmt(n.input)} · 窗口 ${fmt(n.limit)}">${bands.map(c =>
        `<i style="width:${c.amount / total * 100}%;background:${c.color}" title="${c.name} ${fmt(c.amount)}"></i>`).join('')}</span>`
    }
    function tree(n) {
      const active = n.id === data.id
      const nested = children.get(n.id) || []
      const title = esc(n.title)
      const tag = active ? '当前' : phases[n.status]
      const parent = byId.get(n.parent)
      const activity = n.status === 'running' ? '最近 5 分钟有活动，未见结束事件' : phases[n.status]
      const hint = [n.path || n.title, activity, n.model, parent && '上级 ' + parent.title].filter(Boolean).join(' · ')
      return `<div class="net-branch">
        <button type="button" class="net-node ${active?'net-current':''} ${n.status==='running'?'net-active':''}"
          data-thread="${esc(n.id)}" title="${esc(hint)}" aria-label="${title}，${phases[n.status]}，${active?'当前会话':'切换会话'}">
          <span class="net-name"><i class="net-state net-${n.status}"></i><b>${title}</b><small>${tag}</small></span>
          <span class="net-number">${fmt(n.input)} <span class="muted">/ ${fmt(n.limit)}</span></span>
          ${bar(n)}
          <span class="net-meta"><span>${duration(n.ms)} · ${n.steps} 步</span><b>${pressure(n)}</b></span>
        </button>
        ${nested.length ? `<div class="net-children">${nested.map(tree).join('')}</div>` : ''}
      </div>`
    }
    function details(n, groups = n.id === data.id ? legend : []) {
      const parent = byId.get(n.parent)
      const rows = groups.length
        ? groups.map(c => `<span>${swatch(c.color)}${c.name} ≈${fmt(c.amount)} (${Math.round(c.amount / n.input * 100)}%)</span>`).join('')
        : `<span>输入 ${fmt(n.input)}</span><span>窗口 ${fmt(n.limit)}</span>`
      return `<div class="net-name"><i class="net-state net-${n.status}"></i><b>${esc(n.title)}</b><small>${phases[n.status]}</small>
        ${n.id === data.id ? '' : `<button class="net-open" data-thread="${esc(n.id)}">打开会话</button>`}</div>
        <div class="muted">${fmt(n.input)} / ${fmt(n.limit)} · ${pressure(n)} · ${n.steps} 步 · 累计 ${fmt(n.total)} · ${duration(n.ms)}</div>
        <div class="net-parts">${rows}</div>
        <b>配置</b><div class="muted">${esc(n.model || '未记录模型')}${n.effort?' (' + esc(n.effort) + ')':''}</div>
        ${parent ? `<div class="muted">上级 ${esc(parent.title)} · 交互 ${n.messages} 次</div>` : ''}
        <button class="net-open" data-net-locate="${esc(n.id)}">在团队时间线定位</button>`
    }
    const oldTree = container.querySelector('.net-tree')
    const hint = nodes.length === 1 && !missing ? '还没有子 Agent。委派任务后，这里会显示协作关系。'
      : '节点显示末次输入与窗口上限，运行状态依据最近 5 分钟的日志。'
    container.innerHTML = `<div class="card-head">
      <h2>${icon} Agent 网络</h2><span class="muted net-hint">点击节点切换会话</span>
      <div class="seg"><button type="button" data-view="all" class="${runningOnly?'':'on'}">全部 ${nodes.length}</button><button type="button" data-view="running" class="${runningOnly?'on':''}">运行中 ${running.length}</button></div>
    </div>
    <div class="net-summary"><span>${selected.length} 个 Agent</span><span>${running.length} 个运行中</span>
      <span title="各线程末次请求输入相加，包含共享历史">上下文合计 ${known.length ? fmt(allInput) : '—'}</span>
      ${missing ? `<span>${missing} 个关联日志不可用</span>` : ''}</div>
    <div class="net-legend">${legend.map(c => `<span>${swatch(c.color)}${c.name}</span>`).join('')}<span>${swatch('var(--line)')}空闲窗口</span></div>
    ${selected.length ? `<div class="net-layout">
      <div class="net-tree ${selected.length === 1?'net-alone':selected.length===2 && !runningOnly?'net-pair':''}">${(children.get(null) || []).map(tree).join('')}</div>
      <div class="net-info">${details(selected.includes(current) ? current : selected[0])}</div>
    </div>` : '<div class="empty">暂无运行中的 Agent</div>'}
    <div class="muted net-caption"><label><input type="checkbox" data-default-running ${defaultRunning?'checked':''}> 新会话默认只看运行中</label>${hint}</div>`
    container.querySelector('[data-default-running]').onchange = event => {
      defaultRunning = event.target.checked
      try { localStorage.setItem(preference, String(defaultRunning)) } catch { /* 本面板内继续生效 */ }
    }

    const treeArea = container.querySelector('.net-tree')
    if (treeArea && oldTree) {
      treeArea.scrollTop = oldTree.scrollTop
      treeArea.scrollLeft = oldTree.scrollLeft
    }
    const info = container.querySelector('.net-info')
    const cards = [...container.querySelectorAll('.net-node')]
    let detailId = (selected.includes(current) ? current : selected[0])?.id
    let inspected, timer
    function show(key) {
      if (!key || !info || key === detailId) return
      const node = byId.get(key)
      if (!node) return
      detailId = key
      info.innerHTML = details(node)
    }
    link.network = (ids, preferred) => {
      link.highlighted = ids
      const related = new Set(ids)
      for (const card of cards) card.classList.toggle('net-related',related.has(card.dataset.thread))
      info?.classList.toggle('net-related',ids.length > 0)
      if (!inspected) show(byId.has(preferred) ? preferred : ids.find(id=>byId.has(id)))
    }
    if (link.highlighted) link.network(link.highlighted)
    function preview(e) {
      const button = e.target.closest('.net-node')
      if (!button || !info || inspected === button) return
      clearTimeout(timer)
      inspected?.classList.remove('net-preview')
      inspected = button
      button.classList.add('net-preview')
      const node = byId.get(button.dataset.thread)
      show(node.id)
      link.pulse?.(node.id)
      if (node.id === data.id) return
      timer = setTimeout(async () => {
        if (!button.isConnected) return
        try {
          const usage = await window.queryLens({op:'agent',id:node.id})
          if (inspected !== button || !button.isConnected || !usage.input) return
          const updated = {...node,input:usage.input}
          const bands = legendFor(usage.parts)
          button.querySelector('.net-meter').outerHTML = bar(updated,bands)
          info.querySelector('.net-parts').innerHTML = bands.map(c =>
            `<span>${swatch(c.color)}${c.name} ≈${fmt(c.amount)} (${Math.round(c.amount/usage.input*100)}%)</span>`).join('')
        } catch { /* 分类暂不可用时，保留节点摘要中的实测值。 */ }
      },120)
    }
    container.onmouseover = preview
    container.onfocusin = preview
    function clear(e) {
      if (!inspected || inspected.contains(e.relatedTarget) || info.contains(e.relatedTarget)) return
      clearTimeout(timer)
      inspected.classList.remove('net-preview')
      inspected = null
      link.pulse?.(null)
    }
    container.onmouseout = clear
    container.onfocusout = clear
    container.onclick = event => {
      const button = event.target.closest('button')
      if (!button) return
      if (button.dataset.view) {
        runningOnly = button.dataset.view === 'running'
        paint(container, data, network, openSession, link)
        window.showTeamRefreshError()
      } else if (button.dataset.netLocate) {
        link.pulse?.(button.dataset.netLocate,true)
      } else if (button.dataset.thread && button.dataset.thread !== data.id) {
        openSession(button.dataset.thread)
      }
    }
  }

  // 提示独立于统计卡和节点内容，同一版本恢复连通时也要清除。
  window.showTeamRefreshError = () => {
    const state = active
    if (!state?.error) return
    for (const root of [document.getElementById('team'), state.section]) {
      let notice = root.querySelector('.net-refresh-error')
      if (!notice) {
        notice = document.createElement('div')
        notice.className = 'net-refresh-error'
        notice.setAttribute('role', 'status')
        notice.innerHTML = '<span></span><button type="button">重试</button>'
        root.firstElementChild.after(notice)
        notice.querySelector('button').onclick = () => refresh(state)
      }
      const message = state.paintedAt ? '刷新失败 · 保留 ' + state.paintedAt + ' 的数据' : '读取团队失败'
      notice.querySelector('span').textContent = message + ' · ' + state.error
    }
  }

  // 文件卡和团队视图共享同一批请求。仅保留当前会话最新一次团队摘要。
  window.queryTeamNetwork = async id => {
    const state = active
    if (!state || state.id !== id) throw new Error('会话已切换')
    if (!state.job) {
      const args = {op:'network', id, version:state.network?.version}
      state.job = window.queryLens(args, {signal:state.controller.signal}).then(result => {
        if (!result.unchanged) {
          if (!result.nodes?.some(node => node.id === id)) throw new Error('未找到当前 Agent 的日志')
          state.network = result
        }
        return state.network
      }).finally(() => { state.job = null })
    }
    return state.job
  }

  async function refresh(state) {
    if (state !== active || document.hidden || (!state.visible.size && !window.teamFilesVisible?.())) return
    const {section, data, openSession} = state
    try {
      const network = await window.queryTeamNetwork(data.id)
      if (state !== active || data !== state.data) return
      window.refreshTeamFiles?.(data.id, network)
      if (!state.visible.size || document.hidden) return
      state.error = ''
      document.querySelectorAll('.net-refresh-error').forEach(el => el.remove())
      state.paintedAt = new Date().toLocaleTimeString('zh-CN',{hour12:false})
      if (network.version && state.painted === network.version && state.revision === data.version) return
      paint(section, data, network, openSession,state.link)
      window.renderTeam(data, network, openSession,state.link)
      state.painted = network.version
      state.revision = data.version
    } catch (error) {
      if (state !== active || data !== state.data) return
      window.refreshTeamFiles?.(data.id, null, error.message)
      if (!state.visible.size) return
      if (!state.paintedAt) {
        window.renderTeam(data, null, openSession)
        section.innerHTML = '<div class="card-head"><h2>Agent 网络</h2></div>'
      }
      state.error = error.message
      window.showTeamRefreshError()
    }
  }

  window.disposeNetwork = () => {
    if (!active) return
    const {section, observer, controller} = active
    active = null
    observer.disconnect()
    controller.abort()
    section.onclick = section.onmouseover = section.onmouseout = section.onfocusin = section.onfocusout = null
    section.replaceChildren()
    window.renderTeam(null, null)
  }

  window.renderNetwork = (data, openSession) => {
    const section = document.getElementById('network')
    if (!section || !data?.id) return
    // 绘图仅使用末次输入，不让事件处理器保留整份旧会话。
    const last = data.requests.at(-1)
    const summary = {id:data.id, version:data.version, last:last && {input:last.input,parts:last.parts}}
    if (active?.id === data.id) {
      active.data = summary
      return refresh(active)
    }
    window.disposeNetwork()
    runningOnly = defaultRunning
    window.renderTeam(summary)
    section.innerHTML = '<div class="card-head"><h2>Agent 网络</h2></div><div class="empty">正在读取关联会话…</div>'
    const state = active = {
      id:data.id, data:summary, section, openSession, link:{}, visible:new Set(), controller:new AbortController()
    }
    // 两张卡靠近视口时一起读取。进入无请求的团队页时，卡片位于首屏，会立即触发。
    state.observer = new IntersectionObserver(entries => {
      const wasVisible = state.visible.size
      for (const entry of entries) {
        if (entry.isIntersecting) state.visible.add(entry.target)
        else state.visible.delete(entry.target)
      }
      if (!wasVisible && state.visible.size) refresh(state)
    }, {rootMargin:'160px 0px'})
    state.observer.observe(document.getElementById('team'))
    state.observer.observe(section)
    document.addEventListener('visibilitychange', () => refresh(state), {signal:state.controller.signal})
  }
})()
