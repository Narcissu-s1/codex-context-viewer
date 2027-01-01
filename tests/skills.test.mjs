import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { analyze } from '../plugins/context-lens/analyze.mjs'
import { Context, readPiece, resolveSkill, skillsFor } from '../plugins/context-lens/context.mjs'

const message = (ctx, text, role = 'developer') => ctx.ingest({type:'message', role, content:[{text}]})
const catalog = (ctx, rows) => message(ctx, ['<skills_instructions>', ...rows, '</skills_instructions>'].join('\r\n'))
const names = snap => skillsFor(snap).map(entry => entry.name)

test('分组和旧格式混排时只取明确的目录项，原文按块读取', () => {
  const ctx = new Context()
  message(ctx, '这里是示例\n- ghost\n- foo: 示例 (file: r1/foo/SKILL.md)', 'user')
  catalog(ctx, [
    '## Skills', '### Available plugins and skills',
    '- editor (plugin, 2 skills) - 撰写和修订文档 | write, revise',
    '- images (plugin, 1 skill) | preview',
    '- general', '- my:search', '- general',
    '- doc:export: 导出 PDF (file: C:/Test (demo)/export/SKILL.md)',
    '- 此处不是技能', '- empty (plugin, 0 skills) - empty',
    '### How to use skills', '- example', 'x'.repeat(25000)
  ])
  const snap = ctx.snapshot()
  const items = ['editor:write','editor:revise','images:preview','general','my:search','doc:export']
  assert.deepEqual(names(snap), items)
  assert.deepEqual([...ctx.catalog], items)
  const first = readPiece(snap,1,0)
  assert.deepEqual(first.skills, skillsFor(snap))
  assert.equal(first.skills[1].description,'撰写和修订文档')
  assert.equal(first.skills[1].plugin,'editor')
  assert.equal(first.skills[5].path,'C:/Test (demo)/export/SKILL.md')
  assert.equal(first.skills[5].description,'导出 PDF')
  const rest = readPiece(snap,1,first.text.length)
  assert.equal(first.text + rest.text, snap.pieces[1].text)
  assert.equal(rest.skills, undefined)
})

test('旧目录区分宿主和执行环境，路径别名、更新、删除和清空不污染旧快照', () => {
  const ctx = new Context()
  catalog(ctx, [
    '## Host skills', '## Skills', '### Skill roots', '- `r1` = `C:/Old root`',
    '### Available skills', '- local: 旧描述 (file: r1/local/SKILL.md)', '- gone: (file: r1/gone/SKILL.md)'
  ])
  const earlier = ctx.snapshot()
  ctx.step = 1
  catalog(ctx, [
    '## Host skills update', '### Skill roots', '- `r1` = `C:/New root`',
    '### Added or updated skills:', '- editor:read: 可读取 (file: r1/read/SKILL.md)',
    '### Removed skills:', '- gone'
  ])
  const update = ctx.snapshot()
  catalog(ctx, [
    '## Skills', '### Available skills',
    '- local: 新描述 (file: c:\\new root\\local\\SKILL.md)', '- remote: (file: /usr/share/remote/SKILL.md)'
  ])
  assert.deepEqual(names(ctx.snapshot()), ['local','editor:read','remote'])
  assert.equal(skillsFor(ctx.snapshot())[0].description, '新描述')
  catalog(ctx, ['## Skills update', 'No selected-environment skills are currently available.'])
  assert.deepEqual(names(ctx.snapshot()), ['local','editor:read'])
  catalog(ctx, ['## Skills', '### Available plugins and skills','- other'])
  assert.deepEqual(names(ctx.snapshot()), ['other'])
  assert.deepEqual(names(earlier), ['local','gone'])
  assert.equal(skillsFor(earlier)[0].path,'C:/Old root/local/SKILL.md')
  assert.equal(readPiece(ctx.snapshot(),0,0).skills[0].path,'C:/Old root/local/SKILL.md')
  assert.deepEqual(names(update), ['local','editor:read'])
  assert.equal(skillsFor(update)[0].path,'C:/New root/local/SKILL.md')
  assert.equal(skillsFor(update)[1].step,1)
  assert.deepEqual(names(ctx.forModel('gpt-4',earlier)), ['local','gone'])
})

test('同名技能依提供者、明确路径或唯一短名关联，后续目录不改变注入时描述', () => {
  const ctx = new Context()
  catalog(ctx, [
    '## Skills', '- alpha:read: 最初的描述 (file: C:/A/read/SKILL.md)',
    '- beta:read: 另一个 (file: /tmp/B/read/SKILL.md)', '- alpha:write'
  ])
  const entries = skillsFor(ctx.snapshot())
  assert.equal(resolveSkill(entries,{name:'read'}),undefined)
  assert.equal(resolveSkill(entries,{name:'read',provider:'alpha'}),entries[0])
  assert.equal(resolveSkill(entries,{name:'alpha:read'}),entries[0])
  assert.equal(resolveSkill(entries,{name:'read',path:'c:\\a\\read\\SKILL.md'}),entries[0])
  assert.equal(resolveSkill(entries,{name:'read',path:'/tmp/b/read/SKILL.md'}),undefined)
  assert.equal(resolveSkill(entries,{name:'read',provider:'alpha',path:'/tmp/B/read/SKILL.md'}),undefined)
  assert.equal(resolveSkill(entries,{name:'write'}),entries[2])
  assert.equal(resolveSkill(entries,{name:'read',path:'$env:USERPROFILE\\A\\read\\SKILL.md'}),entries[0])
  assert.equal(resolveSkill(entries,{name:'read',path:'$root/unknown/read/SKILL.md'}),undefined)
  assert.equal(resolveSkill(entries,{name:'read',path:'$root/read/SKILL.md'}),undefined)
  message(ctx, '<skill>\n<name>read</name>\n<path>C:/A/read/SKILL.md</path>\n说明\n</skill>', 'user')
  catalog(ctx, ['## Skills update','### Added or updated skills:', '- alpha:read: 已更改 (file: C:/A/read/SKILL.md)'])
  const detail = readPiece(ctx.snapshot(),1,0).skill
  assert.equal(detail.description,'最初的描述')
  assert.equal(detail.catalogIndex,0)
  assert.equal(detail.evidence,'注入上下文')
  assert.equal(detail.name,'alpha:read')
  const initial = readPiece(ctx.snapshot(),0,0).skills
  assert.deepEqual(initial[0].bodies.map(b => b.i),[1])
  assert.equal(initial[1].bodies,undefined)
  assert.equal(readPiece(ctx.snapshot(),2,0).skills[0].bodies,undefined)
})

test('原生技能响应按调用 ID 和成功证据归类，JSON、文本与附件原样保留', () => {
  const ctx = new Context()
  catalog(ctx,['## Skills', '- alpha:read','- beta:read'])
  const body = {contents:'教程',resource:'SKILL.md',skill_root:'/opt/example'}
  const raw = JSON.stringify(body,null,2)
  const evidence = {name:'read',provider:'beta',native:true,callId:'a',status:'ok',path:'/opt/example/SKILL.md'}
  Object.defineProperty(evidence, 'skillText', {value:body.contents})
  ctx.skillEvidence = [evidence]
  const output = (call_id, output) => ctx.ingest({type:'function_call_output',call_id,output})
  output('a',[{type:'text',text:raw},'其他内容'])
  output('b',body)
  output('a',body)
  output('a',{...body,resource:'README.md'})
  ctx.skillEvidence = [{...evidence,status:'failed'}]
  output('a',raw)
  assert.deepEqual(ctx.pieces.map(p => p.kind), ['catalog','skill','results','results','skill','results','results'])
  const detail = readPiece(ctx.snapshot(),1,0)
  assert.equal(detail.text,raw)
  assert.equal(detail.skill.name,'beta:read')
  assert.equal(detail.skill.path,evidence.path)
  assert.equal(detail.skill.evidence,'读取 SKILL.md')
  assert.equal(readPiece(ctx.snapshot(),4,0).text, JSON.stringify(body))
  const [alpha,beta] = readPiece(ctx.snapshot(),0,0).skills
  assert.equal(alpha.bodies,undefined)
  assert.deepEqual(beta.bodies.map(b => [b.i,b.provider]),[[1,'beta'],[4,'beta']])
})

const paper = Array.from({length:130}, (_,i) => String(i).padStart(4,'0')).join('')

async function programLog(t, reads, output, delayed = false) {
  const directory = mkdtempSync(join(tmpdir(),'lens-skill-'))
  t.after(() => rmSync(directory,{recursive:true,force:true}))
  const file = join(directory,'session.jsonl')
  const response = payload => ({type:'response_item',payload})
  const event = (type,fields) => ({type:'event_msg',payload:{type,...fields}})
  const usage = response_id => ({type:'token_usage_record',payload:{response_id,model:'gpt-5',usage:{input_tokens:1000}}})
  const records = [
    {type:'session_meta',payload:{id:'test'}}, event('task_started',{turn_id:'t'}),
    response({type:'message',role:'developer',content:'<skills_instructions>\n## Skills\n- alpha:paper\n- beta:paper\n</skills_instructions>'}),
    response({type:'custom_tool_call',name:'exec',call_id:'outer',input:'await tools.skills__read({})'}),
    usage('a'),
    ...reads.map(({provider,contents,status}) => event('item_completed',{item:{
      type:'Extension',kind:'skills.read',id:provider,parent_call_id:'outer',status,
      arguments:{package:provider + ':paper'},result:{contents,resource:'SKILL.md',skill_root:'/' + provider}
    }})),
    ...(delayed ? [usage('b')] : []),
    response({type:'custom_tool_call_output',call_id:'outer',output}),
    usage('c'),event('task_complete')
  ]
  writeFileSync(file, records.map(record => JSON.stringify({timestamp:'2026-12-21T03:00:00Z',...record})).join('\n') + '\n')
  const {requests,snapshots} = await analyze([file],'test')
  const last = snapshots.at(-1)
  const calls = requests[0].calls.filter(c => c.kind === 'skill')
  const pieces = last.pieces.slice(0,last.end).filter(p => p.kind === 'skill' || p.kind === 'results')
  for (const snap of snapshots.slice(0,-1)) {
    assert.equal(snap.parts.skill,undefined)
    assert.ok(readPiece(snap,0,0).skills.every(entry => !entry.bodies))
  }
  return {calls,pieces,last}
}

test('内层读取成功后只按实际带回的全文或连续节选定位，保留无关返回和历史边界', async t => {
  for (const [output,status] of [
    [paper,'full'], [paper.slice(111,331),'partial'], [JSON.stringify({contents:'无关文本'}),'missing'],
    [JSON.stringify({contents:paper}),'full'], ['Script completed','missing'],
    ['---\nname: paper\n---\n另一个文件','missing'], [paper.slice(0,30),'missing']
  ]) {
    const {calls:[call],pieces,last} = await programLog(t,[{provider:'alpha',contents:paper}],output)
    assert.equal(call.status,'ok')
    assert.equal(call.bodyStatus,status)
    assert.equal(JSON.stringify(call).includes(paper),false)
    assert.equal(pieces.length,1)
    assert.equal(pieces[0].text,output)
    if (status === 'missing') {
      assert.equal(call.result,undefined)
      assert.equal(pieces[0].kind,'results')
    } else {
      const piece = last.pieces.indexOf(pieces[0])
      assert.deepEqual(call.result,{request:1,kind:'skill',piece})
      assert.equal((await readPiece(last,piece,0)).skill.bodyStatus,status)
      assert.equal(readPiece(last,0,0).skills[0].bodies[0].bodyStatus,status)
      assert.equal(last.parts.skill,pieces[0].n)
    }
  }
})

test('同名不同来源按执行项定位延迟返回，混排的普通输出不计入正文', async t => {
  const second = '第二份正文'.repeat(70)
  const output = '开始\n' + second + '\n中间信息\n' + paper + '\n结束'
  const {calls,pieces,last} = await programLog(t,[
    {provider:'alpha',contents:paper}, {provider:'beta',contents:second}
  ],output,true)
  assert.deepEqual(pieces.map(p => p.kind),['results','skill','results','skill','results'])
  assert.equal(pieces.map(p => p.text).join(''),output)
  assert.deepEqual(pieces.filter(p => p.skill).map(p => p.skill.itemId),['beta','alpha'])
  for (const call of calls) {
    assert.equal(call.result.request,2)
    assert.equal((await readPiece(last,call.result.piece,0)).skill.name,call.provider + ':paper')
  }
})

test('程序提示、节选与 JSON 返回按原始字符范围拆分，目录只关联各自来源', async t => {
  const excerpt = paper.slice(105,325)
  const contents = '---\nname: paper\n---\n说明'
  const raw = JSON.stringify({contents,skill_root:'/beta'})
  const output = ['开始\n' + excerpt + '\n结束', 'Output:\n' + raw + '\n其他信息']
  const {pieces,last} = await programLog(t,[{provider:'alpha',contents:paper},{provider:'beta',contents}],output)
  assert.deepEqual(pieces.map(p => p.text),['开始\n',excerpt,'\n结束','Output:\n',raw,'\n其他信息'])
  const entries = readPiece(last,0,0).skills
  assert.deepEqual(entries.map(entry => entry.bodies.map(b => b.bodyStatus)),[['partial'],['full']])
})

test('多个执行项都能解释同一段正文时保留普通返回，失败项不参与匹配', async t => {
  const reads = [{provider:'alpha',contents:paper},{provider:'beta',contents:paper}]
  const ambiguous = await programLog(t,reads,paper)
  assert.deepEqual(ambiguous.calls.map(c => c.bodyStatus),['ambiguous','ambiguous'])
  assert.ok(ambiguous.calls.every(c => !c.result))
  assert.deepEqual(ambiguous.pieces.map(p => p.kind),['results'])
  const single = await programLog(t,[reads[0],{...reads[1],status:'failed'}],paper)
  assert.equal(single.calls[1].status,'failed')
  assert.equal(single.calls[1].result,undefined)
  assert.equal(single.pieces[0].skill.itemId,'alpha')
})
