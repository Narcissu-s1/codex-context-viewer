import test from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import { analyze } from '../plugins/context-lens/analyze.mjs'

const id = '00000000-0000-7000-8000-000000000001'
const line = (type,payload) => JSON.stringify({type,payload,timestamp:'2026-12-22T10:00:00Z'}) + '\n'
const response = p => line('response_item',p)
const usage = response_id => line('token_usage_record',{response_id,usage:{input_tokens:50,output_tokens:15}})
const done = line('event_msg',{type:'token_count',info:{}})
const call = (call_id,plan,extra) => response({type:'function_call',name:'update_plan',call_id,
  arguments:JSON.stringify({plan}),...extra})
const returned = (call_id, output = 'Plan updated') => response({type:'function_call_output',call_id,output})
const task = (step,status) => ({step,status})
const initial = [task('检查','in_progress'),task('实现','pending')]
const updated = [task('检查','completed'),task('实现','in_progress')]
const record = (key,plan,output) => call(key,plan)+usage(key)+returned(key,output)+done

function fixture(t,content,inherited = 0) {
  const dir = mkdtempSync(join(tmpdir(),'lens-plan-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const file = join(dir,'log.jsonl')
  writeFileSync(file,line('session_meta',{id,subagent_history_start_ordinal:inherited})+content)
  return file
}

test('计划按确认的清单变化标记，重排、重放、压缩和移除不会凭空生成完成事件', async t => {
  const file = fixture(t, record('a',initial) + record('b',initial.slice().reverse()) +
    line('compacted',{message:'摘要'}) + record('c',updated,[{text:'Plan updated'}]) +
    call('a',initial)+usage('replay')+returned('a')+done + record('d',updated.slice(1)) +
    record('e',[task('实现','completed')],{success:true}))
  const {requests} = await analyze([file],id)
  assert.deepEqual(requests.map(r => r.milestones?.[0]),[
    '计划 · 已完成 0/2 · 检查（进行中）、实现（待办）', undefined,
    '计划 · 已完成 1/2 · 检查（完成）、实现（进行中）', undefined, undefined,
    '计划 · 已完成 1/1 · 实现（完成）'
  ])
})

test('忽略继承、同名插件、失败与未确认返回、无效状态和缺失 ID', async t => {
  const file = fixture(t, record('inherited',initial) +
    call('mcp',initial,{namespace:'mcp__test'})+usage('a')+returned('mcp')+done +
    record('failed',initial,{success:false,text:'Plan updated'}) +
    record('unknown',initial,'unverified')+record('invalid',[task('检查','blocked')]) +
    call(undefined,initial)+usage('b')+returned(undefined)+done +
    call('open',initial)+usage('c')+returned('unrelated')+done +
    record('ok',initial),4)
  const {requests} = await analyze([file],id)
  assert.deepEqual(requests.filter(r=>r.milestones).map(r=>r.index),[6])
})

test('迟到的计划成功返回归回原请求，追加续读与全量一致，保持上一次快照不变', async t => {
  const file = fixture(t,call('before',initial)+usage('a')+done)
  const cursor = {}
  const old = await analyze([file],id,cursor)
  appendFileSync(file,returned('before')+record('next',updated))
  const result = await analyze([file],id,cursor)
  assert.deepEqual(result,await analyze([file],id))
  assert.equal(old.requests[0].milestones,undefined)
  assert.match(result.requests[0].milestones[0],/已完成 0\/2/)
  assert.match(result.requests[1].milestones[0],/已完成 1\/2/)
})

const timeline = readFileSync(new URL('../plugins/context-lens/timeline.js',import.meta.url),'utf8')
function timelineEnv(nodes, bindings = {}) {
  const env = {
    $:id => nodes[id] ||= {}, window:{addEventListener(){}}, matchMedia:()=>({addEventListener(){}}),
    ResizeObserver:class { observe(){} }, roundMap:new Map([[1,[{}]]]), innerWidth:360,innerHeight:720,
    seconds:ms => ms + 'ms', short:n => n == null ? '—' : String(n), fmt:String,
    signedShort:n => n == null ? '—' : (n > 0 ? '+' : '') + n, esc:s => String(s).replaceAll('<','&lt;'),
    ...bindings
  }
  runInNewContext(timeline,env)
  return env
}

test('步骤耗时与叠加指标独立，关闭折线仍显示，缺少计时时隐藏', () => {
  const tooltip = {style:{}}, overlay = {selectedOptions:[{textContent:'缓存命中'}]}
  const nodes = {tooltip,overlay,chart:{getBoundingClientRect:()=>({left:0,top:100})},scroller:{scrollLeft:0}}
  const env = timelineEnv(nodes)
  for (overlay.value of ['ms','cache','off']) {
    for (env.ms of [123,null]) {
      runInNewContext('series = [{r:{turn:1,seq:1,timing:{ms}},positive:10,y:45}]; showTip(0)',env)
      assert.equal(tooltip.innerHTML.match(/耗时/g)?.length || 0,env.ms ? 1 : 0)
      assert.equal(tooltip.innerHTML.includes('缓存命中 45%'),overlay.value === 'cache')
    }
  }
})

test('DNA 保留工具返回与指令的加入顺序，压缩和换轨改用净变化', async t => {
  const rule = response({type:'message',role:'user',content:[{text:'# AGENTS.md instructions\n按约定执行'}]})
  const file = fixture(t,usage('initial')+done+returned('a','返回 A')+rule+returned('b','返回 B')+
    usage('ordered')+done+usage('empty')+done+line('compacted',{message:'摘要'})+usage('compact')+done)
  const data = await analyze([file],id)
  const env = timelineEnv({}, {data, groupKey:key => key === 'rules' ? 'injected' : key})
  const check = code => JSON.parse(runInNewContext(`JSON.stringify(${code})`,env))
  assert.equal(check('addedDna(data.requests[0]).initial'),true)
  assert.deepEqual(check('addedDna(data.requests[1],data.requests[0]).pieces.map(x => x.key)'), ['results','injected','results'])
  assert.deepEqual(check('addedDna(data.requests[2],data.requests[1]).pieces'),[])
  assert.equal(check('addedDna(data.requests[3],data.requests[2]).reason'),'上下文已压缩')
  assert.equal(check('addedDna({...data.requests[3],compressed:false},data.requests[2]).reason'),'上下文轨道已切换')
  assert.equal(check('addedDna({...data.requests[1],end:-1},data.requests[0]).reason'),'缺少可靠的片段边界')
  assert.equal(check('inputChange(data.requests[1],{input:null})'),null)
})

test('DNA 短柱保留片段面积，缩放滚动后定位同一像素区间', () => {
  const nodes = {chart:{getBoundingClientRect:()=>({left:30,top:100})},scroller:{scrollLeft:0,clientWidth:100}}
  const env = timelineEnv(nodes)
  const check = code => JSON.parse(runInNewContext(`JSON.stringify(${code})`,env))
  runInNewContext(`
    series = [{},{}]
    const segments = layoutDna([{index:1,n:1},{index:2,n:1},{index:3,n:1}], 1, 152)
  `,env)
  assert.ok(check('segments.every(({top,bottom}) => bottom > top)'))
  assert.ok(check('segments.reduce((height,{top,bottom}) => height+bottom-top,0) >= 0.499'))
  for (const [zoomedPitch, offset] of [[16,0],[32,20]]) {
    nodes.scroller.scrollLeft = offset
    env.zoomedPitch = zoomedPitch
    runInNewContext(`
      pitch = zoomedPitch
      painted = {series, pitch, width:100, offset:scroller.scrollLeft, segments:new Map([[1,segments]]),flags:[]}
    `,env)
    assert.equal(check(`pointAt({clientX:30+1.5*pitch-scroller.scrollLeft,clientY:100+(segments[1].top+segments[1].bottom)/2}).piece.index`),2)
    assert.equal(check(`pointAt({clientX:30+1.5*pitch-scroller.scrollLeft,clientY:100+(segments[0].top+segments[1].bottom)/2}).piece ?? null`),null)
  }
})

test('多事件悬停保留压缩、不同注入类型与剩余数量，完整列表保留原步号和重复项', () => {
  const tooltip = {style:{}}, overlay = {value:'off'}
  const nodes = {tooltip,overlay,chart:{getBoundingClientRect:()=>({left:0,top:100})},scroller:{scrollLeft:0}}
  const injections = ['rules','rules','skill','memory']
  const rows = [...injections.map((kind,piece) => ({kind:'注入',name:'<注入'+piece,n:3,piece,index:0})),
    {kind:'计划',name:'已完成 1/2',index:1}, {kind:'压缩',name:'上下文压缩',index:1,n:-8}]
  const requests = [{seq:3,injections:injections.map((kind,piece) => ({kind,piece}))},{seq:4,injections:[]}]
  const eventStyles = {'注入':['+','purple'],'计划':['≡','green'],'压缩':['↘','red']}
  const env = timelineEnv(nodes,{rows,data:{requests},eventStyles})
  const full = runInNewContext(`
    granularity = 'turn'
    const events = rows.map(eventSummary)
    series = [{r:{turn:1,seq:4},events,flag:events.at(-1),positive:10}]
    showTip(0)
    eventButtons(events)
  `,env)
  assert.match(tooltip.innerHTML,/第 4 步 · 压缩/)
  assert.match(tooltip.innerHTML,/规则/)
  assert.match(tooltip.innerHTML,/Skill 注入/)
  assert.match(tooltip.innerHTML,/记忆/)
  assert.match(tooltip.innerHTML,/另有 2 项/)
  assert.doesNotMatch(tooltip.innerHTML,/<注入[0-9]/)
  assert.equal((full.match(/data-timeline-event=/g) || []).length, 6)
  assert.equal((full.match(/第 3 步/g) || []).length, 4)
  assert.match(full,/第 4 步/)
})
