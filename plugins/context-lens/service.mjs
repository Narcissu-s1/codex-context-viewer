import { readdirSync, readFileSync, statSync, openSync, readSync, closeSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { analyze } from './analyze.mjs'
import { explain, browse, readPiece } from './context.mjs'
import { networkFor } from './network.mjs'

const home = process.env.CODEX_HOME || join(homedir(), '.codex')
const root = join(home, 'sessions')
const threads = new Map()
const fileInfo = new Map()
const agentUsage = new Map()
let scanned = 0
let cache

function inspectEnds(file, stat) {
  const stamp = stat.size + '-' + stat.mtimeMs
  if (fileInfo.get(file)?.stamp === stamp) return fileInfo.get(file)
  const fd = openSync(file, 'r')
  try {
    const buf = Buffer.alloc(Math.min(4096, stat.size))
    readSync(fd, buf, 0, buf.length, 0)
    const head = buf.toString()
    const sub = /"parent_thread_id":"|"subagent":\{|"agent_path":"\/root\//.test(head)
    const agent = head.match(/"agent_path":"([^"]+)"/)?.[1]
    readSync(fd, buf, 0, buf.length, stat.size - buf.length)
    const last = [...buf.toString().matchAll(/(?:^|\n)\{"timestamp":"([^"]+)"/g)].at(-1)
    const result = { stamp, sub, agent, time: Date.parse(last?.[1]) || stat.mtimeMs }
    fileInfo.set(file, result)
    return result
  } finally { closeSync(fd) }
}

function scan() {
  const index = new Map()
  const names = join(home, 'session_index.jsonl')
  if (existsSync(names)) {
    for (const line of readFileSync(names, 'utf8').split('\n')) {
      if (!line.trim()) continue
      try {
        const item = JSON.parse(line)
        if (item.thread_name) index.set(item.id, item.thread_name)
      } catch { /* 写入中的末行留待刷新 */ }
    }
  }
  threads.clear()
  if (!existsSync(root)) return
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
  for (const f of files) {
    const match = f.name.match(/^rollout-.{19}-([a-f0-9-]{36})(?:_[a-f0-9-]{36})?\.jsonl(?:\.zst)?$/i)
    if (!match || !f.isFile()) continue
    const id = match[1]
    const file = join(f.parentPath, f.name)
    const thread = threads.get(id) || { id, files: [], title: index.get(id)?.slice(0, 100) }
    thread.files.push(file)
    threads.set(id, thread)
  }
  for (const t of threads.values()) {
    t.files.sort()
    const file = t.files.at(-1)
    try {
      const stat = statSync(file)
      const info = file.endsWith('.zst') ? { time: stat.mtimeMs } : inspectEnds(file, stat)
      t.time = info.time
      t.group = info.sub ? 'agent' : t.title ? 'main' : 'other'
      t.title ||= info.agent || (info.sub ? '子代理 ' : '未命名会话 ') + t.id.slice(0, 8)
    } catch { threads.delete(t.id) }
  }
  scanned = Date.now()
}

export async function getData({ op, id, request, version, compare, piece, offset = 0 }) {
  if (op === 'sessions' || !threads.has(id) || Date.now() - scanned > 20000) scan()
  if (op === 'sessions') {
    const sessions = Array.from(threads.values(), ({ id, title, time, group }) => ({ id, title, time, group }))
    return { sessions: sessions.sort((a,b) => b.time - a.time) }
  }
  const thread = threads.get(id)
  if (!thread) throw new Error('在本机 sessions 目录中找不到这个会话，请重新选择。')
  if (op === 'network') return networkFor(threads, id)
  const revision = thread.files.map(file => {
    const s = statSync(file)
    return s.size + '-' + Math.floor(s.mtimeMs)
  }).join('.')
  if (op === 'inspect' && version === revision) return { unchanged: true }
  if (op === 'agent') {
    // 只保留子线程末次请求的分类，悬停预览不会替换正在浏览的会话缓存。
    if (agentUsage.get(id)?.revision !== revision) {
      const job = analyze(thread.files, id).then(({requests}) => {
        const last = requests.at(-1)
        return { parts:last?.parts, input:last?.input }
      })
      if (agentUsage.size >= 64) agentUsage.delete(agentUsage.keys().next().value)
      agentUsage.set(id,{ revision, job })
      job.catch(() => { if (agentUsage.get(id)?.job === job) agentUsage.delete(id) })
    }
    return agentUsage.get(id).job
  }
  if (cache?.id !== id || cache.version !== revision) {
    cache = { id, version: revision, result: analyze(thread.files, id) }
  }
  const active = cache
  const data = await active.result.catch(error => {
    if (cache === active) cache = null
    throw error
  })
  const { snapshots, latest, ...summary } = data
  if (op === 'inspect') {
    const requests = summary.requests.map(r => ({
      ...r, commands: r.commands.map(({ script, ...brief }) => brief)
    }))
    return { ...summary, requests, id, title: thread.title, version: revision }
  }
  if (op === 'command') {
    const cmd = data.requests[Number(request)]?.commands?.[Number(piece)]
    if (!cmd) throw new Error('未找到命令记录。')
    return { text: cmd.script, truncated: cmd.truncated }
  }
  if (op === 'browse' || op === 'piece') {
    const n = Number(request)
    const snap = n === snapshots.length ? latest : snapshots[n]
    if (!Number.isInteger(n) || !snap) throw new Error('未找到请求记录。')
    if (op === 'piece') return readPiece(snap, Number(piece), Number(offset))
    return browse(snap, snapshots[Number(compare)])
  }
  if (op === 'detail') {
    const n = Number(request)
    if (!Number.isInteger(n) || !snapshots[n]) throw new Error('未找到这次请求。')
    return explain(snapshots[n], snapshots[n-1], data.requests[n].input)
  }
  throw new Error('无法识别查询。')
}

export function page() {
  const load = name => readFileSync(new URL(name, import.meta.url), 'utf8')
  return load('index.html')
    .replace('/*STYLE*/', () => ['panel','stats','activity','network','browser'].map(s => load(s + '.css')).join('\n'))
    .replace('/*BRIDGE*/', () => load('bridge.js'))
    .replace('/*APP*/', () => ['stats','activity','network','panel','timeline','browser'].map(s => load(s + '.js')).join('\n;\n'))
}
