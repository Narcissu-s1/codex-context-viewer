import { countTokens } from './vendor/gpt-tokenizer/esm/encoding/o200k_base.js'
import { createHash } from 'node:crypto'
import { workspacePath } from './activity.mjs'
import { skillHeaders } from './calls.mjs'

// 只缓存摘要与计数，长会话追加一行时不必重新分词全部工具输出。
const counts = new Map()
const specials = { disallowedSpecial: new Set() }

function tokens(text) {
  if (text.length < 120) return countTokens(text, specials)
  const key = createHash('sha256').update(text).digest('base64')
  if (counts.has(key)) return counts.get(key)
  let n = 0
  // 避免单段超长文本或无空格的编码串占满分词器内存。
  for (let start = 0; start < text.length; start += 32000) {
    const piece = text.slice(start, start + 32000)
    if (/^[\w+/=]{12000}/.test(piece)) n += Math.round(piece.length * 0.7)
    else n += countTokens(piece, specials)
  }
  if (counts.size >= 15000) counts.delete(counts.keys().next().value)
  counts.set(key, n)
  return n
}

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

// 一份历史只保存一次。快照用末尾序号定位，压缩后换用新的历史数组。
export class Context {
  parts = {}
  pieces = []
  names = new Map()
  catalog = new Set()
  media = 0
  step = 0

  add(kind, label, text) {
    if (!text) return
    const n = tokens(text)
    if (!n) return
    this.parts[kind] = (this.parts[kind] || 0) + n
    const key = createHash('sha256').update(kind).update(text).digest('hex').slice(0, 24)
    this.pieces.push({ kind, label: label.slice(0, 110), n, text, key, step: this.step })
    if (kind === 'catalog') {
      for (const m of text.matchAll(/^- ([\w.:-]+): .*?\(file: [^\n]*SKILL\.md\)/gmi)) {
        this.catalog.add(m[1])
      }
    }
  }

  attachment(c, kind) {
    this.media++
    const image = c.image_url?.url || c.image_url || c.url
    const url = typeof image === 'string' && /^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(image) ? image : null
    const key = createHash('sha256').update(String(image || this.media)).digest('hex').slice(0, 24)
    this.pieces.push({ kind, key, step:this.step, label:url ? '图片附件' : '媒体附件', n:0, url })
  }

  ingest(p) {
    if (p.type === 'additional_tools') {
      for (const group of p.tools || []) {
        const entries = group.type === 'namespace' && group.tools ? group.tools : [group]
        for (const tool of entries) {
          const label = group === tool ? tool.name || tool.type : group.name + '.' + tool.name
          this.add('definitions', label || '工具定义', JSON.stringify(tool))
        }
      }
    } else if (p.type === 'message' || p.type === 'agent_message') {
      for (const c of Array.isArray(p.content) ? p.content : [p.content]) {
        const text = typeof c === 'string' ? c : c?.text
        if (text) {
          const [kind, label] = p.type === 'agent_message' ? ['agent', '子代理消息'] : messageKind(p.role, text)
          this.add(kind, label, text)
        } else if (c?.type?.includes('image') || c?.type?.includes('audio')) this.attachment(c, p.role === 'user' ? 'user' : 'assistant')
      }
    } else if (p.type.endsWith('_call_output')) {
      const {name:label = '工具', summary} = this.names.get(p.call_id) || {}
      const start = this.pieces.length
      for (const c of Array.isArray(p.output) ? p.output : [p.output]) {
        if (typeof c === 'string' || c?.text) {
          const text = c.text || c
          const headers = this.skillReads?.length
            ? skillHeaders(text).filter(match => this.skillReads.includes(match[1]))
            : []
          if (!headers.length) this.add('results', label + ' · 返回', text)
          else {
            this.add('results', label + ' · 返回', text.slice(0, headers[0].index))
            for (const [i, header] of headers.entries()) {
              this.add('skill', 'Skill · ' + header[1], text.slice(header.index, headers[i + 1]?.index))
            }
          }
        }
        else if (c?.type?.includes('image') || c?.type?.includes('audio')) this.attachment(c, 'results')
        else if (c) this.add('results', label + ' · 返回', JSON.stringify(c))
      }
      // 一次调用可能有多个文本块或附件，保留关联供事件定位。
      for (let i = start; i < this.pieces.length; i++) {
        this.pieces[i].callId = p.call_id
        if (summary && this.pieces[i].kind === 'results') this.pieces[i].summary = summary
      }
    } else if (p.type.endsWith('_call')) {
      let name = [p.namespace, p.name].filter(Boolean).join('.') || p.type
      if (p.name === 'exec') {
        const nested = [...new Set(Array.from((p.input || '').matchAll(/\btools\.([\w$]+)\s*\(/g), m => m[1]))]
        if (nested.length) name = nested.slice(0, 3).join(' + ')
      }
      const args = p.input || p.arguments || p.action || ''
      const summary = toolSummary(args, this.cwd)
      if (p.call_id) this.names.set(p.call_id, { name, summary })
      this.add('calls', name + ' · 参数', name + (typeof args === 'string' ? args : JSON.stringify(args)))
      if (summary) this.pieces.at(-1).summary = summary
    } else if (p.type === 'compaction') {
      this.add('summary', '压缩摘要', p.summary_text || p.text || '')
    }
  }

  snapshot() {
    return { parts: { ...this.parts }, pieces: this.pieces, end: this.pieces.length, media: this.media }
  }
}

// 输入总量直接读取 usage。可见文本超过总量时按比例收缩，否则差额单列。
export function attribute(snapshot, input) {
  const raw = Object.values(snapshot.parts).reduce((a, b) => a + b, 0)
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
  return { parts, scale }
}

export function explain(snap, prev, input) {
  const { parts, scale } = attribute(snap, input)
  const reset = !prev || prev.pieces !== snap.pieces
  const from = reset ? 0 : prev.end
  const groups = new Map()
  for (let i = 0; i < snap.end; i++) {
    const piece = snap.pieces[i]
    const { kind, n } = piece
    const label = piece.summary ? piece.label + ' · ' + piece.summary : piece.label
    const key = kind + ':' + label
    const item = groups.get(key) || { kind, label, count: 0, total: 0, added: 0 }
    item.count++
    item.total += n
    if (i >= from) item.added += n
    groups.set(key, item)
  }
  const items = [...groups.values()].map(g => ({ ...g, total: Math.round(g.total * scale), added: Math.round(g.added * scale) }))
  if (parts.other) items.push({ kind: 'other', label: '未归因', total: parts.other, added: null, count: null })
  return { items: items.sort((a,b) => b.total - a.total), reset, media: snap.media, scaled: scale < 1 }
}
// 比较文本指纹和出现次数。压缩后被保留的同一条消息不会重新计作新增。
export function browse(snap, previous) {
  function entry({kind, label, n, step, text, key, summary}, i) {
    const item = { i, kind, label, n, step, key }
    // 列表只带短摘要，原文在展开后分段读取。
    if (text && ['assistant', 'user', 'calls', 'results'].includes(kind)) {
      const content = summary || text.slice(kind === 'calls' ? label.split(' · ')[0].length : 0, 240)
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
  return { items, removed, raw: items.reduce((sum,x) => sum + x.n, 0), media:snap.media }
}

export function readPiece(snap, index, offset) {
  const piece = snap.pieces[index]
  if (!piece || index >= snap.end || !Number.isInteger(index) || !Number.isSafeInteger(offset) || offset < 0) {
    throw new Error('上下文条目不存在，请刷新。')
  }
  if (piece.url) return { image: piece.url }
  let text = piece.text || '日志没有提供可预览的媒体内容。'
  if (piece.kind === 'definitions' && text.startsWith('{')) {
    try { text = JSON.stringify(JSON.parse(text), null, 2) } catch { /* 保留记录的原文 */ }
  }
  const chunk = text.slice(offset, offset + 24000)
  return { text:chunk, more:offset + chunk.length < text.length, length:text.length }
}
