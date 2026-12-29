import { win32, posix } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { fileChanges, patchSegments } from './patch.mjs'

const home = homedir().replaceAll('\\', '/')
const lines = text => text ? text.split(/\r?\n/).length - Number(text.endsWith('\n')) : 0
const basename = path => path.split(/[\\/]/).at(-1)
const secret = /(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|eyJ[A-Za-z0-9_-]{8})[\w.-]+|[a-zA-Z0-9_-]{48,}/gi

// 只缩短工作区内部的绝对路径，按日志中的路径风格处理跨平台会话。
export function workspacePath(path, cwd) {
  if (!path || typeof cwd !== 'string' || !cwd) return path
  const style = /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(cwd) ? win32 : posix
  if (!style.isAbsolute(path) || !style.isAbsolute(cwd)) return path
  const relative = style.relative(cwd, path)
  if (style.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + style.sep)) return path
  return relative || '.'
}

// 从终端参数中只提取可用于分组的路径。
function filePath(input) {
  if (typeof input === 'string' && input.startsWith('file:///')) {
    try { input = fileURLToPath(input) } catch { return '' }
  }
  if (!input || typeof input !== 'string' || input.length > 600 || /[\r\n\x00]|:\/\/|[=<>\x60|{}]/.test(input)) return ''
  let path = input.replaceAll('\\', '/').replace(/^\$env:USERPROFILE\b/i,'~').replace(/^\.\//,'')
  if (path.toLowerCase().startsWith(home.toLowerCase() + '/')) path = '~' + path.slice(home.length)
  return path.replace(secret, '…')
}

function changes(change) {
  if (change.type !== 'update' && typeof change.content !== 'string') return {}
  if (change.type === 'add') return { added:lines(change.content), removed:0 }
  if (change.type === 'delete') return { added:0, removed:lines(change.content) }
  if (typeof change.unified_diff !== 'string' || !change.unified_diff) return {}
  let added = 0, removed = 0
  for (const line of change.unified_diff.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++ ')) added++
    if (line.startsWith('-') && !line.startsWith('--- ')) removed++
  }
  return { added, removed }
}

const programTypes = {
  read: /^(Get-Content|gc|cat|head|tail|more|type|bat|Import-Csv|Get-FileHash|Get-Item)$/i,
  write: /^(Set-Content|Add-Content|Out-File|Export-Csv|New-Item|Remove-Item|tee|touch|Tee-Object)$/i,
  search: /^(Select-String|rg|grep|findstr|Get-ChildItem|gci|ls|dir|fd|find|Test-Path)$/i,
}

function commandParts(script) {
  // 将引号内的管道、换行及 here-string 视为参数，避免把内嵌程序当作多个命令。
  const commands = []
  const clean = script.slice(0,100000).replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, ' ')
  let words = []
  for (const match of clean.matchAll(/'(?:''|[^'])*'|"(?:[^"\x60]|\x60.)*"|[^\s,;|&'"()]+|[;|&\n]/g)) {
    const token = match[0]
    if (/^[;|&\n]$/.test(token)) {
      if (words.length) commands.push(words)
      words = []
    } else words.push(token.replace(/^['"]|['"]$/g, ''))
  }
  if (words.length) commands.push(words)
  return commands
}

function pathArgs(args, program) {
  const paths = []
  let positional = !/^(rg|grep|Select-String|findstr|fd)$/i.test(program)
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (/^-(LiteralPath|FilePath|Path|Filter|Include|g|-glob)$/i.test(arg)) {
      if (args[i+1]) paths.push(args[++i])
      continue
    }
    if (/^-(Pattern|e|-regexp)$/i.test(arg)) { positional = true; i++; continue }
    if (/^-(TotalCount|Tail|Encoding|First|Last|Skip|Context|Value|A|B|C|m|-max-count|Exclude|ItemType)$/i.test(arg)) { i++; continue }
    if (arg === '--files') positional = true
    if (arg.startsWith('-')) continue
    if (!positional) { positional = true; continue }
    if (/[\\/]|^[*]|^[^.].*\.[\w-]{1,12}$|^\.\w+$/.test(arg)) paths.push(arg)
    if (/^(Set-Content|Add-Content|Out-File|Export-Csv)$/i.test(program)) break
  }
  return paths.filter(path => !/^(\$(?!env:USERPROFILE)|-)|[;\r\n]/i.test(path))
}

function shellRecord(item, payload) {
  const argv = Array.isArray(item.command) ? item.command : [item.command || '']
  const shell = argv.length > 1 ? basename(argv[0]).replace(/\.exe$/i,'') : 'shell'
  const ms = item.duration?.secs != null
    ? Math.round(item.duration.secs * 1000 + (item.duration.nanos || 0) / 1e6)
    : item.ms ?? (payload.started_at_ms != null && payload.completed_at_ms != null
        ? Math.max(0,payload.completed_at_ms - payload.started_at_ms) : null)
  const status = /fail|error|declin|denied|cancel|interrupt/i.test(item.status) || (Number.isInteger(item.exit_code) && item.exit_code !== 0)
    ? 'failed' : item.exit_code === 0 || item.status === 'completed' ? 'ok' : 'unknown'
  const bg = !!item.background || /background/i.test(item.source || '') || /(?:^|[;\n])\s*(Start-Job|Start-Process)\b|[^&]&\s*$/i.test(argv.at(-1))
  const cmd = {shell:shell.replace(secret,'…').slice(0,42), programs:[], ms, exit:item.exit_code ?? null, status, bg, time:payload.started_at_ms}
  const script = String(argv.at(-1))
    .replace(/(bearer\s+|(?:password|api[_-]?key|access[_-]?token|authorization|secret)\s*[:=]\s*)[^\s;]+/gi,'$1…')
    .replace(secret,'…')
  cmd.preview = script.trim().slice(0, 180)
  cmd.lines = lines(script.trim())
  cmd.signature = createHash('sha256').update(script.trim()).digest('hex').slice(0, 24)
  cmd.script = script.slice(0, 24000)
  cmd.truncated = script.length > cmd.script.length
  const files = new Map()
  function track(kind, raw, hits = 0) {
    const path = filePath(raw)
    if (!path) return
    const key = kind + path
    if (files.size >= 300 && !files.has(key)) return
    const row = files.get(key) || {kind, path, status}
    if (hits) row.hits = (row.hits || 0) + hits
    files.set(key,row)
  }
  for (const p of item.parsed_cmd || []) {
    if (p.type === 'read') track('read', p.path || p.name)
    if (['search','list_files'].includes(p.type)) track('search', p.path)
  }
  let matchOutput = false
  for (const part of commandParts(String(argv.at(-1)))) {
    if (part[0].startsWith('$') && part[1] === '=') part.splice(0,2)
    const program = basename(part[0] || '').replace(/\.exe$/i,'')
    if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,47}$/.test(program) || /^(if|else|then|do|fi|for|try|catch|function|return)$/i.test(program)) continue
    if (cmd.programs.length < 64) cmd.programs.push(program.replace(secret,'…'))
    const kind = Object.keys(programTypes).find(k => programTypes[k].test(program))
    if (!kind) continue
    for (const path of pathArgs(part.slice(1),program)) track(kind,path)
    if (/^(rg|grep|Select-String|findstr)$/i.test(program)) matchOutput = true
  }
  if (matchOutput && typeof item.aggregated_output === 'string') {
    for (const line of item.aggregated_output.slice(0,160000).split('\n')) {
      const path = line.match(/^\s*((?:[a-z]:[\\/])?[^:\r\n]{1,260}\.[a-z\d_-]{1,12}):\d+:/i)?.[1]
      if (path) track('search',path,1)
    }
  }
  if (!cmd.programs.length) cmd.programs.push(cmd.shell)
  return {cmd,files:[...files.values()]}
}

// 团队中不同工作目录的同名文件不能合并。保留原始短路径用于显示。
function absolutePath(path, cwd) {
  const name = path.replace(/^~(?=\/|$)/, home)
  cwd = (cwd || '').replace(/^~(?=\/|$)/, home)
  const style = /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(cwd || name) ? win32 : posix
  if (!style.isAbsolute(name) && !style.isAbsolute(cwd)) return
  return filePath(style.resolve(cwd, name))
}

function previewOf(text, label) {
  if (typeof text !== 'string' || !text) return
  // 长字符串的切片可能把完整命令输出保留在缓存中。
  const truncated = text.length > 24000
  if (truncated) text = Buffer.from(text.slice(0, 24000)).toString()
  return { label, text, truncated }
}

function isPatchCall(p) {
  return (p.type === 'custom_tool_call' || p.type === 'function_call') &&
    p.name === 'apply_patch' && (!p.namespace || p.namespace === 'functions')
}

export function activityFor(events, cwd) {
  const commands = [], files = [], seen = new Set()
  const outputs = new Map()
  const legacy = []
  const patches = new Map(), open = new Set()
  function pathKey(value) {
    const path = absolutePath(value, cwd) || value.replaceAll('\\','/').replace(/^\.\//,'')
    return /^[a-z]:\//i.test(path) ? path.toLowerCase() : path
  }
  let activeCall
  function addCommand(item,p,callId) {
    const row = shellRecord(item,p)
    row.cmd.callId = callId
    const command = commands.push(row.cmd)-1
    const preview = previewOf(item.aggregated_output, '命令返回 · 可能包含多个文件')
    const base = item.cwd && typeof item.cwd === 'string' ? absolutePath(item.cwd, cwd) : cwd
    for (const file of row.files) {
      const absolute = absolutePath(file.path, base)
      files.push({...file,command,callId,time:p.started_at_ms,absolutePath:absolute,preview})
    }
  }
  for (const event of events) {
    const {type,payload:p} = event
    if (type === 'response_item') {
      // 一次外层工具调用可能执行多条命令。执行项的 id 与上下文中的 call_id 不同。
      if (p.type.endsWith('_call')) {
        activeCall = p.call_id || p.id
        const key = activeCall || p
        if (isPatchCall(p) && !patches.has(key)) patches.set(key, {call:p, paths:new Set(), evidence:[event]})
        open.add(key)
      }
      if (p.type.endsWith('_call_output')) {
        const key = p.call_id || (open.size === 1 && open.values().next().value)
        const patch = patches.get(key)
        if (patch && !patch.output && p.type === patch.call.type + '_output') {
          patch.output = p
          patch.evidence.push(event)
        }
        open.delete(key)
        if (activeCall === p.call_id) activeCall = undefined
      }
      if (p.type === 'function_call' && /^(exec_command|shell_command|shell)$/.test(p.name)) legacy.push(p)
      if (p.type === 'function_call_output') outputs.set(p.call_id, p.output)
      continue
    }
    if (type !== 'event_msg' || p.type !== 'item_completed' || !p.item) continue
    const item = p.item
    if (item.id && seen.has(item.id)) continue
    if (item.id) seen.add(item.id)
    const callId = item.call_id || activeCall
    if (item.type === 'CommandExecution') addCommand(item,p,callId)
    if (item.type === 'ImageView' && filePath(item.path)) {
      files.push({kind:'image',path:filePath(item.path),callId,time:p.started_at_ms})
    }
    if (item.type === 'FileChange') {
      const parent = item.parent_call_id || p.call_id || (item.call_id !== item.id && item.call_id)
      const key = parent || (patches.has(item.id) ? item.id : open.size === 1 && open.values().next().value)
      const patch = patches.get(key)
      patch?.evidence.push(event)
      const owner = patch ? patch.call.call_id || patch.call.id : parent || (typeof key === 'string' ? key : item.id)
      for (const {path:raw,change,status} of fileChanges(item,pathKey)) {
        const path = filePath(raw)
        if (!path) continue
        patch?.paths.add(pathKey(raw))
        const label = change.type === 'add' ? '新增内容' : change.type === 'delete' ? '删除内容' : '补丁'
        const preview = previewOf(change.unified_diff || change.content, status === 'ok' ? label : label + ' · 未确认应用')
        files.push({kind:'write',path,op:change.type,callId:owner,time:p.started_at_ms,preview,
          status,...(status === 'ok' && changes(change))})
      }
    }
  }
  // 同一调用的执行项优先。原始补丁只补充缺失的文件段，不能重复计算已经落盘的变更。
  for (const {call, output, paths} of patches.values()) {
    for (const part of patchSegments(call, output, pathKey)) {
      const path = filePath(part.path)
      if (!path || paths.has(pathKey(part.path))) continue
      const {op,status,added,removed} = part
      const preview = previewOf(part.text, status === 'ok' ? '补丁' : '补丁 · 未确认应用')
      files.push({kind:'write',path,op,callId:call.call_id || call.id,preview,status,
        ...(status === 'ok' && {added,removed})})
    }
  }
  // 旧日志没有独立的执行项，只使用工具返回开头的退出码和用时字段。
  if (!commands.length) {
    for (const call of legacy) {
      let args
      try { args = JSON.parse(call.arguments) } catch { continue }
      const output = outputs.get(call.call_id)
      const prelude = typeof output === 'string' ? output.slice(0,240) : ''
      const code = prelude.match(/(?:Process exited with code |Exit code:\s*)(-?\d+)/i)
      const time = prelude.match(/Wall time:\s*([\d.]+)\s*s/i)
      addCommand({command:args?.cmd || args?.command || '',exit_code:code ? Number(code[1]) : null,
        cwd:args?.workdir || args?.cwd, aggregated_output:output,
        ms:time ? Math.round(Number(time[1])*1000) : null, background:/Process running with session ID/i.test(prelude)}, {}, call.call_id)
    }
  }
  const workspace = filePath(cwd).replace(/^~(?=\/|$)/, home)
  for (const file of files) {
    file.absolutePath ||= absolutePath(file.path, cwd)
    const absolute = (file.absolutePath || file.path).replace(/^~(?=\/|$)/, home)
    const relative = workspacePath(absolute, workspace)
    if (relative !== absolute) file.displayPath = relative.replaceAll('\\', '/')
  }
  return {files,commands,patches}
}
