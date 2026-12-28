import test from 'node:test'
import assert from 'node:assert/strict'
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
