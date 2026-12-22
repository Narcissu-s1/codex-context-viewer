import { get } from 'node:https'
import { getCACertificates } from 'node:tls'
import { mkdir, readFile, rename, stat, rmdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import manifest from './plugin.json' with { type:'json' }

const url = 'https://raw.githubusercontent.com/Narcissu-s1/codex-context-viewer/main/plugins/context-lens/.codex-plugin/plugin.json'
const day = 24 * 60 * 60 * 1000
const valid = value => typeof value === 'string' && /^(?:0|[1-9]\d{0,6})(?:\.(?:0|[1-9]\d{0,6})){2}$/.test(value)

export function versionState(current, latest) {
  if (!valid(latest) || !valid(current)) return 'unknown'
  const local = current.split('.').map(Number)
  for (const [i, part] of latest.split('.').map(Number).entries()) {
    if (part !== local[i]) return part > local[i] ? 'available' : 'ahead'
  }
  return 'current'
}

// 只允许读取固定仓库的公开清单。保留证书校验，不跟随重定向，不传递本地参数。
export function fetchManifest() {
  return new Promise((resolve, reject) => {
    const ca = [...getCACertificates('default'), ...getCACertificates('system')]
    get(url, { ca, signal:AbortSignal.timeout(5000) }, response => {
      response.on('error', reject)
      if (response.statusCode !== 200) {
        response.destroy()
        return reject(new Error('清单不可用'))
      }
      let body = ''
      response.setEncoding('utf8')
      response.on('data', chunk => {
        body += chunk
        if (body.length > 32768) response.destroy(new Error('清单过大'))
      })
      response.on('end', () => {
        try { resolve(JSON.parse(body)) } catch (error) { reject(error) }
      })
    }).on('error', reject)
  })
}

export function createVersionChecker(dir, load = fetchManifest) {
  const file = join(dir, 'version.json')
  const lock = file + '.lock'
  const current = manifest.version
  let pending

  async function cached() {
    try {
      const entry = JSON.parse(await readFile(file,'utf8'))
      const age = Date.now() - entry.checkedAt
      if (Number.isSafeInteger(entry.checkedAt) && age >= 0 && age < day) {
        return { checkedAt:entry.checkedAt, latest:valid(entry.latest) ? entry.latest : null }
      }
    } catch { /* 首次运行或缓存损坏 */ }
  }

  async function save(entry) {
    const temp = file + '.' + process.pid
    await writeFile(temp, JSON.stringify(entry))
    await rename(temp,file)
  }

  async function check() {
    const previous = await cached()
    if (previous?.latest) return previous
    await mkdir(dir,{recursive:true})
    // 网页和多个 MCP 进程可能同时打开。只有拿到锁的进程可以发起检查。
    for (let i = 0; i < 65; i++) {
      try {
        await mkdir(lock)
      } catch (error) {
        if (error.code !== 'EEXIST') throw error
        const info = await stat(lock).catch(() => null)
        if (info && Date.now() - info.mtimeMs > 60000) await rmdir(lock).catch(() => {})
        else await delay(100)
        continue
      }
      try {
        const shared = await cached()
        if (shared) return shared
        // 发请求前记下尝试时间。断网、限流或进程被关闭也不会反复请求。
        const entry = { checkedAt:Date.now(), latest:null }
        await save(entry)
        let remote
        try { remote = await load() } catch { return entry }
        if (remote?.name === manifest.name && valid(remote.version)) {
          entry.latest = remote.version
          await save(entry)
        }
        return entry
      } finally { await rmdir(lock).catch(() => {}) }
    }
    throw new Error('检查超时')
  }

  return function checkVersion() {
    pending ??= check()
      .catch(() => ({checkedAt:null,latest:null}))
      .then(entry => ({...entry,current,state:versionState(current,entry.latest)}))
      .finally(() => { pending = null })
    return pending
  }
}
