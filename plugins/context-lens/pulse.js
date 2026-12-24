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

  window.createPulse = (id, {nodeName,duration,compact,exact,esc}) => {
    let last, pending, pinned, useActive = true, separate = true
    let observer
    return (panel, nodes, version, filters) => {
      observer?.disconnect()
      const box = panel.querySelector('.pulse')
      const names = new Map(nodes.map(n=>[n.id,nodeName(n)]))
      const name = key => esc(names.get(key) || key)
      const live = () => panel.isConnected && panel.open
      function draw(result) {
        const width = Math.max(100,box.clientWidth-58)
        const count = Math.max(8,Math.min(96,Math.floor(width / 12)))
        const model = window.teamMath.buildPulse(result,id,filters,count,useActive)
        const {buckets,totals,active,covered,missing,untimed,timed,start} = model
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
        const chart = buckets.map((b,i)=>{
          const bars = b.lanes.map((value,k) => `<i class="lane${k}" style="height:${value ? Math.max(1.5,100*value/limits[k]) : 0}%"></i>`)
          const {spawn,compacted} = b
          const hint = `${range(b)}，当前 +${b.lanes[0]}，其他 +${b.lanes[1]}，委派 ${spawn} 次，压缩 ${compacted} 次`
          return `<button data-bin="${i}" aria-label="${hint}" aria-pressed="false" tabindex="${i ? -1 : 0}">
            <span>${bars[0]}</span>
            <em>${spawn ? `<b data-event="spawn" title="委派 ${spawn} 次">↗</b>` : ''}</em>
            <em>${compacted ? `<b data-event="compact" title="压缩 ${compacted} 次">↓</b>` : ''}</em>
            <span>${bars[1]}</span></button>`
        }).join('')
        const perBin = model.duration/buckets.length
        box.innerHTML = `<div class="pulse-top">${label(0,'当前会话')}${label(1,'其他 Agent')}
          <div class="seg"><button data-clock="active" class="${active?'on':''}" ${covered?'':'disabled'}>活跃</button>
          <button data-clock="natural" class="${active?'':'on'}">自然</button></div></div>
          <div class="pulse-top"><small>输入增量（Token）${perBin ? ' · 每格约 '+duration(perBin) : ''}</small>
            <div class="seg"><button data-scale="separate" aria-pressed="${separate}" class="${separate?'on':''}" title="各轨根据自身峰值缩放">独立刻度</button>
            <button data-scale="shared" aria-pressed="${!separate}" class="${separate?'':'on'}" title="用相同柱高比较 Token 数量">统一刻度</button></div></div>
          <div class="pulse-chart">
            <div class="pulse-axis">${axis(0)}<b data-axis="spawn">委派</b><b data-axis="compact">压缩</b>${axis(1)}</div>
            <div class="pulse-grid">${chart}</div>
            <small>${active?'活跃时长':'本地时间'}</small>
            <div class="pulse-ticks">${ticks.map(t=>`<small style="left:${t.position}%">${t.text}</small>`).join('')}</div>
          </div>
          <div class="pulse-detail"></div>
          ${notes.length ? `<p class="team-warning">${notes.join(' · ')}</p>` : ''}
          <p>${active?'活跃时长跳过全队空闲时段。':'本地时间保留空闲时段。'}${separate?'两轨分别缩放，切换统一刻度可直接比较柱高。':''}按 Agent 首步输入与后续正增量求和，峰值并行数按全队计算。</p>`
        const grid = box.querySelector('.pulse-grid'), detail = box.querySelector('.pulse-detail')
        const columns = [...grid.children]
        const selected = () => pinned == null ? null : model.indexOf(pinned)
        let shown
        function display(index) {
          if (shown === index && detail.childElementCount) return
          shown = index
          columns.forEach((b,i) => {
            b.classList.toggle('highlight',i === index)
            b.setAttribute('aria-pressed',String(pinned != null && i === index))
          })
          const bin = buckets[index]
          if (!bin) {
            detail.innerHTML = `<div class="team-sub"><b>${timed ? '输入增量 +'+exact(totals[0]+totals[1]) : '没有可定位的输入记录'}</b>
              <small>${timed} 步 · ${active?'活跃':'跨度'} ${duration(model.duration)} · 悬停查看，点击固定</small></div>`
            return
          }
          const rows = [...bin.agents].sort((a,b)=>b.delta-a.delta)
          const stamp = time => clock(time,withDate)
          const times = [...bin.events.map(e=>e.time), ...rows.flatMap(r=>[r.first,r.last])]
          const first = Math.min(...times), last = Math.max(...times)
          const recorded = active && times.length ? `<small>日志时刻 ${stamp(first)}${last>first ? ' – '+stamp(last) : ''}</small>` : ''
          const events = [...bin.events].sort((a,b)=>a.time-b.time).map(e => {
            const batch = e.batch ? ' · 第 '+batches.get(e.batch)+' 批' : ''
            const child = names.has(e.child) ? `<button data-team-focus="${esc(e.child)}" title="只看此代理">${name(e.child)}</button>` : name(e.child)
            const action = e.kind === 'spawn' ? '↗ 委派'+batch+' '+child : '↓ 压缩上下文'
            return `<div class="pulse-event">${stamp(e.time)} · ${name(e.id)} ${action}</div>`
          })
          detail.innerHTML = `<div class="team-sub"><b>${range(bin)} · +${exact(bin.lanes[0]+bin.lanes[1])}</b>
            <small>峰值并行 ${bin.peak || '—'}</small>${pinned != null ? '<button data-unpin>取消固定</button>' : ''}</div>
            <div class="pulse-info">${recorded}${bin.spawn ? `<b data-axis="spawn">↗ 委派 ${bin.spawn}</b>` : ''}
              ${bin.compacted ? `<b data-axis="compact">↓ 压缩 ${bin.compacted}</b>` : ''}</div>
            <div class="pulse-records">${events.join('')}${rows.map(r=>`<div class="pulse-agent">
              <span><i class="pulse-dot lane${r.id===id?0:1}"></i>${name(r.id)}${r.inherited?' · 含继承起点':''}
              <small>${stamp(r.first)}${r.last===r.first?'':' – '+stamp(r.last)} · ${r.steps} 步</small></span>
              <b>+${exact(r.delta)}</b>${document.querySelector('#files .card-head') ? `<button data-files-for="${esc(r.id)}">文件</button>` : ''}</div>`).join('')}
              ${!rows.length && !events.length ? '<small>该时段没有匹配的记录</small>' : ''}</div>`
        }
        function lock(index,kind) {
          const bin = buckets[index]
          if (bin && !bin.agents.length && !bin.events.length) return
          // 按真实记录时间定位，追加请求或切换时间刻度后仍能找回同一活动。
          const marker = bin?.events.find(e=>e.kind===kind) ?? bin?.events[0]
          pinned = !bin || selected() === index ? null : marker?.time ?? bin.agents[0].first
          shown = undefined
          display(selected())
        }
        grid.onpointerover = e => {
          const b = e.target.closest('[data-bin]')
          if (b && pinned == null) display(Number(b.dataset.bin))
        }
        grid.onpointerleave = () => display(selected())
        grid.onfocusin = e => { if (pinned == null) display(Number(e.target.dataset.bin)) }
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
          } else if (attrs.scale) {
            separate = attrs.scale === 'separate'
            draw(result)
          } else if (attrs.filesFor) window.focusTeamFiles?.(attrs.filesFor)
          else if (attrs.bin != null) lock(Number(attrs.bin),e.target.dataset.event)
          else if (attrs.unpin != null) lock(null)
        }
        const previous = buckets[selected()]
        if (!previous?.agents.length && !previous?.events.length) pinned = null
        display(selected())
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
