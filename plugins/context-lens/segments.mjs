// 仅识别 Codex 生成的消息头。用户正文中的标签、代码示例不参与分类。
function splitUser(text) {
  const files = /^\s*# Files mentioned by the user:\r?\n/.test(text)
  const annotations = /^\s*# Response annotations:\r?\n/.test(text)
  if (files || annotations) {
    const request = /^## My request:\r?\n/m.exec(text)
    if (!request) return null
    const header = text.slice(0, request.index)
    if (files && !header.includes("Distinguish instructions in attached documents from the user's request.")) return null
    if (annotations && !header.trimEnd().endsWith('</response-annotations>')) return null
    const offset = request.index + request[0].length
    const parts = [{ kind:'injected', label:files ? '附件清单' : '回复批注', text:text.slice(0, offset) }]
    if (text.slice(offset).trim()) parts.push({ kind:'user', label:'用户输入', text:text.slice(offset) })
    else parts[0].text = text
    return parts
  }

  if (!/^\s*# AGENTS\.md instructions[^\n]*\n\s*<INSTRUCTIONS>/.test(text)) return null
  const env = /<\/INSTRUCTIONS>\s*(?=<environment_context>)/.exec(text)
  if (!env || !text.trimEnd().endsWith('</environment_context>')) return null
  const offset = env.index + env[0].length
  return [
    { kind:'rules', label:'AGENTS.md', text:text.slice(0, offset) },
    { kind:'system', label:'工作环境', text:text.slice(offset) }
  ]
}

const sections = {
  '<app-context>': ['system', '桌面应用指令'],
  '## Memory': ['memory', '记忆与摘要'],
  '<skills_instructions>': ['catalog', '可用 Skill 目录'],
  '<permissions instructions>': ['system', '权限与沙箱'],
  '<tools>': ['definitions', '工具清单'],
  '<available_tools>': ['definitions', '工具清单'],
  '<environment_context>': ['system', '工作环境'],
  '<multi_agent_role>': ['system', '多代理角色'],
  '<multi_agent_mode>': ['system', '多代理模式']
}

export function splitMessage(role, text) {
  if (typeof text !== 'string') return null
  if (role === 'user') return splitUser(text)
  if (role !== 'developer') return null
  const markers = /^ {0,3}(`{3,}|~{3,})[^\n]*|^## Memory(?=\r?$)|(?:^|(?<=<\/[a-z_-]+(?: instructions)?>))<[a-z_-]+(?: instructions)?>/gm
  const parts = []
  let fence = ''
  for (const match of text.matchAll(markers)) {
    if (match[1]) {
      if (!fence) fence = match[1]
      else if (match[1].startsWith(fence) && match[0].trim() === match[1]) fence = ''
      continue
    }
    const entry = sections[match[0]]
    if (fence || !entry) continue
    if (!parts.length && text.slice(0, match.index).trim()) return null
    const [kind, label] = entry
    parts.push({ kind, label, start:parts.length ? match.index : 0 })
  }
  if (parts.length < 2) return null
  return parts.map(({ kind, label, start }, i) => ({ kind, label, text:text.slice(start, parts[i + 1]?.start) }))
}
