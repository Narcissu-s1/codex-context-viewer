import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { buildPulse } from '../plugins/context-lens/pulse-model.mjs'
import { networkFor, pulseFor } from '../plugins/context-lens/network.mjs'

const ms = n => Date.UTC(2026,11,21) + n*1000
const row = (n,type,payload) => ({timestamp:n == null ? undefined : new Date(ms(n)).toISOString(),type,payload})
const event = (n,type,fields) => row(n,'event_msg',{type,...fields})
const usage = (n,response_id,input_tokens) => row(n,'token_usage_record',{response_id,usage:{input_tokens,output_tokens:5}})
const count = (n,input_tokens) => event(n,'token_count',{info:{total_token_usage:{input_tokens}}})
const start = (n,turn_id) => event(n,'task_started',{turn_id})
const end = (n,turn_id) => event(n,'task_complete',{turn_id})
const jsonl = rows => rows.map(r => JSON.stringify(r)).join('\n')+'\n'

test('同格事件可逐条固定，切换刻度保留关系，活跃时长与自然时钟分开',async ()=>{
  const intervals = [[ms(0),ms(10)],[ms(80),ms(90)]]
  const events = [{kind:'spawn',time:ms(9.9),child:'a'},{kind:'spawn',time:ms(9.9),child:'b'},
    {kind:'report',time:ms(9.9),source:'a',target:'root',eventId:'return-a'},
    {kind:'compact',time:ms(9.9)}]
  const network = {version:'test',intervals,nodes:[
    {id:'root',intervals,events,points:[{time:ms(2),delta:40}]},
    {id:'a',intervals:[],events:[],points:[{time:ms(8),delta:10000}]},
    {id:'c',intervals:[],events:[],points:[{time:ms(8),delta:5000}]}
  ]}
  const window = {teamMath:{buildPulse},queryLens:async()=>network}
  const script = readFileSync(new URL('../plugins/context-lens/pulse.js',import.meta.url),'utf8')
  runInNewContext(script,{window,document:{querySelector(){}},ResizeObserver:class {observe(){} }})
  const grid = {children:[]}, detail = {contains:()=>false,focus(){}}
  const box = {clientWidth:400,querySelector:sel=>sel==='.pulse-grid'?grid:detail,querySelectorAll:()=>[]}
  const panel = {isConnected:true,open:true,querySelector:()=>box}
  const setup = window.createPulse('root',{nodeName:String,duration:String,compact:String,exact:String,esc:String})
  let related
  const link = {network:members=>{ related = [...members] }}
  setup(panel,[{id:'root'},{id:'a'},{id:'c'}],network.version,{},link)
  await panel.ontoggle()
  const mixed = () => box.innerHTML.match(/<button data-bin="[^"]+"[^>]*委派 2 次，压缩 1 次[^>]*>[\s\S]*?<\/button>/)?.[0]
  assert.match(mixed(),/data-event="spawn"/)
  assert.match(mixed(),/data-event="report"/)
  assert.match(mixed(),/data-event="compact"/)
  assert.match(box.innerHTML,/活跃时长/)
  const change = dataset => box.onclick({target:{closest:()=>({dataset})}})
  change({eventId:'return-a'})
  assert.deepEqual(related,['a','root'])
  assert.match(detail.innerHTML,/data-event-id="return-a" aria-pressed="true"/)
  assert.match(detail.innerHTML,/会话不可用/)
  change({scale:'shared'})
  assert.match(mixed(),/data-event="spawn"/)
  assert.match(mixed(),/data-event="compact"/)
  change({clock:'natural'})
  assert.match(box.innerHTML,/本地时间/)
  assert.match(detail.innerHTML,/data-event-id="return-a" aria-pressed="true"/)
  change({eventId:'return-a'})
  assert.deepEqual(related,[])
  change({layers:''})
  assert.match(box.innerHTML,/pulse-stack/)
  const color = id => box.innerHTML.match(new RegExp('data-layer="'+id+'"[^>]*background:(#[0-9a-f]{6})'))?.[1]
  const first = color('a'), second = color('c')
  assert.ok(first && second && first !== second)
  change({member:'c'})
  assert.deepEqual([color('a'),color('c')],[first,second])
  assert.equal(buildPulse(network,'root',{},10,true).duration,20000)
  assert.equal(buildPulse(network,'root',{},10,false).duration,90000)
})

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'lens-pulse-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const threads = new Map()
  function add(id,rows,parent,history=0,zst=false) {
    const meta = row(0,'session_meta',{id,parent_thread_id:parent,agent_path:parent && '/root/'+id,
      subagent_history_start_ordinal:history})
    const file = join(dir,id+'.jsonl'+(zst ? '.zst' : ''))
    const text = jsonl([meta,...rows])
    writeFileSync(file,zst ? zstdCompressSync(Buffer.from(text)) : text)
    threads.set(id,{id,title:id,files:[file]})
    return file
  }
  return {threads,add}
}

test('双轨按节点独立求相邻正差，压缩回落、模型切换、继承与重复事件不多算',async t=>{
  const {threads,add} = fixture(t)
  const first = usage(1,'a',100)
  const spawn = event(2,'item_completed',{item:{id:'spawn',type:'SubAgentActivity',kind:'started',agent_thread_id:'child'}})
  const compact = row(4,'compacted',{replacement_history:[{thread_id:'foreign',text:'历史正文'}]})
  add('root',[start(0,'a'),row(0,'turn_context',{model:'A',effort:'high'}),first,first,count(1,100),
    spawn,spawn,usage(3,'b',160),compact,compact,usage(5,'c',80),end(6,'a'),
    start(10,'b'),row(10,'turn_context',{model:'B',effort:'low'}),usage(11,'d',110),end(12,'b')])
  add('child',[first,spawn,compact,start(2,'c'),usage(3,'x',50),usage(7,'y',60),end(8,'c')],'root',3,true)
  const net = await networkFor(threads,'root')
  assert.equal(net.nodes.some(n=>'points' in n || 'events' in n || 'series' in n || 'intervals' in n),false)
  const pulse = await pulseFor(threads,'child')
  assert.equal(pulse.version,net.version)
  assert.deepEqual(pulse.intervals,[[ms(0),ms(8)],[ms(10),ms(12)]])
  const [a,b] = pulse.nodes
  assert.deepEqual(a.intervals,[[ms(0),ms(6)],[ms(10),ms(12)]])
  assert.deepEqual(a.points.map(p=>p.delta),[100,60,0,30])
  assert.deepEqual(a.points[3],{time:ms(11),input:110,delta:30,model:'B',effort:'low'})
  assert.deepEqual(b.points.map(p=>p.delta),[50,10])
  assert.equal(pulse.nodes.flatMap(n=>n.points).reduce((s,p)=>s+p.delta,0),250)
  assert.equal(net.usage.input,560)
  const chart = buildPulse(pulse,'root',{},10,true)
  assert.equal(chart.duration,10000)
  assert.deepEqual(chart.totals,[190,60])
  assert.deepEqual(chart.buckets[3].lanes,[60,50])
  assert.equal(chart.buckets[3].peak,2)
  assert.equal(chart.buckets[6].peak,1)
  assert.equal(chart.indexOf(ms(9)),null)
  assert.equal(chart.indexOf(ms(11)),9)
  const natural = buildPulse(pulse,'child',{agent:'children'},12,false)
  assert.equal(natural.duration,12000)
  assert.equal(natural.buckets[9].peak,0)
  assert.deepEqual(natural.totals,[60,0])
  assert.equal(natural.buckets[2].events[0].child,'child')
  assert.deepEqual(buildPulse(pulse,'root',{model:'B',effort:'low'},12,true).totals,[30,0])
  assert.deepEqual(a.events.map(e=>[e.time,e.kind,e.source,e.target]),[
    [ms(2),'spawn','root','child'],[ms(4),'compact','root',null]
  ])
  assert.equal(b.inherited,true)
  assert.deepEqual(b.events,[])
  assert.equal(JSON.stringify(pulse).includes('历史正文'),false)
  for (const active of [true,false]) {
    const stacked = buildPulse(pulse,'outside',{},10,active)
    assert.deepEqual(stacked.totals,[0,250])
    assert.deepEqual(stacked.members.map(m=>[m.id,m.delta]),[['root',190],['child',60]])
    for (const bin of stacked.buckets) assert.equal(bin.lanes[1],bin.agents.reduce((total,row)=>total+row.delta,0))
  }
})

test('无时间或输入时保留空值，旧累计值先差分，增量不把缺口当成零',async t=>{
  const {threads,add} = fixture(t)
  add('root',[start(0,'t'),count(1,100),count(2,240),count(2,240),end(3,'t'),
    start(5,'u'),usage(null,'x',150),usage(6,'y',undefined),usage(7,'z',180),
    row(null,'compacted',{message:'第一次'}),row(null,'compacted',{message:'第二次'}),row(null,'compacted',{message:'第二次'})])
  const pulse = await pulseFor(threads,'root')
  const [node] = pulse.nodes
  assert.deepEqual(node.points.map(p=>[p.time,p.input,p.delta]),[
    [ms(1),100,100],[ms(2),140,40],[null,150,10],[ms(6),null,null],[ms(7),180,30]
  ])
  assert.deepEqual(node.intervals,[[ms(0),ms(3)],[ms(5),ms(7)]])
  const chart = buildPulse(pulse,'different',{},10,false)
  assert.deepEqual(chart.untimedEvents.map(e=>[e.kind,e.time]),[['compact',null],['compact',null]])
  assert.deepEqual(chart.buckets[chart.indexOf(ms(6))].gaps,['root'])
  assert.deepEqual(chart.members,[{id:'root',delta:170,timed:3,missing:1,untimed:1}])
})

test('团队版本响应子节点独立追加，明确的同次委派才共享批次，缺失节点保留标记',async t=>{
  const {threads,add} = fixture(t)
  add('root',[event(1,'collab_agent_spawn_end',{new_thread_id:'child'}),
    event(2,'item_completed',{item:{type:'CollabAgentToolCall',id:'batch',tool:'spawn_agent',
      receiver_thread_ids:['child','absent']}})])
  const file = add('child',[usage(3,'a',10)],'root')
  const first = await pulseFor(threads,'root')
  assert.equal(first.missing,1)
  assert.deepEqual(first.nodes[0].events.map(e=>[e.time,e.kind,e.source,e.target,e.batch]),[
    [ms(1),'spawn','root','child','batch'],
    [ms(2),'spawn','root','absent','batch']
  ])
  assert.deepEqual(await pulseFor(threads,'root',first.version),{unchanged:true})
  appendFileSync(file,jsonl([usage(4,'b',25)]))
  const second = await pulseFor(threads,'root',first.version)
  assert.notEqual(second.version,first.version)
  assert.deepEqual(second.nodes[1].points.map(p=>p.delta),[10,15])
  assert.deepEqual(second.intervals,[])
  const chart = buildPulse(second,'root',{},10,true)
  assert.equal(chart.active,false)
  assert.equal(chart.duration,3000)
  assert.deepEqual(chart.totals,[0,25])
})

test('只从接收方的等待结果提取回报，完成记录与回报方向独立，同一记录去重',async t=>{
  const {threads,add} = fixture(t)
  const item = (kind,id,agent) => event(2,'item_completed',{item:{type:'SubAgentActivity',kind,id,agent_thread_id:agent}})
  const wait = event(2,'collab_agent_wait_end',{call_id:'wait',sender_thread_id:'root',
    statuses:{child:{completed:'已核对结果'},other:{running:true}}})
  const mirror = event(2,'item_completed',{item:{type:'CollabAgentToolCall',id:'wait',tool:'wait',
    agents_states:{child:{status:'completed',message:'已核对结果'}}}})
  const foreign = event(2,'collab_agent_wait_end',{call_id:'foreign',sender_thread_id:'stranger',statuses:{other:{completed:'错位'}}})
  add('root',[start(0,'root-turn'),item('started','spawn-c','child'),item('started','spawn-o','other'),
    item('completed','complete-o','other'),wait,wait,mirror,foreign,row(2,'compacted',{}),end(3,'root-turn')])
  add('child',[start(1,'child-turn'),end(2,'child-turn')],'root')
  add('other',[start(1,'other-turn'),end(2,'other-turn')],'root')
  const pulse = await pulseFor(threads,'root')
  const events = pulse.nodes[0].events
  assert.deepEqual(events.filter(e=>e.kind==='report').map(e=>[e.source,e.target,e.recordId,e.summary]),
    [['child','root','wait','已核对结果']])
  assert.deepEqual(events.filter(e=>e.kind==='complete').map(e=>[e.source,e.target]),[['other',null]])
  assert.equal(new Set(events.map(e=>e.eventId)).size,5)
  for (const active of [true,false]) {
    const chart = buildPulse(pulse,'root',{},10,active)
    const bin = chart.buckets[chart.indexOf(ms(2))]
    assert.deepEqual([bin.spawn,bin.report,bin.complete,bin.compacted],[2,1,1,1])
    const filtered = buildPulse(pulse,'root',{agent:'child'},15,active)
    assert.deepEqual(filtered.buckets[filtered.indexOf(ms(2))].events.map(e=>e.kind),['spawn','report'])
  }
})
