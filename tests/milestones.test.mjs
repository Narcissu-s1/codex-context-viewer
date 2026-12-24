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

test('步骤耗时与叠加指标独立，关闭折线仍显示，缺少计时时隐藏', () => {
  const code = readFileSync(new URL('../plugins/context-lens/timeline.js',import.meta.url),'utf8')
  const tooltip = {style:{}}, overlay = {selectedOptions:[{textContent:'缓存命中'}]}
  const nodes = {tooltip,overlay,chart:{getBoundingClientRect:()=>({left:0,top:100})},scroller:{scrollLeft:0}}
  const env = {
    $:id => nodes[id] ||= {}, window:{addEventListener(){}}, matchMedia:()=>({addEventListener(){}}),
    ResizeObserver:class { observe(){} }, roundMap:new Map([[1,[{}]]]), innerWidth:360,innerHeight:720,
    seconds:ms => ms + 'ms', short:String, ms:123
  }
  runInNewContext(code,env)
  for (overlay.value of ['ms','cache','off']) {
    for (env.ms of [123,null]) {
      runInNewContext('series = [{r:{turn:1,seq:1,timing:{ms}},positive:10,y:45}]; showTip(0)',env)
      assert.equal(tooltip.innerHTML.match(/耗时/g)?.length || 0,env.ms ? 1 : 0)
      assert.equal(tooltip.innerHTML.includes('缓存命中 45%'),overlay.value === 'cache')
    }
  }
})
