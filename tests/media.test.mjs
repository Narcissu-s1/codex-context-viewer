import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { analyze } from '../plugins/context-lens/analyze.mjs'
import { browse, Context, explain, readPiece } from '../plugins/context-lens/context.mjs'
import { logRecords } from '../plugins/context-lens/media.mjs'

function image(width, height, padding = 0) {
  const data = Buffer.alloc(10 + padding)
  data.write('GIF89a')
  data.writeUInt16LE(width, 6)
  data.writeUInt16LE(height, 8)
  return 'data:image/gif;base64,' + data.toString('base64')
}

const small = image(100, 100)
const large = image(1024, 1024, 120000)
const record = (type, payload) => JSON.stringify({ type, payload, timestamp:'2026-12-21T00:00:01Z' })
const message = content => ({type:'message',role:'user',content})
const attachment = url => ({type:'input_image',image_url:{url,detail:'low'}})
const usage = model => record('token_usage_record', {model,usage:{input_tokens:2000}})

function fixture(t, compressed) {
  const dir = mkdtempSync(join(tmpdir(),'lens-image-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return (name, data) => {
    const file = join(dir,name + (compressed ? '.jsonl.zst' : '.jsonl'))
    writeFileSync(file, compressed ? zstdCompressSync(Buffer.from(data)) : data)
    return file
  }
}

for (const compressed of [false,true]) {
  test((compressed ? 'Zstandard' : 'JSONL') + ' 按需读取跨分片、继承、压缩历史及无换行尾行的图片', async t => {
    const write = fixture(t,compressed)
    const first = write('first', [
      record('session_meta',{subagent_history_start_ordinal:1}),
      record('response_item',message([{text:'多字节 🧪'},attachment(large),attachment(small)])),
      '', '{broken', usage('gpt-4o'), usage('gpt-5')
    ].join('\r\n'))
    const second = write('second', [
      record('compacted',{replacement_history:[
        message([attachment(small)]),
        {type:'function_call_output',call_id:'c',output:[{text:'工具返回'},attachment(large)]}
      ]}),
      usage('gpt-4o'),
      record('response_item',message({type:'input_image',url:small}))
    ].join('\n'))
    const data = await analyze([first,second],'root')
    const [before, switched, compacted] = data.snapshots
    assert.equal(data.skipped,1)
    assert.equal(before.parts.image,170)
    assert.equal(switched.parts.image,140)
    assert.equal(explain(compacted,switched,2000).images,2)
    assert.equal(browse(compacted,switched).items.filter(x=>x.kind==='image' && x.added).length,0)
    assert.equal(JSON.stringify(data).includes('data:image'),false)
    assert.equal(JSON.stringify(browse(before)).includes(first),false)
    assert.deepEqual(await readPiece(before,1,0),{image:large})
    assert.deepEqual(await readPiece(switched,2,0),{image:small})
    assert.deepEqual(await readPiece(compacted,2,0),{image:large})
    assert.deepEqual(await readPiece(data.latest,3,0),{image:small})
    assert.throws(()=>readPiece(compacted,3,0),/不存在/)
  })
}

test('允许追加，原位置被替换或截断后拒绝展示其他图片', async t => {
  const write = fixture(t,false)
  const row = url => record('response_item',message([attachment(url)]))
  const file = write('rewrite',row(small))
  const {latest} = await analyze([file],'root')
  appendFileSync(file,'\n'+row(large))
  assert.deepEqual(await readPiece(latest,0,0),{image:small})
  writeFileSync(file,row(image(101,101)))
  await assert.rejects(readPiece(latest,0,0),/图片记录已变化/)
  writeFileSync(file,'')
  await assert.rejects(readPiece(latest,0,0),/图片记录已变化/)
})

test('增量扫描从字节边界开始，摘要包括所有新增换行，图片位置仍按整份日志计算', async t => {
  const write = fixture(t,false)
  const prefix = Buffer.from('旧记录🧪\r\n')
  const tail = Buffer.from('\n\r\n' + record('response_item',message([attachment(large)])) + '\r\n')
  const file = write('tail',Buffer.concat([prefix,tail]))
  const digest = createHash('sha256')
  const context = new Context()
  for await (const {line,source} of logRecords(file,undefined,{start:prefix.length,digest})) {
    assert.equal(source.start,prefix.length+3)
    assert.equal(source.end,prefix.length+tail.length-2)
    context.ingest(JSON.parse(line).payload,source)
  }
  assert.equal(digest.digest('hex'),createHash('sha256').update(tail).digest('hex'))
  assert.deepEqual(await readPiece(context.snapshot(),0,0),{image:large})
})

test('内存消息仍可直接预览，外部地址不读取也不作为图片返回', () => {
  const context = new Context()
  context.ingest(message([attachment(small),attachment('https://example.invalid/x.png')]))
  const snap = context.snapshot()
  assert.deepEqual(readPiece(snap,0,0),{image:small})
  assert.equal(readPiece(snap,1,0).image,undefined)
})

test('异常正文留在原位置，其他正文和媒体继续按日志解析', async t => {
  const write = fixture(t,false)
  const broken = {type:'input_text',text:{v:'example',toString:null}}
  const file = write('bad-content', [
    record('session_meta', {}),
    record('event_msg',{type:'task_started',turn_id:'a'}),
    record('response_item',message([{text:'正文 A'},broken,null,['异常数组'],{text:'正文 B'},attachment(small)])),
    usage('gpt-5'),
    record('response_item',{type:'function_call',call_id:'tool',name:'example'}),
    record('response_item',{type:'function_call_output',call_id:'tool',output:[
      '返回 A',{type:'text',text:broken.text},{type:'unrecognized',text:'不可作为正文'},'返回 B'
    ]}),
    record('response_item',{type:'message',role:'assistant',content:[null,{text:'回复 A'},{text:broken.text},{text:'回复 B'}]}),
    usage('gpt-5'),
    usage('gpt-5'),
    record('compacted',{replacement_history:{invalid:true},message:['异常摘要']}),
    usage('gpt-5')
  ].join('\n'))
  const {requests, snapshots} = await analyze([file],'root')
  const [first,,withTool,compacted] = snapshots
  assert.deepEqual(requests.map(r => r.input),[2000,2000,2000,2000])
  assert.deepEqual(first.pieces.slice(0,first.end).map(p=>p.text),['正文 A',undefined,undefined,undefined,'正文 B',undefined])
  assert.deepEqual(first.pieces.slice(1,4).map(p=>p.n),[0,0,0])
  assert.deepEqual(browse(first).items.slice(1,4).map(p=>p.label),[
    '用户输入 · 无法解析（input_text）','用户输入 · 无法解析（空值）','用户输入 · 无法解析（数组）'
  ])
  assert.match(readPiece(first,1,0).text,/无法解析/)
  assert.deepEqual(await readPiece(first,5,0),{image:small})
  assert.equal(first.media,1)
  const tool = withTool.pieces.slice(0,withTool.end).filter(p=>p.callId==='tool' && p.kind!=='calls')
  assert.deepEqual(tool.map(p=>p.text),['返回 A',undefined,undefined,'返回 B'])
  assert.deepEqual(tool.slice(1,3).map(p=>p.n),[0,0])
  assert.equal(requests[1].reply,'回复 A 回复 B')
  assert.equal(compacted.end,2)
  assert.equal(requests[3].raw,0)
})
