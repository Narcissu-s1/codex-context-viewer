import test from 'node:test'
import assert from 'node:assert/strict'
import { extractCalls } from '../plugins/context-lens/calls.mjs'

const response = payload => ({type:'response_item', payload})
const call = (call_id, name = 'exec_command', fields) => response({type:'function_call', call_id, name, ...fields})
const output = (call_id, output) => response({type:'function_call_output', call_id, output})
const program = (call_id, input) => response({type:'custom_tool_call', name:'exec', call_id, input})
const returned = call_id => response({type:'custom_tool_call_output', call_id, output:'Script completed'})
const done = (id, fields) => ({type:'event_msg', payload:{type:'item_completed', item:{type:'CommandExecution', id, ...fields}}})
const counted = rows => rows.filter(row => row.counted)
const skills = rows => rows.filter(row => row.kind === 'skill')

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
