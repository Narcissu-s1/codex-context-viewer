// 只解析 Codex 已归类的目录片段，普通消息和工具输出中的列表不参与匹配。
export function parseCatalog(text) {
  const entries = []
  const roots = new Map()
  const removed = []
  const host = /^## Host skills\b/im.test(text)
  const unified = /^### Available plugins and skills\b/im.test(text)
  const update = /^## (?:Host )?skills update\b|^### (?:Added or updated|Removed) skills\b/im.test(text)
  const clear = /^No (?:selected-environment |host )?skills are currently available\./im.test(text)
  let section = 'available'
  function add(name, source, description, path) {
    const entry = { name, source }
    if (name.includes(':')) entry.plugin = name.split(':')[0]
    if (description) entry.description = description
    if (path) entry.path = path
    entries.push(entry)
  }
  for (const row of text.split(/\r?\n/)) {
    const line = row.trim()
    if (line.startsWith('### ')) {
      section = /^### Removed skills\b/i.test(line) ? 'removed'
        : /^### (?:Available|Added or updated)\b/i.test(line) ? 'available' : 'other'
      continue
    }
    if (!line.startsWith('- ')) continue
    const root = /^- `(r\d+)` = `(.+)`$/.exec(line)
    if (root) { roots.set(root[1], root[2]); continue }
    if (section === 'other') continue
    if (section === 'removed') {
      const match = /^- `?([\w.@:+-]+)`?$/.exec(line)
      if (match) removed.push(match[1])
      continue
    }
    const file = /^- ([\w.@:+-]+):\s*(.*?)\s*\(file:\s*(.+?SKILL\.md)\)$/i.exec(line)
    if (file) { add(file[1], '文件目录', file[2], file[3]); continue }
    const group = /^- ([\w.@+-]+) \(plugin,\s*\d+ skills?\)\s*(?:-\s*(.*))?\|\s*(.+)$/i.exec(line)
    if (group) {
      for (const skill of group[3].split(',').map(s => s.trim())) {
        if (/^[\w.@+-]+$/.test(skill)) add(group[1] + ':' + skill, '插件目录', group[2]?.trim())
      }
    } else if (/^- [\w.@+-]+(?::[\w.@+-]+)?$/.test(line)) add(line.slice(2), '技能目录')
  }
  return { entries, roots, removed, host, unified, update, clear }
}

// 同一份日志可以并存宿主和执行环境两套目录。按各自的根别名、更新和清空记录回放。
export function skillsFor(snap) {
  const directory = () => ({ roots:new Map(), records:new Map() })
  const host = directory(), local = directory()
  for (const i of snap.catalogs || []) {
    if (i >= snap.end) break
    const { catalog, step } = snap.pieces[i]
    const target = catalog.host ? host : local
    if (!catalog.update || catalog.clear) {
      target.records.clear()
      target.roots.clear()
      if (catalog.unified) {
        host.records.clear()
        host.roots.clear()
      }
    }
    for (const [key, root] of catalog.roots) target.roots.set(key, root)
    for (const name of catalog.removed) target.records.delete(name)
    for (const { name } of catalog.entries) target.records.delete(name)
    for (const entry of catalog.entries) {
      const sameName = target.records.get(entry.name) || []
      if (sameName.some(item => item.path === entry.path)) continue
      sameName.push({ ...entry, i, step })
      target.records.set(entry.name, sameName)
    }
  }
  const skills = new Map()
  for (const { roots, records } of [host, local]) {
    for (const entries of records.values()) {
      for (const entry of entries) {
        if (entry.path) entry.path = entry.path.replace(/^(r\d+)(?=[\\/])/, key => roots.get(key) || key)
        const key = entry.name + '\0' + (entry.path ? normalizePath(entry.path) : '')
        if (!skills.has(key) || skills.get(key).i < entry.i) skills.set(key, entry)
      }
    }
  }
  return [...skills.values()]
}

function normalizePath(path) {
  const normalized = path.replaceAll('\\', '/')
  return /^(?:[a-z]:\/|\/\/)/i.test(normalized) ? normalized.toLowerCase() : normalized
}

// 已知提供者或路径有冲突时，不能退回同名匹配。
export function resolveSkill(entries, { name, provider, path }) {
  const qualified = name.includes(':') ? name : provider ? provider + ':' + name : name
  const candidates = entries.filter(entry => entry.name === qualified ||
    (!provider && !name.includes(':') && entry.name.endsWith(':' + name)))
  if (path) {
    const expected = normalizePath(path)
    // 日志中的 PowerShell 根变量属于当时的进程。只核对目录中的唯一后缀，不读取当前环境变量。
    const suffix = expected.match(/^\$(?:env:)?[\w]+(\/[^/]+\/.+)$/i)?.[1]
    const matches = candidates.filter(entry => {
      if (!entry.path) return false
      const actual = normalizePath(entry.path)
      if (!suffix) return actual === expected
      return actual.endsWith(/^(?:[a-z]:\/|\/\/)/i.test(actual) ? suffix.toLowerCase() : suffix)
    })
    if (matches.length) return matches.length === 1 ? matches[0] : undefined
    if (candidates.some(entry => entry.path)) return
  }
  if (candidates.length === 1) return candidates[0]
}

// 只返回当前快照里能追溯到这一版目录的正文位置，正文仍按需读取。
export function catalogWithBodies(snap, index) {
  const entries = skillsFor({ ...snap, end:index + 1 }).filter(entry => entry.i === index)
  if (!entries.length) return entries
  for (let i = index + 1; i < snap.end; i++) {
    const piece = snap.pieces[i]
    if (piece.kind !== 'skill' || piece.skill?.status && piece.skill.status !== 'ok') continue
    const detail = skillDetail(snap, i)
    if (detail.catalogIndex !== index || !detail.evidence) continue
    const entry = resolveSkill(entries, detail)
    if (!entry) continue
    entry.bodies ??= []
    entry.bodies.push({ i, step:piece.step, evidence:detail.evidence, provider:detail.provider })
  }
  return entries
}

export function skillDetail(snap, i) {
  const piece = snap.pieces[i]
  const block = piece.text.trim().match(/^<skill>\s*<name>([^<\r\n]+)<\/name>\s*<path>([^<]*SKILL\.md)<\/path>[\s\S]*<\/skill>$/i)
  const path = piece.skill?.path || block?.[2].trim()
  const name = piece.skill?.name || block?.[1].trim() || piece.label.replace(/^Skill · /, '')
  const provider = piece.skill?.provider
  const entry = resolveSkill(skillsFor({ ...snap, end:i }), { name, provider, path })
  const detail = entry ? { ...entry, catalogIndex:entry.i } : { name, source:piece.callId ? '工具返回' : '指令块' }
  if (provider) detail.provider = provider
  if (path && !entry?.path) detail.path = path
  if (block) detail.evidence = '注入上下文'
  else if (piece.skill || piece.callId) detail.evidence = '读取 SKILL.md'
  return { ...detail, i, step:piece.step }
}
