// 仅在升级分词器时运行。复制两种编码 用到的模块和原许可证，供离线安装。
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, relative, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('./node_modules/gpt-tokenizer/', import.meta.url))
const target = fileURLToPath(new URL('./vendor/gpt-tokenizer/', import.meta.url))
const files = new Set(['LICENSE'])
const hooks = registerHooks({
  load(url, context, next) {
    if (url.startsWith('file:')) {
      const path = relative(source, fileURLToPath(url))
      if (isAbsolute(path) || path.startsWith('..')) throw new Error('分词器存在外部依赖 ' + path)
      files.add(path)
    }
    return next(url, context)
  }
})
await import('gpt-tokenizer/encoding/o200k_base')
await import('gpt-tokenizer/encoding/cl100k_base')
hooks.deregister()
for (const path of files) {
  const output = join(target, path)
  mkdirSync(dirname(output), { recursive: true })
  copyFileSync(join(source, path), output)
}
writeFileSync(join(target, 'package.json'), '{"type":"module","private":true}\n')
