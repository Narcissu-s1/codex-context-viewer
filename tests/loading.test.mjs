import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { analyze, analyzeFiles } from '../plugins/context-lens/analyze.mjs'
import { browse } from '../plugins/context-lens/context.mjs'

const id = '00000000-0000-7000-8000-000000000001'
const line = (type, payload) => JSON.stringify({timestamp:'2026-12-20T11:20:00Z',type,payload})+'\n'
const event = (type, fields) => line('event_msg',{type,...fields})
const usage = (response_id, model='gpt-5') => line('token_usage_record',{model,response_id,usage:{input_tokens:400,output_tokens:10}})
const message = text => line('response_item',{type:'message',role:'user',content:[{type:'input_text',text}]})
const first = line('session_meta',{id}) + event('task_started',{turn_id:'a'}) + message('第一步') +
  line('response_item',{type:'function_call',name:'shell_command',call_id:'one',arguments:'{"command":"pwd"}'}) +
  usage('a1') + event('token_count',{info:{}})
const second = line('response_item',{type:'function_call_output',call_id:'one',output:'已完成'}) +
  usage('a1') + usage('a2') + event('task_complete')

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(),'lens-load-'))
  t.after(() => rmSync(home,{recursive:true,force:true}))
  mkdirSync(join(home,'sessions'))
  const file = join(home,'sessions','rollout-2026-12-20T11-20-00-'+id+'.jsonl')
  writeFileSync(file,first)
  return {home,file}
}

test('单文件追加复用已核对的前缀，旧请求保持不变，跨轮、工具回填、压缩和换模型与全量一致', async t => {
  const {file} = fixture(t)
  const cursor = {}
  const read = () => analyze([file],id,cursor)
  const old = await read()
  const frozen = structuredClone(old)
  const originalPiece = old.snapshots[0].pieces[0]
  assert.equal(cursor.state.end, Buffer.byteLength(first))
  for (const more of [second,
    event('task_started',{turn_id:'b'})+message('第二轮')+usage('b1','gpt-4')+event('task_complete'),
    line('compacted',{message:'压缩摘要'})+event('task_started',{turn_id:'c'})+message('第三轮')+usage('c1')+event('task_complete')]) {
    appendFileSync(file, more)
    const result = await read()
    assert.equal(result.snapshots[0].pieces[0],originalPiece)
    assert.deepEqual(result,await analyze([file],id))
    assert.deepEqual(old,frozen)
  }
})

test('独立响应补录保留文件归属，追加直接记录修正原步骤但不改变旧快照', async t => {
  const {file}=fixture(t)
  const cursor={}
  const read=()=>analyze([file],id,cursor)
  await read()
  const call=line('response_item',{type:'function_call',name:'shell_command',call_id:'read',arguments:'{"command":"cat notes.md"}'})
  const count=event('token_count',{info:{response_id:'b',last_token_usage:{input_tokens:12,output_tokens:4},
    total_token_usage:{total_tokens:426}}})
  appendFileSync(file,call+count+count+event('task_complete'))
  const old=await read()
  assert.equal(old.requests.length,2)
  assert.equal(old.requests[1].total,16)
  assert.equal(old.requests[1].files[0].path,'notes.md')
  assert.deepEqual(old,await analyze([file],id))
  assert.equal((await analyzeFiles([file],id)).files.find(f=>f.path==='notes.md').index,1)
  const frozen=structuredClone(old)
  appendFileSync(file,usage('b')+event('task_complete'))
  const corrected=await read()
  assert.deepEqual(corrected.requests.map(r=>[r.seq,r.total,r.source]),[[1,410,'usage'],[2,410,'usage']])
  assert.equal(corrected.requests[1].files[0].path,'notes.md')
  assert.deepEqual(corrected,await analyze([file],id))
  assert.deepEqual(old,frozen)
})

test('无响应 ID 的旧快照只在含逐请求用量的同一轮被排除',async t=>{
  const {file}=fixture(t)
  const reply=line('response_item',{type:'message',role:'assistant',content:[{type:'output_text',text:'旧版'}]})
  const old=reply+event('token_count',{info:{last_token_usage:{input_tokens:7,output_tokens:2}}})
  writeFileSync(file,first+old+event('task_complete')+event('task_started',{turn_id:'b'})+old+
    event('task_complete')+event('task_started',{turn_id:'c'})+old+usage('c1')+event('task_complete'))
  const {requests}=await analyze([file],id)
  assert.deepEqual(requests.map(r=>[r.turn,r.total]),[[1,410],[2,9],[3,410]])
})

test('补丁跨续读点返回时重建发起步，保留结构化记录及旧版未确认状态',async t=>{
  const {file}=fixture(t)
  const cursor={}
  const patch=line('response_item',{type:'custom_tool_call',name:'apply_patch',call_id:'p',
    input:'*** Begin Patch\n*** Add File: a.txt\n+one\n*** Add File: b.txt\n+two\n*** End Patch'})
  const change=event('item_completed',{item:{id:'inner',type:'FileChange',status:'failed',
    changes:{'a.txt':{type:'add',content:'one'}}}})
  writeFileSync(file,first+patch+usage('p1')+change+event('token_count',{info:{}}))
  const old=await analyze([file],id,cursor)
  assert.ok(cursor.state)
  appendFileSync(file,line('response_item',{type:'custom_tool_call_output',call_id:'p',
    output:'Success. Updated the following files:\nA a.txt\nA b.txt\n'})+event('task_complete'))
  const current=await analyze([file],id,cursor)
  assert.deepEqual(old.requests[1].files.map(r=>r.status),['failed','unknown'])
  assert.deepEqual(current.requests[1].files.map(r=>[r.status,r.added]),[['failed',undefined],['ok',1]])
  assert.deepEqual(current,await analyze([file],id))
})

test('前缀重写、截断、半行和未结算用量不误用旧状态', async t => {
  const {file} = fixture(t)
  const cursor = {}
  await analyze([file],id,cursor)
  writeFileSync(file,first.replace('第一步','已替换')+second)
  const changed = await analyze([file],id,cursor)
  assert.equal(changed.snapshots[0].pieces[0].text,'已替换')
  writeFileSync(file,first)
  assert.deepEqual(await analyze([file],id,cursor),await analyze([file],id))
  appendFileSync(file,'{"type":')
  assert.equal((await analyze([file],id,cursor)).skipped,1)
  assert.equal(cursor.state,null)
  writeFileSync(file,first+usage('new'))
  await analyze([file],id,cursor)
  assert.equal(cursor.state,null)
  appendFileSync(file,event('task_complete'))
  assert.deepEqual(await analyze([file],id,cursor),await analyze([file],id))
})

test('首屏按 ID 定位，选择器跨页搜索，浏览沿用已展示版本，刷新后切换到新边界', async t => {
  const {home,file} = fixture(t)
  const names=[]
  for (let n=1;n<=46;n++) {
    const key = id.slice(0,-2)+String(n).padStart(2,'0')
    names.push(JSON.stringify({id:key,thread_name:'会话 '+n}))
    if (n>1) writeFileSync(file.replace(id,key),line('session_meta',{id:key}))
  }
  writeFileSync(join(home,'session_index.jsonl'),names.join('\n'))
  const previous = process.env.CODEX_HOME
  process.env.CODEX_HOME=home
  const {getData} = await import('../plugins/context-lens/service.mjs?test-directory')
  if (previous == null) delete process.env.CODEX_HOME
  else process.env.CODEX_HOME=previous
  const a=await getData({op:'inspect',id,initial:true})
  assert.equal(a.title,'会话 1')
  assert.equal(a.requests.length,1)
  const last=await getData({op:'sessions',limit:40,group:'main',offset:40})
  assert.equal(last.total,46)
  assert.equal(last.sessions.length,6)
  const match=await getData({op:'sessions',limit:40,group:'all',query:'会话 46'})
  assert.equal(match.total,1)
  assert.equal(match.sessions[0].title,'会话 46')
  assert.equal((await getData({op:'sessions'})).sessions.length,46)
  const args={op:'browse',id,request:1,version:a.version}
  const original=await getData(args)
  appendFileSync(file,second)
  assert.deepEqual(await getData(args),original)
  const next=await getData({op:'inspect',id,version:a.version})
  assert.equal(next.requests.length,2)
  assert.equal(next.requests[0].commands[0].result.request,1)
  const full=await analyze([file],id)
  assert.deepEqual(await getData({op:'browse',id,request:1,version:next.version}),browse(full.snapshots[1]))
  assert.deepEqual(await getData({op:'inspect',id,version:next.version}),{unchanged:true})
})
