import { makeRng } from '../core/rng'

const W = 1400
const H = 330
const TEXT = 'Furr Runner'
/** ช่องไฟกว้างกว่าปกติ เผื่อที่ให้ขนฟูโดยรูในตัวอักษรไม่ตัน */
const GAP = 13

/** ชื่อเกมเป็นตัวหนังสือขนฟู: ปักขนทีละเส้นลงบนรูปตัวอักษร ลายส้มสลับเข้มเหมือนแมวส้ม */
export function drawLogo(canvas: HTMLCanvasElement): void {
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) return
  const font = (size: number): string => `600 ${size}px Mitr, sans-serif`
  const width = (): number => [...TEXT].reduce((sum, c) => sum + g.measureText(c).width + GAP, -GAP)
  g.font = font(200)
  const size = (200 * (W - 70 - GAP * TEXT.length)) / (width() - GAP * TEXT.length)
  g.font = font(size)
  const base = H * 0.5 + size * 0.36
  let x = (W - width()) / 2
  for (const c of TEXT) {
    g.fillText(c, x, base)
    x += g.measureText(c).width + GAP
  }
  const mask = g.getImageData(0, 0, W, H).data
  const inside = (px: number, py: number): boolean => px >= 0 && py >= 0 && px < W && py < H && mask[(Math.floor(py) * W + Math.floor(px)) * 4 + 3] > 128
  g.clearRect(0, 0, W, H)

  const rng = makeRng(9)
  const roots: { x: number; y: number; a: number; edge: boolean }[] = []
  for (let i = 0; i < 90000; i++) {
    const px = rng() * W
    const py = rng() * H
    if (!inside(px, py)) continue
    // ริมตัวอักษรขนชี้ออกนอก ด้านในลู่ไปทางเดียวกันเป็นคลื่น
    let ox = 0
    let oy = 0
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      if (!inside(px + Math.cos(a) * 9, py + Math.sin(a) * 9)) {
        ox += Math.cos(a)
        oy += Math.sin(a)
      }
    }
    const edge = Math.hypot(ox, oy) > 0.5
    const flow = 0.9 + Math.sin(px * 0.012) * 0.3 + Math.cos(py * 0.03) * 0.25
    roots.push({ x: px, y: py, edge, a: (edge ? Math.atan2(oy + 0.2, ox + 0.15) : flow) + (rng() - 0.5) * 0.8 })
  }
  roots.sort((a, b) => a.y - b.y)
  g.lineCap = 'round'
  const hair = (r: (typeof roots)[number], length: number, thick: number, color: string): void => {
    g.strokeStyle = color
    g.lineWidth = thick
    g.beginPath()
    g.moveTo(r.x, r.y)
    g.quadraticCurveTo(r.x + Math.cos(r.a) * length * 0.6, r.y + Math.sin(r.a) * length * 0.6, r.x + Math.cos(r.a + 0.25) * length, r.y + Math.sin(r.a + 0.25) * length)
    g.stroke()
  }
  const top = base - size * 0.72
  // ขอบขาวรอบนอก แล้วขอบเข้ม แล้วขนสี ให้อ่านออกบนฉากทุกสี
  for (const r of roots) if (r.edge) hair(r, 13, 21, '#fffdf7')
  for (const r of roots) if (r.edge) hair(r, 11, 8, '#3a1a14')
  for (const r of roots) {
    const stripe = Math.sin(r.x * 0.047 + Math.sin(r.y * 0.04) * 1.2)
    const low = (r.y - top) / (size * 0.72)
    const light = rng()
    const color = stripe > 0.72 && low < 0.75 ? (light > 0.5 ? '#e06f1c' : '#cf5c12') : low > 0.86 ? (light > 0.4 ? '#ffd79a' : '#ffc672') : light > 0.7 ? '#ffc067' : light > 0.3 ? '#ff9f33' : '#f8901f'
    hair(r, r.edge ? 8 : 11, 2.8, color)
  }
}
