import { blockText } from './calls.mjs'

function unwrap(value) {
  if (typeof value !== 'string' || !value.trimStart().startsWith('{')) return value
  try { return JSON.parse(value) } catch { return value }
}

// 只解析工具传入的补丁。保留每段的原文，不能用当前文件还原当时的内容。
function segmentsOf(call) {
  const args = unwrap(call.input ?? call.arguments)
  const input = typeof args === 'string' ? args : args?.input ?? args?.patch
  if (typeof input !== 'string') return []
  const lines = input.trim().split(/\r?\n/)
  const heredoc = lines[0].match(/^(?:apply_patch\s+)?<<\s*['"]?(\w+)['"]?$/)
  if (heredoc && lines.at(-1) === heredoc[1]) {
    lines.shift()
    lines.pop()
  }
  if (lines.shift() !== '*** Begin Patch' || lines.pop() !== '*** End Patch') return []
  const segments = []
  let part
  for (const [i,line] of lines.entries()) {
    const header = line.match(/^\*\*\* (Add|Update|Delete) File: (.+)$/)
    if (header) {
      const op = header[1].toLowerCase()
      part = {op, path:header[2].trim(), start:i, added:0}
      if (op !== 'delete') part.removed = 0
      segments.push(part)
    } else if (part?.op === 'update' && i === part.start+1 && line.startsWith('*** Move to: ')) {
      part.path = line.slice(13).trim()
    } else if (!part || part.op === 'delete') {
      if (line) return []
    } else if (line.startsWith('+')) part.added++
    else if (part.op === 'add') return []
    else if (line.startsWith('-')) part.removed++
    else if (line && !line.startsWith(' ') && !line.startsWith('@@') && line !== '*** End of File') return []
  }
  for (const [i,part] of segments.entries()) {
    part.text = lines.slice(part.start,segments[i+1]?.start).join('\n')
  }
  return segments
}

export function fileChanges(item, pathKey) {
  const failed = item.error || item.failure || item.isError || item.is_error ||
    /fail|error|denied|declin|cancel|interrupt/i.test(item.status)
  const status = failed ? 'failed' : /^completed$/i.test(item.status) ? 'ok' : 'unknown'
  const parts = []
  for (const [file,change] of Object.entries(item.changes || {})) {
    if (!change || typeof change !== 'object') continue
    const path = change.move_path || file
    if (typeof path === 'string') parts.push({path, op:change.type, change, status})
  }
  const report = [item.stderr,item.stdout].find(text => typeof text === 'string' && text.startsWith('Patch stopped after '))
  if (report) confirmChanges(parts,report.replaceAll('\r\n','\n'),pathKey)
  return parts
}

export function patchSegments(call, result, pathKey) {
  const parts = segmentsOf(call)
  if (!parts.length) return parts
  const raw = unwrap(result?.output)
  const body = raw?.output ?? raw
  const text = (Array.isArray(body) ? body : [body]).map(blockText).join('\n').trim().replaceAll('\r\n','\n')
  const failed = result?.is_error || result?.isError || result?.error || raw?.error ||
    /fail|error|denied|declin|cancel|interrupt/i.test(result?.status) || raw?.metadata?.exit_code > 0 ||
    /^(?:apply_patch (?:verification )?failed|Error:|failed to|aborted|user rejected|Exit code: [1-9])/im.test(text)
  const report = text.replace(/^Exit code: \d+\n(?:Wall time: [^\n]+\n)?Output:\n/,'')
  if (failed && !report.startsWith('Patch stopped after ')) {
    for (const part of parts) part.status = 'failed'
  } else confirmChanges(parts,report,pathKey)
  return parts
}

// 只有实际返回的操作类型和目标路径都一致，才累计对应文件的增删行。
function confirmChanges(parts, text, pathKey) {
  for (const part of parts) part.status = 'unknown'
  const stopped = text.match(/^Patch stopped after (\d+) of (\d+) operations\./)
  if (!stopped && !text.startsWith('Success. Updated the following files:\n')) return
  const rows = [...text.matchAll(/^([AMD]) (.+)$/gm)]
  if (stopped && (Number(stopped[1]) !== rows.length || Number(stopped[2]) !== parts.length)) return
  if (!stopped && rows.length !== parts.length) return
  if (/^\s*\[\.\.\.\]\s*$|output truncated/im.test(text)) return
  const keys = {add:'A',update:'M',delete:'D'}
  const unique = new Map()
  for (const part of parts) {
    const key = keys[part.op] + ' ' + pathKey(part.path)
    unique.set(key, unique.has(key) ? null : part)
  }
  const matched = new Set()
  for (const [,op,path] of rows) {
    const key = op + ' ' + pathKey(path)
    if (!unique.has(key)) return
    if (matched.has(key)) unique.set(key, null)
    matched.add(key)
  }
  for (const key of matched) {
    const part = unique.get(key)
    if (part) part.status = 'ok'
  }
}
