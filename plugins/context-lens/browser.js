let dna = false, compare = 'step', changes = 'full', browseTicket = 0
let browserState, savedBrowser, activeCategory = null
const browseList = $('browseList')
const browsePrefs = new Map()
const browseTracks = new Map()
const systemBlocks = new WeakMap()
let browserVisible = false
new IntersectionObserver(([entry]) => {
  browserVisible = entry.isIntersecting
  if (browserVisible && data?.requests.length) renderBrowser(previewIndex ?? browserIndex)
}, {rootMargin:'160px 0px'}).observe($('browser'))

function resetBrowser() {
  ++browseTicket
  filterTurn = 0
  browserState = savedBrowser = null
  browsePrefs.clear()
  browseTracks.clear()
  browseList.replaceChildren()
  browseList.scrollTop = 0
  setBrowserFocus(null)
}
function setBrowserFocus(key) {
  if (key === activeCategory) return
  activeCategory = key
  focusTimelineCategory(key)
  highlightBand(key)
}
function highlightBand(key) {
  for (const part of $('browseTitle').querySelectorAll('[data-band]')) {
    part.classList.toggle('dim', !!key && key !== part.dataset.band)
  }
}
async function openCategory(key, pieceIndex, itemId) {
  dna = false
  $('dna').setAttribute('aria-pressed', 'false')
  changes = 'full'
  modeButtons('changes', changes)
  if (Number.isInteger(pieceIndex)) browsePrefs.delete(key)
  setBrowserFocus(key)
  await renderBrowser(browserIndex, { key, pieceIndex, itemId })
}
function revealEntry(el) {
  const box = browseList.getBoundingClientRect(), item = el.getBoundingClientRect()
  if (item.top < box.top || item.bottom > box.bottom) {
    browseList.scrollTop += item.top - box.top - 4
  }
}

// 将日志当作纯文本解析，只生成固定的排版标签，不加载外部链接、图片或 HTML。
function renderMarkdown(text, blocks) {
  const inline = line => esc(line).replace(/`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g,
    (_, code, bold, strike, italic) => code ? `<code>${code}</code>` : bold ? `<b>${bold}</b>` :
      strike ? `<s>${strike}</s>` : `<i>${italic}</i>`)
  const lines = text.split('\n')
  const html = []
  let paragraph = [], list = '', fence = '', language, start
  function finishCode(end, closed) {
    let code = lines.slice(start, end).join('\n')
    if (closed) code = code.replace(/\r$/, '')
    if (blocks) {
      blocks.push({ language, code, closed })
      html.push('<div class="mdCode"></div>')
    } else html.push('<pre>' + esc(code) + '</pre>')
    fence = ''
  }
  function flush() {
    if (paragraph.length) html.push('<p>' + paragraph.map(inline).join('<br>') + '</p>')
    paragraph = []
    if (list) html.push('</' + list + '>')
    list = ''
  }
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/\r$/, '')
    if (fence) {
      const close = line.match(/^\s*(`{3,}|~{3,})\s*$/)
      if (close?.[1].startsWith(fence)) finishCode(index, true)
      continue
    }
    const block = line.match(/^\s*(`{3,}|~{3,})\s*(\S*)/), heading = line.match(/^(#{1,6})\s+(.+)/)
    const bullet = line.match(/^\s*([-+*]|\d+\.)\s+(.+)/)
    if (bullet) {
      const tag = bullet[1].length > 1 ? 'ol' : 'ul'
      if (list !== tag) { flush(); list = tag; html.push('<' + tag + '>') }
      html.push('<li>' + inline(bullet[2]) + '</li>')
    } else if (heading || block || !line.trim() || /^>\s?|^(-{3,}|\*{3,})\s*$/.test(line)) {
      flush()
      if (block) {
        fence = block[1]
        language = block[2] || '代码'
        start = index + 1
      } else if (heading) html.push(`<div class="mdTitle md${heading[1].length}">${inline(heading[2])}</div>`)
      else if (line.startsWith('>')) html.push('<blockquote>' + inline(line.slice(1)) + '</blockquote>')
      else if (line.trim()) html.push('<hr>')
    } else {
      if (list) flush()
      paragraph.push(line)
    }
  }
  flush()
  if (fence) finishCode(lines.length, false)
  return html.join('')
}
function attachCodeBlocks(body, blocks) {
  const wrap = body.codeWrap ??= []
  body.querySelectorAll('.mdCode').forEach((block, i) => {
    const { language, code, closed } = blocks[i]
    const partial = !closed && body.hasMore
    block.innerHTML = `<div class="mdCodeBar"><span>${esc(language)}</span>
      ${partial ? `<small>仅前 ${fmt(code.length)} 字符</small>` : ''}
      <button class="wrapCode" aria-pressed="${wrap[i] ?? true}">换行</button>
      <button class="copyCode">${partial ? '复制已加载部分' : '复制代码'}</button></div><pre></pre>`
    block.querySelector('pre').textContent = code
    const button = block.querySelector('.wrapCode')
    button.onclick = () => {
      wrap[i] = button.getAttribute('aria-pressed') !== 'true'
      button.setAttribute('aria-pressed', String(wrap[i]))
    }
    attachCopy(block.querySelector('.copyCode'), () => code)
  })
}
function skillMeta(entry) {
  const providers = new Set([entry.provider, ...(entry.bodies || []).map(b => b.provider),
    ...(entry.hits || []).map(c => c.provider)].filter(p => p && p !== entry.plugin))
  const source = [entry.source, entry.plugin && '插件 ' + entry.plugin,
    providers.size && '提供方 ' + [...providers].join('、'), entry.evidence, bodyStatuses[entry.bodyStatus]].filter(Boolean).map(esc).join(' · ')
  return `<div class="skillMeta">
    ${source ? `<small>${source}</small>` : ''}
    ${entry.description ? `<div>${esc(entry.description)}</div>` : ''}
    ${entry.path ? `<div class="skillPath"><code>${esc(entry.path)}</code><button title="复制路径">复制路径</button></div>` : ''}
  </div>`
}

function showSkills(box, entries, evidence, audit = false) {
  const key = (name, path) => JSON.stringify([name, path])
  const skills = new Map(entries.map(s => [key(s.name, s.path), { ...s, hits:[] }]))
  for (const c of evidence) {
    // 只合并已在请求当时核实过的来源。同名但来源不明的证据单列。
    const name = skillName(c)
    const id = c.catalogName ? key(c.catalogName, c.catalogPath) : 'unlinked:' + key(name, c.path)
    if (!skills.has(id)) {
      if (!audit) continue
      skills.set(id, { name, path:c.path, source:'未匹配到唯一目录项', hits:[] })
    }
    skills.get(id).hits.push(c)
  }
  const list = [...skills.values()]
  for (const entry of list) {
    entry.ok = !!entry.bodies?.length || entry.hits.some(c => c.status === 'ok')
    entry.search = [entry.name,entry.description,entry.path,entry.plugin,entry.source,entry.provider,
      ...(entry.bodies || []).map(b => b.provider), ...entry.hits.flatMap(c => [c.path,c.provider])]
      .filter(Boolean).join(' ').toLowerCase()
  }
  if (audit) list.sort((a,b) => Number(b.ok)-Number(a.ok) || Number(!!b.hits.length)-Number(!!a.hits.length))
  box.innerHTML = `<div class="filters"><input type="search" placeholder="搜索技能、提供方或路径" aria-label="搜索技能、说明、提供方或路径">
    ${audit ? `<select aria-label="按读取状态筛选"><option value="">全部</option><option value="ok">已读取或注入</option>
      <option value="attempt">仅有尝试</option><option value="none">仅在目录</option></select>` : ''}
    <small aria-live="polite"></small></div><div class="skillList"></div>`
  const input = box.querySelector('input'), filter = box.querySelector('select'), target = box.querySelector('.skillList')
  const count = box.querySelector('small')
  function render() {
    const q = input.value.trim().toLowerCase()
    const matches = list.filter(s => s.search.includes(q) &&
      (!filter?.value || filter.value === (s.ok ? 'ok' : s.hits.length ? 'attempt' : 'none')))
    count.textContent = matches.length + '/' + list.length
    target.innerHTML = matches.map(s => {
      const last = s.hits.at(-1)
      const state = s.ok ? 'ok' : last?.status
      const actions = [...s.hits.filter(c => c.status === 'ok').map(c => c.action),
        ...(s.bodies || []).map(b => b.evidence)]
      const note = s.ok ? [...new Set(actions.map(action => action.includes('读取') ? '已读取' : '已注入'))].join(' · ')
        : last ? statuses[state] : '仅在目录'
      return `<details class="skillEntry"><summary><b>${esc(s.name)}</b>
        ${audit || s.ok ? `<small class="${state || ''}">${note}</small>` : ''}
        </summary></details>`
    }).join('') || empty('没有匹配的技能或记录')
    target.scrollTop = 0
    target.querySelectorAll('.skillEntry').forEach((row,i) => {
      row.ontoggle = () => {
        if (!row.open || row.children.length > 1) return
        const entry = matches[i]
        row.insertAdjacentHTML('beforeend', skillMeta(entry))
        if (entry.path) attachCopy(row.querySelector('.skillPath button'), () => entry.path)
        if (!audit) {
          for (const body of entry.bodies || []) {
            const request = data.requests[body.step]
            const where = request ? `第 ${request.turn} 轮 · 第 ${request.seq} 步` : '当前上下文'
            const button = document.createElement('button')
            button.className = 'skillHit'
            button.innerHTML = `<span>${where}<small>${esc(body.evidence)} · 片段 #${body.i+1}</small></span>
              <b>${body.bodyStatus === 'partial' ? '部分正文' : '查看正文'} ${icon('right')}</b>`
            button.onclick = () => {
              if (request) selectRequest(body.step)
              revealCategory(body.step, 'skill', body.i)
            }
            row.append(button)
          }
          return
        }
        for (const c of entry.hits.slice().reverse()) {
          row.insertAdjacentHTML('beforeend', `<button class="skillHit" data-jump="${c.index}">
            <span>${esc(c.action)} · <small class="${c.status}">${statuses[c.status]}</small>
            <small>${esc(c.evidence)}${c.path && c.path !== entry.path ? ' · '+esc(c.path) : ''}</small></span>
            <b>${c.turn} 轮 #${c.seq} ${icon('right')}</b></button>`)
        }
        if (Number.isInteger(entry.i)) {
          const locate = document.createElement('button')
          locate.className = 'skillLocate'
          locate.textContent = '查看来源目录 ›'
          locate.onclick = () => {
            dialog.close()
            selectRequest(entry.step)
            revealCategory(entry.step, 'catalog', entry.i)
          }
          row.append(locate)
        }
      }
    })
  }
  input.oninput = render
  if (filter) filter.onchange = render
  render()
}

function textSwitch(catalog = false) {
  return `<div class="seg textSwitch">${catalog ? '<button data-format="catalog">目录</button>' : ''}<button data-format="raw">原文</button><button data-format="markdown">Markdown</button></div>`
}
function copyControl() {
  return `<button class="copyPiece icon" title="复制原文" aria-label="复制原文"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="8" width="12" height="12" rx="2"/><path d="M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2"/></svg></button>`
}
function attachCopy(button, getText) {
  button.onclick = async () => {
    const iconMarkup = button.innerHTML
    button.disabled = true
    try {
      const text = await getText()
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text)
      else {
        const tmp = document.createElement('textarea')
        tmp.value = text
        tmp.style.position = 'fixed'
        document.body.append(tmp)
        tmp.select()
        const ok = document.execCommand('copy')
        tmp.remove()
        if (!ok) throw new Error('无法访问剪贴板')
      }
      button.textContent = '已复制'
    } catch {
      button.textContent = '复制失败'
    }
    setTimeout(() => { button.innerHTML = iconMarkup; button.disabled = false }, 1400)
  }
}
function attachFormat(toolbar, markdown, update) {
  const controls = toolbar.querySelectorAll('[data-format]')
  const set = mode => {
    for (const b of controls) b.classList.toggle('on', b.dataset.format === mode)
    update(mode)
  }
  for (const b of controls) b.onclick = () => set(b.dataset.format)
  set(toolbar.querySelector('[data-format="catalog"]') ? 'catalog' : markdown ? 'markdown' : 'raw')
}
function attachFind(body) {
  const box = body.querySelector('.findPiece')
  const field = box.querySelector('input'), content = body.querySelector('.pieceText')
  let hits = [], currentHit = 0
  function showHit(direction) {
    const count = hits.length
    if (count) {
      hits[currentHit].classList.remove('matched')
      currentHit = (currentHit + direction + count) % count
      const hit = hits[currentHit]
      hit.classList.add('matched')
      content.scrollTop += hit.getBoundingClientRect().top - content.getBoundingClientRect().top - content.clientHeight / 3
    }
    box.querySelector('small').textContent = (count ? currentHit + 1 : 0) + '/' + count
  }
  field.oninput = () => {
    for (const mark of hits) mark.replaceWith(mark.textContent)
    content.normalize()
    hits = []
    currentHit = 0
    const needle = field.value.toLowerCase()
    if (needle) {
      const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode()) nodes.push(walker.currentNode)
      for (const node of nodes) {
        const text = node.data.toLowerCase()
        let start = 0, index
        while ((index = text.indexOf(needle, start)) >= 0) {
          const mark = document.createElement('mark')
          mark.textContent = node.data.slice(index, index + needle.length)
          node.before(node.data.slice(start, index), mark)
          hits.push(mark)
          start = index + needle.length
        }
        if (start) node.data = node.data.slice(start)
      }
    }
    showHit(0)
  }
  function toggle() {
    box.hidden = !box.hidden
    if (box.hidden) { field.value = ''; field.oninput() }
    else field.focus()
  }
  body.querySelector('.searchPiece').onclick = toggle
  box.querySelector('.findPrev').onclick = () => showHit(-1)
  box.querySelector('.findNext').onclick = () => showHit(1)
  field.onkeydown = e => {
    if (e.key === 'Enter') showHit(e.shiftKey ? -1 : 1)
    if (e.key === 'Escape') { e.stopPropagation(); toggle() }
  }
}
function printPiece(body, format) {
  const target = body.querySelector('.pieceText')
  const markdown = format === 'markdown'
  target.classList.toggle('markdown', markdown)
  if (markdown) {
    let text = body.rawText
    if (body.querySelector('.skillIntro')) {
      // 格式化视图只呈现技能正文，复制和原文模式仍保留完整日志。
      text = text.replace(/^\s*<skill>\s*<name>[^<]+<\/name>\s*<path>[^<]*<\/path>\s*/i,'').replace(/<\/skill>\s*$/i,'')
      if (text.trimStart().startsWith('{')) {
        try {
          const result = JSON.parse(text)
          if (typeof result.contents === 'string') text = result.contents
        } catch { /* 尚未加载完整的 JSON 时显示原文 */ }
      }
    }
    const blocks = body.closest('.systemPiece') ? [] : null
    target.innerHTML = renderMarkdown(text, blocks)
    if (blocks?.length) attachCodeBlocks(body, blocks)
  } else target.innerHTML = '<pre>' + esc(body.rawText) + '</pre>'
  const input = body.querySelector('.findPiece input')
  if (input?.value) input.oninput()
}
function sourceLabel(sources) {
  return Object.entries(sources || {}).map(([kind,name]) => kinds[kind]+' '+name).join(' · ')
}
function dispatchLabel(row) {
  const failed = row.failed ? '，失败 '+row.failed : ''
  return [row.name+' ×'+row.count+failed,sourceLabel(row.sources)].filter(Boolean).join(' · ')
}
function addDispatches(body, result, args) {
  const rows = result.dispatches || []
  const hints = result.hints || []
  if (!rows.length && !hints.length) return
  const list = document.createElement('div')
  list.className = 'dispatchList'
  for (const [dispatch,row] of rows.entries()) {
    const item = document.createElement('details')
    item.dataset.item = row.itemId || ''
    item.innerHTML = `<summary><span>${esc(row.name)}</span><small class="${row.status}">${statuses[row.status]}</small></summary>
      <div>${esc(sourceLabel(row.sources) || '未记录来源')}</div>`
    const more = document.createElement('button')
    let offset = 0
    async function load() {
      more.textContent = '正在读取…'
      more.disabled = true
      item.append(more)
      try {
        const chunk = await queryLens({...args, dispatch, offset})
        for (const [key,title] of [['parameter','内层参数'],['result','内层结果']]) {
          if (chunk[key] == null) continue
          if (!offset) more.insertAdjacentHTML('beforebegin', `<small>${title}</small><pre class="${key}"></pre>`)
          item.querySelector('pre.' + key).append(chunk[key])
        }
        if (!item.querySelector('pre')) more.insertAdjacentHTML('beforebegin','<small>未记录参数或结果</small>')
        if (chunk.more) {
          offset = chunk.next
          more.textContent = '加载更多'
        } else more.remove()
      } catch (error) { more.textContent = error.message + ' · 重试' }
      more.disabled = false
    }
    more.onclick = load
    item.ontoggle = () => {
      if (!item.open) return
      item.ontoggle = null
      load()
    }
    list.append(item)
  }
  if (hints.length) list.insertAdjacentHTML('beforeend','<div>仅脚本线索 · '+hints.map(esc).join('、')+'</div>')
  body.prepend(list)
  const title = body.querySelector('.pieceBar b')
  if (title) title.textContent = body.closest('.piece').dataset.kind === 'calls' ? '程序原文' : '返回原文'
}
async function loadPiece(el) {
  const body = el.querySelector('.bodyText')
  if (body.childElementCount) return
  const request = el.dataset.source === 'old' ? browserState.base : browserState.index
  const args = { op:'piece', id:data.id, version:data.version, request, piece:Number(el.dataset.piece) }
  const isSystem = el.classList.contains('systemPiece')
  const more = document.createElement('button')
  body.rawText = ''
  let mode
  function textToolbar(result) {
    const catalog = result.skills?.length > 0
    const bar = document.createElement('div')
    bar.className = 'pieceBar'
    bar.innerHTML = `<b>内容</b><small></small>${textSwitch(catalog)}${copyControl()}
      <button class="searchPiece icon" title="查找已加载的内容" aria-label="查找已加载的内容">${icon('search')}</button>`
    body.prepend(bar)
    bar.insertAdjacentHTML('afterend', `<div class="findPiece" hidden>
      <input type="search" placeholder="查找已加载的内容…" aria-label="查找已加载的内容"><small></small>
      <button class="findPrev" aria-label="上一个匹配">${icon('left')}</button>
      <button class="findNext" aria-label="下一个匹配">${icon('right')}</button></div>`)
    if (catalog) {
      const list = document.createElement('div')
      list.className = 'skillCatalog'
      body.append(list)
      // 输入快照包含这一步之前的读取，当前步骤的工具返回要到下一步才进入上下文。
      const hits = allCalls.filter(c => c.kind === 'skill' && c.status === 'ok' &&
        (c.index < request || (c.index === request && c.action === '注入上下文')))
      // 正在生成的回复可能先写入正文、后补用量记录。此时只能定位到当前快照。
      for (const entry of result.skills) {
        for (const body of entry.bodies || []) body.step = Math.min(body.step, request)
      }
      showSkills(list, result.skills, hits)
    }
    if (result.skill) {
      const skill = result.skill
      bar.insertAdjacentHTML('beforebegin', `<div class="skillIntro"><b>${esc(skill.name)}</b>${skillMeta(skill)}</div>`)
      if (skill.path) attachCopy(body.querySelector('.skillPath button'), () => skill.path)
    }
    addDispatches(body, result, args)
    attachFind(body)
    attachCopy(bar.querySelector('.copyPiece'), body.fullText)
    attachFormat(bar, !['calls','definitions','results'].includes(el.dataset.kind), next => {
      mode = next
      if (catalog) {
        const compact = next === 'catalog'
        body.querySelector('.skillCatalog').hidden = !compact
        body.querySelector('.pieceText').hidden = more.hidden = compact
        bar.querySelector('.searchPiece').hidden = compact
        if (compact) {
          body.querySelector('.findPiece').hidden = true
          return
        }
        if (body.querySelector('.findPiece input').value) body.querySelector('.findPiece').hidden = false
      }
      printPiece(body, mode)
    })
  }
  // 复制时才请求未展开的后续分段。
  body.fullText = async () => {
    let text = body.rawText
    let next = body.hasMore
    while (next) {
      const result = await queryLens({ ...args, offset:text.length })
      text += result.text
      next = result.more
    }
    return text
  }
  async function load() {
    more.textContent = '正在加载…'
    more.disabled = true
    body.append(more)
    try {
      const offset = body.rawText.length
      const step = data.requests[request]
      const block = isSystem && !offset && step && data.tracks[step.track][args.piece]
      let pending = block && systemBlocks.get(block)
      if (!pending) {
        pending = queryLens({ ...args, offset })
        if (block) {
          systemBlocks.set(block, pending)
          pending.catch(() => systemBlocks.delete(block))
        }
      }
      const result = await pending
      more.remove()
      if (result.image) {
        if (!el.open || !body.isConnected) return
        const img = new Image()
        img.alt = '记录中的图片'
        img.onload = () => { img.title = img.naturalWidth + ' × ' + img.naturalHeight }
        img.src = result.image
        addDispatches(body, result, args)
        body.append(img)
        return
      }
      body.rawText += result.text
      body.hasMore = result.more
      if (!body.querySelector('.pieceText')) {
        body.insertAdjacentHTML('beforeend','<div class="pieceText"></div>')
        if (isSystem) printPiece(body, el.closest('.contents').dataset.format)
        else textToolbar(result)
      } else printPiece(body, isSystem ? el.closest('.contents').dataset.format : mode)
      const count = body.querySelector('.pieceBar small')
      if (count) count.textContent = body.rawText.split('\n').length + ' 行' + (body.hasMore ? ' +' : '')
      if (body.hasMore) {
        more.textContent = '加载更多 · 已显示 ' + fmt(body.rawText.length) + ' / ' + fmt(result.length) + ' 字符'
        more.disabled = false
        body.append(more)
      }
    } catch (error) {
      more.textContent = error.message + ' · 重试'
      more.disabled = false
      body.append(more)
    }
  }
  more.onclick = load
  await load()
}
function pieceMarkup(x, system) {
  const step = data.requests[x.step]
  const intro = step ? 'T' + step.turn + ' S' + step.seq + ' · ' + stamp(step.time) : '当前'
  const status = x.removed ? 'gone' : x.added ? 'new' : ''
  const attrs = `data-piece="${x.i}" data-source="${x.removed ? 'old' : 'now'}" data-kind="${x.kind}"`
  if (system) {
    const change = status ? `<span class="systemChange">${x.removed ? '移除' : '新增'}</span>` : ''
    return `<div class="systemPiece ${status}" ${attrs}>
      <div class="bodyText"></div>
      <small class="systemMeta"><b>${esc(x.label)}</b><span>${intro} · #${x.i+1}</span>
        <span>≈${short(x.n)} Token</span>${change}</small></div>`
  }
  const types = { rules:'指令注入', summary:'压缩摘要', agent:'子代理', memory:'记忆', skill:'技能', catalog:'技能目录', assistant:'回答' }
  const tool = ['calls','results'].includes(x.kind)
  const badge = tool ? x.label.split(' · ')[0] : types[x.kind]
  const sources = sourceLabel(x.sources)
  const summary = x.dispatches?.map(dispatchLabel).join('、')
  const type = summary && tool ? (x.kind === 'calls' ? '程序' : '返回') : badge
  const name = sources ? x.label+' · '+sources : x.kind === 'skill' ? x.label : summary || x.preview || x.label
  return `<details class="piece ${status}" ${attrs}>
    <summary title="#${x.i+1} · ${esc(x.label)} · ${esc(name)}${summary && x.kind === 'skill' ? ' · '+esc(summary) : ''}">
      ${type ? '<small class="pieceType">' + esc(type) + '</small>' : ''}
      <span>${esc(name)}</span><small>${intro}</small>
      <em>${x.unparsed ? '未估算' : (x.removed ? '−' : x.added ? '+' : '≈') + (x.n ? short(x.n) : '媒体')}</em></summary>
    <div class="bodyText"></div></details>`
}
function renderSystem(box, list) {
  const contents = box.querySelector('.contents')
  const blocks = [...contents.querySelectorAll('.systemPiece')]
  box.querySelector('.systemCount').textContent = list.length + ' 段'
  const controls = box.querySelector('.systemTools')
  attachFormat(controls, contents.dataset.format !== 'raw', format => {
    contents.dataset.format = format
    for (const body of contents.querySelectorAll('.bodyText')) {
      if (body.querySelector('.pieceText')) printPiece(body, format)
    }
  })
  for (const b of controls.querySelectorAll('[data-layout]')) {
    b.onclick = () => {
      contents.classList.toggle('flatText', b.dataset.layout === 'flat')
      for (const button of controls.querySelectorAll('[data-layout]')) button.classList.toggle('on', b === button)
    }
  }
  async function loadBlocks() {
    for (let i = 0; i < blocks.length; i += 2) {
      if (!blocks[i].isConnected) return
      await Promise.all(blocks.slice(i,i+2).map(el => loadPiece(el)))
    }
  }
  const loaded = contents.loaded = loadBlocks()
  attachCopy(controls.querySelector('.copyPiece'), async () => {
    await loaded
    const texts = []
    for (const el of blocks) {
      if (!el.hidden && el.isConnected) texts.push(await el.querySelector('.bodyText').fullText())
    }
    return texts.join('\n\n')
  })
  loaded.then(() => { if (contents.isConnected && loaded === contents.loaded) filterSystem(box, list) })
}
function filterSystem(box, list) {
  const q = box.querySelector('input').value.toLowerCase().trim()
  const rows = box.querySelectorAll('.systemPiece')
  const matching = list.filter((x, i) => {
    const row = rows[i]
    const text = row.querySelector('.bodyText').rawText || ''
    row.hidden = ![x.label, text].some(s => s.toLowerCase().includes(q))
    return !row.hidden
  })
  box.querySelector('.entryTotals').textContent = totalsLabel(matching)
  box.querySelector('.systemCount').textContent = matching.length + ' 段'
  box.querySelector('.copyPiece').disabled = !matching.length
}
function totalsLabel(entries) {
  return '×' + entries.length + ' ≈' + short(sum(entries,'n'))
}
function fillGroup(box) {
  const key = box.dataset.group
  const entries = browserState.filtered.filter(x => !key || groupKey(x.kind) === key)
  const query = box.querySelector('input').value
  const sort = box.querySelector('select').value
  const kind = box.querySelector('[data-subkind].on')?.dataset.subkind
  browsePrefs.set(key, { query, sort, kind })
  const needle = query.toLowerCase().trim()
  const list = entries.filter(x => (!kind || x.kind === kind) && (key === 'system' ||
    !needle || [x.label, x.preview || '', groups[x.kind][0], x.kind, sourceLabel(x.sources),
      ...(x.dispatches || []).map(dispatchLabel)].some(s => s.toLowerCase().includes(needle))))
  if (sort === 'size') list.sort((a,b) => b.n - a.n)
  if (sort === 'name') list.sort((a,b) => a.label.localeCompare(b.label))
  if (sort === 'latest') list.reverse()
  box.querySelector('.entryTotals').textContent = totalsLabel(list)
  box.querySelector('.contents').innerHTML = list.map(x => pieceMarkup(x, key === 'system')).join('') || empty('没有匹配的条目')
  if (key === 'system') {
    renderSystem(box, list)
    box.querySelector('input').oninput = () => {
      browsePrefs.get(key).query = box.querySelector('input').value
      filterSystem(box, list)
    }
  }
}
function groupTools(key, entries) {
  const prefs = browsePrefs.get(key)
  const hint = key === 'system' ? '筛选段落…' : '筛选名称、类型或摘要…'
  const sort = prefs?.sort || (key === 'definitions' ? 'size' : key === 'system' ? 'order' : 'latest')
  const subKinds = key === 'assistant' ? `<div class="seg subKinds">${['calls','assistant'].map(kind =>
    `<button data-subkind="${kind}" class="${kind === prefs?.kind ? 'on' : ''}">${kind === 'calls' ? '工具' : '回答'} ${entries.filter(x => x.kind === kind).length}</button>`).join('')}</div>` : ''
  const systemTools = key === 'system' ? `<div class="systemTools"><div class="seg"><button data-layout="block" class="on">分块</button>
    <button data-layout="flat">平铺</button></div>${textSwitch()}${copyControl()}</div>` : ''
  return `${systemTools ? '<div class="systemHead"><b>系统提示词</b><small class="systemCount"></small></div>' : ''}
    <div class="options tools"><input type="search" aria-label="筛选条目" value="${esc(prefs?.query)}" placeholder="${hint}">
    <span class="entryTotals"></span>${subKinds}${systemTools}
    <select aria-label="条目排序" title="条目排序">${Object.entries({latest:'最新在前',order:'输入顺序',size:'按大小',name:'按名称'})
      .map(([value,name]) => `<option value="${value}" ${value === sort ? 'selected' : ''}>${name}</option>`).join('')}</select>
    </div><div class="contents"></div>`
}
function connectGroup(box, entries) {
  const key = box.dataset.group
  box.insertAdjacentHTML('beforeend', groupTools(key, entries))
  const refresh = () => fillGroup(box)
  box.querySelector('input').oninput = refresh
  box.querySelector('select').onchange = refresh
  for (const b of box.querySelectorAll('[data-subkind]')) {
    b.onclick = () => {
      const on = !b.classList.contains('on')
      box.querySelector('[data-subkind].on')?.classList.remove('on')
      b.classList.toggle('on', on)
      refresh()
    }
  }
  refresh()
}
async function renderGroups(state, focus) {
  const { items, removed, filtered } = state
  if (state.index === browserIndex && activeCategory && !filtered.some(x => groupKey(x.kind) === activeCategory)) {
    setBrowserFocus(null)
  }
  if (!filtered.length) {
    browseList.innerHTML = empty(changes === 'delta' ? '与所选基准相比，没有可见条目变化' : '没有可见的输入条目')
    return
  }
  if (dna) {
    browseList.innerHTML = '<div class="flat" data-group=""></div>'
    connectGroup(browseList.firstElementChild, filtered)
    return
  }
  browseList.innerHTML = Object.keys(colors).map(key => {
    const ofKind = x => groupKey(x.kind) === key
    const all = items.filter(ofKind), lost = removed.filter(ofKind), added = all.filter(x => x.added)
    if (changes === 'delta' ? !added.length && !lost.length : !all.length && !lost.length) return ''
    const n = sum(all,'n'), change = sum(added,'n') - sum(lost,'n')
    const itemChange = added.length - lost.length
    const badge = (value,text) => value ? `<em class="${value < 0 ? 'minus' : ''}">${text}</em>` : ''
    const badges = state.base < 0 ? '' : badge(itemChange, signed(itemChange)) + badge(change, signedShort(change))
    return `<details class="group" style="--ink:${colors[key][1]}" data-group="${key}" ${key === activeCategory ? 'open' : ''}>
      <summary class="${badges ? 'changed' : ''}"><b>${label(key)}</b><small>${all.length} 项</small>
      <div class="badges">${badges}</div><span>${key === 'image' && !n ? '未估算' : '≈'+short(n)}</span><small class="share">${state.info.raw && (key !== 'image' || n) ? Math.round(n / state.info.raw * 100) : 0}%</small></summary>
      </details>`
  }).join('')
  for (const box of browseList.querySelectorAll('[data-group]')) {
    const key = box.dataset.group
    const fill = () => connectGroup(box, filtered.filter(x => groupKey(x.kind) === key))
    if (box.open) fill()
    box.querySelector('summary').onclick = e => {
      e.preventDefault()
      const prev = browseList.querySelector('.group[open]')
      if (prev) {
        prev.open = false
        for (const image of prev.querySelectorAll('.bodyText img')) image.closest('details').open = false
      }
      const open = prev !== box
      box.open = open
      setBrowserFocus(open ? key : null)
      if (open && !box.querySelector('.contents')) fill()
      revealEntry(box.firstElementChild)
    }
  }
  if (!focus) return
  const box = browseList.querySelector('[data-group="' + focus.key + '"]')
  if (!box) return
  const row = box.querySelector('[data-piece="' + focus.pieceIndex + '"][data-source="now"]')
  if (row) {
    row.classList.add('located')
    if (row.matches('details')) {
      row.open = true
      await loadPiece(row)
      if (focus.itemId && row.dataset.kind !== 'skill') {
        const item = [...row.querySelectorAll('[data-item]')].find(el => el.dataset.item === focus.itemId)
        if (item) {
          item.open = true
          item.classList.add('located')
          if (item.isConnected) revealEntry(item)
          return
        }
      }
    } else await box.querySelector('.contents').loaded
    // 异步正文与前面的提示段落会改变条目高度，布局稳定后再定位。
    if (row.isConnected) revealEntry(row)
  } else revealEntry(box.firstElementChild)
}
async function browseInfo(index, base) {
  const r = data.requests[index], prev = data.requests[base]
  const cached = r && browseTracks.get(r.track)
  // 同一段历史中，较早请求是已有列表的前缀。滑过相邻柱时直接切片，跨压缩点仍由服务端比对。
  if (cached && cached.items.length >= r.end && (!cached.scoped || cached.items.length === r.end) && (!prev || prev.track === r.track)) {
    browseTracks.delete(r.track)
    browseTracks.set(r.track, cached)
    const items = cached.items.slice(0, r.end).map(x => ({ ...x, added:x.i >= (prev?.end || 0) }))
    return { items, removed:[], raw:sum(items,'n'), encoding:r.encoding, fallback:r.fallback }
  }
  const session = data
  const info = await queryLens({ op:'browse', id:data.id, version:data.version, request:index, compare:base })
  if (session === data && r && (browseTracks.get(r.track)?.items.length || 0) < info.items.length) {
    // 已打开的列表由 browserState 单独持有，历史轨道只缓存约 2 MiB 的短摘要。
    const bytes = info.items.reduce((n,x) => n + 256 + 2*(x.label.length + (x.preview?.length || 0)
      + (x.dispatches ? JSON.stringify(x.dispatches).length : 0)), 0)
    const budget = 2 * 1024 * 1024
    if (bytes <= budget) {
      browseTracks.delete(r.track)
      let total = bytes
      for (const entry of browseTracks.values()) total += entry.bytes
      for (const [key,entry] of browseTracks) {
        if (total <= budget) break
        total -= entry.bytes
        browseTracks.delete(key)
      }
      // 早期请求中尚未派发的工具不能沿用后续定义来源，包括多来源冲突。
      const scoped = info.items.some(x => x.kind === 'definitions') && info.items.some(x => x.dispatches?.some(d => d.sources?.mcp))
      browseTracks.set(r.track, { items:info.items, bytes, scoped })
    }
  }
  return info
}
function renderBrowseTitle(state) {
  const { index, base, items, removed, info } = state
  const r = data.requests[index], last = data.requests.at(-1)
  const title = r ? `第 ${r.turn} 轮 · 第 ${r.seq} 步 (共 ${roundMap.get(r.turn).length} 步)` : '当前 · 下一次请求'
  const parts = {}
  for (const x of items) {
    const key = groupKey(x.kind)
    parts[key] = (parts[key] || 0) + x.n
  }
  const bands = dna ? items : Object.keys(colors).map(kind => ({ kind, n:parts[kind], label:groups[kind][0] }))
  const band = bands.filter(x => x.n).map(x =>
    `<i data-band="${groupKey(x.kind)}" data-part="${groupKey(x.kind)}" style="width:${100 * x.n / info.raw}%;background:${groups[x.kind][1]}" title="${esc(x.label)} · ${fmt(x.n)}"></i>`).join('')
  $('browseTitle').innerHTML = `<div class="split"><b>${title}</b>${r ? '<small>' + stamp(r.time) + '</small>' : ''}
    <span class="muted estimate" title="可见文本按 ${esc(info.encoding)}${info.fallback ? ' 近似' : ''} 分词，含可估算的图片">估算合计 ≈ ${short(info.raw)}</span>
    <span class="muted">${r ? '实际' : '上次实测'} ${short((r || last).input)}</span></div>
    <div class="ratio">${band}</div>
    ${changes === 'delta' ? `<small>对比${base < 0 ? '空上下文' : ' T' + data.requests[base].turn + ' S' + data.requests[base].seq} · 新增 ${items.filter(x => x.added).length} 项 · 移除 ${removed.length} 项</small>` : ''}`
  highlightBand(activeCategory)
}
// “当前”转为一次已记录请求时，保留同一片段里的正文节点、查找结果和内部滚动。
function sameEntry(a, b) {
  if (!a?.key || a.key !== b?.key || a.callId !== b.callId || a.label !== b.label) return false
  if (a.dispatches || b.dispatches) return JSON.stringify(a.dispatches) === JSON.stringify(b.dispatches)
  if (a.sources || b.sources) return JSON.stringify(a.sources) === JSON.stringify(b.sources)
  return true
}
function retainReaders(previous) {
  const top = browseList.scrollTop
  const input = document.activeElement
  const readers = [...browseList.querySelectorAll('.piece[open]')].map(row => ({
    row, offset:row.getBoundingClientRect().top, text:row.querySelector('.pieceText')?.scrollTop
  }))
  return () => {
    let scroll = top
    for (const { row, offset, text } of readers) {
      const { piece, source } = row.dataset
      const next = browseList.querySelector(`.piece[data-piece="${piece}"][data-source="${source}"]`)
      if (!next) continue
      const samePiece = item => item.i === Number(piece) && !!item.removed === (source === 'old')
      const old = previous.filtered.find(samePiece)
      if (!sameEntry(old, browserState.filtered.find(samePiece))) continue
      next.open = true
      next.classList.toggle('located', row.classList.contains('located'))
      next.querySelector('.bodyText').replaceWith(row.querySelector('.bodyText'))
      if (text != null) next.querySelector('.pieceText').scrollTop = text
      if (offset <= browseList.getBoundingClientRect().bottom) scroll = next.getBoundingClientRect().top - offset
    }
    browseList.scrollTop = scroll
    if (input?.isConnected && input.matches('.findPiece input,.skillCatalog input')) input.focus({preventScroll:true})
  }
}
async function renderBrowser(index = browserIndex, focus) {
  const ticket = ++browseTicket
  if (!browserVisible && !focus && following && index === browserIndex && !savedBrowser) return
  const r = data.requests[index], preview = index !== browserIndex
  const turn = (r || data.requests.at(-1)).turn
  const base = compare === 'step' ? index - 1 : roundMap.get(turn)[0].index - 1
  const viewKey = [index, base, compare, changes, dna].join(':')
  const key = viewKey + ':' + data.version
  $('stepPicker').value = index
  // 悬停使用临时列表。移出时放回原节点，保留展开、筛选、正文格式、搜索和滚动位置。
  if (!preview && savedBrowser) {
    browserState = savedBrowser.state
    browseList.replaceChildren(...savedBrowser.children)
    browseList.scrollTop = savedBrowser.scroll
    $('browseTitle').replaceChildren(...savedBrowser.title)
    savedBrowser = null
  }
  if (!focus && browserState?.key === key) return
  try {
    const info = await browseInfo(index, base)
    if (ticket !== browseTicket) return
    if (preview && !savedBrowser) {
      savedBrowser = { state:browserState, children:[...browseList.childNodes], scroll:browseList.scrollTop, title:[...$('browseTitle').childNodes] }
    }
    const { items, removed } = info
    const filtered = changes === 'delta' ? [...items.filter(x => x.added), ...removed] : items
    const previous = browserState
    const pinned = !preview && !focus && !following && previous?.viewKey === viewKey
    browserState = { index, base, info, items, removed, filtered, key, viewKey }
    renderBrowseTitle(browserState)
    if (pinned && previous.filtered.length === filtered.length && filtered.every((x, i) =>
      sameEntry(x, previous.filtered[i]) && x.added === previous.filtered[i].added)) return
    const restore = pinned && retainReaders(previous)
    browseList.scrollTop = 0
    await renderGroups(browserState, focus)
    if (restore && ticket === browseTicket) restore()
  } catch (error) {
    if (ticket === browseTicket && !preview) {
      browserState = null
      browseList.innerHTML = empty(error.message)
    }
  }
}
browseList.addEventListener('toggle', e => {
  if (e.target.matches('.piece:not([open])') && e.target.querySelector('.bodyText img')) {
    e.target.querySelector('.bodyText').replaceChildren()
  }
  if (e.target.matches('.piece[open]') && e.target.isConnected) {
    loadPiece(e.target)
    following = false
    $('follow').classList.remove('on')
  }
}, true)
$('browseTitle').onclick = e => {
  const part = e.target.closest('[data-band]')
  if (part) openCategory(part.dataset.band)
}
changeView('compare', v => { compare = v; renderBrowser() })
changeView('changes', v => { changes = v; renderBrowser() })
$('dna').onclick = () => {
  dna = !dna
  if (dna) setBrowserFocus(null)
  $('dna').setAttribute('aria-pressed', String(dna))
  renderBrowser()
}
function expandBrowser(on) {
  $('browser').classList.toggle('expanded', on)
  document.body.classList.toggle('focusMode', on)
  $('expand').title = on ? '还原浏览器' : '放大浏览器'
  $('expand').setAttribute('aria-label', $('expand').title)
  $('expand').innerHTML = icon(on ? 'close' : 'expand')
}
$('expand').onclick = () => expandBrowser(!$('browser').classList.contains('expanded'))
document.addEventListener('keydown', e => { if (e.key === 'Escape') expandBrowser(false) })
init()

