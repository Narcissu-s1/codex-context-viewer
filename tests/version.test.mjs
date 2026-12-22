import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createVersionChecker, versionState } from '../plugins/context-lens/version.mjs'
import manifest from '../plugins/context-lens/plugin.json' with { type:'json' }

async function cache(t) {
  const dir = await mkdtemp(join(tmpdir(), 'context-viewer-version-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  return dir
}

test('按主次补丁版本逐段比较，拒绝非正式版本或异常字符串', () => {
  assert.equal(versionState('1.9.0','1.10.0'), 'available')
  assert.equal(versionState('1.10.0','1.10.1'), 'available')
  assert.equal(versionState('2.0.0','1.10.1'), 'ahead')
  assert.equal(versionState('1.10.1','1.10.1'), 'current')
  for (const input of [null, {}, '1.0', '1.0.0-beta', '1.0.0<script>']) {
    assert.equal(versionState('1.0.0',input), 'unknown')
  }
})

test('并发页签和独立服务共享一次检查，跨进程读取时等待首个请求完成', async t => {
  const dir = await cache(t)
  let calls = 0
  const started = Promise.withResolvers()
  const response = Promise.withResolvers()
  const load = () => {
    calls++
    started.resolve()
    return response.promise
  }
  const check = createVersionChecker(dir,load)
  const first = check()
  assert.equal(first,check())
  await started.promise
  const second = createVersionChecker(dir,load)()
  await new Promise(resolve => setTimeout(resolve,30))
  response.resolve({name:manifest.name,version:'2.10.3',unused:'discard'})
  const results = await Promise.all([first,second,check()])
  assert.deepEqual(results[0],results[1])
  assert.deepEqual(results[0],results[2])
  assert.equal(results[0].current,manifest.version)
  assert.equal(results[0].latest,'2.10.3')
  const saved = JSON.parse(await readFile(join(dir,'version.json'),'utf8'))
  assert.deepEqual(saved,{checkedAt:results[0].checkedAt,latest:'2.10.3'})
  assert.equal(calls,1)
})

test('离线时缓存失败记录，满 24 小时后可重新检查', async t => {
  const dir = await cache(t)
  let calls = 0
  const fail = createVersionChecker(dir,async () => { calls++; throw new Error('offline') })
  assert.equal((await fail()).state,'unknown')
  const retry = createVersionChecker(dir,async () => { calls++; return manifest })
  assert.equal((await retry()).state,'unknown')
  assert.equal(calls,1)
  await writeFile(join(dir,'version.json'),JSON.stringify({checkedAt:Date.now()-86400001,latest:null}))
  assert.equal((await retry()).state,'current')
  assert.equal(calls,2)
})

test('损坏的缓存会重建，其他插件的版本不能触发更新', async t => {
  const dir = await cache(t)
  await writeFile(join(dir,'version.json'),'{')
  const result = await createVersionChecker(dir,async () => ({name:'other',version:'9.0.0'}))()
  assert.equal(result.state,'unknown')
  assert.equal(result.latest,null)
  assert.ok(result.checkedAt > 0)
})
