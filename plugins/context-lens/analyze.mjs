import { imageKey, logRecords } from './media.mjs'
import { createReadStream, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Context, attribute, messageKind, skillsFor, resolveSkill } from './context.mjs'
import { splitMessage } from './segments.mjs'
import { blockText, extractCalls } from './calls.mjs'
import { activityFor } from './activity.mjs'
import { timingFor } from './stats.mjs'
import { normalizeUsage } from './team-metrics.mjs'

const blocks = value => Array.isArray(value) ? value : [value]
const shortTitle = text => typeof text === 'string' ? text.replace(/^[\s#]*Files mentioned by the user:[\s\S]*?## My request:\s*/i, '')
  .replace(/\s+/g, ' ').trim().slice(0, 110) : ''

function isOutput(p) {
  return p.role === 'assistant' || p.type === 'reasoning' || p.type.endsWith('_call')
}

const planLabels = new Map([['pending','待办'],['in_progress','进行中'],['completed','完成']])

function readPlan(call) {
  let args = call.arguments
  if (typeof args === 'string') {
    try { args = JSON.parse(args) } catch { return }
  }
  if (!Array.isArray(args?.plan)) return
  const steps = new Map()
  for (const item of args.plan) {
    const name = typeof item?.step === 'string' && item.step.trim()
    if (!name || !planLabels.has(item.status) || steps.has(name)) return
    steps.set(name, item.status)
  }
  return steps
}

function planAccepted(p) {
  const output = p.output
  const parts = Array.isArray(output) ? output : [output]
  const failed = entry => entry?.error || entry?.failure || entry?.isError || entry?.is_error ||
    entry?.success === false || /failed|error|cancel|denied|aborted|pending|running/i.test(entry?.status)
  if (failed(p) || parts.some(failed)) return false
  const text = parts.map(blockText).filter(Boolean).join('\n').trim()
  return /^plan updated[.!]?$/i.test(text) || output?.success === true || p.success === true
}

// 只比较获得明确成功响应的计划。整份清单替换时，不把消失的任务视为已完成。
function planMilestones(plans) {
  const markers = new Map()
  let previous = new Map()
  for (const {index, steps, accepted} of plans.values()) {
    if (!accepted) continue
    const changed = []
    let completed = 0
    for (const [name, status] of steps) {
      if (status === 'completed') completed++
      if (previous.get(name) !== status) changed.push(shortTitle(name) + '（' + planLabels.get(status) + '）')
    }
    previous = steps
    if (!changed.length) continue
    const extra = changed.length > 2 ? ' 等 ' + changed.length + ' 项' : ''
    const title = '计划 · 已完成 ' + completed + '/' + steps.size + ' · ' + changed.slice(0,2).join('、') + extra
    if (!markers.has(index)) markers.set(index, [])
    markers.get(index).push(title)
  }
  return markers
}

export function analyze(files, id, cursor) {
  return scan(files, id, false, undefined, cursor)
}

// 共用轮次和用量边界，避免团队视图跳转到不同请求。只读文件时不构建上下文、不分词。
export function analyzeFiles(files, id, signal) {
  return scan(files, id, true, signal)
}

// 只有活动会话的单个普通日志保留续读位置。核对原始字节前缀可识别同名重写，
// 无需再次构造旧事件、解码图片或计算历史分词。
async function resumeLog(file, id, cursor) {
  const saved = cursor.state
  cursor.state = null
  if (saved?.file !== file || saved.id !== id || statSync(file).size <= saved.end) return
  const hash = createHash('sha256')
  const prefix = createReadStream(file, { end:saved.end-1, highWaterMark:256*1024 })
  for await (const chunk of prefix) hash.update(chunk)
  if (hash.copy().digest('hex') !== saved.hash) return
  return { ...saved, hash }
}

async function scan(files, id, filesOnly, signal, cursor, corrections) {
  const resumable = cursor && files.length === 1 && !files[0].endsWith('.zst')
  const saved = resumable ? await resumeLog(files[0], id, cursor) : null
  if (cursor && !resumable) cursor.state = null
  let {requests = [], turns = [], snapshots = [], seen = new Map(), context = new Context(),
    model, limit, base, skipped = 0, lastTotal, compressed = false,
    directTurns = new Set(), anonymousTurns = new Set(), patchIds = new Set(),
    effort, provider, tracks = [], results = new Map(), skillNames = new Set(), plans = new Map()} = saved || {}
  let turn = turns.at(-1), before, pending
  const replacements = corrections?.replacements || saved?.replacements || new Map()
  const patchOwners = new Map(), latePatches = new Set()
  const openCalls = new Map()
  const priorOpenIds = new Set(saved?.openIds)
  const locationKey = (history, id) => (history.start || 0) + ':' + id
  const bodyKey = row => JSON.stringify([row.itemId, row.name, row.provider, row.path])
  let rescan = false
  let events = []
  function indexResults(pieces, start, end) {
    for (let i = start; i < end; i++) {
      const { callId, kind, skill, execution, pending } = pieces[i]
      if (!callId) continue
      const key = locationKey(context.history, callId)
      const links = {...results.get(key)}
      const position = { request:requests.length, piece:i, kind }
      if (kind === 'calls') {
        const count = execution?.dispatches.length || 0
        if (!links.parameter || count > links.dispatches) {
          links.parameter = position
          links.dispatches = count
        }
      } else if (!links.result || (links.pending && !pending)) {
        links.result = position
        links.pending = pending
      }
      if (skill) {
        const id = bodyKey(skill)
        if (!links.bodies?.[id]?.result || skill.bodyStatus === 'full') {
          links.bodies = {...links.bodies, [id]:{result:position, bodyStatus:skill.bodyStatus}}
        }
      }
      results.set(key, links)
    }
  }

  function begin(turnId, status = 'running') {
    if (turn && turn.id === turnId) return
    turn = { id: turnId, n: turns.length + 1, title: '', status, count: 0 }
    turns.push(turn)
  }

  function resolveCalls(rows, request) {
    let catalog
    for (const call of rows) {
      if (call.kind !== 'skill') continue
      catalog ??= skillsFor(snapshots[request.index])
      const entry = resolveSkill(catalog, call)
      if (entry) {
        call.catalogName = entry.name
        if (entry.path) call.catalogPath = entry.path
      }
    }
  }

  function extendCall(owner, event) {
    owner.evidence.push(event)
    const {request, evidence, callId} = owner
    const rows = extractCalls(evidence).filter(c => c.callId === callId)
    resolveCalls(rows, request)
    const first = request.calls.findIndex(c => c.callId === callId)
    request.calls = request.calls.filter(c => c.callId !== callId)
    request.calls.splice(first, 0, ...rows.map(row => ({...row})))
    const program = rows.find(c => c.program)
    if (program && event.type === 'event_msg') context.setProgram(program, snapshots.at(-1))
    if (!rows.some(c => c.status === 'pending')) openCalls.delete(callId)
    return rows
  }

  function finish() {
    if (pending) {
      const activity = activityFor(events, context.cwd)
      pending.files = activity.files
      if (!filesOnly) pending.commands = activity.commands
      // 补丁结果可以在用量结算后到达。只保留本次扫描用到的补丁证据，续读点仅存 ID。
      for (const [callId,{evidence}] of activity.patches) {
        if (typeof callId !== 'string' || patchIds.has(callId)) continue
        patchIds.add(callId)
        patchOwners.set(callId,{callId,request:pending,cwd:context.cwd,evidence})
      }
    }
    if (pending && !filesOnly) {
      pending.calls = extractCalls(events)
      // 在证据产生时确定来源，避免后来新增的同名目录改变历史归属。
      resolveCalls(pending.calls, pending)
      for (const call of pending.calls) {
        if (call.program) context.setProgram(call, snapshots.at(-1))
        if (!call.callId || call.status !== 'pending' || (!call.program && !call.native)) continue
        const callId = call.callId
        const ids = new Set(pending.calls.filter(c => c.callId === callId && c.itemId).map(c => c.itemId))
        const evidence = events.filter(({payload:p}) => p.call_id === callId ||
          p.item?.parent_call_id === callId || ids.has(p.item?.id))
        openCalls.set(callId, {callId, request:pending, evidence})
      }
      // 只保留统计字段。原生读取正文和程序派发索引已用来关联片段。
      pending.calls = pending.calls.map(row => ({...row}))
      pending.timing = timingFor(events, pending, requests[pending.index - 1])
      const summaries = []
      for (const { type, payload } of events) {
        if (type !== 'response_item') continue
        if (payload.type === 'function_call_output') {
          const plan = plans.get(payload.call_id)
          if (plan) plan.accepted ??= planAccepted(payload)
        }
        if (!payload.type.endsWith('_call')) continue
        if (payload.type === 'function_call' && payload.name === 'update_plan' && payload.call_id &&
            (!payload.namespace || payload.namespace === 'functions') && !plans.has(payload.call_id)) {
          const steps = readPlan(payload)
          if (steps) plans.set(payload.call_id, {index:pending.index, steps})
        }
        const call = context.names.get(payload.call_id)
        if (call?.summary) summaries.push(call.name + ' · ' + call.summary)
      }
      if (summaries.length) pending.callSummaries = summaries
      const replies = events.filter(e => e.type === 'response_item' && e.payload.role === 'assistant')
      pending.reply = shortTitle(replies.flatMap(e => blocks(e.payload.content)).map(blockText).filter(Boolean).join(' '))
    }
    pending = null
    events = []
    before = null
  }

  function patchResultId({type,payload:p}) {
    if (type === 'response_item' && p.type.endsWith('_call_output')) return p.call_id
    if (type === 'event_msg' && p.type === 'item_completed' && p.item?.type === 'FileChange') {
      return p.item.parent_call_id || p.call_id || p.item.call_id || p.item.id
    }
  }

  function record(p, time, source, response, usage) {
    if (response) seen.set(response,source)
    if (!turn || (p.turn_id && turn.id !== p.turn_id)) begin(p.turn_id)
    const position = { index: requests.length, turn: turn.n, seq: ++turn.count, time }
    if (filesOnly) {
      pending = position
      requests.push(pending)
      return
    }
    model = p.model || model || ''
    const snap = context.forModel(model, before || context.snapshot())
    const { parts, raw } = attribute(snap, usage.input)
    const last = snapshots.at(-1)
    const start = last?.history === snap.history ? last.end : 0
    if (last?.pieces !== snap.pieces) tracks.push([])
    const track = tracks.at(-1)
    indexResults(snap.pieces, last?.pieces === snap.pieces ? start : 0, snap.end)
    const additions = new Set()
    const injections = []
    for (let i = last?.pieces === snap.pieces ? start : 0; i < snap.end; i++) {
      const piece = snap.pieces[i]
      const labeled = piece.unparsed || ['calls','results','skill','rules','memory','summary','agent','injected'].includes(piece.kind)
      const label = piece.summary ? piece.label + ' · ' + piece.summary : piece.label
      track.push(labeled ? [piece.kind, piece.n, label] : [piece.kind, piece.n])
      if (i < start) continue
      additions.add(label)
      if (['rules','catalog','memory','skill','summary'].includes(piece.kind) ||
          (piece.kind === 'system' && piece.label === '工作环境')) {
        injections.push({ name:piece.label, n:piece.n, kind:piece.kind, piece:i })
      }
    }
    pending = {
      ...position, model, raw, encoding:snap.encoding, fallback:snap.fallback,
      ...usage,
      limit: limit || null, parts, source, compressed, compact: false, calls: [],
      effort, track:tracks.length-1, end:snap.end, additions:[...additions].slice(-6), injections
    }
    compressed = false
    requests.push(pending)
    snapshots.push(snap)
  }

  let ordinal, inherited, created
  const hash = resumable && (saved?.hash || createHash('sha256'))
  let end = saved?.end || 0, terminated = false
  const digest = resumable ? { update(chunk) {
    hash.update(chunk)
    end += chunk.length
    terminated = chunk.at(-1) === 10 || chunk.at(-1) === 13
  } } : undefined
  for (const file of files) {
    signal?.throwIfAborted()
    ordinal = saved?.ordinal ?? -1
    inherited = saved?.inherited || 0
    created = saved?.created
    for await (const { line, source } of logRecords(file, signal, {start:end,digest})) {
      if (!line.trim()) continue
      ordinal++
      // 继承记录只需要检查提前开轮的旧日志，避免解码大量父线程的文本和图片。
      if (filesOnly && ordinal && ordinal <= inherited && !line.includes('task_started') && !line.includes('session_meta')) continue
      let event
      try { event = JSON.parse(line) } catch { skipped++; continue }
      const { type, payload: p, timestamp } = event || {}
      if (!p || typeof p !== 'object' || (type === 'response_item' && typeof p.type !== 'string')) {
        skipped++
        continue
      }
      if (type === 'session_meta') {
        if (!ordinal) {
          inherited = p.subagent_history_start_ordinal || 0
          created = Math.floor(Date.parse(p.timestamp)/1000)
        }
        base = p.base_instructions?.text || base
        provider ||= p.model_provider
        context.cwd = p.cwd || context.cwd
        continue
      }
      // 子会话继承的原文参与输入估算，调用、轮次和用量只计当前线程。
      // 部分旧版压缩日志的继承行号覆盖了整个子线程，按实际开轮时间校正。
      if (ordinal <= inherited && p.type === 'task_started' && id[14] === '7' &&
          p.turn_id?.[14] === '7' && p.turn_id > id && p.started_at >= created) inherited = 0
      const own = ordinal > inherited
      const lateId = own && patchIds.size && patchResultId(event)
      const late = lateId && patchIds.has(lateId)
      if (late) {
        const owner = patchOwners.get(lateId)
        if (!owner) {
          // 返回指向续读点以前的补丁。完整重读，避免改写面板仍在展示的旧快照。
          return scan(files,id,filesOnly,signal,cursor)
        }
        owner.evidence.push(event)
        latePatches.add(owner)
        if (type === 'event_msg') continue
      }
      if (type === 'compacted') {
        if (own && (pending || requests.length)) (pending || requests.at(-1)).compact = true
        if (own) finish()
        if (filesOnly) continue
        for (const name of context.catalog) skillNames.add(name)
        openCalls.clear()
        priorOpenIds.clear()
        context = Object.assign(new Context(), { cwd: context.cwd, history:{start:requests.length} })
        context.step = requests.length
        if (Array.isArray(p.replacement_history)) {
          for (const [historyIndex, item] of p.replacement_history.entries()) {
            context.ingest(item, { ...source, historyIndex })
          }
        } else if (p.replacement_history != null) {
          context.unparsed('summary', '压缩历史', p.replacement_history)
        }
        if (!Array.isArray(p.replacement_history) || !p.replacement_history.length) context.add('summary', '压缩摘要', p.message)
        compressed = true
        continue
      }
      if (type === 'response_item') {
        if (own && pending && isOutput(p)) finish()
        if (own && isOutput(p) && !before) before = filesOnly || context.snapshot()
        if (filesOnly) {
          if (own && !late && (p.type.endsWith('_call') || p.type.endsWith('_call_output'))) events.push(event)
          continue
        }
        if (p.type === 'message' && p.role === 'user' && own && turn && !turn.title) {
          for (const part of blocks(p.content)) {
            const content = blockText(part)
            if (content && messageKind('user', content)[0] === 'user') {
              turn.title = shortTitle(splitMessage('user', content)?.find(x => x.kind === 'user')?.text ?? content)
              break
            }
          }
        }
        // 旧版本没有把基础指令重写为 developer 消息。
        if (base && p.type === 'message') {
          if (!blocks(p.content).some(c => blockText(c) === base) && !context.parts.system) context.add('system', '基础指令', base)
          base = null
        }
        context.step = before && !pending ? requests.length + 1 : requests.length
        const owner = p.type.endsWith('_call_output') && openCalls.get(p.call_id)
        let programResult
        if (p.type.endsWith('_call_output')) {
          if (priorOpenIds.has(p.call_id)) return scan(files,id,filesOnly,signal,cursor)
          // 旧日志可能先发 token_count，后写回计划工具结果。
          const plan = own && p.type === 'function_call_output' && plans.get(p.call_id)
          if (plan) plan.accepted ??= planAccepted(p)
          // 本次返回本身可能就是读取成功的唯一证据。并发工具的返回按调用 ID 隔离。
          const rows = owner ? extendCall(owner, event) : extractCalls([...events, event])
          programResult = rows.find(c => c.program && c.callId === p.call_id)
          context.skillEvidence = rows.filter(c =>
            c.kind === 'skill' && c.status === 'ok' && c.action.includes('读取') &&
            c.callId === p.call_id)
        }
        context.ingest(p, source, programResult)
        if (p.type.endsWith('_call_output')) {
          for (const read of context.skillEvidence) {
            if (read.bodyStatus !== 'ambiguous') continue
            const key = locationKey(context.history, p.call_id)
            const links = results.get(key)
            const id = bodyKey(read)
            if (!links?.bodies?.[id]) results.set(key, {...links, bodies:{...links?.bodies, [id]:{bodyStatus:'ambiguous'}}})
          }
          context.skillEvidence = undefined
        }
        if (own && !late && !owner) events.push(event)
        continue
      }
      if (!own) continue
      if (type === 'turn_context') {
        if (p.turn_id && turn?.id !== p.turn_id) { finish(); begin(p.turn_id) }
        context.cwd = p.cwd || context.cwd
        model = p.model || model
        effort = p.effort || effort
      } else if (type === 'token_usage_record' && (!p.thread_id || p.thread_id === id)) {
        const response = p.response_id || p.info?.response_id
        const usage = normalizeUsage(p.usage)
        if (!usage) continue
        const key = p.turn_id || turn?.id || ''
        directTurns.add(key)
        // 极少数旧日志先写快照再补发直接用量。保留快照所在步，按直接值重建归因和计时。
        if (anonymousTurns.has(key)) rescan = true
        if (response && seen.has(response)) {
          if (seen.get(response) === 'count' && !replacements.has(response)) {
            replacements.set(response,p)
            rescan = true
          }
          continue
        }
        if (pending) finish()
        events.push(event)
        record(p, timestamp, 'usage', response, usage)
      } else if (type === 'event_msg') {
        if (p.type === 'task_started') {
          finish()
          begin(p.turn_id)
          limit = p.model_context_window || limit
          events.push(event)
        } else if (p.type === 'item_completed') {
          if (filesOnly && !['CommandExecution','FileChange','ImageView'].includes(p.item?.type)) continue
          if (turn && p.item?.type === 'UserMessage' && !turn.title) {
            turn.title = shortTitle(blocks(p.item.content).map(blockText).find(Boolean))
          }
          if (!filesOnly && p.item) {
            event.dispatchSource = {...source, digest:imageKey(line)}
            const parent = p.item.parent_call_id || p.call_id || p.item.call_id
            if (priorOpenIds.has(parent)) return scan(files,id,filesOnly,signal,cursor)
            const owner = openCalls.get(parent)
            if (owner) {
              extendCall(owner, event)
              continue
            }
          }
          events.push(event)
        } else if (p.type === 'token_count' && p.info) {
          events.push(event)
          const info = p.info
          limit = info.model_context_window || limit
          const total = normalizeUsage(info.total_token_usage ?? info.totalTokenUsage)?.total
          const usage = info.last_token_usage ?? info.lastTokenUsage
          const response = p.response_id || info.response_id
          const key = p.turn_id || turn?.id || ''
          const eligible = response ? !seen.has(response) :
            !directTurns.has(key) && !corrections?.directTurns.has(key)
          if (!pending && before && eligible && usage && (total == null || total !== lastTotal)) {
            const direct = replacements.get(response)
            const values = normalizeUsage(direct?.usage ?? usage)
            if (values) {
              record(direct || p, timestamp, direct ? 'usage' : 'count', response, values)
              if (!response) anonymousTurns.add(key)
            }
          }
          lastTotal = total
          // 执行证据通常在用量记录之后、token_count 之前到达。
          if (pending) { pending.limit ||= limit; finish() }
        } else if (['task_complete', 'turn_aborted'].includes(p.type)) {
          if (turn) turn.status = p.type === 'task_complete' ? 'done' : 'aborted'
          finish()
        }
      }
    }
  }
  if (rescan && !corrections) {
    return scan(files,id,filesOnly,signal,cursor,{directTurns,replacements})
  }
  for (const {request,callId,cwd,evidence} of latePatches) {
    const {files} = activityFor(evidence,cwd)
    const index = request.files.findIndex(row => row.callId === callId)
    request.files = request.files.filter(row => row.callId !== callId)
    request.files.splice(index < 0 ? request.files.length : index,0,...files)
    if (!filesOnly) {
      const call = extractCalls(evidence).find(row => row.callId === callId)
      const old = request.calls.findIndex(row => row.callId === callId)
      if (call && old >= 0) request.calls[old] = call
    }
  }
  // 只有用量和工具事件均已结算的完整行才能续读。半行和未完成的请求留给下次全量扫描。
  if (resumable && terminated && !pending && !before && !events.length) {
    // 保持旧版返回值不可变。续读只会追加当前轨道，旧轨道和片段内容继续共享。
    const next = Object.assign(new Context(), context, { pieces:context.pieces.slice(), names:new Map(context.names) })
    const nextSnapshots = snapshots.map(s => s.pieces === context.pieces ? {...s,pieces:next.pieces} : s)
    const nextTracks = tracks.slice()
    if (tracks.length) nextTracks[tracks.length-1] = tracks.at(-1).slice()
    cursor.state = {
      file:files[0], id, end, hash:hash.digest('hex'), ordinal, inherited, created,
      requests, turns:turns.map(t => ({...t})), snapshots:nextSnapshots, seen, context:next,
      model, limit, base, skipped, lastTotal, directTurns, anonymousTurns, replacements, patchIds,
      compressed, effort, provider,
      tracks:nextTracks, results:new Map(results), skillNames, plans, openIds:new Set([...priorOpenIds, ...openCalls.keys()])
    }
  }
  finish()
  signal?.throwIfAborted()
  if (filesOnly) {
    const rows = []
    for (const { files, index, turn, seq, time } of requests) {
      for (const [fileIndex, row] of files.entries()) {
        delete row.callId
        rows.push({ ...row, index, turn, seq, fileIndex, time:row.time ?? Date.parse(time) })
      }
    }
    return { files:rows }
  }
  for (const name of context.catalog) skillNames.add(name)
  const latest = context.forModel(model || '', context.snapshot())
  const last = snapshots.at(-1)
  indexResults(latest.pieces, last?.pieces === latest.pieces ? last.end : 0, latest.end)
  // 工具结果一般进入下一步输入。按调用 ID 匹配，兼容并行执行和最后一步尚未发送的内容。
  const markers = planMilestones(plans)
  const linked = requests.map(r => {
    const lookup = id => results.get(locationKey(snapshots[r.index].history, id))
    const link = ({callId, ...row}) => ({...row, result:lookup(callId)?.result})
    const calls = r.calls.map(call => {
      const links = lookup(call.callId)
      const row = {...call}
      if (links?.parameter) row.parameter = links.parameter
      if (call.kind === 'skill') {
        const body = links?.bodies?.[bodyKey(call)]
        if (body?.result) row.result = body.result
        if (call.native && call.status === 'ok') row.bodyStatus = body?.bodyStatus || 'missing'
      } else if (links?.result) row.result = links.result
      return row
    })
    const row = {...r,calls,files:r.files.map(link),commands:r.commands.map(link)}
    if (markers.has(r.index)) row.milestones = markers.get(r.index)
    return row
  })
  return { requests:linked, turns, snapshots, latest, tracks, provider, skills: [...skillNames].sort(), skipped }
}
