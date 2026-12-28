;(() => {
  const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const exact = n => n == null ? '—' : n.toLocaleString('en-US')
  const compact = n => n == null ? '—' : n < 10000 ? exact(n) : n < 1e6 ? (n/1000).toFixed(1)+'k' : (n/1e6).toFixed(2)+'M'
  const percent = n => n == null ? '—' : (100*n).toFixed(1)+'%'
  const sum = rows => window.teamMath.sumUsage(rows)
  const byTotal = (a,b) => (b.total || 0) - (a.total || 0)
  const metrics = {input:'输入', cached:'缓存输入', uncached:'非缓存输入', output:'输出', reasoning:'推理输出', total:'总 Token'}
  const icon = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M1 2v12h14M4 12V8m4 4V3m4 9V6"/></svg>'
  const nodeName = n => n.displayName || (!n.parent ? '主 Agent' : n.path?.replace(/^\/root\//,'') || n.title || n.id.slice(-6))
  const label = value => String(value || '未记录')
  function duration(ms) {
    if (ms == null) return '—'
    if (ms < 1000) return Math.round(ms)+'ms'
    if (ms < 60000) return +(ms/1000).toFixed(1)+'s'
    const minutes = Math.floor(ms/60000)
    return minutes < 60 ? minutes+'m '+Math.floor(ms%60000/1000)+'s' : Math.floor(minutes/60)+'h '+minutes%60+'m'
  }
  function meter(parts, total) {
    return `<div class="team-meter">${parts.map(([name,n,color]) =>
      n > 0 && total > 0 ? `<i style="width:${100*n/total}%;background:${color}" title="${name} · ${percent(n/total)}"></i>` : '').join('')}</div>`
  }
  function number(name,value,hint) {
    return `<div title="${esc(hint || name)}"><small>${name}</small><b>${value}</b></div>`
  }
  function tokenCards(usage) {
    return `<div class="team-stats">${Object.entries(metrics).map(([key,name]) =>
      number(name,compact(usage[key]),name+' '+exact(usage[key]))).join('')}</div>`
  }
  function options(values,all,selected) {
    return [[ '', all ], ...values].map(([value,name]) =>
      `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(name)}</option>`).join('')
  }

  function distribution(rows,total) {
    const buckets = new Map()
    for (const row of rows) {
      const key = dimension === 'both' ? JSON.stringify([row.model,row.effort]) : row[dimension]
      if (!buckets.has(key)) buckets.set(key,[])
      buckets.get(key).push(row)
    }
    const entries = Array.from(buckets.values(),group => ({...sum(group),model:group[0].model,effort:group[0].effort})).sort(byTotal)
    const tabs = Object.entries({both:'交叉', model:'模型', effort:'推理强度'}).map(([mode,name])=>
      `<button data-team-mode="${mode}" class="${dimension===mode?'on':''}" aria-pressed="${dimension===mode}">${name}</button>`).join('')
    return `<div class="team-sub"><div class="seg">${tabs}</div><small>总消耗占比 · 点击筛选</small></div>
      <div class="team-scroll">${entries.map(row=>{
        const ratio = total > 0 && row.total != null ? row.total/total : null
        const model = dimension==='effort' ? '' : row.model
        const effort = dimension==='model' ? '' : row.effort
        const hint = Object.entries(metrics).map(([key,name])=>name+' '+exact(row[key])).join(' · ')
        return `<button class="team-dist" data-team-model="${esc(model)}" data-team-effort="${esc(effort)}" title="${esc([model,effort,hint].filter(Boolean).join(' · '))}">
          <span class="team-model">${esc(model || effort)}</span><small>${dimension === 'both' ? esc(effort) : ''}</small><span>${exact(row.steps)} 步</span>
          <b>${compact(row.total)}</b><span>${percent(ratio)}</span>
          ${meter([['总消耗',row.total,'var(--blue)']],total)}</button>`
      }).join('')}</div>`
  }

  function runtime(network) {
    const t = network.efficiency
    if (!t.spanMs) return '<div class="team-sub"><b>运行效率</b><small>整个团队</small></div><p>暂无可计算运行时长的区间。未结束任务只统计到最后一次已知活动。</p>'
    const incomplete = network.nodes.reduce((n,node)=>n+(node.incomplete || 0),0)
    return `<div class="team-sub"><b>运行效率</b><small>整个团队 · 不随筛选变化</small></div>
      <div class="team-times">
        ${number('实际运行',duration(t.wallMs),'至少一个 Agent 运行的时间，共 '+exact(t.wallMs)+' ms')}
        ${number('累计运行',duration(t.agentMs),'各 Agent 运行时间相加，共 '+exact(t.agentMs)+' ms')}
        ${number('并行重叠',duration(t.overlapMs),'至少两个 Agent 同时运行的时间，共 '+exact(t.overlapMs)+' ms')}
        ${number('平均并行度',t.parallelism==null?'—':t.parallelism.toFixed(2)+'×','累计运行 ÷ 实际运行')}
        ${number('峰值并行数',exact(t.peak),'同时运行的 Agent 数量峰值')}
        ${number('时间利用率',percent(t.utilization),'实际运行 ÷ 首尾跨度')}
      </div>
      ${meter([['单独运行',t.wallMs-t.overlapMs,'var(--blue)'],['并行运行',t.overlapMs,'var(--green)'],['空闲',t.spanMs-t.wallMs,'var(--line)']],t.spanMs)}
      <div class="team-key"><span>跨度 ${duration(t.spanMs)}</span><span><i style="background:var(--blue)"></i>单独运行</span><span><i style="background:var(--green)"></i>并行运行</span><span><i style="background:var(--line)"></i>空闲</span></div>
      ${incomplete ? `<small>${incomplete} 个区间记录不完整，未结束任务统计到最后一次已知活动。</small>` : ''}`
  }

  function agentList(entries,id) {
    return `<details data-team-panel="agents"><summary>Agent 明细 <small>${entries.length} 个 · 运行时间按节点全程统计</small></summary>
      <div class="team-scroll">${entries.map(({node,usage})=>`
        <details data-team-node="${esc(node.id)}"><summary title="${esc(node.title)}">
          <b>${esc(nodeName(node))}</b><small>${exact(usage.steps)} 步</small><span>${node.ms ? duration(node.ms) : '—'}</span><strong>${compact(usage.total)}</strong>
        </summary>
        ${tokenCards(usage)}
        <div class="team-sub"><small>${esc(node.title || '')}${usage.partial?' · 数据不完整':''}</small>
        <button data-team-focus="${node.parent ? esc(node.id) : 'main'}">只看此代理</button>
        ${node.id===id?'<small>当前会话</small>':`<button data-team-open="${esc(node.id)}">打开会话</button>`}</div>
        </details>`).join('') || '<small>当前筛选没有匹配的记录</small>'}</div></details>`
  }

  function duplicateView(result,nodes) {
    const names = new Map(nodes.map(n=>[n.id,esc(nodeName(n))]))
    const name = id => names.get(id) || esc(id)
    return `<div class="team-times">
      ${number('继承上下文',compact(result.inherited),exact(result.inherited))}
      ${number('线程内重复',compact(result.repeated),exact(result.repeated))}
      ${number('跨线程重复',compact(result.cross),exact(result.cross))}
      </div>
      <p>用 o200k_base 估算完全相同的可见输入块，排除压缩重放。每个线程内同一继承块只计一份，再次输入计入线程内重复。跨线程只计首份以外的副本。配对中的继承匹配表示至少一方继承了该块。各项可能重合，不可相加或直接换算为额外费用。${result.partial?' 仅展示可分析的部分记录。':''}</p>
      <div class="team-scroll">${result.pairs.map(pair=>`<div class="team-pair">
        <b>${name(pair.a)} ↔ ${name(pair.b)}</b>
        <span>${exact(pair.blocks)} 块 · ≈ ${exact(pair.tokens)} Token</span>
        <small>继承匹配 ≈ ${exact(pair.inherited)}</small></div>`).join('') || '<small>未发现跨 Agent 共有文本块</small>'}</div>`
  }

  const defaults = {agent:'',model:'',effort:''}
  let thread, filters, duplicateJob, dimension, pulse
  window.renderTeam = (data,network,openSession,link) => {
    const root = document.getElementById('team')
    if (!root) return
    if (!network?.nodes?.length) {
      root.onclick = root.onchange = null
      if (!data) {
        thread = filters = duplicateJob = pulse = null
        root.replaceChildren()
        return
      }
      root.innerHTML = '<h2>团队统计</h2><small>' + (network === undefined ? '正在读取团队数据…' : '暂无可用的团队数据') + '</small>'
      return
    }
    if (thread !== data.id) {
      thread = data.id
      filters = {...defaults}
      dimension = 'both'
      pulse = window.createPulse(data.id, {nodeName, duration, compact, exact, esc})
      duplicateJob = null
      root.replaceChildren()
    }
    const counts = new Map()
    for (const node of network.nodes) {
      const name = nodeName(node)
      counts.set(name, (counts.get(name) || 0) + 1)
    }
    const nodes = network.nodes.map(node => counts.get(nodeName(node)) > 1
      ? {...node, displayName:nodeName(node)+' · '+node.id.slice(-6)} : node)
    const agents = [['main',nodeName(nodes[0])],['children','所有子 Agent'],...nodes.filter(n=>n.parent).map(n=>[n.id,nodeName(n)])]
    const allRows = nodes.flatMap(n=>n.groups)
    const values = key => Array.from(new Set(allRows.map(row=>label(row[key]))),name=>[name,name])
    const choices = {agent:agents,model:values('model'),effort:values('effort')}
    for (const key in filters) {
      if (!choices[key].some(([value])=>value===filters[key])) filters[key] = ''
    }

    // 只有用户展开分析时才读取可见文本。筛选仅改变用量，不触发重复扫描。
    const version = network.version ?? JSON.stringify([network.missing, nodes.map(n=>[n.id,n.fileVersion])])
    async function loadDuplicates(panel) {
      if (!panel.open || !panel.isConnected) return
      const box = panel.querySelector('.team-duplicates')
      if (duplicateJob?.version !== version) {
        duplicateJob = {version,job:window.queryLens({op:'duplicates',id:data.id})}
      }
      const active = duplicateJob
      box.innerHTML = '<small>正在匹配可见上下文…</small>'
      try {
        const result = await active.job
        if (box.isConnected) box.innerHTML = duplicateView(result,nodes)
      } catch (error) {
        if (duplicateJob === active) duplicateJob = null
        if (box.isConnected) box.innerHTML = `<small>${esc(error.message)}</small> <button data-team-retry>重试</button>`
      }
    }

    function paint() {
      const expanded = [...root.querySelectorAll('details[open]')].map(el=>el.dataset.teamPanel || el.dataset.teamNode)
      const scroll = [...root.querySelectorAll('.team-scroll')].map(el=>el.scrollTop)
      const entries = []
      const rows = []
      for (const node of nodes) {
        if (filters.agent && filters.agent !== node.id && filters.agent !== (node.parent?'children':'main')) continue
        const selected = node.groups.filter(g=>(!filters.model || label(g.model)===filters.model) && (!filters.effort || label(g.effort)===filters.effort))
        if (!selected.length && (filters.model || filters.effort)) continue
        const usage = filters.model || filters.effort ? sum(selected) : node.usage
        entries.push({node,usage})
        for (const group of selected) rows.push({...group,model:label(group.model),effort:label(group.effort)})
      }
      entries.sort((a,b)=>byTotal(a.usage,b.usage))
      const total = sum(entries.map(e=>e.usage))
      const skipped = nodes.reduce((n,node)=>n+(node.skipped || 0),0)
      const warnings = [network.missing && network.missing+' 个关联日志不可用',skipped && skipped+' 行无法完整解析',total.partial && '仅汇总有记录的字段'].filter(Boolean)
      root.innerHTML = `<div class="card-head"><h2>${icon} 团队统计</h2>
        <small>${entries.length} 个 Agent · ${exact(total.steps)} 步</small><button data-team-reset>重置筛选</button></div>
        <div class="team-filters">${Object.entries({agent:'整个团队',model:'全部模型',effort:'全部强度'}).map(([key,name])=>
          `<select aria-label="${name}" data-team-filter="${key}">${options(choices[key],name,filters[key])}</select>`).join('')}</div>
        ${warnings.length?`<p class="team-warning">${warnings.join(' · ')}</p>`:''}
        <div class="team-overview">
          <div>${rows.length ? tokenCards(total)+distribution(rows,total.total) : '<div class="empty">当前筛选没有匹配的用量记录</div>'}</div>
          <div>${runtime(network)}</div>
        </div>
        <details data-team-panel="pulse"><summary>团队时间线 <small>输入增量 · 当前会话与其他 Agent</small></summary><div class="pulse"></div></details>
        ${agentList(entries,data.id)}
        <details data-team-panel="duplicates"><summary>重复上下文 <small>整个团队 · Token 估算</small></summary><div class="team-duplicates"></div></details>
        <details data-team-panel="notes"><summary>指标说明</summary>
          <p>总消耗（Token）= 输入 + 输出。输入包含缓存输入，非缓存输入 = 输入 − 缓存输入。输出包含推理输出。筛选基于每次请求记录的模型与强度，缺失项显示为「—」或「未知」。分项缺失时只加总有数据的请求。旧日志可能按累计快照差分，一步可能包含多次请求。</p>
          <p>按任务起止区间统计，同一代理重叠区间先合并。实际运行是所有区间的并集，累计运行是各代理耗时之和。同时运行至少两个代理的时段只计一次。平均并行度 = 累计运行 ÷ 实际运行。时间利用率 = 实际运行 ÷ 首尾跨度，长时间停顿会降低这一比例。运行区间可能包含等待工具或子代理的时间。</p>
        </details>`
      for (const el of root.querySelectorAll('details')) {
        el.open = expanded.includes(el.dataset.teamPanel || el.dataset.teamNode)
      }
      root.querySelectorAll('.team-scroll').forEach((el,i)=>el.scrollTop = scroll[i] || 0)
      const panel = root.querySelector('[data-team-panel=duplicates]')
      panel.ontoggle = () => loadDuplicates(panel)
      pulse(root.querySelector('[data-team-panel=pulse]'), nodes, version, {...filters},link)
      window.showTeamRefreshError?.()
    }
    root.onchange = event => {
      const key = event.target.dataset.teamFilter
      if (!key) return
      filters[key] = event.target.value
      paint()
      root.querySelector(`[data-team-filter="${key}"]`).focus({preventScroll:true})
    }
    root.onclick = event => {
      const button = event.target.closest('button')
      if (!button) return
      const attrs = button.dataset
      if (attrs.teamOpen && !button.disabled) return openSession(attrs.teamOpen)
      if (attrs.teamRetry != null) return loadDuplicates(button.closest('details'))
      if (attrs.teamReset != null) {
        filters = {...defaults}
        dimension = 'both'
      }
      else if (attrs.teamFocus) filters.agent = attrs.teamFocus
      else if (attrs.teamMode) dimension = attrs.teamMode
      else if (attrs.teamModel != null) {
        if (attrs.teamModel) filters.model = attrs.teamModel
        if (attrs.teamEffort) filters.effort = attrs.teamEffort
      } else return
      paint()
    }
    paint()
  }
})();
