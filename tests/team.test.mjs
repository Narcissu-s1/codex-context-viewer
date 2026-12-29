import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { networkFor } from '../plugins/context-lens/network.mjs'
import { analyze } from '../plugins/context-lens/analyze.mjs'
import { sumUsage } from '../plugins/context-lens/team-metrics.mjs'

const date = seconds => new Date(Date.UTC(2026,11,21) + seconds*1000).toISOString()
const event = (s,type,payload) => ({ timestamp:date(s), type, payload })
const meta = (id,parent,history=0) => event(0,'session_meta',{id, timestamp:date(0),
  parent_thread_id:parent, agent_path:parent ? '/root/'+id : undefined, subagent_history_start_ordinal:history})
const task = (s,type,turn_id) => event(s,'event_msg',{ type,turn_id })
const start = (s,id) => task(s,'task_started',id)
const end = (s,id) => task(s,'task_complete',id)
const spawn = (s,id) => event(s,'event_msg',{type:'item_completed',item:{type:'SubAgentActivity',kind:'started',agent_thread_id:id}})
const usage = (input,output,cached=0,reasoning=0) => ({input_tokens:input,output_tokens:output,
  cached_input_tokens:cached,reasoning_output_tokens:reasoning,total_tokens:input+output})
const direct = (s,response_id,values,model,extra) => event(s,'token_usage_record',{ response_id,usage:values,model,...extra })
const legacy = (s,total,last) => event(s,'event_msg',{type:'token_count',info:{total_token_usage:total,last_token_usage:last}})
const context = (s,model,effort) => event(s,'turn_context',{model,effort})
const jsonl = rows => rows.map(row => typeof row==='string' ? row : JSON.stringify(row)).join('\n')+'\n'
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'lens-team-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const threads = new Map()
  function add(id,rows,zst=false) {
    const file = join(dir,id+'.jsonl'+(zst?'.zst':''))
    writeFileSync(file,zst ? zstdCompressSync(Buffer.from(jsonl(rows))) : jsonl(rows))
    threads.set(id,{id,title:id,files:[file]})
    return file
  }
  return { add, read:(id='root')=>networkFor(threads,id), threads }
}

test('从孙节点还原全队，排除继承、镜像、响应重放及重复委派，三重并行只计算一次', async t=>{
  const {add,read} = fixture(t)
  const rootUsage = direct(1,'r1',usage(100,20,70,5),'model-a')
  add('root',[meta('root'),start(0,'one'),context(0,'model-a','high'),rootUsage,rootUsage,
    legacy(1,usage(100,20,70,5),usage(100,20,70,5)),spawn(2,'child'),spawn(2,'child'),
    end(10,'one'),end(10,'one'),start(13,'two'),context(13,'model-b','low'),
    direct(14,'r2',usage(20,10,5,2)),end(15,'two')])
  add('child',[meta('child','root',3),start(0,'one'),rootUsage,spawn(1,'not-a-child'),
    start(2,'child-turn'),context(2,'model-a','low'),spawn(4,'leaf'),
    direct(5,'c1',usage(60,10,30,4)),end(8,'child-turn')],true)
  add('leaf',[meta('leaf','child'),start(4,'leaf-turn'),direct(5,'l1',usage(10,5,3,1),'model-c'),end(6,'leaf-turn')])
  const g = await read('leaf')
  assert.deepEqual(g.nodes.map(n=>n.id),['root','child','leaf'])
  assert.equal(g.missing,0)
  assert.deepEqual(g.usage,{input:190,cached:108,uncached:82,output:45,reasoning:12,total:235,steps:4,partial:false})
  assert.equal(g.main.total,150)
  assert.equal(g.children.total,85)
  assert.deepEqual(g.nodes[0].groups.map(r=>[r.model,r.effort,r.total]),[['model-a','high',120],['model-b','low',30]])
  assert.equal(g.nodes[0].input,20)
  assert.deepEqual(g.nodes.map(n=>n.ms),[12000,6000,2000])
  assert.deepEqual(g.efficiency,{wallMs:12000,agentMs:20000,overlapMs:6000,spanMs:15000,peak:3,parallelism:5/3,utilization:0.8})
  assert.deepEqual((await read()).usage,g.usage)
})

test('旧日志累加差值，压缩后重置，切换新版时保留早期轮次', async t=>{
  const {add,read} = fixture(t)
  add('root',[meta('root'),start(0,'a'),legacy(1,usage(40,10,20,1)),legacy(2,usage(40,10,20,1)),
    legacy(3,usage(70,15,35,3)),event(4,'compacted',{replacement_history:[]}),
    legacy(5,usage(5,2,3,1)),end(6,'a'),start(7,'b'),direct(8,'id',usage(30,4,5,1)),
    legacy(9,usage(35,6,8,2),usage(30,4,5,1)),end(10,'b')])
  assert.deepEqual((await read()).usage,{input:105,output:21,total:126,cached:43,uncached:62,reasoning:5,steps:4,partial:false})
})

test('同一数值的不同请求不合并，增量镜像和跨文件重放去重',async t=>{
  const {threads,add,read}=fixture(t)
  const u=usage(9,2,6,1)
  const rows=[meta('root'),start(0,'a'),legacy(1,null,u),legacy(1,null,u),legacy(2,null,u),
    end(3,'a'),start(4,'b'),direct(5,'a',u),direct(6,'b',u),end(7,'b')]
  const file=add('root',rows)
  threads.get('root').files.push(file)
  const g=await read()
  assert.equal(g.usage.total,44)
  assert.equal(g.usage.steps,4)
  assert.equal(g.efficiency.wallMs,6000)
})

test('异常 JSON、缺失缓存和推理、外部线程、缺失子线程和运行中任务',async t=>{
  const {add,read}=fixture(t)
  const file=add('root',[meta('root'),start(1,'a'),spawn(2,'absent'),'{bad','null',
    direct(3,'q',{input_tokens:8,output_tokens:4,cached_input_tokens:10}),
    direct(3,'z',usage(200,100),'ignored',{thread_id:'foreign'}),
    event(6,'response_item',{type:'message',role:'assistant',content:[]})])
  const g=await read()
  assert.equal(g.missing,1)
  assert.equal(g.nodes[0].skipped,2)
  assert.equal(g.nodes[0].incomplete,1)
  assert.equal(g.usage.cached,null)
  assert.equal(g.usage.uncached,null)
  assert.equal(g.usage.reasoning,null)
  assert.equal(g.usage.total,12)
  assert.equal(g.usage.partial,true)
  assert.equal(g.efficiency.wallMs,5000)
  appendFileSync(file,jsonl([task(8,'turn_aborted','a')]))
  const next=await read()
  assert.equal(next.efficiency.wallMs,7000)
  assert.equal(next.nodes[0].incomplete,0)
  assert.equal(next.nodes[0].status,'aborted')
})

test('同代理时间自重叠、相邻起止、无起点但有时长、无用量',async t=>{
  const {add,read}=fixture(t)
  add('root',[meta('root'),start(0,'x'),start(1,'y'),spawn(2,'child'),end(4,'x'),end(5,'y')])
  add('child',[meta('child','root'),event(7,'event_msg',{type:'task_complete',turn_id:'c',duration_ms:2000})])
  const g=await read()
  assert.equal(g.efficiency.wallMs,7000)
  assert.equal(g.efficiency.agentMs,7000)
  assert.equal(g.efficiency.peak,1)
  assert.equal(g.efficiency.overlapMs,0)
  assert.equal(g.usage.total,null)
})

test('未知时间不伪造并行度，保留已知小计，模型切换时清空旧强度',async t=>{
  const {add,read}=fixture(t)
  add('root',[meta('root'),context(0,'A','high'),direct(1,'1',usage(8,4,3,2)),direct(2,'2',{input_tokens:10,output_tokens:5},'B')])
  const g=await read()
  assert.equal(g.efficiency.parallelism,null)
  assert.equal(g.efficiency.utilization,null)
  assert.equal(g.usage.uncached,5)
  assert.equal(g.usage.total,27)
  assert.equal(g.usage.partial,true)
  assert.equal(g.nodes[0].groups[1].effort,'未知')
})

test('单步、会话与团队共用用量校验，未知字段不计入小计', async t=>{
  const {add,read} = fixture(t)
  const file = add('root',[meta('root'),start(0,'a'),
    direct(1,'invalid-parts',usage(100,12,130,16)),
    direct(2,'unknown-input',{input_tokens:-1,output_tokens:4,reasoning_output_tokens:1}),
    direct(3,'unknown-output',{input_tokens:8,output_tokens:'5',cached_input_tokens:4}),
    direct(4,'too-large',{input_tokens:Number.MAX_SAFE_INTEGER + 1,cached_input_tokens:0}),
    direct(5,'zero',{inputTokens:0,outputTokens:0,inputTokensDetails:{cachedTokens:0},output_tokens_details:{reasoning_tokens:0}}),
    end(6,'a')])
  const {requests} = await analyze([file],'root')
  assert.deepEqual(requests.map(r=>[r.input,r.cached,r.uncached,r.output,r.reasoning,r.total]),[
    [100,null,null,12,null,112], [null,null,null,4,1,null], [8,4,4,null,null,null],
    [null,0,null,null,null,null], [0,0,0,0,0,0]
  ])
  assert.deepEqual(requests[1].parts,{})
  assert.equal(requests[2].timing.speed,null)
  assert.deepEqual(sumUsage(requests),(await read()).usage)
  assert.deepEqual(sumUsage(requests),{
    input:108,cached:4,uncached:4,output:16,reasoning:1,total:112,steps:5,partial:true
  })
})

test('继承的旧累计快照只用作基准，旧版生成事件还原委派树',async t=>{
  const {add,read}=fixture(t)
  const past=legacy(1,usage(200,20,100,10))
  add('root',[meta('root'),past,event(2,'event_msg',{type:'collab_agent_spawn_end',new_thread_id:'c'})])
  add('c',[meta('c','root',1),past,legacy(3,usage(240,26,115,13))])
  const g=await read()
  assert.equal(g.nodes.length,2)
  assert.deepEqual(g.children,{input:40,output:6,total:46,cached:15,uncached:25,reasoning:3,partial:false,steps:1})
  assert.equal(g.usage.total,266)
})

test('响应 ID 识别混合格式补录，嵌套分项和驼峰字段可用',async t=>{
  const {add,read}=fixture(t)
  const mirrored=legacy(2,null,usage(10,5,4,2))
  mirrored.payload.response_id='a'
  const extra=legacy(3,null,{inputTokens:12,outputTokens:4,cachedInputTokens:3,reasoningOutputTokens:1})
  extra.payload.response_id='b'
  const reply = s=>event(s,'response_item',{type:'message',role:'assistant',content:[{type:'output_text',text:'ok'}]})
  const file=add('root',[meta('root'),start(0,'t'),reply(1),direct(1,'a',{input_tokens:10,output_tokens:5,
    input_tokens_details:{cached_tokens:4},output_tokens_details:{reasoning_tokens:2}}),mirrored,mirrored,reply(3),extra,end(4)])
  const g=await read()
  assert.deepEqual(g.usage,{input:22,output:9,cached:7,uncached:15,reasoning:3,total:31,steps:2,partial:false})
  assert.equal(g.nodes[0].incomplete,0)
  const {requests}=await analyze([file],'root')
  assert.deepEqual(sumUsage(requests),g.usage)
  assert.deepEqual(requests.map(r=>[r.seq,r.total,r.source]),[[1,15,'usage'],[2,16,'count']])
})

test('重放旧累计事件不改变下一次差值，只有父 ID 的旧节点需要委派证据',async t=>{
  const {add,read}=fixture(t)
  const first=legacy(1,usage(100,10))
  const childMeta=meta('leaf','root')
  delete childMeta.payload.agent_path
  add('root',[meta('root'),first,legacy(2,usage(200,20)),first,legacy(3,usage(300,30)),
    event(4,'event_msg',{type:'item_completed',item:{type:'CollabAgentToolCall',tool:'spawn_agent',receiver_thread_ids:['leaf']}})])
  add('leaf',[childMeta,direct(6,'leaf1',usage(20,5))])
  const g=await read('leaf')
  assert.equal(g.nodes.length,2)
  assert.equal(g.main.total,330)
  assert.equal(g.usage.total,355)
  assert.equal(g.main.steps,3)
})

test('前一轮缺失结束信号时不跨越空档，后续轮次独立计时',async t=>{
  const {add,read}=fixture(t)
  add('root',[meta('root'),start(0,'first'),direct(4,'one',usage(1,1)),
    start(100,'second'),end(103,'second')])
  const g=await read()
  assert.equal(g.nodes[0].incomplete,1)
  assert.equal(g.efficiency.spanMs,103000)
  assert.equal(g.efficiency.wallMs,7000)
  assert.equal(g.efficiency.utilization,7/103)
})

test('团队摘要版本覆盖子代理独立追加，版本相同无需传输完整网络', async t=>{
  const {add,threads} = fixture(t)
  add('root',[meta('root'),spawn(1,'child')])
  const file = add('child',[meta('child','root'),direct(2,'first',usage(10,1),'model')])
  const before = await networkFor(threads,'root')
  assert.deepEqual(await networkFor(threads,'root',before.version),{unchanged:true})
  appendFileSync(file,jsonl([direct(3,'new',usage(16,2),'model')]))
  const after = await networkFor(threads,'root',before.version)
  assert.notEqual(after.version,before.version)
  assert.equal(after.children.total,29)
  assert.deepEqual(await networkFor(threads,'root',after.version),{unchanged:true})
})
