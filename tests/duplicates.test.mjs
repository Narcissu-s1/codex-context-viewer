import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { duplicateStats } from '../plugins/context-lens/duplicates.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'context-duplicates-'))
  t.after(() => rmSync(dir, {recursive:true, force:true}))
  const threads = new Map()
  function add(id, rows, compressed = false) {
    const file = join(dir, id + (compressed ? '.jsonl.zst' : '.jsonl'))
    const body = rows.map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n') + '\n'
    writeFileSync(file, compressed ? zstdCompressSync(Buffer.from(body)) : body)
    threads.set(id, {id,files:[file]})
    return file
  }
  return { add, threads, run:() => duplicateStats(threads, [...threads.values()]) }
}

const meta = count => ({type:'session_meta', payload:{subagent_history_start_ordinal:count}})
const message = (id, text, role = 'user') => ({
  type:'response_item', payload:{id,type:'message',role,content:[{text}]}
})
const compact = (...rows) => ({type:'compacted',payload:{replacement_history:rows.map(r=>r.payload)}})

test('三节点共享块只计两份，区分继承和独立重复，不把重复 ID 算作新输入', async t => {
  const {add,run} = fixture(t)
  const first = message('m1','hello')
  const second = message('m2','hello')
  const tool = {type:'response_item',payload:{type:'function_call_output',call_id:'c',output:'world'}}
  add('main',[meta(0),first,first,second,tool,tool,compact(first,second,tool)])
  add('child',[meta(1),first,message('x','world','assistant')],true)
  add('sibling',[meta(0),message('s','hello'),tool])
  const result = await run()
  assert.deepEqual(result,{
    inherited:1, repeated:1, cross:3, partial:false,
    pairs:[
      {a:'main',b:'sibling',tokens:2,blocks:2,inherited:0},
      {a:'main',b:'child',tokens:1,blocks:1,inherited:1},
      {a:'child',b:'sibling',tokens:1,blocks:1,inherited:1}
    ]
  })
  assert.doesNotMatch(JSON.stringify(result), /hello|world/)
})

test('子线程仅保留继承前最后一次压缩的内容，后续真实输入可重现', async t => {
  const {add,run} = fixture(t)
  const removed = message('u','hello')
  const retained = message('v','world')
  add('a',[meta(0),removed,retained])
  add('b',[meta(3),removed,retained,compact(retained),compact(retained),message('w','world')])
  assert.deepEqual(await run(), {
    cross:1, inherited:1, repeated:1, partial:false,
    pairs:[{a:'a',b:'b',tokens:1,blocks:1,inherited:1}]
  })
})

test('重复文件和节点不会重复统计，追加数据使缓存失效', async t => {
  const {add,threads,run} = fixture(t)
  const row = {...message(null,'hello'),timestamp:'2026-01-01T00:00:00Z'}
  const file = add('a',[meta(0),row])
  const a = threads.get('a')
  a.files.push(file)
  assert.equal((await duplicateStats(threads,[a,a])).repeated,0)
  appendFileSync(file, JSON.stringify({...row,timestamp:'2026-01-01T00:00:01Z'})+'\n')
  assert.equal((await run()).repeated,1)
})

test('缺失文件、异常记录和超长块标注不完整，保留其他线程结果', async t => {
  const {add,threads,run} = fixture(t)
  add('a',[meta(0),message('a','hello'),'{"type":"response_item",'])
  add('b',[meta(0),message('b','hello'),message('c','a'.repeat(131073))])
  threads.set('c',{id:'c',files:['missing-thread.jsonl']})
  const result = await run()
  assert.equal(result.partial,true)
  assert.equal(result.cross,1)
  assert.equal(result.pairs.length,1)
})
