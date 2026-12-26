import * as THREE from 'three'
import { makeRng, type Rng } from '../core/rng'
import { paint } from './kit'
import type { Theme } from './theme'

const W = 2048
const H = 1024
const HORIZON = H / 2

/** วาดซ้ำที่ขอบซ้ายขวา ภาพจะได้ต่อกันสนิทตอนครอบเป็นทรงกลม */
const around = (x: number, draw: (x: number) => void): void => {
  for (const wrap of [-W, 0, W]) draw(x + wrap)
}
/** เกาะหินปูนโผล่พ้นเส้นขอบฟ้า ชั้นใกล้เกาะใหญ่และน้อยลง */
function isles(g: CanvasRenderingContext2D, color: string, layer: number, rng: Rng): void {
  const count = [13, 9, 6][layer]
  for (let i = 0; i < count; i++) {
    const at = ((i + rng() * 0.75) / count) * W
    const humps = Array.from({ length: 2 + Math.floor(rng() * 3) }, () => [(rng() - 0.5) * (70 + layer * 40), 13 + rng() * (15 + layer * 8), (34 + rng() * 42) * (0.75 + layer * 0.3)] as const)
    around(at, (x) => {
      g.fillStyle = color
      for (const [dx, wide, tall] of humps) {
        g.beginPath()
        g.ellipse(x + dx, HORIZON, wide, tall, 0, Math.PI, 0)
        g.fill()
      }
    })
  }
}
/** แนวตึกมีไฟหน้าต่าง แทรกยอดปรางค์และตึกยอดแหลม */
function towers(g: CanvasRenderingContext2D, color: string, layer: number, rng: Rng): void {
  const base = [46, 32, 18][layer]
  for (let at = 0, i = 0; at < W; i++) {
    const wide = 18 + rng() * 28
    const tall = base + rng() * [74, 46, 28][layer]
    const kind = rng()
    const lights = Array.from({ length: 16 }, () => [rng(), rng(), rng()] as const)
    around(at, (x) => {
      g.fillStyle = color
      if (kind < 0.07 && layer) {
        // ยอดปรางค์
        g.beginPath()
        g.moveTo(x - 6, HORIZON)
        g.quadraticCurveTo(x + wide * 0.3, HORIZON - tall * 0.55, x + wide * 0.5, HORIZON - tall * 1.25)
        g.quadraticCurveTo(x + wide * 0.7, HORIZON - tall * 0.55, x + wide + 6, HORIZON)
        g.fill()
        return
      }
      g.fillRect(x, HORIZON - tall, wide, tall)
      if (kind > 0.8) g.fillRect(x + wide * 0.25, HORIZON - tall - 8, wide * 0.5, 9)
      if (kind > 0.62) g.fillRect(x + wide / 2 - 1, HORIZON - tall - 20, 2, 21)
      g.fillStyle = '#ffe3a0'
      for (const [a, b, c] of lights) {
        g.globalAlpha = 0.25 + c * 0.55
        g.fillRect(x + 4 + Math.floor(a * ((wide - 8) / 6)) * 6, HORIZON - tall + 6 + Math.floor(b * ((tall - 12) / 8)) * 8, 3, 4)
      }
      g.globalAlpha = 1
    })
    at += wide + (i % 5 ? 1 : 6)
  }
}

/** ฉากหลังวาดลง canvas แผ่นเดียวแล้วครอบไว้รอบกล้อง: ท้องฟ้า ดวงอาทิตย์หรือจันทร์ เมฆ และแนวเขา */
export function makeSky(theme: Theme, seed: number): THREE.Mesh {
  const rng = makeRng(seed)
  const texture = paint(W, H, (g) => {
    const [top, mid, low] = theme.sky
    const air = g.createLinearGradient(0, 0, 0, HORIZON)
    air.addColorStop(0.25, top)
    air.addColorStop(0.72, mid)
    air.addColorStop(1, low)
    g.fillStyle = air
    g.fillRect(0, 0, W, HORIZON)
    g.fillStyle = low
    g.fillRect(0, HORIZON - 1, W, H)

    // ข้างหน้าของสนามอยู่ที่ u = 0.75 ของภาพ
    const { color, halo: shine, size: round, up } = theme.disc
    const sunX = W * 0.8
    const sunY = HORIZON - up
    if (theme.night) {
      for (let i = 0; i < 420; i++) {
        g.globalAlpha = 0.35 + rng() * 0.65
        g.fillStyle = rng() < 0.2 ? '#ffe9a8' : '#ffffff'
        g.beginPath()
        g.arc(rng() * W, 120 + rng() * (HORIZON - 230), 0.7 + rng() * 1.3, 0, 7)
        g.fill()
      }
    }
    g.globalAlpha = 1
    const halo = g.createRadialGradient(sunX, sunY, 20, sunX, sunY, 210)
    halo.addColorStop(0, shine)
    halo.addColorStop(1, 'rgba(255,240,210,0)')
    g.fillStyle = halo
    g.fillRect(sunX - 210, sunY - 210, 420, 420)
    g.fillStyle = color
    g.beginPath()
    g.arc(sunX, sunY, round, 0, 7)
    g.fill()
    if (theme.night) {
      g.fillStyle = 'rgba(226,196,150,.5)'
      for (const [x, y, r] of [[-18, -12, 13], [16, 10, 17], [-8, 24, 8], [22, -22, 7]] as const) {
        g.beginPath()
        g.arc(sunX + x, sunY + y, r, 0, 7)
        g.fill()
      }
    }

    // เมฆก้อนกลมก้นเรียบ ด้านล่างเงาอ่อน
    const cloud = (x: number, y: number, size: number): void => {
      const puffs = Array.from({ length: 7 }, (_, i) => [(i - 3) * size * 0.42, -Math.sin(((i + 0.5) / 7) * Math.PI) * size * (0.35 + rng() * 0.25), size * (0.3 + rng() * 0.2)] as const)
      for (const [shade, drop] of [[theme.clouds[0], 0.1], [theme.clouds[1], 0]] as const) {
        g.save()
        g.beginPath()
        g.rect(x - size * 3, y - size * 3, size * 6, size * 3 + drop * size)
        g.clip()
        g.fillStyle = shade
        for (const [dx, dy, r] of puffs) {
          g.beginPath()
          g.arc(x + dx, y + dy + drop * size, r, 0, 7)
          g.fill()
        }
        g.restore()
      }
    }
    for (let i = 0; i < 15; i++) {
      const size = 26 + rng() * 46
      const x = ((i + rng() * 0.7) / 15) * W
      const y = HORIZON - 95 - rng() * 190
      for (const wrap of [-W, 0, W]) cloud(x + wrap, y, size)
    }

    theme.ridges.forEach((color, layer) => {
      if (theme.skyline === 'isles') return isles(g, color, layer, rng)
      if (theme.skyline === 'towers') return towers(g, color, layer, rng)
      // แนวเขาซ้อนกัน ใช้ sine ที่ครบรอบพอดี ขอบภาพจึงต่อกันสนิท
      const a = rng() * 7
      const b = rng() * 7
      const tall = 74 - layer * 20
      g.fillStyle = color
      g.beginPath()
      g.moveTo(0, HORIZON)
      for (let x = 0; x <= W; x += 6) {
        const t = (x / W) * Math.PI * 2
        const y = Math.sin(t * (5 + layer * 2) + a) * 0.42 + Math.sin(t * (11 + layer * 3) + b) * 0.25 + Math.sin(t * 23 + a) * 0.09
        g.lineTo(x, HORIZON - tall * (0.62 + y * 0.6))
      }
      g.lineTo(W, HORIZON)
      g.fill()
    })
    // หมอกบาง ๆ ที่เชิงเขา ให้กลืนกับพื้นที่ถูกหมอกบัง
    const haze = g.createLinearGradient(0, HORIZON - 60, 0, HORIZON)
    haze.addColorStop(0, `${low}00`)
    haze.addColorStop(1, low)
    g.fillStyle = haze
    g.fillRect(0, HORIZON - 60, W, 62)
  })
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(250, 40, 24),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  )
  sky.renderOrder = -10
  sky.frustumCulled = false
  return sky
}
