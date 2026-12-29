import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const id = '00000000-0000-7000-8000-000000000001'
const child = '00000000-0000-7000-8000-000000000002'
const line = (type,payload) => JSON.stringify({timestamp:'2026-12-21T03:00:00Z',type,payload})+'\n'
const event = (type,fields) => line('event_msg',{type,...fields})
const usage = response_id => line('token_usage_record',{response_id,model:'gpt-5',usage:{input_tokens:800}})
const catalog = name => line('response_item',{type:'message',role:'developer',
  content:[{text:'<skills_instructions>\n## Skills\n### Available plugins and skills\n- '+name+'\n</skills_instructions>'}]})
const image = 'data:image/gif;base64,R0lGODlhAQABAA=='

function log(thread, text, url = image) {
  const command = 'cat notes.md # ' + text
  return line('session_meta',{id:thread}) + event('task_started',{turn_id:'a'}) + catalog('demo') +
    line('response_item',{type:'message',role:'user',content:[{text},{type:'input_image',image_url:url}]}) +
    line('response_item',{type:'function_call',call_id:'run',name:'shell_command',arguments:JSON.stringify({command})}) +
    usage('a') + event('item_completed',{item:{type:'CommandExecution',call_id:'run',command,exit_code:0,aggregated_output:text}}) +
    line('response_item',{type:'function_call_output',call_id:'run',output:text}) +
    event('token_count',{info:{}}) + usage('b') + event('task_complete')
}

async function fixture(t) {
  const home = mkdtempSync(join(tmpdir(),'lens-history-'))
  t.after(() => rmSync(home,{recursive:true,force:true}))
  mkdirSync(join(home,'sessions'))
  const write = (thread,contents) => writeFileSync(join(home,'sessions','rollout-2026-12-21T03-00-00-'+thread+'.jsonl'),contents)
  write(id, log(id,'原记录'))
  write(child, log(child,'子记录'))
  const previous = process.env.CODEX_HOME
  process.env.CODEX_HOME = home
  try {
    const {getData} = await import('../plugins/context-lens/service.mjs?'+encodeURIComponent(home))
    return { getData, write }
  } finally {
    if (previous == null) delete process.env.CODEX_HOME
    else process.env.CODEX_HOME = previous
  }
}

test('版本命中保留旧正文，缓存淘汰后拒绝按旧索引打开重写后的同路径记录', async t => {
  const {getData,write} = await fixture(t)
  const {version} = await getData({op:'inspect',id})
  const read = (op, piece = 0, request = 0) => getData({op,id,version,request,piece})
  assert.equal((await read('piece',1)).text,'原记录')
  assert.equal((await read('piece',2)).image,image)
  assert.match((await read('command')).text,/原记录/)
  assert.equal((await read('filePreview')).preview.text,'原记录')
  assert.equal((await read('skills')).skills[0].name,'demo')
  assert.equal((await read('detail')).images,1)
  write(id,log(id,'新记录改写',image.replace('AQAB','AgAB')))
  assert.equal((await read('piece',1)).text,'原记录')
  await assert.rejects(read('piece',2),/图片记录已变化/)
  await getData({op:'inspect',id:child})
  for (const op of ['detail','browse','piece','skills','command','filePreview']) {
    await assert.rejects(read(op),/已变化，请刷新/,op)
  }
  await assert.rejects(read('piece',2),/已变化，请刷新/)
  await assert.rejects(getData({op:'browse',id,version,request:1,compare:0}),/已变化，请刷新/)
  const fresh = await getData({op:'inspect',id,version})
  assert.notEqual(fresh.version,version)
  assert.equal((await getData({op:'piece',id,version:fresh.version,request:0,piece:1})).text,'新记录改写')
})

test('同一版本可在缓存淘汰后重建，扫描途中日志被重写则不能复用旧索引', async t => {
  const {getData,write} = await fixture(t)
  const {version} = await getData({op:'inspect',id})
  const read = () => getData({op:'piece',id,version,request:0,piece:1})
  await getData({op:'inspect',id:child})
  assert.equal((await read()).text,'原记录')
  await getData({op:'inspect',id:child})
  const pending = read()
  write(id,log(id,'扫描中的更新'))
  await assert.rejects(pending,/已变化，请刷新/)
  await assert.rejects(read(),/已变化，请刷新/)
})

test('团队文件列表携带读取时版本，子会话更新后旧预览只可命中原快照', async t => {
  const {getData,write} = await fixture(t)
  const main = await getData({op:'inspect',id})
  const list = () => getData({op:'files',id:child})
  const preview = version => getData({op:'filePreview',id:child,version,request:0,piece:0})
  const old = await list()
  assert.equal(old.files[0].path,'notes.md')
  assert.equal(old.files[0].preview,undefined)
  assert.ok(old.version)
  write(child,log(child,'子记录已更新'))
  assert.equal((await preview(old.version)).preview.text,'子记录')
  const fresh = await list()
  assert.notEqual(fresh.version,old.version)
  await assert.rejects(preview(old.version),/已变化，请刷新/)
  assert.equal((await preview(fresh.version)).preview.text,'子记录已更新')
  assert.equal((await getData({op:'piece',id,version:main.version,request:0,piece:1})).text,'原记录')
  assert.equal((await getData({op:'inspect',id:child})).version,fresh.version)
})

test('交错打开两份会话只复用同版本的在途分析，完成后仍只缓存最后一份', async t => {
  const {getData,write}=await fixture(t)
  const inspect=thread=>getData({op:'inspect',id:thread})
  const [a,b,again]=await Promise.all([inspect(id),inspect(child),inspect(id)])
  assert.equal(a.turns,again.turns)
  assert.notEqual(a.turns,b.turns)
  assert.equal((await inspect(id)).turns,again.turns)
  assert.notEqual((await inspect(child)).turns,b.turns)
  write(id,log(id,'新版本'))
  assert.notEqual((await inspect(id)).version,a.version)
})

test('跨步骤返回的补丁归发起步骤，单会话、团队文件与历史预览使用相同索引', async t => {
  const {getData,write} = await fixture(t)
  const input = '*** Begin Patch\n*** Add File: a.txt\n+alpha\n*** Update File: b.txt\n@@\n-before\n+after\n*** End Patch'
  const patch = line('response_item',{type:'custom_tool_call',name:'apply_patch',call_id:'patch',input})
  const returned = line('response_item',{type:'custom_tool_call_output',call_id:'patch',
    output:'Success. Updated the following files:\nA a.txt\nM b.txt\n'})
  write(child,line('session_meta',{id:child,cwd:'/work'})+event('task_started',{turn_id:'t'})+
    patch+usage('a')+event('token_count',{info:{}})+returned+returned+usage('b')+event('task_complete'))
  const read = (version,request,piece) => getData({op:'filePreview',id:child,version,request,piece})
  const team = await getData({op:'files',id:child})
  assert.deepEqual(team.files.map(r=>[r.index,r.fileIndex,r.path,r.status,r.added,r.removed]),
    [[0,0,'a.txt','ok',1,0],[0,1,'b.txt','ok',1,1]])
  const previous = await read(team.version,0,1)
  assert.match(previous.preview.text,/^-before\n\+after$/m)
  assert.doesNotMatch(previous.preview.text,/alpha/)
  const single = await getData({op:'inspect',id:child})
  assert.equal(single.version,team.version)
  assert.deepEqual(single.requests[0].files.map(r=>[r.path,r.status,r.added,r.removed]),
    team.files.map(r=>[r.path,r.status,r.added,r.removed]))
  assert.equal(single.requests[0].calls.filter(r=>r.counted).length,1)
  assert.equal(single.requests[1].files.length,0)
  assert.deepEqual(await read(single.version,0,1),previous)
  assert.deepEqual(await getData({op:'files',id:child}),team)
})

test('技能范围只包含当时可见的目录，跨目录替换与压缩保留来源', async t => {
  const {getData,write} = await fixture(t)
  write(id,line('session_meta',{id})+catalog('first')+usage('a')+catalog('second')+usage('b')+
    line('compacted',{message:'压缩后'})+catalog('third')+usage('c')+catalog('future'))
  const {version} = await getData({op:'inspect',id})
  const read = async (request,compare) => (await getData({op:'skills',id,version,request,compare})).skills
  const names = async (...args) => (await read(...args)).map(x=>x.name)
  assert.deepEqual(await names(0),['first'])
  assert.deepEqual(await names(1),['second'])
  assert.deepEqual(await names(2,1),['second','third'])
  assert.deepEqual(await names('2','0'),['first','second','third'])
  assert.deepEqual(await names(3),['future'])
  assert.deepEqual((await read(2,0)).map(s=>[s.step,s.i]),[[0,0],[1,1],[2,1]])
  await assert.rejects(read(1,2),/范围/)
})

test('读取结果在下一步进入输入，并发工具返回同名文件头不会串到技能正文', async t => {
  const {getData,write} = await fixture(t)
  const response = p => line('response_item',p)
  const read = response({type:'function_call',namespace:'skills',name:'read',call_id:'read',arguments:'{"package":"docs:edit"}'})
  const other = response({type:'function_call',name:'exec_command',call_id:'other',arguments:'{"cmd":"echo sample"}'})
  const output = (call_id,output) => response({type:'function_call_output',call_id,output})
  const body = {resource:'SKILL.md',contents:'---\nname: edit\n---\n正文'}
  write(id,line('session_meta',{id}) + event('task_started',{turn_id:'t'}) + catalog('docs:edit') +
    read + other + usage('a') + output('read',body) + output('other',body.contents) +
    event('token_count',{info:{}}) + catalog('other:edit') + usage('b') + event('task_complete'))
  const {requests,version} = await getData({op:'inspect',id})
  assert.equal(requests[0].parts.skill,undefined)
  assert.equal(requests[0].calls.filter(c => c.counted).length,2)
  assert.equal(requests[0].calls.find(c => c.kind === 'skill').catalogName,'docs:edit')
  assert.ok(requests[1].parts.skill > 0 && requests[1].parts.results > 0)
  const {items} = await getData({op:'browse',id,request:1,version})
  assert.deepEqual(items.filter(x => ['skill','results'].includes(x.kind)).map(x => x.kind),['skill','results'])
  const piece = items.find(x => x.kind === 'skill').i
  const detail = await getData({op:'piece',id,request:1,version,piece})
  assert.equal(detail.text,JSON.stringify(body))
  assert.equal(detail.skill.name,'docs:edit')
  const directory = async request => (await getData({op:'piece',id,request,version,piece:0})).skills[0]
  assert.equal((await directory(0)).bodies,undefined)
  assert.deepEqual((await directory(1)).bodies.map(b => [b.step,b.i]),[[1,piece]])
})
