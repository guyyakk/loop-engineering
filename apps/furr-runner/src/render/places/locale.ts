import type * as THREE from 'three'
import type { Course, Obstacle } from '../../core/course'
import type { Rng } from '../../core/rng'
import type { Kit } from '../kit'
import type { Path } from '../path'
import type { Theme } from '../theme'

/** ของตกแต่งหนึ่งชิ้น: ระยะตามถนน, ซ้ายขวา, ยกสูง, ขนาด, หมุน, สี */
export interface Item { s: number; x: number; lift?: number; size?: number; turn?: number; tint?: string }
export interface Scatter { glow?: boolean; shadow?: boolean; into?: THREE.Object3D; material?: THREE.Material }

/** สิ่งที่ฉากข้างทางใช้จากสนาม */
export interface Yard {
  readonly course: Course
  readonly path: Path
  readonly rng: Rng
  readonly group: THREE.Group
  readonly lit: THREE.Material
  readonly glow: THREE.Material
  /** ตำแหน่งกล้องของภาพล่าสุด */
  readonly eye: THREE.Vector3
  /** ของที่ขยับเองตามเวลา */
  readonly moves: ((clock: number) => void)[]
  lift: (s: number, x: number) => number
  /** วางรูปทรงเดียวกันหลายที่ */
  scatter: (geo: THREE.BufferGeometry, items: readonly Item[], options?: Scatter) => void
  /** สุ่มตำแหน่งข้างทางทุก ๆ step เมตร ห่างกลางถนน near ถึง far เว้นหลุมไว้ */
  spots: (step: number, near: number, far: number, make?: (side: number) => Partial<Item>) => Item[]
  /** จุดเรียงสองข้างทางเท่า ๆ กัน เว้นหลุมไว้ */
  rows: (step: number, x: number) => Item[]
  /** ไม่ได้อยู่บนหรือชิดหลุม */
  clear: (s: number, margin: number) => boolean
}

/** สถานที่หนึ่งแห่ง: หน้าตาของพื้น ถนน สิ่งกีดขวาง กองเชียร์ และฉากข้างทาง */
export interface Locale {
  /** ความสูงของพื้นข้างทางเทียบกับถนน */
  lift: (s: number, x: number) => number
  /** พื้นลึกสุดเทียบกับถนน ใช้เมื่อข้างทางต่ำอยู่แล้ว หลุมจะได้ไม่ลึกลงไปอีก */
  floor?: number
  /** หลุมมีขอบน้ำตั้งแต่ x เท่านี้ไปทางขวา ใช้เมื่อฝั่งซ้ายเป็นทะเลอยู่แล้ว */
  shore?: number
  /** แนวแบ่งพื้นตามขวาง ใช้เมื่อต้องมีขอบคม */
  columns?: readonly number[]
  /** ขนาดแปลงสีของพื้น และเป็นแปลงนามีคันนาไหม */
  plot: number
  paddy?: boolean
  /** สีเฉพาะของพื้นช่วง x นี้ แทนสีสุ่ม */
  shade?: (x0: number, x1: number) => string | null
  /** ลายถนนลง canvas 512×512 (ยาว 10 เมตร) */
  pave: (g: CanvasRenderingContext2D, road: Theme['road'], rng: Rng) => void
  /** สิ่งกีดขวางแบบของที่นี่ (รั้วเตี้ยใช้แบบเดียวกันทุกที่) */
  obstacle: (k: Kit, o: Obstacle) => void
  crowd: () => THREE.BufferGeometry
  dress: (yard: Yard) => void
}

/** พื้นข้างทางเป็นลอน ๆ ยิ่งไกลถนนยิ่งสูงต่ำ */
export const ease = (x: number): number => {
  const t = Math.max(0, Math.min(1, (Math.abs(x) - 6) / 40))
  return t * t * (3 - 2 * t)
}
export const ripple = (s: number, x: number): number => Math.sin(s * 0.043 + x * 0.06) + Math.sin(s * 0.019 - x * 0.041)

export function jagged(g: CanvasRenderingContext2D, color: string): void {
  g.fillStyle = color
  for (const side of [0, 1]) {
    g.beginPath()
    g.moveTo(side * 512, 0)
    for (let y = 0; y <= 512; y += 32) g.lineTo(side ? 512 - (y % 64 ? 24 : 13) : y % 64 ? 24 : 13, y)
    g.lineTo(side * 512, 512)
    g.fill()
  }
}
/** ทางดินมีรอยล้อสามเลน */
export function dirt(g: CanvasRenderingContext2D, road: Theme['road'], rng: Rng): void {
  g.fillStyle = road.base
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = road.light
  g.globalAlpha = 0.6
  for (const x of [128, 256, 384]) g.fillRect(x - 38, 0, 76, 512)
  g.globalAlpha = 1
  for (let i = 0; i < 260; i++) {
    g.fillStyle = rng() < 0.5 ? road.dark : road.light
    g.beginPath()
    g.ellipse(rng() * 512, 8 + rng() * 496, 2 + rng() * 5, 1.5 + rng() * 2.5, 0, 0, 7)
    g.fill()
  }
}
