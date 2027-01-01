import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extractCalls } from '../plugins/context-lens/calls.mjs'
import { activityFor } from '../plugins/context-lens/activity.mjs'
import { analyze } from '../plugins/context-lens/analyze.mjs'
import { browse, readPiece } from '../plugins/context-lens/context.mjs'

const response = payload => ({type:'response_item', payload})
const call = (call_id, name = 'exec_command', fields) => response({type:'function_call', call_id, name, ...fields})
const output = (call_id, output) => response({type:'function_call_output', call_id, output})
const program = (call_id, input) => response({type:'custom_tool_call', name:'exec', call_id, input})
const returned = call_id => response({type:'custom_tool_call_output', call_id, output:'Script completed'})
const done = (id, fields) => ({type:'event_msg', payload:{type:'item_completed', item:{type:'CommandExecution', id, ...fields}}})
const counted = rows => rows.filter(row => row.counted)
const skills = rows => rows.filter(row => row.kind === 'skill')
const patch = (call_id, body) => response({type:'custom_tool_call',call_id,name:'apply_patch',
  input:'*** Begin Patch\n'+body+'\n*** End Patch'})
const patchResult = (call_id, output) => response({type:'custom_tool_call_output',call_id,output})
const success = files => 'Success. Updated the following files:\n'+files+'\n'
const usage = response_id => ({type:'token_usage_record',payload:{response_id,model:'gpt-5',usage:{input_tokens:500}}})

async function programHistory(t, events) {
  const directory = mkdtempSync(join(tmpdir(),'lens-dispatch-'))
  t.after(() => rmSync(directory,{recursive:true,force:true}))
  const file = join(directory,'rollout.jsonl')
  const lines = [{type:'session_meta',payload:{id:'test'}}, ...events]
  writeFileSync(file, lines.map(e => JSON.stringify(e)).join('\n') + '\n')
  return {file, ...await analyze([file],'test')}
}

test('补丁只用实际执行证据，重复结构化记录覆盖原始补丁且保留外层调用', () => {
  const add = patch('a','*** Add File: notes.md\n+old')
  const result = patchResult('a',success('A notes.md'))
  const item = done('inner',{type:'FileChange',parent_call_id:'a',call_id:'inner',status:'completed',
    changes:{'C:\\repo\\notes.md':{type:'add',content:'new\n'}}})
  const files = events => activityFor(events,'C:\\repo').files
  assert.deepEqual(files([add,result]).map(r=>[r.path,r.added,r.status]),[['notes.md',1,'ok']])
  const rows = files([add,add,item,item,result])
  assert.deepEqual(rows.map(r=>[r.displayPath,r.added,r.preview.text,r.callId]),[['notes.md',1,'new\n','a']])
  for (const status of ['failed','declined','interrupted','inProgress',undefined]) {
    const [row] = files([add,done('inner',{...item.payload.item,status}),result])
    assert.notEqual(row.status,'ok')
    assert.equal(row.added,undefined)
  }
  for (const field of ['isError','is_error']) {
    for (const status of [undefined,'completed']) {
      const [row] = files([add,done('inner',{...item.payload.item,status,[field]:true}),result])
      assert.equal(row.status,'failed')
      assert.equal(row.added,undefined)
    }
  }
  assert.equal(files([program('outer', 'text("tools.apply_patch()")'),returned('outer')]).length,0)
  assert.equal(files([response({type:'message',role:'user',content:add.payload.input})]).length,0)
  const nested = files([program('p','await tools.apply_patch(input)'),
    done('i',{...item.payload.item,id:'i',parent_call_id:undefined,call_id:'i'}),returned('p')])
  assert.deepEqual(nested.map(r=>[r.displayPath,r.callId]),[['notes.md','p']])
})

test('补丁多文件、移动、CRLF、分块及删除缺失原文，只累计确认成功的段', () => {
  const input = ['*** Begin Patch','*** Add File: a.txt','+one','+two','*** Update File: b.txt',
    '*** Move to: lib\\c.txt','@@','-before','@@ another','+after','*** End of File',
    '*** Delete File: d.txt','*** End Patch'].join('\r\n')
  const change = call('patch','apply_patch',{arguments:JSON.stringify({input})})
  const files = text=>activityFor([change,output('patch',JSON.stringify({output:text,metadata:{exit_code:0}}))],'C:\\repo').files
  const rows = files(success('A a.txt\nM C:/repo/lib/c.txt\nD d.txt'))
  assert.deepEqual(rows.map(r=>[r.path,r.status,r.added,r.removed]),[
    ['a.txt','ok',2,0],['lib/c.txt','ok',1,1],['d.txt','ok',0,undefined]])
  assert.equal(counted(extractCalls([change])).length,1)
  const partial = files('Patch stopped after 1 of 3 operations.\nA a.txt')
  assert.deepEqual(partial.map(r=>[r.status,r.added]),[['ok',2],['unknown',undefined],['unknown',undefined]])
  const item = done('partial',{type:'FileChange',status:'failed',stdout:'Patch stopped after 1 of 2 operations.\nA a.txt',
    changes:{'a.txt':{type:'add',content:'one\ntwo\n'},'b.txt':{type:'add',content:'skip\n'}}})
  assert.deepEqual(activityFor([item]).files.map(r=>[r.status,r.added]),[['ok',2],['unknown',undefined]])
  for (const text of ['Patch stopped after 2 of 3 operations.\nA a.txt',
    'Example:\n'+success('A a.txt\nM lib/c.txt\nD d.txt'),
    'Patch stopped after 1 of 3 operations.\nA a.txt\n[...]',success('A a.txt\nM wrong.txt\nD d.txt')]) {
    assert.ok(files(text).every(r=>r.status==='unknown' && r.added==null))
  }
})

test('并行补丁同名路径只按调用 ID 关联，缺少关联、重复路径和截断均不推断成功', () => {
  const a = patch('a','*** Add File: same.txt\n+one')
  const b = patch('b','*** Add File: same.txt\n+two')
  const ok = patchResult('a',success('A same.txt'))
  const {files} = activityFor([a,b,patchResult('b','apply_patch verification failed: mismatch'),ok])
  assert.deepEqual(files.map(r=>[r.callId,r.status,r.added]),[['a','ok',1],['b','failed',undefined]])
  assert.match(files[1].preview.text,/\+two$/)
  assert.ok(activityFor([a,b,patchResult(undefined,success('A same.txt'))]).files.every(r=>r.status==='unknown'))
  const repeated = patch('a','*** Add File: same.txt\n+one\n*** Add File: same.txt\n+two')
  const stopped = patchResult('a','Patch stopped after 1 of 2 operations.\nA same.txt')
  assert.ok(activityFor([repeated,stopped]).files.every(r=>r.status==='unknown'))
})

test('程序内派发和直接命令保留相同的读取路径与可核对的搜索命中数', () => {
  const read = done('read',{command:'cat a.md',parsed_cmd:[{type:'read',path:'a.md'}],exit_code:0})
  const search = done('search',{command:'rg -n word',parsed_cmd:[{type:'search',query:'word'}],
    aggregated_output:'a.md:1:word\na.md:2:word\nb.md:4:word',exit_code:0})
  const rows = events=>activityFor(events).files.map(r=>[r.kind,r.path,r.hits])
  const expected = [['read','a.md',undefined],['search','a.md',2],['search','b.md',1]]
  assert.deepEqual(rows([read,search]),expected)
  assert.deepEqual(rows([program('p','await tools.exec_command({})'),read,search,returned('p')]),expected)
})

test('同名调用按 ID 独立结算，重放、晚到的输出和重复完成不增加行数', () => {
  const rows = extractCalls([call('A'), call('B'), done('A'), call('B'), done('A'), output('A', 'ok')])
  assert.deepEqual(counted(rows).map(r => [r.callId, r.status]), [['A','ok'],['B','pending']])
  assert.equal(extractCalls([call('B'), call('B')]).length, 1)
  const fallback = extractCalls([call('A'), call('B'), done('internal', {call_id:'B'})])
  assert.deepEqual(fallback.map(r => [r.callId, r.status]), [['A','pending'],['B','ok']])
})

test('旧日志没有 ID 时只关联唯一候选，两个独立调用不因同名合并', () => {
  assert.deepEqual(extractCalls([call(), done()]).map(r => r.status), ['ok'])
  assert.deepEqual(extractCalls([call(), output(undefined, 'ok'), call()]).map(r => r.status), ['seen','pending'])
  const ambiguous = extractCalls([call('A'), call('B'), done(), output(undefined, 'ok')])
  assert.equal(ambiguous.filter(r => r.status === 'pending').length, 2)
  assert.equal(ambiguous.filter(r => r.status === 'ok').length, 1)
  assert.equal(extractCalls([call('A'), done('B')]).length, 2)
})

test('32 次程序和 98 次派发分开计算，同一次派发的应用、插件和 MCP 只计一次', () => {
  const events = []
  for (let n = 0; n < 32; n++) {
    const id = 'p' + n
    events.push(program(id, 'await tools.exec_command({})'))
    for (let i = 0; i < 3; i++) events.push(done(id + '-' + i))
    if (n < 2) {
      const dispatch = done(id + '-mcp', {type:'McpToolCall', server:'srv', tool:'read', pluginId:'books@market', appName:'书架'})
      events.push(dispatch, dispatch)
    }
    events.push(returned(id))
  }
  const rows = extractCalls(events)
  assert.equal(rows.filter(r => r.program).length, 32)
  assert.equal(counted(rows).length, 98)
  assert.equal(counted(rows).filter(r => r.kind === 'app').length, 2)
  assert.equal(rows.length, 130)
  assert.deepEqual(rows.find(r => r.kind === 'app').sources, {mcp:'srv',plugin:'books',app:'书架'})
})

test('无派发的程序单计一次，未执行的脚本分支仅为线索，不能从脚本推断 Skill', () => {
  const rows = extractCalls([
    program('first', 'await tools.exec_command({})'), done('child'), returned('first'),
    program('second', 'if (false) await tools.skills__read({package:"x"}); /* tools.unknown() */'), returned('second'),
    program('third', 'text("tools.never()")'), returned('third'),
  ])
  assert.deepEqual(counted(rows).map(r => r.callId), ['first','second','third'])
  assert.deepEqual(rows.filter(r => r.hint).map(r => [r.name,r.status,r.counted]), [['skills','seen',false]])
  assert.equal(skills(rows).length, 0)
})

test('并发程序按 ID 显示真实派发和唯一来源，展开才读取明细，日志重写后不串到其他记录', async t => {
  const definitions = response({type:'additional_tools', tools:[
    {type:'namespace', name:'mcp__books', tools:[{name:'read'}]}, {name:'read'}
  ]})
  const script = 'if (false) await tools.ghost({}); await tools.mcp__books__read({})'
  const mcp = (id, parent_call_id, server, pluginId, extra) => done(id, {
    type:'McpToolCall', tool:'read', parent_call_id, server, pluginId, arguments:{name:id}, ...extra
  })
  const first = mcp('first','A','books','reader@market',{appName:'书架', result:'内层正文'.repeat(8000)})
  const {file, requests, snapshots:[before, after,, changed]} = await programHistory(t, [
    definitions, program('A',script), program('B','await tools.mcp__news__read({})'), usage('a'),
    first, mcp('other','B','news','publisher'), first,
    mcp('failed','A','books','reader@market',{appName:'书架', isError:true}),
    patchResult('B','乙'), patchResult('A','甲'), usage('b'),
    program('C',script), usage('c'), mcp('third','C','books','other'), returned('C'), usage('d')
  ])
  assert.equal(browse(before).items[0].sources,undefined)
  const {items, raw} = browse(after)
  assert.deepEqual(items[0].sources,{mcp:'books',plugin:'reader',app:'书架'})
  assert.equal(items[1].sources,undefined)
  assert.equal(JSON.stringify(items).includes('ghost'),false)
  assert.equal(JSON.stringify(requests).includes('内层正文'),false)
  assert.equal(JSON.stringify(items).includes('内层正文'),false)
  assert.equal(raw,requests[1].raw)
  const rows = counted(requests[0].calls)
  assert.equal(rows.length,3)
  for (const row of rows) {
    const a = row.callId === 'A'
    const name = a ? 'mcp__books__read' : 'mcp__news__read'
    assert.deepEqual(row.parameter,{request:1,kind:'calls',piece:a ? 2 : 3})
    assert.deepEqual(row.result,{request:1,kind:'results',piece:a ? 5 : 4})
    for (const target of [row.parameter, row.result]) {
      const item = items[target.piece]
      assert.equal(item.callId,row.callId)
      assert.deepEqual(item.dispatches,[{name,count:a ? 2 : 1,failed:a ? 1 : 0,sources:row.sources}])
      assert.equal(item.label,name + (target === row.parameter ? ' · 参数' : ' · 返回'))
    }
  }
  const detail = await readPiece(after,2,0)
  assert.equal(detail.text,script)
  assert.deepEqual(detail.hints,['ghost'])
  assert.deepEqual(detail.dispatches.map(d => [d.itemId,d.status]),[['first','ok'],['failed','failed']])
  assert.equal(detail.dispatches[0].parameter,undefined)
  assert.equal(detail.dispatches[0].source,undefined)
  const firstPage = await readPiece(after,2,0,0)
  assert.equal(JSON.parse(firstPage.parameter).name,'first')
  assert.equal(firstPage.more,true)
  const secondPage = await readPiece(after,2,firstPage.next,0)
  const lastPage = await readPiece(after,2,secondPage.next,0)
  assert.equal(firstPage.result+secondPage.result+lastPage.result,first.payload.item.result)
  assert.equal(lastPage.more,false)
  assert.equal((await readPiece(after,5,0)).text,'甲')
  assert.equal(readPiece(after,2,1).dispatches,undefined)
  assert.equal(browse(changed).items[0].sources,undefined)
  writeFileSync(file,'{}\n')
  await assert.rejects(readPiece(after,2,0,0),/执行记录已变化/)
})

test('程序派发列表按执行项读取，第 33 项仍可定位，索引不得越过该程序', async t => {
  const events = Array.from({length:33}, (_,i) => done('item'+i,{parent_call_id:'A',command:'echo '+i}))
  const {snapshots:[,after]} = await programHistory(t,[program('A','tools.exec_command({})'),usage('a'),
    ...events,returned('A'),usage('b')])
  assert.equal(readPiece(after,0,0).dispatches.length,33)
  assert.equal((await readPiece(after,0,0,32)).parameter,'echo 32')
  assert.throws(() => readPiece(after,0,0,33),/找不到这次派发/)
})

test('迟到派发归发起请求，旧快照和压缩后的同 ID 调用不共享证据', async t => {
  const dispatch = done('item',{parent_call_id:'A',command:'echo hello',aggregated_output:'hello'})
  const {requests, snapshots} = await programHistory(t, [
    program('A','if (false) tools.ghost({})'), usage('a'), patchResult('A','Script running'), usage('b'),
    dispatch, dispatch, patchResult('A','完成'), usage('c'),
    {type:'compacted',payload:{message:'摘要'}}, program('A','tools.other({})'), usage('d'), usage('e')
  ])
  const old = browse(snapshots[1]).items
  assert.equal(old[0].label,'functions.exec · 参数')
  assert.equal(old[0].dispatches,undefined)
  assert.deepEqual((await readPiece(snapshots[1],0,0)).hints,['ghost'])
  const current = browse(snapshots[2]).items
  assert.equal(current[0].label,'exec_command · 参数')
  assert.equal(current[1].dispatches,undefined)
  assert.equal(current[2].dispatches[0].count,1)
  assert.equal(counted(requests[0].calls).length,1)
  assert.equal(counted(requests[1].calls).length,0)
  assert.equal(counted(requests[0].calls)[0].itemId,'item')
  assert.deepEqual(counted(requests[0].calls)[0].parameter,{request:2,kind:'calls',piece:0})
  assert.deepEqual(counted(requests[0].calls)[0].result,{request:2,kind:'results',piece:2})
  assert.equal(requests[3].calls[0].result,undefined)
  assert.deepEqual(requests[3].calls[0].parameter,{request:4,kind:'calls',piece:1})
  assert.equal(browse(snapshots[4]).items[1].label,'functions.exec · 参数')
})

test('原生读取支持独立命名空间、点号和双下划线，并保留提供方、路径和证据来源', () => {
  for (const [name, namespace] of [['read','skills'], ['skills.read'], ['skills__read']]) {
    const rows = extractCalls([
      call('a', name, {namespace, arguments:JSON.stringify({package:'demo:paper'})}),
      output('a', [{type:'text', text:JSON.stringify({contents:'---\nname: paper\n---\n正文', resource:'SKILL.md', skill_root:'/demo/paper'})}, '附加说明'])
    ])
    assert.equal(counted(rows).length, 1)
    assert.equal(counted(rows)[0].status, 'ok')
    const [skill] = skills(rows)
    assert.deepEqual([skill.name,skill.provider,skill.path,skill.status,skill.native,skill.callId],
      ['paper','demo','/demo/paper/SKILL.md','ok',true,'a'])
  }
})

test('失败、读取其他资源、同名工具、目录和仅有返回元数据均不确认加载', () => {
  const args = {arguments:{package:'demo:paper'}}
  const rows = extractCalls([
    call('a', 'skills__read', args), output('a', {error:'读取失败', contents:'正文'}),
    call('b', 'skills.read', args), output('b', 'Error: unavailable'),
    call('c', 'skills.read', args), output('c', {resource:'SKILL.md'}),
    call('d', 'skills.read', args),
    call('e', 'skills.read', args), output('e', {contents:'---\nname: another\n---'}),
    call('f', 'skills.read', {arguments:{package:'paper', resource:'scripts/run.py'}}), output('f', {contents:'code'}),
    call('g', 'read', {namespace:'mcp__skills', ...args}), output('g', {contents:'正文'}),
    call('h', 'skills__read', {namespace:'unknown', ...args}), output('h', {contents:'正文'}),
    response({type:'message', role:'developer', content:'<skills_instructions>- paper</skills_instructions>'})
  ])
  assert.deepEqual(skills(rows).map(r => r.status), ['failed','failed','seen','pending','seen'])
  assert.deepEqual(counted(rows).slice(0,5).map(r => r.status), ['failed','failed','seen','pending','seen'])
})

test('命令读取、独立注入和程序内原生读取保留实际来源，失败命令不算成功', () => {
  const header = '---\nname: paper\n---\n正文'
  const command = ['pwsh','-Command',"Get-Content -LiteralPath 'D:/my repo/paper/SKILL.md'"]
  const rows = extractCalls([
    response({type:'message', role:'user', content:'<skill><name>paper</name><path>/pkg/paper/SKILL.md</path></skill>'}),
    program('outer', 'await tools.exec_command({})'),
    done('one', {call_id:'one', command, aggregated_output:header}),
    done('two', {command, aggregated_output:header, exit_code:1}),
    done('three', {call_id:'three', type:'Extension', kind:'skills.read', arguments:{package:'demo:paper'}, result:{contents:header}}),
    returned('outer')
  ])
  assert.equal(counted(rows).length, 3)
  assert.deepEqual(skills(rows).map(r => [r.callId,r.itemId,r.status]), [
    [undefined,undefined,'ok'], ['outer','one','ok'], ['outer','two','failed'], ['outer','three','ok']
  ])
  assert.equal(skills(rows)[1].path, 'D:/my repo/paper/SKILL.md')
  assert.equal(skills(rows)[3].provider, 'demo')
})
