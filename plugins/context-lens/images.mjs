import { imageUrl } from './media.mjs'

// 只读内嵌图片头，不请求外部 URL，也不解码像素。超长 JPEG 元数据可能遮住尺寸字段。
function dimensions(url) {
  const prefix = /^data:image\/(?:png|jpeg|gif|webp);base64,/i.exec(url)
  if (!prefix) return
  const data = Buffer.from(url.slice(prefix[0].length, prefix[0].length + 131072), 'base64')
  const header = data.toString('latin1', 0, 16)
  if (data.length >= 24 && header.startsWith('\x89PNG\r\n\x1a\n') && header.endsWith('IHDR')) {
    return [data.readUInt32BE(16), data.readUInt32BE(20)]
  }
  if (data.length >= 10 && /^GIF8[79]a/.test(header)) return [data.readUInt16LE(6), data.readUInt16LE(8)]
  if (data.length >= 30 && header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') {
    switch (header.slice(12)) {
      case 'VP8X': return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1]
      case 'VP8L': return [(data.readUInt32LE(21) & 16383) + 1, ((data.readUInt32LE(21) >>> 14) & 16383) + 1]
      case 'VP8 ': return [data.readUInt16LE(26) & 16383, data.readUInt16LE(28) & 16383]
    }
  }
  if (data[0] !== 255 || data[1] !== 216) return
  let pos = 2
  while (pos + 9 <= data.length && data[pos] === 255) {
    const marker = data[pos + 1]
    if (marker === 0xda || marker === 0xd9) break
    const size = data.readUInt16BE(pos + 2)
    if (size < 2) break
    if (size >= 7 && marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return [data.readUInt16BE(pos + 7), data.readUInt16BE(pos + 5)]
    }
    pos += size + 2
  }
}

// https://developers.openai.com/api/docs/guides/images-vision/#calculating-costs
function patches(width, height, limit, budget, multiplier = 1.2) {
  const scale = Math.min(1, limit / Math.max(width, height))
  let w = Math.max(1, Math.round(width * scale))
  let h = Math.max(1, Math.round(height * scale))
  if (Math.ceil(w / 32) * Math.ceil(h / 32) > budget) {
    const ratio = Math.sqrt(budget / (w * h))
    const shrink = 32 * Math.min(Math.floor(w * ratio) / w, Math.floor(h * ratio) / h)
    w = Math.floor(w * shrink)
    h = Math.floor(h * shrink)
  }
  const count = Math.ceil(w / 32) * Math.ceil(h / 32)
  return count <= Math.min(30000, budget) ? Math.ceil(count * multiplier) : 0
}

const tileRates = new Map([
  ['gpt-5.1', [70, 140]], ['gpt-5', [70, 140]], ['gpt-4o', [85, 170]],
  ['gpt-4.1', [85, 170]], ['gpt-4o-mini', [2833, 5667]]
])

function imageTokens(model, detail, width, height) {
  if (!['auto', 'low', 'high', 'original'].includes(detail)) return 0
  const astra = model === 'gpt-6-astra'
  const v56 = /^gpt-5\.6-(sol|terra|luna)$/.test(model)
  const v54 = /^gpt-5\.4(-mini|-nano)?$/.test(model)
  if (astra || v56 || v54 || model === 'gpt-5.5') {
    if (detail === 'low') return v54 ? patches(width, height, 2048, 6144) : patches(width, height, 512, Infinity)
    if (detail === 'high' || (detail === 'auto' && v54)) return patches(width, height, astra ? 65535 : 2048, 2500)
    return astra || v56 ? patches(width, height, 65535, Infinity) : patches(width, height, 6000, 10000)
  }
  if (detail === 'original') return 0
  if (model === 'gpt-5.2' || model === 'gpt-4.1-mini') {
    return patches(width, height, 2048, 6144, model === 'gpt-5.2' ? 1.2 : 1.62)
  }
  if (!tileRates.has(model)) return 0
  const [base, tile] = tileRates.get(model)
  if (detail === 'low') return base
  const scale = Math.min(1, 2048 / Math.max(width, height), 768 / Math.min(width, height))
  const tiles = pixels => Math.ceil(Math.max(1, Math.floor(pixels * scale)) / 512)
  return base + tile * tiles(width) * tiles(height)
}

export function imageMetadata(block) {
  const url = imageUrl(block)
  const [width, height] = dimensions(typeof url === 'string' ? url : '') || []
  const detail = block.detail ?? block.image_url?.detail ?? 'auto'
  return { width, height, detail }
}

export function estimateImage(block, model) {
  return estimateFromMetadata(imageMetadata(block), model)
}

export function estimateFromMetadata({ width, height, detail }, model) {
  if (!width || !height) return { tokens: 0, label: '图片附件 · 尺寸未知' }
  const name = String(model).replace(/-\d{4}-\d{2}-\d{2}$/, '')
  // 6.3 暂无单独的公开表。采用同系列规则，并在明细保留估算来源。
  const proxy = name === 'gpt-6.3-astra'
  const tokens = imageTokens(proxy ? 'gpt-6-astra' : name, detail, width, height)
  const label = `图片 ${width}×${height} · ${tokens ? detail + (proxy ? ' · 参照 gpt-6-astra' : ' 估算') : '无适用估算'}`
  return { tokens, label }
}
