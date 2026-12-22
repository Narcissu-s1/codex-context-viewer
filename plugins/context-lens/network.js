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

  let generation = 0, lastId, lastSignature, runningOnly = false

  function paint(container, data, network, openSession) {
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
    const currentRequest = data.requests.at(-1)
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
          data-thread="${n.id}" title="${esc(hint)}" aria-label="${title}，${phases[n.status]}，${active?'当前会话':'切换会话'}">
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
        ${n.id === data.id ? '' : `<button class="net-open" data-thread="${n.id}">打开会话</button>`}</div>
        <div class="muted">${fmt(n.input)} / ${fmt(n.limit)} · ${pressure(n)} · ${n.steps} 步 · 累计 ${fmt(n.total)} · ${duration(n.ms)}</div>
        <div class="net-parts">${rows}</div>
        <b>配置</b><div class="muted">${esc(n.model || '未记录模型')}${n.effort?' (' + esc(n.effort) + ')':''}</div>
        ${parent ? `<div class="muted">上级 ${esc(parent.title)} · 交互 ${n.messages} 次</div>` : ''}`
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
    <div class="muted net-caption">${hint}</div>`

    const treeArea = container.querySelector('.net-tree')
    if (treeArea && oldTree) {
      treeArea.scrollTop = oldTree.scrollTop
      treeArea.scrollLeft = oldTree.scrollLeft
    }
    const info = container.querySelector('.net-info')
    let inspected, timer
    function preview(e) {
      const button = e.target.closest('.net-node')
      if (!button || !info || inspected === button) return
      clearTimeout(timer)
      inspected?.classList.remove('net-preview')
      inspected = button
      button.classList.add('net-preview')
      const node = byId.get(button.dataset.thread)
      info.innerHTML = details(node)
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
    container.onclick = event => {
      const button = event.target.closest('button')
      if (!button) return
      if (button.dataset.view) {
        runningOnly = button.dataset.view === 'running'
        paint(container, data, network, openSession)
      } else if (button.dataset.thread && button.dataset.thread !== data.id) {
        openSession(button.dataset.thread)
      }
    }
  }

  window.renderNetwork = async (data, openSession) => {
    const section = document.getElementById('network')
    const ticket = ++generation
    if (!section || !data?.id) return
    if (lastId !== data.id) {
      window.renderTeam(data, null, openSession)
      lastId = data.id
      lastSignature = null
      runningOnly = false
      section.innerHTML = '<div class="card-head"><h2>Agent 网络</h2></div><div class="empty">正在读取关联会话…</div>'
    }
    try {
      const network = await window.queryLens({ op: 'network', id: data.id })
      if (ticket !== generation) return
      window.refreshTeamFiles?.(data.id, network)
      const signature = JSON.stringify(network) + data.version
      if (signature === lastSignature && section.querySelector('.net-summary')) return
      paint(section, data, network, openSession)
      window.renderTeam(data, network, openSession)
      lastSignature = signature
    } catch (error) {
      if (ticket === generation) {
        window.renderTeam(data, null, openSession)
        section.innerHTML = `<div class="card-head"><h2>Agent 网络</h2></div><div class="empty">读取失败 · ${esc(error.message)}</div>`
      }
    }
  }
})();

