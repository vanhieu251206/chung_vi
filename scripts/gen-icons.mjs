// Tạo icon PNG cho PWA (không cần thư viện): nền xanh gradient + ví trắng
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

// Hình trong toạ độ chuẩn hoá [0,1]
const inRoundRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false
  const cx = Math.min(Math.max(x, x0 + r), x1 - r)
  const cy = Math.min(Math.max(y, y0 + r), y1 - r)
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
}
function shade(x, y) {
  // nền gradient chéo
  const t = (x + y) / 2
  let col = [18 + (11 - 18) * t, 179 + (125 - 179) * t, 134 + (94 - 134) * t]
  // thân ví
  if (inRoundRect(x, y, 0.22, 0.32, 0.78, 0.72, 0.07)) col = [255, 255, 255]
  // nắp ví (dải trên, nhạt hơn)
  if (inRoundRect(x, y, 0.26, 0.26, 0.70, 0.38, 0.05) && !inRoundRect(x, y, 0.22, 0.32, 0.78, 0.72, 0.07)) col = [214, 245, 233]
  // ngăn khoá
  if (inRoundRect(x, y, 0.56, 0.45, 0.80, 0.59, 0.05)) col = [214, 245, 233]
  // nút khoá
  if ((x - 0.64) ** 2 + (y - 0.52) ** 2 <= 0.028 ** 2) col = [15, 157, 118]
  return col
}
function render(size) {
  const ss = 4
  const buf = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = shade((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size)
        r += c[0]; g += c[1]; b += c[2]
      }
      const i = (py * size + px) * 4, n = ss * ss
      buf[i] = r / n; buf[i + 1] = g / n; buf[i + 2] = b / n; buf[i + 3] = 255
    }
  }
  return png(size, buf)
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180], ['favicon.png', 64]]) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), render(size))
  console.log('✓', name)
}
