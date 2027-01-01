import { tokens, tokenizer } from './tokenizer.mjs'
import { imageMetadata, estimateFromMetadata } from './images.mjs'
import { imageKey, imageUrl, readImage, readRecord } from './media.mjs'
import { splitMessage } from './segments.mjs'
import { createHash } from 'node:crypto'
import { workspacePath } from './activity.mjs'
import { blockText, skillHeaders } from './calls.mjs'
import { parseCatalog, skillDetail, catalogWithBodies, nativeSkillBodies } from './skills.mjs'
export { skillsFor, resolveSkill } from './skills.mjs'

const contentType = block => typeof block?.type === 'string' ? block.type : ''
const mediaType = block => /(?:^|_)(?:image|audio)(?:_|$)/.test(contentType(block))

export function messageKind(role, text) {
  if (role === 'assistant') return ['assistant', '助手消息']
  const s = text.trimStart()
  if (/^<skill[>\s]/i.test(s)) return ['skill', 'Skill · ' + (s.match(/<name>([^<]+)/)?.[1] || '指令')]
  if (/^(<skills_instructions>|## (Host skills|Skills)\b)/i.test(s)) return ['catalog', '可用 Skill 目录']
  if (/^# AGENTS\.md instructions|^<user_instructions>/i.test(s)) return ['rules', 'AGENTS.md']
  if (/^## Memory\b|^<memory_/i.test(s)) return ['memory', '记忆与摘要']
  if (/^<tools>|^<available_tools>/i.test(s)) return ['definitions', '工具清单']
  if (/^<environment_context>/.test(s)) return ['system', '工作环境']
  if (/^<permissions/.test(s)) return ['system', '权限与沙箱']
  if (/^<subagent_notification>/.test(s)) return ['agent', '子代理消息']
  if (role === 'user') return ['user', '用户输入']
  return ['system', role === 'system' ? '系统指令' : '开发者指令']
}

function toolSummary(args, cwd) {
  if (typeof args === 'string') {
    if (!args.trimStart().startsWith('{')) return
    try { args = JSON.parse(args) } catch { return }
  }
  for (const key of ['description', 'file_path', 'path', 'filePath']) {
    const value = args?.[key]
    if (typeof value !== 'string' || !value.trim()) continue
    return (key === 'description' ? value : workspacePath(value, cwd)).slice(0, 160)
  }
}

function programName({dispatches}) {
  const names = [...new Set(dispatches.map(d => d.name))]
  return names.slice(0, 3).join(' + ') || 'functions.exec'
}

// 一份历史只保存一次。快照用末尾序号定位，压缩后换用新的历史数组。
export class Context {
  parts = {}
  pieces = []
  names = new Map()
  catalog = new Set()
  catalogs = []
  model = ''
  encoding = 'o200k_base'
  media = 0
  history = {}
  step = 0

  // 用量记录可能晚于消息，也可能切换模型。旧快照保留当时的分词和图片用量。
  forModel(model, snap) {
    const { encoding, fallback } = tokenizer(model)
    if (encoding !== this.encoding || (this.media && model !== this.model)) {
      this.parts = {}
      this.pieces = this.pieces.map(piece => {
        let next = piece
        if (piece.image) {
          const { tokens:n, label } = estimateFromMetadata(piece.image, model)
          next = { ...piece, label, n }
        } else if (piece.text && encoding !== this.encoding) {
          next = { ...piece, n:tokens(piece.text, encoding) }
        }
        if (next.n) this.parts[next.kind] = (this.parts[next.kind] || 0) + next.n
        return next
      })
      snap = this.snapshot(snap.end)
    }
    this.encoding = encoding
    this.model = model
    return { ...snap, encoding, fallback }
  }

  add(kind, label, text, skill) {
    if (typeof text !== 'string') {
      if (text !== undefined) this.unparsed(kind, label, text)
      return
    }
    if (!text) return
    const n = tokens(text, this.encoding)
    if (!n) return
    this.parts[kind] = (this.parts[kind] || 0) + n
    const key = createHash('sha256').update(kind).update(text).digest('hex').slice(0, 24)
    const piece = { kind, label: label.slice(0, 110), n, text, key, step: this.step }
    this.pieces.push(piece)
    if (skill) piece.skill = skill
    if (kind === 'catalog') {
      piece.catalog = parseCatalog(text)
      this.catalogs = [...this.catalogs, this.pieces.length - 1]
      for (const { name } of piece.catalog.entries) this.catalog.add(name)
    }
  }

  unparsed(kind, label, block) {
    const type = contentType(block) || (block == null ? '空值' : Array.isArray(block) ? '数组' : typeof block)
    const title = label + ' · 无法解析（' + type.slice(0, 90) + '）'
    const key = createHash('sha256').update(kind).update(title).digest('hex').slice(0, 24)
    this.pieces.push({ kind, label:title, key, step:this.step, n:0, unparsed:true })
  }

  attachment(c, kind, source, part) {
    this.media++
    const image = imageUrl(c)
    const url = typeof image === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(image) ? image : null
    const key = imageKey(typeof image === 'string' && image ? image : this.media)
    const block = c.type.includes('image') ? imageMetadata(c) : null
    if (block) kind = 'image'
    const { tokens:n, label } = block ? estimateFromMetadata(block, this.model) : { tokens:0, label:'媒体附件' }
    if (n) this.parts[kind] = (this.parts[kind] || 0) + n
    const piece = { kind, key, step:this.step, label, n, image:block, media:true }
    // 日志中的原图按需取回；直接传入内存消息时保留原有预览能力。
    if (url && source) piece.source = { ...source, part }
    else if (url) piece.url = url
    this.pieces.push(piece)
  }

  setProgram({callId, execution}, last) {
    const info = this.names.get(callId)
    if (!info?.program) return
    const name = programName(execution)
    this.names.set(callId, {...info, name, execution})
    const visible = last?.history === this.history ? last.end : 0
    // 跨请求补到的派发只更新新轨道，已展示过的分步返回保留原来的证据。
    if (info.index < visible && last.pieces === this.pieces) this.pieces = this.pieces.slice()
    for (let i = info.index; i < this.pieces.length; i++) {
      const piece = this.pieces[i]
      if (piece.callId !== callId || piece.pending || (i < visible && piece.kind !== 'calls')) continue
      let label = piece.label
      if (piece.kind === 'calls') label = name + ' · 参数'
      if (piece.kind === 'results' && !piece.unparsed && !piece.media) label = name + ' · 返回'
      this.pieces[i] = {...piece, label:label.slice(0,110), execution}
    }
  }

  ingest(p, source, programResult) {
    if (typeof p?.type !== 'string') {
      this.unparsed('summary', '压缩历史', p)
      return
    }
    if (p.type === 'additional_tools') {
      for (const group of p.tools || []) {
        const entries = group.type === 'namespace' && group.tools ? group.tools : [group]
        for (const tool of entries) {
          const label = group === tool ? tool.name || tool.type : group.name + '.' + tool.name
          this.add('definitions', label || '工具定义', JSON.stringify(tool))
        }
      }
    } else if (p.type === 'message' || p.type === 'agent_message') {
      const content = Array.isArray(p.content) ? p.content : [p.content]
      for (const [part, c] of content.entries()) {
        const text = blockText(c)
        if (mediaType(c)) {
          this.attachment(c, p.role === 'user' ? 'user' : 'assistant', source, part)
        } else if (text !== undefined) {
          if (!text) continue
          const segments = p.type === 'message' && splitMessage(p.role, text)
          if (segments) {
            for (const part of segments) this.add(part.kind, part.label, part.text)
            continue
          }
          const [kind, label] = p.type === 'agent_message' ? ['agent', '子代理消息'] : messageKind(p.role, text)
          this.add(kind, label, text)
        } else {
          const [kind, label] = p.type === 'agent_message' ? ['agent', '子代理消息'] : messageKind(p.role, '')
          this.unparsed(kind, label, c)
        }
      }
    } else if (p.type.endsWith('_call_output')) {
      const {name = '工具', summary, execution} = this.names.get(p.call_id) || {}
      const partial = programResult?.status === 'pending' && programResult.execution
      const label = partial ? programName(partial) : name
      const start = this.pieces.length
      const output = Array.isArray(p.output) ? p.output : [p.output]
      const reads = this.skillEvidence?.filter(e => e.status === 'ok' && e.callId === p.call_id) || []
      const native = reads.filter(e => e.native)
      const commands = reads.filter(e => !e.native)
      for (const [part, c] of output.entries()) {
        const text = blockText(c) ?? (native.length && c?.type == null && typeof c?.contents === 'string' ? JSON.stringify(c) : undefined)
        if (mediaType(c)) this.attachment(c, 'results', source, part)
        else if (text !== undefined) {
          const bodies = native.length ? nativeSkillBodies(text, native) : []
          if (bodies.length) {
            let offset = 0
            for (const { start, end, read, bodyStatus } of bodies) {
              this.add('results', label + ' · 返回', text.slice(offset, start))
              const suffix = bodyStatus === 'partial' ? '（部分正文）' : ''
              this.add('skill', 'Skill · ' + read.name + suffix, text.slice(start, end), { ...read, bodyStatus })
              offset = end
            }
            this.add('results', label + ' · 返回', text.slice(offset))
            continue
          }
          const headers = commands.length
            ? skillHeaders(text).filter(match => commands.some(e => e.name === match[1]))
            : []
          if (!headers.length) this.add('results', label + ' · 返回', text)
          else {
            this.add('results', label + ' · 返回', text.slice(0, headers[0].index))
            for (const [i, header] of headers.entries()) {
              const reads = commands.filter(e => e.name === header[1])
              this.add('skill', 'Skill · ' + header[1], text.slice(header.index, headers[i + 1]?.index),
                reads.length === 1 ? reads[0] : undefined)
            }
          }
        }
        else this.unparsed('results', label + ' · 返回', c)
      }
      // 一次调用可能有多个文本块或附件，保留关联供事件定位。
      for (let i = start; i < this.pieces.length; i++) {
        this.pieces[i].callId = p.call_id
        if (partial) this.pieces[i].pending = true
        if (partial || execution) this.pieces[i].execution = partial || execution
        if (summary && this.pieces[i].kind === 'results') this.pieces[i].summary = summary
      }
    } else if (p.type.endsWith('_call')) {
      const program = p.type === 'custom_tool_call' && p.name === 'exec'
      const name = program ? 'functions.exec' : [p.namespace, p.name].filter(Boolean).join('.') || p.type
      const args = p.input || p.arguments || p.action || ''
      const summary = toolSummary(args, this.cwd)
      const callId = p.call_id || p.id
      if (callId) this.names.set(callId, { name, summary, program, index:this.pieces.length })
      const text = typeof args === 'string' ? args : JSON.stringify(args)
      this.add('calls', name + ' · 参数', program && text ? text : name + text)
      const piece = this.pieces.at(-1)
      if (callId) piece.callId = callId
      if (program) piece.program = true
      if (summary) piece.summary = summary
    } else if (p.type === 'compaction') {
      this.add('summary', '压缩摘要', p.summary_text == null || p.summary_text === '' ? p.text : p.summary_text)
    }
  }

  snapshot(end = this.pieces.length) {
    const parts = { ...this.parts }
    let media = this.media
    for (let i = end; i < this.pieces.length; i++) {
      const { kind, n, media:attachment } = this.pieces[i]
      if (attachment) media--
      if (n) {
        parts[kind] -= n
        if (!parts[kind]) delete parts[kind]
      }
    }
    return { parts, pieces:this.pieces, catalogs:this.catalogs, end, media, history:this.history, ...tokenizer(this.model) }
  }
}

// 输入总量直接读取 usage。可见文本超过总量时按比例收缩，否则差额单列。
export function attribute(snapshot, input) {
  const raw = Object.values(snapshot.parts).reduce((a, b) => a + b, 0)
  if (input == null) return { parts:{}, scale:1, raw }
  const scale = raw > input ? input / raw : 1
  const parts = {}
  let used = 0
  let cumulative = 0
  for (const [kind, n] of Object.entries(snapshot.parts)) {
    cumulative += n
    const sum = Math.round(cumulative * scale)
    parts[kind] = sum - used
    used = sum
  }
  if (input > used) parts.other = input - used
  return { parts, scale, raw }
}

export function explain(snap, prev, input) {
  const { parts, scale, raw } = attribute(snap, input)
  const reset = !prev || prev.history !== snap.history
  const from = reset ? 0 : prev.end
  let images = 0, imageTokens = 0
  const groups = new Map()
  for (let i = 0; i < snap.end; i++) {
    const piece = snap.pieces[i]
    const { kind, n } = piece
    if (piece.image && n) { images++; imageTokens += n }
    const label = piece.summary ? piece.label + ' · ' + piece.summary : piece.label
    const key = kind + ':' + label
    const item = groups.get(key) || { kind, label, count: 0, total: 0, added: 0, unparsed:piece.unparsed }
    item.count++
    item.total += n
    if (i >= from) item.added += n
    groups.set(key, item)
  }
  // 按分类分配取整余数，保证明细合计与时间线一致。
  const remaining = { ...(input == null ? snap.parts : parts) }
  const weights = { ...snap.parts }
  const items = []
  for (const group of groups.values()) {
    const { kind, total, added } = group
    if (total) {
      group.total = Math.round(remaining[kind] * total / weights[kind])
      group.added = Math.round(group.total * added / total)
      remaining[kind] -= group.total
      weights[kind] -= total
    }
    items.push(group)
  }
  if (parts.other) items.push({ kind: 'other', label: '未归因', total: parts.other, added: null, count: null })
  return { items: items.sort((a,b) => b.total - a.total), reset, media:snap.media, images, imageTokens, raw, scale, encoding:snap.encoding, fallback:snap.fallback }
}
function dispatchSummary({dispatches}) {
  const groups = new Map()
  for (const {name, status, sources} of dispatches) {
    const key = JSON.stringify([name, sources])
    if (!groups.has(key)) groups.set(key, { name, count:0, failed:0, sources })
    const group = groups.get(key)
    group.count++
    if (status === 'failed') group.failed++
  }
  return [...groups.values()]
}

// 只对有明确 MCP 全名和唯一来源的历史定义补充来源。
function definitionSources(items) {
  const origins = new Map()
  const definitions = new Map()
  for (const item of items) {
    if (item.kind === 'definitions' && item.label.startsWith('mcp__')) {
      const key = item.label.replace('.', '__')
      definitions.set(key, definitions.has(key) ? null : item)
    }
    for (const {name, sources} of item.dispatches || []) {
      if (!sources?.mcp || !definitions.has(name)) continue
      const prior = origins.get(name)
      if (prior === undefined) origins.set(name, sources)
      else if (prior && (prior.app !== sources.app || prior.plugin !== sources.plugin || prior.mcp !== sources.mcp)) {
        origins.set(name, null)
      }
    }
  }
  for (const [key, sources] of origins) {
    const item = definitions.get(key)
    if (item && sources) item.sources = sources
  }
}

// 比较文本指纹和出现次数。压缩后被保留的同一条消息不会重新计作新增。
export function browse(snap, previous) {
  const summaries = new Map()
  function entry({kind, label, n, step, text, key, summary, unparsed, callId, execution, program}, i) {
    const item = { i, kind, label, n, step, key }
    if (callId) item.callId = callId
    if (execution?.dispatches.length) {
      if (!summaries.has(execution)) summaries.set(execution, dispatchSummary(execution))
      item.dispatches = summaries.get(execution)
    }
    if (unparsed) item.unparsed = true
    // 列表只带短摘要，原文在展开后分段读取。
    if (text && ['assistant', 'user', 'calls', 'results'].includes(kind)) {
      const content = program ? label.split(' · ')[0] :
        summary || text.slice(kind === 'calls' ? label.split(' · ')[0].length : 0, 240)
      item.preview = content.replace(/\s+/g, ' ').trim().slice(0, 84)
    }
    return item
  }
  const old = new Map()
  const removed = []
  if (previous && previous.pieces !== snap.pieces) {
    for (let i = 0; i < previous.end; i++) {
      const { key } = previous.pieces[i]
      if (!old.has(key)) old.set(key, [])
      old.get(key).push(i)
    }
  }
  const items = []
  for (let i = 0; i < snap.end; i++) {
    const { key } = snap.pieces[i]
    const added = previous?.pieces === snap.pieces ? i >= previous.end : old.get(key)?.shift() == null
    items.push({ ...entry(snap.pieces[i], i), added })
  }
  for (const indexes of old.values()) {
    for (const i of indexes) {
      removed.push({ ...entry(previous.pieces[i], i), removed:true })
    }
  }
  definitionSources(items)
  return { items, removed, raw: items.reduce((sum,x) => sum + x.n, 0), media:snap.media, encoding:snap.encoding, fallback:snap.fallback }
}

function withDispatches(result, {dispatches, hints}) {
  if (hints.length) result.hints = hints
  if (dispatches.length) result.dispatches = dispatches.map(({source, ...detail}) => detail)
  return result
}

async function readDispatch(source, offset) {
  let item
  try { item = (await readRecord(source)).payload.item } catch {
    throw new Error('执行记录已变化或无法读取，请刷新会话。')
  }
  const parameter = item.arguments ?? item.input ?? item.command ?? item.action ?? item.path ?? item.changes
  const result = item.result ?? item.output ?? item.aggregated_output ?? item.error ?? item.failure ?? item.stdout ?? item.stderr
  const chunk = { more:false }
  const end = offset + 12000
  for (const [key, value] of [['parameter', parameter], ['result', result]]) {
    if (value == null) continue
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    chunk[key] = text.slice(offset, end)
    if (text.length > end) chunk.more = true
  }
  if (chunk.more) chunk.next = end
  return chunk
}

export function readPiece(snap, index, offset, dispatch) {
  const piece = snap.pieces[index]
  if (!piece || index >= snap.end || !Number.isInteger(index) || !Number.isSafeInteger(offset) || offset < 0) {
    throw new Error('上下文条目不存在，请刷新。')
  }
  if (dispatch != null) {
    const entry = piece.execution?.dispatches[dispatch]
    if (!Number.isSafeInteger(dispatch) || dispatch < 0 || !entry) throw new Error('找不到这次派发。')
    return readDispatch(entry.source, offset)
  }
  if (piece.source || piece.url) {
    const image = piece.source ? readImage(piece.source, piece.key) : { image:piece.url }
    return !offset && piece.execution ? Promise.resolve(image).then(data => withDispatches(data, piece.execution)) : image
  }
  let text = piece.text || (piece.unparsed ? '日志中的此内容块无法解析，未计入文本估值。' : '日志没有提供可预览的媒体内容。')
  if (piece.kind === 'definitions' && text.startsWith('{')) {
    try { text = JSON.stringify(JSON.parse(text), null, 2) } catch { /* 保留记录的原文 */ }
  }
  const chunk = text.slice(offset, offset + 24000)
  const result = { text:chunk, more:offset + chunk.length < text.length, length:text.length }
  if (!offset && piece.kind === 'catalog') {
    result.skills = catalogWithBodies(snap, index)
  }
  if (!offset && piece.kind === 'skill') result.skill = skillDetail(snap, index)
  if (!offset && piece.execution) return withDispatches(result, piece.execution)
  return result
}
