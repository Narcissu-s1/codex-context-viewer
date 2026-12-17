// 仅从执行记录和结构化的技能注入中提取证据。消息正文、技能目录和工具定义不算调用。
function outputText(output) {
  if (typeof output === 'string') return output
  if (Array.isArray(output)) return output.map(part => part?.text ?? '').join('\n')
  return output?.text ?? ''
}

function itemStatus(item) {
  if (item.failure || item.error || item.result?.isError || item.result?.is_error ||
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
  if (/^(?:Script running|Process running)/i.test(text)) return 'pending'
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
    for (const match of args.matchAll(/(?:([\w.@+-]+|\*)[\\/])?SKILL\.md(?=$|["'\s,)\]])/gi)) {
      const parent = match[1]
      paths.push(args[match.index - 1] === '$' ? null : parent)
    }
  }
  if (!paths.length) return
  const headers = skillHeaders(output).map(m => m[1])
  // 通配路径可能一次返回多份文件，只认返回中确实出现的文件头。
  if (paths.includes('*')) {
    for (const name of new Set(headers)) {
      if (!paths.includes(name)) add('skill', name, '读取 SKILL.md', 'ok', '批量读取返回了该技能的文件头和名称')
    }
  }
  for (const [index, directory] of paths.entries()) {
    if (directory === '*') continue
    const header = headers.find(name => name === directory) ?? (headers.length === paths.length ? headers[index] : null)
    const name = header || directory
    if (!name) continue
    if (header) add('skill', name, '读取 SKILL.md', 'ok', '读取命令返回了技能文件头和技能名称')
    else if (status === 'failed') add('skill', name, '尝试读取', 'failed', '读取 SKILL.md 的命令失败')
    else add('skill', name, '尝试读取', status === 'pending' ? 'pending' : 'seen', '发现 SKILL.md 读取命令，未匹配到技能文件头')
  }
}

function shellInput(call) {
  try {
    const args = JSON.parse(call.arguments)
    return args.cmd ?? args.command
  } catch {
    return null
  }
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

export function extractCalls(events) {
  const rows = []
  function add(kind, name, action, status, evidence) {
    rows.push({kind, name, action, status, evidence})
  }
  const outputs = new Map()
  const calls = []
  const completed = new Set()
  const recorded = new Set()
  const agents = new Map()
  for (const event of events) {
    const p = event.payload
    if (!p) continue
    if (event.type === 'response_item') {
      if (p.type === 'function_call' || p.type === 'custom_tool_call') calls.push(p)
      if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') outputs.set(p.call_id, p)
      if (p.type === 'message' && (p.role === 'user' || p.role === 'developer')) {
        for (const part of Array.isArray(p.content) ? p.content : [p.content]) {
          const text = typeof part === 'string' ? part : part?.text
          const skill = text?.trim().match(/^<skill>\s*<name>([^<\r\n]+)<\/name>\s*<path>[^<]*SKILL\.md<\/path>[\s\S]*<\/skill>$/i)
          if (skill) add('skill', skill[1].trim(), '注入上下文', 'ok', '会话包含独立的技能指令块，未据此推断执行效果')
        }
      }
      continue
    }
    if (event.type !== 'event_msg' || p.type !== 'item_completed' || !p.item) continue
    const item = p.item
    const status = itemStatus(item)
    if (item.type === 'SubAgentActivity' || item.type === 'CollabAgentToolCall') {
      if (item.id && item.kind !== 'completed') agents.set(item.id, item)
      continue
    }
    if (item.id && completed.has(item.id)) continue
    let key
    if (item.type === 'CommandExecution') {
      key = 'exec_command'
      const exit = item.exit_code == null ? '' : ' · 退出码 ' + item.exit_code
      add('tool', key, '终端命令', status, 'CommandExecution' + exit)
      commandSkills(item.command, outputText(item.aggregated_output), status, add)
    } else if (item.type === 'McpToolCall') {
      const server = item.server ?? 'MCP'
      const method = item.tool || item.actionName || 'call'
      const plugin = item.pluginId ?? item.plugin_id
      const app = item.appName ?? item.app_name
      key = toolKey(server, method)
      const source = 'MCP · ' + server + '.' + method
      if (app) add('app', app, item.actionName || method, status, source + (plugin ? ' · ' + plugin : ''))
      else if (plugin) add('plugin', plugin.split('@')[0], method, status, source)
      else add('mcp', server, method, status, 'McpToolCall · ' + source)
    } else if (item.type === 'Extension' || item.type === 'WebSearch') {
      const kind = item.kind || 'web.search'
      key = extensionKeys[kind] || kind.replaceAll('.', '__')
      add('tool', kind.split('.')[0], item.action?.type || kind.slice(kind.indexOf('.') + 1), status, item.type + ' · ' + kind)
    } else if (item.type === 'FileChange' || item.type === 'ImageView') {
      key = item.type === 'FileChange' ? 'apply_patch' : 'view_image'
      add('tool', key, key === 'apply_patch' ? '修改文件' : '查看图片', status, item.type)
    } else continue
    recorded.add(key)
    if (item.id) completed.add(item.id)
  }

  for (const call of calls) {
    if (completed.has(call.call_id)) continue
    const output = outputs.get(call.call_id)
    let status = callStatus(call, output)
    const name = call.name || 'unknown'
    const namespace = call.namespace ?? ''
    const agent = agents.get(call.call_id)
    if (agent || namespace === 'collaboration' || /^(?:spawn|wait|close|resume|interrupt)_agent$/.test(name)) {
      if (agent && status !== 'failed') status = itemStatus(agent)
      add('agent', agent?.agent_path || 'collaboration', name, status, agent?.type || 'function_call · ' + name)
      continue
    }
    const wrapper = name === 'exec' && call.type === 'custom_tool_call'
    const nested = wrapper ? nestedCalls(String(call.input ?? '')) : []
    if (wrapper && !nested.length && recorded.size) continue
    let key = name
    if (namespace.startsWith('mcp__')) key = namespace + '__' + name
    else if (namespace === 'clock') key = 'clock__' + name
    else if (name === 'shell_command' || name === 'shell') key = 'exec_command'
    for (const action of nested.length ? nested : [key]) {
      if (recorded.has(action)) continue
      const evidence = nested.length ? 'exec 脚本中的调用，缺少独立执行记录' :
        (output ? '有调用与返回记录' : '仅有调用记录，未见返回')
      const mcp = action.match(/^mcp__(.+?)__(.+)$/)
      if (mcp) add('mcp', mcp[1], mcp[2], status, evidence)
      else if (action.includes('__')) {
        const [service, method] = action.split('__')
        add('tool', service, method, status, evidence)
      } else {
        add('tool', namespace || (wrapper && !nested.length ? 'functions' : action), action, status, evidence)
        if (!wrapper && action === 'exec_command') commandSkills(shellInput(call), outputText(output?.output), status, add)
      }
    }
  }
  return rows
}
