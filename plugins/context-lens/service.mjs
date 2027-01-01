import { readdirSync, readFileSync, statSync, openSync, readSync, closeSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { analyze, analyzeFiles } from './analyze.mjs'
import { explain, browse, readPiece, skillsFor } from './context.mjs'
import { sumUsage } from './team-metrics.mjs'
import { duplicateStats } from './duplicates.mjs'
import { createVersionChecker } from './version.mjs'
import manifest from './plugin.json' with { type:'json' }
import { networkFor, pulseFor } from './network.mjs'
import { buildPulse } from './pulse-model.mjs'

const home = process.env.CODEX_HOME || join(homedir(), '.codex')
const root = join(home, 'sessions')
const checkVersion = createVersionChecker(join(home, 'cache', manifest.name))
const threads = new Map()
const fileInfo = new Map()
const agentUsage = new Map()
const inFlight = new Map()
const historical = new Set(['browse','detail','piece','skills','command','filePreview'])
const stale = '会话记录已变化，请刷新后重试。'
let scanned = 0
let directory
let cache

// 只核对文件身份与元数据，版本号不暴露磁盘路径，也不需要重新读取日志正文。
function revisionOf(thread) {
  const hash = createHash('sha256').update(thread.id)
  for (const file of thread.files) {
    const s = statSync(file, {bigint:true, throwIfNoEntry:false})
    if (!s) throw new Error(stale)
    hash.update(file).update([s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':'))
  }
  return hash.digest('hex').slice(0,24)
}

// 扫描期间仍在写入时，结果只能凭缓存查询，不能事后按扫描前的版本从磁盘重建。
function scannedVersion(thread, revision) {
  return revisionOf(thread) === revision ? revision : randomUUID()
}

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
  directory = null
  if (!existsSync(root)) {
    fileInfo.clear()
    return
  }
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
  const latest = new Set()
  for (const t of threads.values()) latest.add(t.files.sort().at(-1))
  for (const file of fileInfo.keys()) if (!latest.has(file)) fileInfo.delete(file)
  scanned = Date.now()
}

// 已知会话 ID 时只需文件位置，不为每个历史会话打开文件、读取首尾。
function describe(thread) {
  const file = thread.files.at(-1)
  const stat = statSync(file)
  const info = file.endsWith('.zst') ? { time:stat.mtimeMs } : inspectEnds(file, stat)
  const group = info.sub ? 'agent' : thread.title ? 'main' : 'other'
  const title = thread.title || info.agent || (info.sub ? '子代理 ' : '未命名会话 ') + thread.id.slice(0, 8)
  return { id:thread.id, title, time:info.time, group }
}

function sessionList() {
  if (directory) return directory
  directory = []
  for (const thread of threads.values()) {
    try { directory.push(describe(thread)) } catch { /* 文件可能刚被归档 */ }
  }
  return directory.sort((a,b) => b.time - a.time)
}

function listPage({ id, group, query = '', offset = 0, limit }) {
  const sessions = sessionList()
  // 兼容已打开的旧版面板。
  if (limit == null) return { sessions }
  const needle = query.trim().toLowerCase()
  const matches = sessions.filter(s =>
    (!group || group === 'all' || group === s.group || (group === 'main' && s.id === id)) &&
    (!needle || (s.title + ' ' + s.id).toLowerCase().includes(needle)))
  const start = Math.max(0, Number(offset) || 0)
  const size = Math.max(1, Math.min(100, Number(limit) || 50))
  return { sessions:matches.slice(start, start + size), total:matches.length }
}

// 团队文件列表独立缓存，避免浏览其他线程时挤掉主会话的上下文快照。
const fileCache = new Map()
const maxFileBytes = 24 * 1024 * 1024
function briefFile({ preview, ...row }) {
  return row
}

async function teamFiles(thread, revision, signal) {
  signal?.throwIfAborted()
  const id = thread.id
  let entry = fileCache.get(id)
  if (entry?.revision !== revision || entry.controller.signal.aborted) {
    const controller = new AbortController()
    entry = { revision, controller, readers:0, bytes:0 }
    entry.job = analyzeFiles(thread.files, id, controller.signal).then(({ files }) => {
      const previews = new Set()
      for (const row of files) {
        entry.bytes += 256 + 2 * (row.path.length + (row.absolutePath?.length || 0))
        if (row.preview && !previews.has(row.preview)) {
          previews.add(row.preview)
          entry.bytes += 2 * row.preview.text.length
        }
      }
      let bytes = 0
      for (const item of fileCache.values()) bytes += item.bytes
      for (const [key, item] of fileCache) {
        if (bytes <= maxFileBytes && fileCache.size <= 64) break
        if (!item.done && item !== entry) continue
        bytes -= item.bytes
        fileCache.delete(key)
      }
      entry.revision = scannedVersion(thread, revision)
      entry.done = true
      return { rows:files, version:entry.revision }
    }).catch(error => {
      if (fileCache.get(id) === entry) fileCache.delete(id)
      throw error
    })
  }
  fileCache.delete(id)
  fileCache.set(id, entry)
  entry.readers++
  function release() {
    if (--entry.readers === 0 && !entry.done) entry.controller.abort()
  }
  signal?.addEventListener('abort', release, {once:true})
  try {
    const result = await entry.job
    signal?.throwIfAborted()
    return result
  } finally {
    signal?.removeEventListener('abort', release)
    if (!signal?.aborted) release()
  }
}

function skillRange(data, end, start) {
  const { snapshots, latest, requests } = data
  const at = i => i === snapshots.length ? latest : snapshots[i]
  if (start == null || Number(start) === -1) return skillsFor(at(end))
  const from = Number(start)
  if (!Number.isInteger(from) || from < 0 || from > end) throw new Error('无效的技能查询范围。')
  const entries = new Map()
  for (let i = from; i <= end; i++) {
    const snap = at(i)
    // 同一段历史中只在目录变化时重新解析，保留已被后续目录替换的旧条目。
    if (i > from && i < snapshots.length && snap.history === snapshots[i-1].history &&
        !requests[i].injections.some(item => item.kind === 'catalog')) continue
    for (const skill of skillsFor(snap)) entries.set(skill.name + '\0' + (skill.path || ''), skill)
  }
  return [...entries.values()]
}

export async function getData(args, signal) {
  const { op, request, version, compare, piece, offset = 0 } = args
  let { id } = args
  if (op === 'version') return checkVersion()
  const refresh = op === 'sessions' ? args.limit == null || args.refresh : !threads.has(id)
  if (refresh || Date.now() - scanned > 20000) scan()
  if (op === 'sessions') return listPage(args)
  if (op === 'inspect' && args.initial && !threads.has(id)) {
    const sessions = sessionList()
    if (!sessions.length) return { empty:true }
    id = (sessions.find(s => s.group === 'main') || sessions[0]).id
  }
  const thread = threads.get(id)
  if (!thread) throw new Error('在本机 sessions 目录中找不到这个会话，请重新选择。')
  if (op === 'duplicates') {
    const network = await networkFor(threads, id)
    const stats = await duplicateStats(threads, network.nodes)
    if (network.missing) stats.partial = true
    return stats
  }
  if (op === 'network') return networkFor(threads, id, version)
  if (op === 'pulse') return pulseFor(threads, id, version)
  // 优先读面板展示的原快照。若已被其他会话挤出，仅允许在原版本上重建。
  const pinned = version != null && historical.has(op)
  const savedFiles = op === 'filePreview' && fileCache.get(id)
  const retained = pinned && ((cache?.id === id && cache.version === version) ||
    (savedFiles?.revision === version && !savedFiles.controller.signal.aborted))
  const revision = retained ? version : revisionOf(thread)
  if (pinned && revision !== version) throw new Error(stale)
  if (op === 'inspect' && version === revision) return { unchanged: true }
  if (op === 'files') {
    const result = await teamFiles(thread, revision, signal)
    return { files:result.rows.map(briefFile), version:result.version }
  }
  if (op === 'filePreview') {
    const index = Number(request), fileIndex = Number(piece)
    if (!Number.isInteger(index) || !Number.isInteger(fileIndex)) throw new Error('无效的文件记录。')
    let row
    if (cache?.id === id && cache.version === revision) {
      const active = cache
      row = (await active.result).requests[index]?.files[fileIndex]
      if (pinned && active.version !== version) throw new Error(stale)
    } else {
      const result = await teamFiles(thread, revision, signal)
      if (pinned && result.version !== version) throw new Error(stale)
      row = result.rows.find(f => f.index === index && f.fileIndex === fileIndex)
    }
    if (!row) throw new Error('文件记录已变化，请刷新。')
    return { path:row.path, preview:row.preview || null }
  }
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
    // A、B、A 交错打开时复用尚未完成的同版读取，完成后仍只缓存当前会话。
    if (!inFlight.has(revision)) {
      const cursor = { state:cache?.id === id ? cache.cursor.state : null }
      const entry = { id, version: revision, cursor }
      entry.result = analyze(thread.files, id, cursor).then(data => {
        entry.version = scannedVersion(thread, revision)
        return data
      }).finally(() => inFlight.delete(revision))
      inFlight.set(revision, entry)
    }
    cache = inFlight.get(revision)
  }
  const active = cache
  const data = await active.result.catch(error => {
    if (cache === active) cache = null
    throw error
  })
  if (pinned && active.version !== version) throw new Error(stale)
  const { snapshots, latest, ...summary } = data
  if (op === 'inspect') {
    const requests = summary.requests.map(r => ({
      ...r, files:r.files.map(briefFile), commands: r.commands.map(({ script, ...brief }) => brief)
    }))
    return { ...summary, requests, id, title: thread.title || describe(thread).title, version: active.version }
  }
  if (op === 'command') {
    const cmd = data.requests[Number(request)]?.commands?.[Number(piece)]
    if (!cmd) throw new Error('未找到命令记录。')
    return { text: cmd.script, truncated: cmd.truncated }
  }
  if (op === 'browse' || op === 'piece' || op === 'skills') {
    const n = Number(request)
    const snap = n === snapshots.length ? latest : snapshots[n]
    if (!Number.isInteger(n) || !snap) throw new Error('未找到请求记录。')
    if (op === 'skills') return { skills:skillRange(data,n,compare) }
    if (op === 'piece') return readPiece(snap, Number(piece), Number(offset), args.dispatch == null ? undefined : Number(args.dispatch))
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
    .replace('<!--VERSION-->', manifest.version)
    .replace('/*STYLE*/', () => ['panel','stats','activity','network','team','browser'].map(s => load(s + '.css')).join('\n'))
    .replace('/*BRIDGE*/', () => load('bridge.js'))
    .replace('/*APP*/', () => 'window.teamMath = {sumUsage:' + sumUsage.toString() + ',buildPulse:' + buildPulse.toString() + '};\n' +
      ['stats','activity','pulse','team','network','panel','timeline','browser','version'].map(s => load(s + '.js')).join('\n;\n'))
}
