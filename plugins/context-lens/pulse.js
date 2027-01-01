;(() => {
  const pad = n => String(n).padStart(2,'0')
  function clock(time, date, precision = 'second') {
    const d = new Date(Math.round(time))
    const prefix = date ? (d.getMonth()+1)+'/'+d.getDate()+' ' : ''
    const hm = pad(d.getHours())+':'+pad(d.getMinutes())
    const seconds = precision === 'minute' ? '' : ':'+pad(d.getSeconds())
    return prefix+hm+seconds+(precision === 'ms' ? '.'+String(d.getMilliseconds()).padStart(3,'0') : '')
  }

  function elapsed(ms) {
    if (ms < 1000) return Math.round(ms)+'ms'
    if (ms < 60000) return Math.round(ms)/1000+'s'
    const s = Math.round(ms/1000)
    return Math.floor(s/3600)+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60)
  }

  // 使用规则时间间隔，并为两端的实际起止值留足空间。
  function timeTicks(model, width, withDate, duration) {
    const {start,active,duration:span} = model
    if (start == null) return []
    const precision = span < 10000 ? 'ms' : span < 600000 ? 'second' : 'minute'
    function text(offset) {
      if (!active) return clock(start+offset,withDate,precision)
      if (!offset) return '0s'
      if (offset % 3600000 === 0) return offset/3600000+'h'
      if (offset < 3600000 && offset % 60000 === 0) return offset/60000+'m'
      return duration(offset)
    }
    const ticks = [{position:0,text:text(0)}]
    if (!span) return ticks
    const spacing = active ? 74 : (withDate ? 105 : 66) + (precision === 'ms' ? 26 : 0)
    const intervals = [1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,15000,30000,
      60000,120000,300000,600000,900000,1800000,3600000,7200000,10800000,21600000,43200000,86400000]
    const target = span*spacing/width
    const step = intervals.find(n=>n>=target) || Math.ceil(target/86400000)*86400000
    const origin = active ? 0 : start-new Date(start).getTimezoneOffset()*60000
    const margin = active ? 70 : spacing*1.3
    for (let t=step-origin%step; t<span; t+=step) {
      const x = t/span*width
      if (x>=margin && x<=width-margin) ticks.push({position:100*t/span,text:text(t)})
    }
    ticks.push({position:100,text:text(span)})
    return ticks
  }

  function ceiling(value) {
    if (!value) return 0
    const unit = 10**Math.floor(Math.log10(value))
    return Math.ceil([1,1.2,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=value)*unit)
  }

  function tokenLabel(n) {
    if (n >= 1000000) return n/1000000+'M'
    if (n >= 1000) return n/1000+'k'
    return String(n)
  }

  const actions = {spawn:'↗ 委派',report:'↩ 回报',complete:'✓ 完成',compact:'↓ 压缩'}
  const palette = ['#168d78','#a252c8','#c27316','#426fcd','#ca4660','#7d932d','#b9502c','#5557a5','#298ea8']
  const endpoints = event => [event.source,event.target].filter(Boolean)

  window.createPulse = (id, {nodeName,duration,compact,exact,esc}) => {
    let last, pending, pinned, fixed, member, networkMember, expanded = false, useActive = true, separate = true
    const colors = new Map()
    let observer, layerColors = new Map()
    return (panel, nodes, version, filters, link) => {
      observer?.disconnect()
      const box = panel.querySelector('.pulse')
      const names = new Map(nodes.map(n=>[n.id,nodeName(n)]))
      for (const node of nodes) {
        if (node.id !== id && !colors.has(node.id)) colors.set(node.id,palette[colors.size%palette.length])
      }
      const name = key => esc(names.get(key) || key)
      const live = () => panel.isConnected && panel.open
      let previewMember
      if (link) link.pulse = (key, lock = false) => {
        if (lock) {
          member = member === key ? null : key
          fixed = pinned = null
          networkMember = null
          if (!panel.open) panel.open = true
          else load()
          panel.scrollIntoView({block:'nearest'})
        } else {
          networkMember = key
          previewMember?.(key)
        }
      }
      function draw(result) {
        const width = Math.max(100,box.clientWidth-58)
        const count = Math.max(8,Math.min(96,Math.floor(width / 12)))
        const model = window.teamMath.buildPulse(result,id,filters,count,useActive)
        const {buckets,totals,members,eventBins,untimedEvents,active,covered,missing,untimed,timed,start} = model
        const eventById = new Map([...buckets.flatMap(b=>b.events),...untimedEvents].map(event=>[event.eventId,event]))
        if (fixed && !eventById.has(fixed)) fixed = null
        const memberTotals = new Map(members.map(row=>[row.id,row]))
        const priority = new Set(fixed ? endpoints(eventById.get(fixed)) : member ? [member] : [])
        const ranked = [...members].sort((a,b)=>Number(priority.has(b.id))-Number(priority.has(a.id)) || b.delta-a.delta)
        const layers = ranked.slice(0,5)
        const visibleMembers = new Set(layers.map(row=>row.id))
        const groupedMembers = ranked.length-layers.length
        // 保留仍可见的成员颜色。新加入的可见层与现有层颜色冲突时使用空闲颜色。
        const visibleColors = new Map([...layerColors].filter(([key])=>visibleMembers.has(key)))
        const usedColors = new Set(visibleColors.values())
        for (const {id:key} of layers) {
          if (visibleColors.has(key)) continue
          const preferred = colors.get(key)
          const color = preferred && !usedColors.has(preferred) ? preferred : palette.find(color=>!usedColors.has(color))
          visibleColors.set(key,color)
          usedColors.add(color)
        }
        layerColors = visibleColors
        const memberColor = key => layerColors.get(key) || colors.get(key) || palette[0]
        const withDate = start != null && new Date(start).toDateString() !== new Date(model.end).toDateString()
        const ticks = timeTicks(model,width,!active && withDate,duration)
        const peaks = totals.map((_,k)=>ceiling(Math.max(...buckets.map(b=>b.lanes[k]))))
        const limits = separate ? peaks : peaks.map(()=>Math.max(...peaks))
        const axis = k => {
          const max = limits[k]
          const middle = max > 1 ? tokenLabel(max/2) : ''
          return `<div class="pulse-y"><span>${max ? tokenLabel(max) : ''}</span><span>${middle}</span><span>0</span></div>`
        }
        const label = (i,text) => `<span><i class="pulse-dot lane${i}"></i>${text} <b title="${exact(totals[i])}">+${compact(totals[i])}</b></span>`
        const notes = [missing && missing+' 步缺少输入', untimed && untimed+' 步缺少时间',
          result.missing && result.missing+' 个关联日志缺失', !covered && '活动区间不完整，使用自然时间'].filter(Boolean)
        const range = b => {
          if (start == null) return '无时间记录'
          const format = active ? elapsed : t=>clock(start+t,withDate,b.to-b.from<1000?'ms':'second')
          return (active ? '累计活跃 ' : '本地时间 ') + format(b.from) + (b.to>b.from ? ' – '+format(b.to) : '')
        }
        const batches = new Map()
        for (const bucket of buckets) {
          for (const event of bucket.events) {
            if (event.batch && !batches.has(event.batch)) batches.set(event.batch, batches.size+1)
          }
        }
        const stamp = time => Number.isFinite(time) ? clock(time,withDate,'ms') : '未记录时间'
        const dot = key => key === id ? '<i class="pulse-dot lane0"></i>'
          : expanded ? `<i class="pulse-dot" style="background:${memberColor(key)}"></i>` : '<i class="pulse-dot lane1"></i>'
        const memberButton = key => `<button data-member="${esc(key)}" aria-pressed="${member===key}">${dot(key)}${name(key)}</button>`
        const open = key => `<button data-team-open="${esc(key)}" ${!names.has(key) || key===id ? 'disabled' : ''}>${key===id?'当前会话':names.has(key)?'打开会话':'会话不可用'}</button>`
        function eventRow(event) {
          const batch = event.batch && batches.has(event.batch) ? ' · 第 '+batches.get(event.batch)+' 批' : ''
          const direction = name(event.source)+(event.target ? ' → '+name(event.target) : '')
          return `<div class="pulse-event" data-rel="${esc(event.eventId)}">
            <button data-event-id="${esc(event.eventId)}" aria-pressed="${fixed===event.eventId}">
              <span class="pulse-event-head"><b data-event="${event.kind}">${actions[event.kind]}</b><span>${direction}</span></span>
              <small>${stamp(event.time)}${batch}${event.summary ? ' · '+esc(event.summary) : ''}</small></button>
            <div class="pulse-links">${event.target ? endpoints(event).map(key=>`<span>${name(key)} ${open(key)}</span>`).join('') : open(event.source)}</div></div>`
        }
        function otherBar(bucket) {
          const values = new Map(bucket.agents.map(row=>[row.id,row.delta]))
          const total = bucket.lanes[1]
          if (!expanded || !total) return ''
          let remaining = total
          const stack = layers.map(({id:key})=>{
            const value = values.get(key) || 0
            remaining -= value
            return value ? `<i data-layer="${esc(key)}" style="height:${100*value/total}%;background:${memberColor(key)}"></i>` : ''
          }).join('')
          return stack+(remaining ? `<i class="pulse-rest" style="height:${100*remaining/total}%"></i>` : '')
        }
        const chart = buckets.map((b,i)=>{
          const height = k => b.lanes[k] ? Math.max(1.5,100*b.lanes[k]/limits[k]) : 0
          const marker = (kind,n) => `<em>${n ? `<b data-event="${kind}" title="${actions[kind]} ${n} 次">${actions[kind].split(' ')[0]}</b>` : ''}</em>`
          const {spawn,report,complete,compacted} = b
          const hint = `${range(b)}，当前 +${b.lanes[0]}，其他 +${b.lanes[1]}，委派 ${spawn} 次，压缩 ${compacted} 次，回报 ${report} 次，完成 ${complete} 次`
          return `<button data-bin="${i}" aria-label="${hint}" aria-pressed="false" tabindex="${i ? -1 : 0}">
            <span><i class="lane0" style="height:${height(0)}%"></i></span>
            ${marker('spawn',spawn)}${marker('report',report)}${marker('complete',complete)}${marker('compact',compacted)}
            <span>${expanded ? `<div class="pulse-stack" style="height:${height(1)}%">${otherBar(b)}</div>`
              : `<i class="lane1" style="height:${height(1)}%"></i>`}</span></button>`
        }).join('')
        const perBin = model.duration/buckets.length
        box.innerHTML = `<div class="pulse-top">${label(0,'当前会话')}${label(1,'其他 Agent')}
          <div class="seg"><button data-clock="active" class="${active?'on':''}" ${covered?'':'disabled'}>活跃</button>
          <button data-clock="natural" class="${active?'':'on'}">自然</button></div></div>
          <div class="pulse-top"><small>输入增量（Token）${perBin ? ' · 每格约 '+duration(perBin) : ''}</small>
            <button data-layers aria-pressed="${expanded}" ${members.length ? '' : 'disabled'}>${expanded?'合并其他 Agent':'展开其他 Agent'}</button>
            <div class="seg"><button data-scale="separate" aria-pressed="${separate}" class="${separate?'on':''}" title="各轨根据自身峰值缩放">独立刻度</button>
            <button data-scale="shared" aria-pressed="${!separate}" class="${separate?'':'on'}" title="用相同柱高比较 Token 数量">统一刻度</button></div></div>
          <div class="pulse-chart">
            <div class="pulse-axis">${axis(0)}<b data-event="spawn">委派</b><b data-event="report">回报</b>
              <b data-event="complete">完成</b><b data-event="compact">压缩</b>${axis(1)}</div>
            <div class="pulse-grid">${chart}</div>
            <small>${active?'活跃时长':'本地时间'}</small>
            <div class="pulse-ticks">${ticks.map(t=>`<small style="left:${t.position}%">${t.text}</small>`).join('')}</div>
          </div>
          ${expanded ? `<div class="pulse-top pulse-legend">${layers.map(row=>memberButton(row.id)).join('')}
            ${groupedMembers ? `<span><i class="pulse-dot pulse-rest"></i>其余 ${groupedMembers} 个 Agent</span>` : ''}</div>` : ''}
          <div class="pulse-detail"></div>
          ${notes.length ? `<p class="team-warning">${notes.join(' · ')}</p>` : ''}
          <p>${active?'活跃时长跳过全队空闲时段。':'本地时间保留空闲时段。'}${separate?'两轨分别缩放，切换统一刻度可直接比较柱高。':''}按 Agent 首步输入与后续正增量求和，峰值并行数按全队计算。</p>`
        const grid = box.querySelector('.pulse-grid'), detail = box.querySelector('.pulse-detail')
        const columns = [...grid.children]
        const markers = columns.map(column => column.querySelectorAll('[data-event]'))
        const segments = columns.map(column => column.querySelectorAll('[data-layer]'))
        const selected = () => fixed ? eventBins.get(fixed) : pinned == null ? null : model.indexOf(pinned)
        const isFixed = () => fixed != null || pinned != null || member != null
        let shown
        function indicate({event, key, matches} = {}, notify = true) {
          const persistent = eventById.get(fixed)
          const members = event ? endpoints(event) : key ? [key] : matches?.length ? matches
            : persistent ? endpoints(persistent) : member ? [member] : []
          const keys = new Set(members)
          const eventId = event?.eventId || (!key && !matches?.length && fixed)
          const index = eventBins.get(eventId)
          columns.forEach((column,i)=>{
            const bin = buckets[i]
            const related = index != null ? i === index : keys.size > 0
              && (bin.agents.some(row=>keys.has(row.id)) || bin.gaps.some(id=>keys.has(id))
                || bin.events.some(item=>endpoints(item).some(id=>keys.has(id))))
            column.classList.toggle('pulse-related',related)
            for (const mark of markers[i]) {
              mark.classList.toggle('pulse-match',keys.size > 0 && bin.events.some(item=>item.kind===mark.dataset.event
                && (eventId ? item.eventId===eventId : endpoints(item).some(id=>keys.has(id)))))
            }
            for (const layer of segments[i]) {
              layer.classList.toggle('pulse-match',keys.has(layer.dataset.layer))
            }
          })
          for (const control of box.querySelectorAll?.('[data-member],[data-rel],[data-agent]') || []) {
            const item = eventById.get(control.dataset.rel)
            control.classList.toggle('pulse-match', item
              ? eventId ? item.eventId===eventId : endpoints(item).some(id=>keys.has(id))
              : keys.has(control.dataset.member || control.dataset.agent))
          }
          if (notify) link?.network?.(members,event?.target || key || (!matches?.length && persistent?.target) || members[0])
        }
        previewMember = key => indicate({key},false)
        function agentRow(row,perBin) {
          const delta = perBin || row.timed ? '+'+exact(row.delta) : '—'
          const text = perBin ? `${stamp(row.first)}${row.last===row.first?'':' – '+stamp(row.last)} · ${row.steps} 步`
            : [row.timed+' 步',row.missing && row.missing+' 步缺少输入',row.untimed && row.untimed+' 步缺少时间'].filter(Boolean).join(' · ')
          return `<div class="pulse-agent${perBin && row.delta > 0 ? ' pulse-positive' : ''}" data-agent="${esc(row.id)}">
            <span>${memberButton(row.id)}${row.inherited?' · 含继承起点':''}<small>${text}</small></span>
            <b>${delta}</b>${perBin && globalThis.document?.querySelector('#files .card-head') ? `<button data-files-for="${esc(row.id)}">文件</button>` : ''}</div>`
        }
        const clearButton = () => isFixed() ? '<button data-unpin>取消固定</button>' : ''
        function display(index) {
          if (shown === index && detail.childElementCount) return
          shown = index
          columns.forEach((b,i) => {
            b.classList.toggle('highlight',i === index)
            b.setAttribute('aria-pressed',String(selected() === i))
          })
          const bin = buckets[index]
          if (!bin) {
            detail.innerHTML = `<div class="team-sub"><b>${timed ? '输入增量 +'+exact(totals[0]+totals[1]) : '没有可定位的输入记录'}</b>
              <small>${timed} 步 · ${active?'活跃':'跨度'} ${duration(model.duration)} · 悬停查看，点击固定</small>${clearButton()}</div>
              ${member ? `<small>已固定 ${name(member)}${memberTotals.has(member) || member===id ? '' : ' · 当前筛选没有该成员的输入'}</small>` : ''}
              <div class="pulse-records">${untimedEvents.map(eventRow).join('')}
                ${expanded ? ranked.map(row=>agentRow(row,false)).join('') : ''}</div>`
            return
          }
          const rows = [...bin.agents].sort((a,b)=>b.delta-a.delta)
          const times = [...bin.events.map(e=>e.time), ...rows.flatMap(r=>[r.first,r.last])]
          const first = Math.min(...times), last = Math.max(...times)
          const recorded = active && times.length ? `<small>日志时刻 ${stamp(first)}${last>first ? ' – '+stamp(last) : ''}</small>` : ''
          const events = [...bin.events].sort((a,b)=>a.time-b.time)
          detail.innerHTML = `<div class="team-sub"><b>${range(bin)} · +${exact(bin.lanes[0]+bin.lanes[1])}</b>
            <small>峰值并行 ${bin.peak || '—'}</small>${clearButton()}</div>
            <div class="pulse-info">${recorded}${bin.gaps.length ? `<small>缺少输入 · ${bin.gaps.map(name).join('、')}</small>` : ''}</div>
            <div class="pulse-records">${events.map(eventRow).join('')}${rows.map(row=>agentRow(row,true)).join('')}
              ${!rows.length && !events.length && !bin.gaps.length ? '<small>该时段没有匹配的记录</small>' : ''}</div>`
        }
        function lock(index,kind) {
          const bin = buckets[index]
          if (bin && !bin.agents.length && !bin.events.length && !bin.gaps.length) return
          const hits = kind ? bin?.events.filter(e=>e.kind===kind) : null
          if (hits?.length === 1) return lockEvent(hits[0].eventId)
          // 按真实记录时间定位，追加请求或切换时间刻度后仍能找回同一活动。
          const marker = hits?.[0] ?? bin?.events[0]
          pinned = !bin || (fixed == null && selected() === index) ? null
            : marker?.time ?? bin.agents[0]?.first ?? bin.gapTime
          fixed = member = null
          shown = undefined
          display(selected())
          indicate()
        }
        function lockEvent(key) {
          fixed = fixed === key ? null : key
          member = pinned = null
          if (expanded) {
            draw(result)
            focusControl('eventId',key)
          } else {
            const focus = detail.contains(document.activeElement)
            shown = undefined
            display(selected())
            indicate()
            if (focus) focusControl('eventId',key)
          }
        }
        function focusControl(key,value) {
          const control = [...box.querySelectorAll('button')].find(button=>button.dataset[key]===value)
          ;(control || box.querySelector('[data-bin]'))?.focus({preventScroll:true})
        }
        grid.onpointerover = e => {
          const b = e.target.closest('[data-bin]')
          if (!b) return
          const index = Number(b.dataset.bin)
          if (selected() == null && !fixed) display(index)
          const hits = buckets[index].events.filter(event=>!e.target.dataset.event || e.target.dataset.event===event.kind)
          const key = e.target.dataset.layer
          indicate(hits.length===1 && !key ? {event:hits[0]} : {key,matches:hits.flatMap(endpoints)})
        }
        grid.onpointerleave = () => { display(selected()); indicate() }
        grid.onfocusin = grid.onpointerover
        grid.onfocusout = () => { display(selected()); indicate() }
        grid.onkeydown = e => {
          if (e.key === 'Escape') return lock(null)
          if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
          e.stopPropagation()
          e.preventDefault()
          const next = columns[Number(e.target.dataset.bin)+(e.key==='ArrowRight'?1:-1)]
          if (next) {
            e.target.tabIndex = -1
            next.tabIndex = 0
            next.focus()
          }
        }
        box.onclick = e => {
          const button = e.target.closest('button')
          if (!button) return
          const attrs = button.dataset
          if (attrs.clock) {
            useActive = attrs.clock === 'active'
            draw(result)
            focusControl('clock',attrs.clock)
          } else if (attrs.scale) {
            separate = attrs.scale === 'separate'
            draw(result)
            focusControl('scale',attrs.scale)
          } else if (attrs.layers != null) {
            expanded = !expanded
            draw(result)
            focusControl('layers','')
          } else if (attrs.member) {
            member = member === attrs.member ? null : attrs.member
            fixed = pinned = null
            draw(result)
            focusControl('member',attrs.member)
          } else if (attrs.eventId) {
            lockEvent(attrs.eventId)
          } else if (attrs.filesFor) window.focusTeamFiles?.(attrs.filesFor)
          else if (attrs.bin != null) lock(Number(attrs.bin),e.target.dataset.event)
          else if (attrs.unpin != null) lock(null)
        }
        box.onpointerover = box.onfocusin = e => {
          const row = e.target.closest('[data-rel],[data-member],[data-agent]')
          if (row?.dataset.rel) indicate({event:eventById.get(row.dataset.rel)})
          else if (row) indicate({key:row.dataset.member || row.dataset.agent})
        }
        box.onpointerout = box.onfocusout = e => {
          const row = e.target.closest('[data-rel],[data-member],[data-agent]')
          if (row && !row.contains(e.relatedTarget)) indicate()
        }
        const previous = buckets[selected()]
        if (!previous?.agents.length && !previous?.events.length && !previous?.gaps.length) pinned = null
        display(selected())
        indicate(networkMember ? {key:networkMember} : {}, !networkMember)
      }

      async function load() {
        if (!live()) return
        if (last?.version === version) return draw(last)
        if (!last) box.innerHTML = '<small>正在读取逐步输入…</small>'
        if (pending?.version !== version) {
          pending = {version,job:window.queryLens({op:'pulse',id,version:last?.version})}
        }
        const request = pending
        try {
          const result = await request.job
          if (!live() || request !== pending) return
          if (!result.unchanged) {
            if (!result.nodes.some(n => n.id === id)) throw new Error('未找到当前 Agent 的日志')
            last = result
          }
          draw(last)
        } catch (error) {
          if (!live() || request !== pending) return
          pending = null
          if (last) draw(last)
          else box.replaceChildren()
          const notice = document.createElement('p')
          notice.className = 'team-warning'
          notice.innerHTML = `${last?'保留上次时间线 · ':''}${esc(error.message)} <button>重试</button>`
          notice.querySelector('button').onclick = load
          box.prepend(notice)
        }
      }
      let width = box.clientWidth
      observer = new ResizeObserver((entries,self) => {
        if (!panel.isConnected) return self.disconnect()
        if (live() && last && box.clientWidth !== width) {
          width = box.clientWidth
          draw(last)
        }
      })
      observer.observe(box)
      panel.ontoggle = load
    }
  }
})()
