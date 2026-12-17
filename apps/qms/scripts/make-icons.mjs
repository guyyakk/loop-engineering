// สร้างไอคอน PNG ของ PWA จากรูปทรงเดียวกับ public/icon.svg โดยไม่ต้องพึ่ง library ภาพ
// รัน: npm run icons (ดัดแปลงจาก apps/openloops/scripts/make-icons.mjs)
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const BG = [0x0f, 0x76, 0x6e]
const FG = [0xff, 0xff, 0xff]
const STROKE = 3
// เครื่องหมายถูก ในหน่วย viewBox 32 (ตรงกับ path ใน icon.svg)
const CHECK = [
  [9.5, 16.5],
  [14, 21],
  [22.5, 11.5],
]

function inRoundRect(x, y, radius) {
  const cx = Math.min(Math.max(x, radius), 32 - radius)
  const cy = Math.min(Math.max(y, radius), 32 - radius)
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2
}

function distanceToSegment(x, y, [ax, ay], [bx, by]) {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)))
}

function inGlyph(x, y) {
  return distanceToSegment(x, y, CHECK[0], CHECK[1]) <= STROKE / 2 || distanceToSegment(x, y, CHECK[1], CHECK[2]) <= STROKE / 2
}

/** fullBleed = เต็มกรอบไม่มีมุมใส (maskable ของ Android และไอคอนหน้าจอโฮมของ iOS ที่ตัดมุมเอง) */
function render(size, { fullBleed, glyphScale }) {
  const ss = 4
  const px = Buffer.alloc(size * size * 4)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let bg = 0
      let fg = 0
      for (let sj = 0; sj < ss; sj++) {
        for (let si = 0; si < ss; si++) {
          const x = ((i + (si + 0.5) / ss) / size) * 32
          const y = ((j + (sj + 0.5) / ss) / size) * 32
          if (!(fullBleed || inRoundRect(x, y, 8))) continue
          bg++
          if (inGlyph(16 + (x - 16) / glyphScale, 16 + (y - 16) / glyphScale)) fg++
        }
      }
      const o = (j * size + i) * 4
      const f = bg ? fg / bg : 0
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(BG[c] * (1 - f) + FG[c] * f)
      px[o + 3] = Math.round((bg / (ss * ss)) * 255)
    }
  }
  return encodePng(size, size, px)
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h)
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = new URL('../public/', import.meta.url)
writeFileSync(new URL('pwa-192.png', out), render(192, { fullBleed: false, glyphScale: 1 }))
writeFileSync(new URL('pwa-512.png', out), render(512, { fullBleed: false, glyphScale: 1 }))
// maskable ต้องเต็มกรอบ และย่อรูปให้อยู่ใน safe zone 80%
writeFileSync(new URL('pwa-maskable-512.png', out), render(512, { fullBleed: true, glyphScale: 0.72 }))
writeFileSync(new URL('apple-touch-icon.png', out), render(180, { fullBleed: true, glyphScale: 0.85 }))
console.log('icons written to public/')
