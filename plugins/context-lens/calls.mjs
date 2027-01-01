const textTypes = new Set(['text', 'input_text', 'output_text', 'summary_text'])
export function blockText(block) {
  if (typeof block === 'string') return block
  if (typeof block?.text === 'string' && (block.type == null || textTypes.has(block.type))) return block.text
}

// 仅从执行记录和结构化的技能注入中提取证据。消息正文、技能目录和工具定义不算调用。
function outputText(output) {
  return (Array.isArray(output) ? output : [output]).map(blockText).filter(text => text !== undefined).join('\n')
}

function objectOf(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value
  if (typeof value !== 'string' || !value.trimStart().startsWith('{')) return {}
  try { return JSON.parse(value) || {} } catch { return {} }
}

function itemStatus(item) {
  if (item.failure || item.error || item.isError || item.is_error || item.result?.isError || item.result?.is_error ||
      (typeof item.exit_code === 'number' && item.exit_code !== 0) ||
      /failed|error|cancel|declined|denied|interrupted/i.test(item.status)) return 'failed'
  if (/running|pending|in.progress/i.test(item.status)) return 'pending'
  return 'ok'
}

function callStatus(call, output) {
  if (itemStatus(call) === 'failed') return 'failed'
  if (!output) return 'pending'
  const text = outputText(output.output).trimStart()
  if (itemStatus(output) === 'failed' ||
      /^(?:Script failed|Error:|failed to|tool error|execution error|aborted|user rejected)|^Process exited with code [1-9]/im.test(text.slice(0, 240))) return 'failed'
  if (itemStatus(output) === 'pending' || /^(?:Script running|Process running)/i.test(text)) return 'pending'
  return 'seen'
}

export function skillHeaders(text) {
  return [...text.matchAll(/^---[ \t]*[\r\n]+\s*name:\s*["']?([^\s"'#]+)["']?/gim)]
}

function commandSkills(command, output, status, add) {
  const script = Array.isArray(command) ? command.at(-1) : command
  if (!script || !/SKILL\.md/i.test(script)) return
  // 列目录、查文件是否存在及搜索源码均不代表读取。变量路径可从返回的 YAML 识别。
  const reads = String(script).matchAll(/(?:^|[;&|(\n{])\s*(?:Get-Content|gc|cat|type|head|more)\s+([^;\r\n|]+)/gi)
  const paths = []
  for (const [, args] of reads) {
    if (/-TotalCount\s+0\b/i.test(args)) continue
    for (const match of args.matchAll(/(?:^|[\s,(@])(["'])([^"']*?SKILL\.md)\1|(?:^|[\s,(@])([^\s"',()]*SKILL\.md)(?=$|[\s,)\]])/gi)) {
      const path = match[2] || match[3]
      const dir = path.split(/[\\/]/).at(-2)
      if (!dir && !/^SKILL\.md$/i.test(path)) continue
      paths.push({path, directory: dir && !/^[$.]/.test(dir) ? dir : null})
    }
  }
  if (!paths.length) return
  const headers = skillHeaders(output).map(m => m[1])
  // 通配路径可能一次返回多份文件，只认返回中确实出现的文件头。
  if (status !== 'failed' && paths.some(p => p.directory === '*')) {
    for (const name of new Set(headers)) {
      if (!paths.some(p => p.directory === name)) add('skill', name, '读取 SKILL.md', 'ok', '批量读取返回了该技能的文件头和名称')
    }
  }
  for (const [index, {path, directory}] of paths.entries()) {
    if (directory === '*') continue
    const header = headers.find(name => name === directory) ?? (headers.length === paths.length ? headers[index] : null)
    const name = header || directory
    if (!name) continue
    if (status === 'failed') add('skill', name, '尝试读取', 'failed', '读取 SKILL.md 的命令失败', {path})
    else if (header) add('skill', name, '读取 SKILL.md', 'ok', '读取命令返回了技能文件头和技能名称', {path})
    else add('skill', name, '尝试读取', status === 'pending' ? 'pending' : 'seen', '发现 SKILL.md 读取命令，未匹配到技能文件头', {path})
  }
}

// skills.read 还可以读取包内其他资源。只把技能正文或匹配的文件头当作成功证据。
function recordNative(input, output, status, evidence, add) {
  const args = objectOf(input)
  const text = outputText(output)
  const parts = Array.isArray(output) ? output : [output]
  const records = parts.map(part => objectOf(part?.text ?? part))
  if (records.some(record => itemStatus(record) === 'failed')) status = 'failed'
  const result = records.find(record => typeof record.contents === 'string') || records[0] || {}
  const resource = result.resource || args.resource
  if ([args.resource, resource].some(value => value && !/(?:^|[\\/])SKILL\.md$/i.test(value))) {
    return add('tool', 'skills', 'read', status, evidence)
  }
  const pkg = args.package || args.skill_name || args.skill || args.name
  const contents = typeof result.contents === 'string' ? result.contents : ''
  const header = skillHeaders(contents || text)[0]?.[1]
  const name = typeof pkg === 'string' ? pkg.split(':').at(-1) : header
  if (!name || typeof name !== 'string') return add('tool', 'skills', 'read', status, evidence)
  const extra = {native:true}
  if (typeof pkg === 'string' && pkg.includes(':')) extra.provider = pkg.slice(0, pkg.lastIndexOf(':'))
  if (typeof result.skill_root === 'string' && result.skill_root) extra.path = result.skill_root.replace(/[\\/]$/, '') + '/SKILL.md'
  else if (typeof resource === 'string' && /[\\/]/.test(resource)) extra.path = resource
  if (status !== 'failed' && status !== 'pending') {
    status = header === name || (!header && contents.trim()) ? 'ok' : 'seen'
  }
  const description = {failed:'返回失败', pending:'尚未返回', ok:'返回了技能正文', seen:'未返回可核对的技能正文'}
  add('tool', 'skills', 'read', status, evidence)
  const row = add('skill', name, status === 'ok' ? '读取 SKILL.md' : '尝试读取', status, 'skills.read ' + description[status], extra)
  if (status === 'ok') Object.defineProperty(row, 'skillText', {value:contents || text})
}

function toolKey(server, method) {
  return server ? 'mcp__' + server + '__' + method.replaceAll('.', '_') : method
}

const extensionKeys = {
  'web.search': 'web__run',
  'image_gen.generation': 'image_gen__imagegen',
  'clock.sleep': 'clock__sleep',
}

// functions.exec 的脚本可能并发执行多次工具。优先采用每次实际执行的 item_completed，
// 仅对缺少该事件的接口展示脚本中的调用线索；从不执行会话里的代码。
function nestedCalls(script) {
  const code = script.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ' ')
  return [...code.matchAll(/\btools\.([\w-]+)\s*\(/g)].map(match => match[1])
}

function callKey(call) {
  const {name, namespace} = call
  if (namespace?.startsWith('mcp__')) return namespace + '__' + name
  if (namespace === 'clock') return 'clock__' + name
  if ((namespace === 'skills' && name === 'read') ||
      (!namespace && ['skills.read','skills__read'].includes(name))) return 'skills__read'
  if (name === 'shell_command' || name === 'shell') return 'exec_command'
  return name || 'unknown'
}

function itemKey(item) {
  switch (item.type) {
    case 'CommandExecution': return 'exec_command'
    case 'FileChange': return 'apply_patch'
    case 'ImageView': return 'view_image'
    case 'McpToolCall': return toolKey(item.server ?? 'MCP', item.tool || item.actionName || 'call')
    case 'SubAgentActivity':
    case 'CollabAgentToolCall': return 'collaboration'
    case 'Extension':
    case 'WebSearch': {
      const kind = item.kind || 'web.search'
      return Object.hasOwn(extensionKeys, kind) ? extensionKeys[kind] : kind.replaceAll('.', '__')
    }
  }
}

function recordItem(item, key, call, add) {
  const status = call && callStatus(call.payload, call.output) === 'failed' ? 'failed' : itemStatus(item)
  if (item.type === 'CommandExecution') {
    const exit = item.exit_code == null ? '' : ' · 退出码 ' + item.exit_code
    add('tool', key, '终端命令', status, 'CommandExecution' + exit)
    const args = objectOf(call?.payload.arguments)
    commandSkills(item.command ?? args.cmd ?? args.command, outputText(item.aggregated_output ?? call?.output?.output), status, add)
  } else if (item.type === 'McpToolCall') {
    const server = item.server ?? 'MCP'
    const method = item.tool || item.actionName || 'call'
    const plugin = (item.pluginId ?? item.plugin_id)?.split('@')[0]
    const app = item.appName ?? item.app_name
    const source = 'MCP · ' + server + '.' + method
    // 保留同一派发的所有身份，界面可按任一身份筛选，调用只占一行。
    const sources = {}
    if (item.server) sources.mcp = item.server
    if (plugin) sources.plugin = plugin
    if (app) sources.app = app
    const kind = app ? 'app' : plugin ? 'plugin' : 'mcp'
    add(kind, sources[kind] || server, item.actionName || method, status,
      source + (app && plugin ? ' · 插件 ' + plugin : ''), {sources})
  } else if (key === 'collaboration') {
    add('agent', item.agent_path || 'collaboration', call?.payload.name || item.tool || item.kind || 'agent', status, item.type)
  } else if (key === 'skills__read') {
    const input = item.arguments || item.action || call?.payload.arguments
    recordNative(input, item.result ?? item.output ?? call?.output?.output, status, item.type + ' · skills.read', add)
  } else if (item.type === 'Extension' || item.type === 'WebSearch') {
    const kind = item.kind || 'web.search'
    add('tool', kind.split('.')[0], item.action?.type || kind.slice(kind.indexOf('.') + 1), status, item.type + ' · ' + kind)
  } else {
    add('tool', key, key === 'apply_patch' ? '修改文件' : '查看图片', status, item.type)
  }
}

function recordCall(key, namespace, status, evidence, add, extra) {
  const mcp = key.match(/^mcp__(.+?)__(.+)$/)
  if (mcp) add('mcp', mcp[1], mcp[2], status, evidence, extra)
  else if (key.includes('__')) {
    const [service, method] = key.split('__')
    add('tool', service, method, status, evidence, extra)
  } else if (namespace === 'collaboration' || /^(?:spawn|wait|close|resume|interrupt)_agent$/.test(key)) {
    add('agent', 'collaboration', key, status, evidence, extra)
  } else add('tool', namespace || key, key, status, evidence, extra)
}

export function extractCalls(events) {
  const rows = []
  const calls = [], items = [], outputs = []
  const byId = new Map(), seenItems = new Set()
  let callId, itemId
  function add(kind, name, action, status, evidence, extra) {
    const row = {kind, name, action, status, evidence, counted:kind !== 'skill', program:false, ...extra}
    if (callId) row.callId = callId
    if (itemId) row.itemId = itemId
    rows.push(row)
    return row
  }

  for (const [index, event] of events.entries()) {
    const p = event.payload
    if (!p) continue
    if (event.type === 'response_item') {
      if (p.type === 'function_call' || p.type === 'custom_tool_call') {
        const id = p.call_id || p.id
        if (id && byId.has(id)) continue
        const program = p.name === 'exec' && p.type === 'custom_tool_call'
        const call = {id, key:callKey(p), payload:p, index, end:Infinity, program, items:[]}
        calls.push(call)
        if (id) byId.set(id, call)
      } else if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        outputs.push({p,index})
      } else if (p.type === 'message' && (p.role === 'user' || p.role === 'developer')) {
        for (const part of Array.isArray(p.content) ? p.content : [p.content]) {
          const text = blockText(part)
          const skill = text?.trim().match(/^<skill>\s*<name>([^<\r\n]+)<\/name>\s*<path>([^<]*SKILL\.md)<\/path>[\s\S]*<\/skill>$/i)
          if (skill) add('skill', skill[1].trim(), '注入上下文', 'ok', '会话包含独立的技能指令块，未据此推断执行效果', {path:skill[2]})
        }
      }
      continue
    }
    if (event.type !== 'event_msg' || p.type !== 'item_completed' || !p.item) continue
    const item = p.item
    const key = itemKey(item)
    if (!key || (item.type === 'SubAgentActivity' && item.kind === 'completed')) continue
    if (item.id && seenItems.has(item.id)) continue
    if (item.id) seenItems.add(item.id)
    // 某些执行项将自己的 id 也写在 call_id 中，它不能指明外层程序。
    const parent = item.parent_call_id || p.call_id || (item.call_id !== item.id && item.call_id)
    items.push({item, key, index, parent})
  }

  // 先关联明确的 ID。缺 ID 的旧记录只在同一时间段存在唯一候选时配对。
  for (const {p,index} of outputs) {
    let call = byId.get(p.call_id)
    if (!p.call_id) {
      const open = calls.filter(c => c.index < index && c.end > index && p.type === c.payload.type + '_output')
      if (open.length === 1) call = open[0]
    }
    if (!call || (call.output && callStatus(call.payload, call.output) !== 'pending')) continue
    call.output = p
    if (callStatus(call.payload, p) !== 'pending') call.end = index
  }
  const unmatched = []
  for (const entry of items) {
    const call = byId.get(entry.parent) || byId.get(entry.item.id)
    if (call) call.items.push(entry)
    else unmatched.push(entry)
  }
  for (const entry of unmatched) {
    const {item, key, index, parent} = entry
    if (key === 'collaboration' && item.type === 'SubAgentActivity') continue
    const possible = parent ? [] : calls.filter(c => c.index < index && index < c.end &&
      (c.program || (!c.items.length && c.key === key && (!item.id || !c.id))))
    if (possible.length === 1) possible[0].items.push(entry)
    else {
      callId = parent || item.id
      itemId = item.id
      recordItem(item, key, null, add)
    }
  }

  for (const call of calls) {
    const {payload, key, program, output} = call
    callId = call.id
    itemId = undefined
    const status = callStatus(payload, output)
    let programRow
    if (program) {
      const dispatched = new Set(call.items.map(entry => entry.key))
      const evidence = call.items.length ? '外层程序 · 已记录 ' + call.items.length + ' 次派发，程序不重复计入' :
        (output ? '程序已返回，未见独立派发记录' : '程序尚未返回，未见独立派发记录')
      programRow = add('tool', 'functions', 'exec', status, evidence, {program:true, counted:!call.items.length})
      const hints = [...new Set(nestedCalls(String(payload.input ?? '')))].filter(name => !dispatched.has(name))
      Object.defineProperty(programRow, 'execution', {value:{dispatches:[], hints}})
      for (const action of hints) {
        recordCall(action, '', 'seen', '仅在 exec 脚本中出现，无法确认执行', add, {counted:false, hint:true})
      }
    }
    if (call.items.length) {
      // 同一直接调用只有一次。程序内部的执行项各自有独立 ID。
      for (const {item, key, index} of program ? call.items : call.items.slice(0,1)) {
        itemId = item.id
        const first = rows.length
        recordItem(item, key, program ? null : call, add)
        if (program) {
          const {status, sources} = rows[first]
          programRow.execution.dispatches.push({name:key, itemId, status, sources, source:events[index].dispatchSource})
        }
      }
    } else if (!program) {
      const evidence = output ? '有调用与返回记录' : '仅有调用记录，未见返回'
      if (key === 'skills__read' && (!payload.namespace || payload.namespace === 'skills')) {
        recordNative(payload.arguments ?? payload.input, output?.output, status, evidence, add)
        continue
      }
      recordCall(key, payload.namespace, status, evidence, add)
      if (key === 'exec_command') {
        const args = objectOf(payload.arguments)
        commandSkills(args.cmd ?? args.command, outputText(output?.output), status, add)
      }
    }
  }
  return rows
}
