;(() => {
  'use strict'
  const tokenKinds = {
    system: ['系统提示词', '#625cff', '系统与开发者指令、权限及运行环境'],
    definitions: ['工具定义', '#ff9900', '工具说明及可使用的接口清单'],
    user: ['用户消息', '#00c85c', '用户输入的可见文本'],
    injected: ['注入内容', '#b445ff', '项目指令、记忆、压缩摘要和子代理消息'],
    skill: ['技能目录与注入', '#ff6900', '包含目录展示，不能据此认定 Skill 已执行'],
    tools: ['工具调用', '#00b9a6', '输入中的工具调用、返回以及输出中生成的调用参数'],
    thinking: ['模型思考', '#9051ff', '已记录的推理输出，属于输出用量的一部分'],
    reply: ['模型回复', '#ff2990', '历史助手消息，以及扣除已记录推理和工具参数后的输出'],
    other: ['未归因', '#91a1bd', '无法从可见文本归类的输入和压缩输出']
  }
  const timeKinds = {
    wait: ['模型等待', '#2c80ff', '请求准备完毕至第一个可定位的模型内容块'],
    thinking: ['模型思考', '#9051ff', '有起止时间的推理内容块'],
    reply: ['模型回复', '#ff2990', '有起止时间的助手消息'],
    args: ['工具参数 ≈', '#ff9900', '从已记录的最后一个内容块结束，到工具调用发出之间的估算时长'],
    model: ['等待与生成', '#5f60df', '未记录首个内容块的起点，无法分开等待和生成时间'],
    tool: ['工具执行', '#00b9a6', '含派发与等待返回，并发工具时间合并计算'],
    other: ['其他开销', '#91a1bd', '上下文准备、轮次内调度和未细分的时间']
  }
  const symbols = {
    tokens: '<ellipse cx="8" cy="3.5" rx="5.6" ry="2.3"/><path d="M2.4 3.5v9c0 3 11.2 3 11.2 0v-9M2.4 8c0 3 11.2 3 11.2 0"/>',
    timing: '<circle cx="8" cy="8" r="6.4"/><path d="M8 4v4l3 1.6"/>'
  }

  function short(n) {
    if (n < 1000) return String(n)
    const power = Math.min(3, Math.floor(Math.log10(n) / 3))
    return (n / 1000 ** power).toFixed(1) + ['','k','M','B'][power]
  }
  function duration(ms) {
    if (ms === 0) return '0'
    if (ms < 1000) return Math.round(ms) + 'ms'
    if (ms < 59950) return (ms / 1000).toFixed(1) + 's'
    const seconds = Math.round(ms / 1000)
    if (seconds >= 3600) return Math.floor(seconds / 3600) + 'h' + Math.floor(seconds % 3600 / 60) + 'm'
    return Math.floor(seconds / 60) + 'm' + seconds % 60 + 's'
  }
  const number = n => n.toLocaleString('en-US')
  const percent = n => n > 0 && n < 0.1 ? '&lt;0.1%' : n.toFixed(1) + '%'

  function donut(kinds, totals, sum, counts) {
    const timing = !!counts
    let offset = 0, arcs = '', rows = ''
    for (const [key,[title,color,note]] of Object.entries(kinds)) {
      const value = totals[key] || 0
      if (!value) continue
      const portion = 100 * value / sum
      const subtitle = timing ? duration(value) + ' · ' + counts[key] + ' 次请求' : '≈' + short(value)
      const hint = title + ' · ' + number(value) + (timing ? ' ms' : ' Token') + '。' + note
      const width = Math.max(portion * 0.92, portion - 0.45)
      arcs += `<circle data-stat="${key}" cx="50" cy="50" r="44" pathLength="100" fill="none" stroke="${color}" stroke-width="10"
        stroke-dasharray="${width} ${100-width}" stroke-dashoffset="-${offset}" transform="rotate(-90 50 50)"><title>${hint}</title></circle>`
      offset += portion
      rows += `<div class="stat-row" data-stat="${key}" title="${hint}"><i style="background:${color}"></i>
        <div><b>${title}</b><small>${subtitle}</small></div><strong>${percent(portion)}</strong></div>`
    }
    const main = timing ? duration(sum) : short(sum)
    const tip = timing ? '已记录的轮次内时长相加，排除轮次间空闲。' : '全会话累计输入和输出，历史重放重复计入。分类为估算。'
    return `<div class="stat-content"><div class="stat-ring" title="${number(sum)} ${timing?'ms':'Token'}。${tip}">
      <svg viewBox="0 0 100 100" aria-hidden="true">${arcs}</svg>
      <div><b>${main}</b><small>${timing?'活跃时长':'Token 用量'}</small></div></div>
      <div class="stat-legend">${rows}</div></div>`
  }

  function highlightStat(box, key) {
    if (box.dataset.highlight === key) return
    box.dataset.highlight = key
    for (const el of box.querySelectorAll('[data-stat]')) {
      el.classList.toggle('stat-match', el.dataset.stat === key)
    }
  }

  for (const id of ['tokens', 'timing']) {
    const box = document.getElementById(id)
    box.addEventListener('pointerover', e => {
      if (e.target.closest('.stat-timeline button')) return
      highlightStat(box, e.target.closest('[data-stat]')?.dataset.stat || '')
    })
    box.addEventListener('pointerleave', () => highlightStat(box, ''))
  }

  // 提示固定在对应色块上方，不跟随图例内的鼠标微移。
  function showTip(host, anchor, [label, color], amount, caption, center) {
    let tip = host.querySelector('.stat-tip')
    if (!tip) {
      tip = document.createElement('div')
      tip.className = 'stat-tip'
      tip.setAttribute('role', 'tooltip')
      host.append(tip)
    }
    tip.innerHTML = `<div><i class="dot" style="background:${color}"></i>${label}<b>${amount}</b></div><small>${caption}</small>`
    const bounds = host.getBoundingClientRect()
    const rect = anchor.getBoundingClientRect()
    const x = center ?? rect.left + rect.width / 2
    const left = Math.max(0, Math.min(bounds.width - tip.offsetWidth, x - bounds.left - tip.offsetWidth / 2))
    const above = rect.top - tip.offsetHeight - 6
    tip.style.left = left + 'px'
    tip.style.top = (above < 40 ? rect.bottom + 6 : above) - bounds.top + 'px'
  }

  let contextSource = null
  function highlightContext(source) {
    if (source === contextSource) return
    const key = source?.dataset.category || source?.dataset.part || null
    const previous = contextSource?.closest('#usage,#brief')
    const host = source?.closest('#usage,#brief')
    if (previous && previous !== host) previous.querySelector('.stat-tip')?.remove()
    contextSource = source
    for (const el of document.querySelectorAll('#usage .part, #brief .part, .group[data-group] > summary')) {
      el.classList.toggle('context-match', !!key && (el.dataset.category || el.parentElement.dataset.group) === key)
    }
    for (const el of document.querySelectorAll(':is(#usage,#brief,#browseTitle) .ratio [data-part]')) {
      el.classList.toggle('context-muted', !!key && el.dataset.part !== key)
    }
    window.highlightTimelineCategory?.(key)
    if (!key) return
    const latest = data.requests.at(-1)
    document.querySelector('.windowBar')?.style.setProperty('--used', Math.min(100, latest.input * 100 / (latest.limit || latest.input || 1)) + '%')
    const part = host.querySelector(`.part[data-category="${key}"]`)
    const segment = host.querySelector(`.ratio [data-part="${key}"]`)
    if (!part || !segment) return
    const r = data.requests[part.dataset.req]
    const amount = grouped(r.parts)[key]
    const share = r.input ? Math.round(amount * 100 / r.input) : 0
    showTip(host, segment, colors[key], '≈' + short(amount), share + '% 占已用上下文')
  }

  for (const id of ['usage', 'brief']) {
    const host = document.getElementById(id)
    const inspect = e => highlightContext(e.target.closest('.part, .ratio [data-part]'))
    host.addEventListener('pointerover', inspect)
    host.addEventListener('pointerleave', () => highlightContext(null))
    host.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) inspect(e) })
    host.addEventListener('focusout', () => highlightContext(null))
    host.addEventListener('click', () => highlightContext(null))
  }

  function renderTokens(requests) {
    const totals = Object.create(null)
    const keys = {
      system:'system', definitions:'definitions', user:'user', rules:'injected', memory:'injected',
      summary:'injected', agent:'injected', skill:'skill', catalog:'skill', calls:'tools',
      results:'tools', assistant:'reply', other:'other'
    }
    const add = (key, n) => { totals[key] = (totals[key] || 0) + n }
    let sum = 0, cached = 0, measured = 0
    for (const r of requests) {
      sum += r.input + r.output
      for (const [key,n] of Object.entries(r.parts)) add(keys[key] || 'other', n)
      const reasoning = Math.min(r.output, r.reasoning || 0)
      const call = Math.min(r.timing?.outputCalls || 0, r.output - reasoning)
      add('thinking', reasoning)
      add('tools', call)
      add(r.compact ? 'other' : 'reply', r.output - reasoning - call)
      if (r.cached != null) {
        cached += r.cached
        measured += r.input
      }
    }
    const hit = measured ? (cached / measured * 100).toFixed(2) + '%' : '—'
    const head = heading('tokens','Token 统计','缓存命中 ' + hit,
      '缓存输入 ' + number(cached) + ' / 有缓存记录的输入 ' + number(measured) + '。缓存已经包含在输入中。')
    document.getElementById('tokens').innerHTML = head + (sum ? donut(tokenKinds, totals, sum) : '<div class="empty">暂无用量记录</div>')
  }

  function heading(id, label, value, hint) {
    return `<div class="card-head"><h2><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor"
      stroke-width="1.2" stroke-linejoin="round" aria-hidden="true">${symbols[id]}</svg>${label}</h2>
      <span class="stat-caption" title="${hint}">${value}</span></div>`
  }

  function renderTime(requests, jump) {
    const box = document.getElementById('timing')
    const totals = Object.create(null), counts = Object.create(null)
    let active = 0, model = 0, output = 0, covered = 0
    const sections = []
    for (const r of requests) {
      const t = r.timing
      if (!t?.ms) continue
      covered++
      if (t.modelMs > 0) {
        model += t.modelMs
        output += r.output
      }
      const recorded = new Set()
      for (const [key, ms] of t.spans) {
        totals[key] = (totals[key] || 0) + ms
        recorded.add(key)
        sections.push({key, ms, end:active + ms, r})
        active += ms
      }
      for (const key of recorded) counts[key] = (counts[key] || 0) + 1
    }
    const speed = model ? (output * 1000 / model).toFixed(1) + ' tok/s' : '—'
    const hint = '已计时 ' + covered + ' / ' + requests.length + ' 次请求。输出量除以模型侧时长，包含等待，排除工具执行。'
    box.innerHTML = heading('timing', '耗时统计', '平均吞吐 ' + speed, hint)
    if (!active) {
      box.insertAdjacentHTML('beforeend','<div class="empty">日志没有完整的请求起止时间</div>')
      return
    }
    const ticks = [0,1,2,3,4].map(i => '<span>' + duration(i * active / 4) + '</span>').join('')
    // 每类耗时一层，长会话也只需数个节点即可联动整条时间带。
    const bands = Object.keys(totals).map(key => {
      const stops = sections.filter(s => s.key === key).map(s => {
        const start = (s.end - s.ms) * 100 / active + '%'
        const end = s.end * 100 / active + '%'
        return `transparent ${start},${timeKinds[key][1]} ${start} ${end},transparent ${end}`
      })
      return `<i data-stat="${key}" style="background:linear-gradient(to right,${stops.join(',')})"></i>`
    }).join('')
    const coverage = covered === requests.length ? '' : `<small>计时覆盖 ${covered} / ${requests.length} 次请求</small>`
    box.insertAdjacentHTML('beforeend', donut(timeKinds,totals,active,counts) +
      `<div class="stat-timeline">${coverage}<button type="button" aria-label="按活跃时间定位请求">${bands}</button><div class="stat-ticks">${ticks}</div></div>`)
    const bar = box.querySelector('.stat-timeline button')
    const hit = e => {
      const rect = bar.getBoundingClientRect()
      const at = (e.clientX - rect.left) / rect.width * active
      return sections.find(s => at < s.end) || sections.at(-1)
    }
    let hovered
    bar.onpointermove = e => {
      const section = hit(e)
      if (hovered === section) return
      hovered = section
      const {key, r, ms, end} = section
      const rect = bar.getBoundingClientRect()
      const center = rect.left + (end - ms / 2) / active * rect.width
      highlightStat(box, key)
      showTip(bar.parentElement, bar, timeKinds[key], duration(ms), `第 ${r.turn} 轮 · 第 ${r.seq} 步 · 点击定位`, center)
    }
    bar.onpointerleave = () => {
      hovered = null
      bar.parentElement.querySelector('.stat-tip')?.remove()
      highlightStat(box, '')
    }
    bar.onclick = e => jump(e.detail ? hit(e).r.index : sections.at(-1).r.index)
  }

  window.renderStats = (data, jump) => {
    highlightContext(null)
    for (const id of ['tokens','timing']) document.getElementById(id).dataset.highlight = ''
    renderTokens(data.requests)
    renderTime(data.requests, jump)
  }
})()

