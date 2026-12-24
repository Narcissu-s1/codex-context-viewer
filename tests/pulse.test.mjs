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

test('同格委派和压缩都渲染，切换刻度保留事件，活跃时长与自然时钟分开',async ()=>{
  const intervals = [[ms(0),ms(10)],[ms(80),ms(90)]]
  const events = [{kind:'spawn',time:ms(9.9),child:'a'},{kind:'spawn',time:ms(9.9),child:'b'},
    {kind:'compact',time:ms(9.9)}]
  const network = {version:'test',intervals,nodes:[
    {id:'root',intervals,events,points:[{time:ms(2),delta:40}]},
    {id:'a',intervals:[],events:[],points:[{time:ms(8),delta:10000}]}
  ]}
  const window = {teamMath:{buildPulse},queryLens:async()=>network}
  const script = readFileSync(new URL('../plugins/context-lens/pulse.js',import.meta.url),'utf8')
  runInNewContext(script,{window,ResizeObserver:class {observe(){} }})
  const grid = {children:[]}, detail = {}
  const box = {clientWidth:400,querySelector:sel=>sel==='.pulse-grid'?grid:detail}
  const panel = {isConnected:true,open:true,querySelector:()=>box}
  const setup = window.createPulse('root',{nodeName:String,duration:String,compact:String,exact:String,esc:String})
  setup(panel,[],network.version,{})
  await panel.ontoggle()
  const mixed = () => box.innerHTML.match(/<button data-bin="[^"]+"[^>]*委派 2 次，压缩 1 次[^>]*>[\s\S]*?<\/button>/)?.[0]
  assert.match(mixed(),/data-event="spawn"/)
  assert.match(mixed(),/data-event="compact"/)
  assert.match(box.innerHTML,/活跃时长/)
  const change = dataset => box.onclick({target:{closest:()=>({dataset})}})
  change({scale:'shared'})
  assert.match(mixed(),/data-event="spawn"/)
  assert.match(mixed(),/data-event="compact"/)
  change({clock:'natural'})
  assert.match(box.innerHTML,/本地时间/)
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
  assert.deepEqual(a.events,[{time:ms(2),kind:'spawn',child:'child'},{time:ms(4),kind:'compact'}])
  assert.equal(b.inherited,true)
  assert.deepEqual(b.events,[])
  assert.equal(JSON.stringify(pulse).includes('历史正文'),false)
})

test('无时间或输入时保留空值，旧累计值先差分，增量不把缺口当成零',async t=>{
  const {threads,add} = fixture(t)
  add('root',[start(0,'t'),count(1,100),count(2,240),count(2,240),end(3,'t'),
    start(5,'u'),usage(null,'x',150),usage(6,'y',undefined),usage(7,'z',180)])
  const {nodes:[node]} = await pulseFor(threads,'root')
  assert.deepEqual(node.points.map(p=>[p.time,p.input,p.delta]),[
    [ms(1),100,100],[ms(2),140,40],[null,150,10],[ms(6),null,null],[ms(7),180,30]
  ])
  assert.deepEqual(node.intervals,[[ms(0),ms(3)],[ms(5),ms(7)]])
})

test('团队版本响应子节点独立追加，明确的同次委派才共享批次，缺失节点保留标记',async t=>{
  const {threads,add} = fixture(t)
  add('root',[event(1,'collab_agent_spawn_end',{new_thread_id:'child'}),
    event(2,'item_completed',{item:{type:'CollabAgentToolCall',id:'batch',tool:'spawn_agent',
      receiver_thread_ids:['child','absent']}})])
  const file = add('child',[usage(3,'a',10)],'root')
  const first = await pulseFor(threads,'root')
  assert.equal(first.missing,1)
  assert.deepEqual(first.nodes[0].events,[
    {time:ms(1),kind:'spawn',child:'child',batch:'batch'},
    {time:ms(2),kind:'spawn',child:'absent',batch:'batch'}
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
