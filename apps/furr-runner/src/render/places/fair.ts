import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit } from '../kit'
import { chick, wedgeBall } from '../props'
import { dirt, ease, jagged, ripple, type Item, type Locale, type Yard } from './locale'

/** งานวัดกลางคืน: ร้านค้า หลอดไฟ ลูกโป่ง และชิงช้าสวรรค์ */
const LOW = 9
const CRATE = ['#d9914f', '#c67d3e', '#e6a565']

const stall = (color: string): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const x of [-1.5, 1.5]) for (const z of [-0.8, 0.8]) k.rod('#e9ddd0', [x, 1.25, z], 0.06, 2.5)
  k.box(color, [0, 0.5, 0.8], [3.1, 1, 0.12]).box('#f3d9b0', [0, 1.03, 0.45], [3.2, 0.08, 1]).box('#5d3f63', [0, 1.2, -0.85], [3.1, 2.3, 0.08])
  for (let i = 0; i < 8; i++) k.box(i % 2 ? '#fff7ea' : color, [-1.54 + i * 0.44, 2.6, 0.25], [0.44, 0.1, 2.5], [0.24, 0, 0])
  const goods = ['#ff6b57', '#ffd23f', '#5fd38d', '#ff9ed0', '#7fd6ff']
  for (let i = 0; i < 9; i++) k.ball(goods[i % 5], [-1.3 + i * 0.32, 1.2, 0.45 + (i % 2) * 0.2], 0.15)
  return k.build()
}
const lampPost = (): THREE.BufferGeometry => new Kit(LOW).rod('#5b4470', [0, 3.15, 0], 0.075, 6.3).ball('#5b4470', [0, 0.1, 0], [0.25, 0.14, 0.25]).build()
const roundTree = (): THREE.BufferGeometry =>
  new Kit(LOW).rod('#4a3550', [0, 1, 0], 0.22, 2).ball('#2f6a63', [0, 3, 0], [1.7, 1.5, 1.7]).ball('#3a7d6e', [0.8, 3.6, 0.4], [1.1, 1, 1.1]).ball('#2a5d5b', [-0.9, 2.6, 0.2], [1.1, 0.9, 1.1]).build()
const balloons = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 3)
  ;(['#ff5a6b', '#ffd23f', '#4fd1ff', '#ff9ed0', '#8ee07a'] as const).forEach((c, i) => {
    const x = Math.cos(i * 1.26) * 0.5
    const z = Math.sin(i * 1.26) * 0.5
    k.ball(c, [x, 3.2 + (i % 2) * 0.5, z], [0.34, 0.42, 0.34]).tube('#f3e6d8', [[0, 1, 0], [x * 0.4, 2, z * 0.4], [x, 2.8 + (i % 2) * 0.5, z]], 0.012)
  })
  return k.build()
}
/** ชิงช้าสวรรค์ หมุนรอบแกน z จุดศูนย์กลางอยู่ที่ 0 */
const ferrisWheel = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  const cars = ['#ff5a6b', '#ffd23f', '#4fd1ff', '#ff9ed0', '#8ee07a', '#ffa14a']
  for (const z of [-0.7, 0.7]) for (const r of [11, 7.6]) k.add(new THREE.TorusGeometry(r, 0.13, 6, 48), '#ffe3a6', [0, 0, z])
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    k.box('#e78fd0', [Math.cos(a) * 5.5, Math.sin(a) * 5.5, 0], [11, 0.12, 0.12], [0, 0, a])
    k.ball(cars[i % 6], [Math.cos(a) * 11, Math.sin(a) * 11, 0], [1, 0.95, 0.9])
    k.ball('#fff6cf', [Math.cos(a + 0.26) * 11, Math.sin(a + 0.26) * 11, 0.8], 0.26)
  }
  return k.ball('#fff6cf', [0, 0, 0.6], 0.9).build()
}
const wheelStand = (): THREE.BufferGeometry =>
  new Kit(LOW).box('#6a4f93', [-3.2, -6.5, 0], [0.5, 14, 0.5], [0, 0, -0.46]).box('#6a4f93', [3.2, -6.5, 0], [0.5, 14, 0.5], [0, 0, 0.46]).build()

function crate(k: Kit, x: number, y: number, w: number, h: number, d: number): void {
  k.box(CRATE[0], [x, y, 0], [w * 0.94, h * 0.94, d * 0.94])
  for (const side of [-1, 1]) {
    k.box(CRATE[2], [x, y + side * h * 0.42, 0], [w, h * 0.16, d]).box(CRATE[1], [x + side * w * 0.43, y, 0], [w * 0.14, h * 0.7, d * 0.99])
  }
}

function obstacle(k: Kit, o: Obstacle): void {
  const width = o.w * 2
  if (o.kind === 'bale') {
    for (const x of [-0.62, 0.62]) crate(k, x, 0.45, 1.2, 0.88, 1.5)
    return crate(k, 0.05, 1.32, 1.3, 0.86, 1.3)
  }
  if (o.kind === 'roller') return wedgeBall(k, ['#ff4f8b', '#fff7ea', '#38b6ff', '#fff7ea', '#ffd23f', '#fff7ea'])
  const high = o.h / 3
  const n = Math.max(1, Math.round(width / 1.35))
  for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) crate(k, -o.w + ((i + 0.5) * width) / n, (row + 0.5) * high, width / n - 0.04, high - 0.03, o.d * 1.9)
}

function dress(yard: Yard): void {
  const { course, path, rng, group, glow, lit, moves, lift, scatter, spots, clear } = yard
  scatter(lampPost(), yard.rows(12, 6.1))
  const bulbs: Item[] = []
  const wire: number[] = []
  const colors = ['#fff0b0', '#ff8fbf', '#8fe6ff', '#ffd75a', '#b6ff9e']
  const at = new THREE.Vector3()
  /** สายไฟหย่อนระหว่างสองจุด พร้อมหลอดไฟ */
  const string = (s0: number, x0: number, s1: number, x1: number, sag: number, count: number): void => {
    const last = new THREE.Vector3()
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const s = s0 + (s1 - s0) * t
      const x = x0 + (x1 - x0) * t
      const y = 6.2 - Math.sin(t * Math.PI) * sag
      if (i && i < count) bulbs.push({ s, x, lift: y - lift(s, x) - 0.12, tint: colors[bulbs.length % 5] })
      path.point(s, x, y, at)
      if (i) wire.push(last.x, last.y, last.z, at.x, at.y, at.z)
      last.copy(at)
    }
  }
  for (let s = -36; s < course.length + 48; s += 12) {
    for (const side of [-1, 1]) string(s, side * 6.1, s + 12, side * 6.1, 0.8, 8)
    const side = (s / 12) % 2 === 0 ? 1 : -1
    string(s, side * 6.1, s + 12, -side * 6.1, 0.5, 11)
  }
  const lines = new THREE.BufferGeometry()
  lines.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
  group.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#3a2a5a' })))
  scatter(new Kit(10).add(new THREE.SphereGeometry(0.12, 10, 7), '#ffffff').build(), bulbs, { glow: true })

  const awnings = ['#ff4f8b', '#38b6ff', '#ffb02e', '#3fc28a']
  const stalls: Item[][] = awnings.map(() => [])
  for (let s = -30; s < course.length + 60; s += 5.2) for (const side of [-1, 1]) {
    if (rng() < 0.3 || !clear(s, 2.4) || s < 40 || Math.abs(s - course.length) < 50) continue
    stalls[Math.floor(rng() * 4)].push({ s, x: side * (9 + rng() * 1.2), turn: side * -Math.PI / 2, size: 1.05 + rng() * 0.15 })
  }
  // ร้านสว่างเหมือนเปิดไฟอยู่
  awnings.forEach((c, i) => scatter(stall(c), stalls[i], { glow: true }))
  scatter(balloons(), spots(17, 7.4, 8.4), { glow: true })
  scatter(roundTree(), spots(5.5, 15, 62, () => ({ size: 1 + rng() * 0.7 })))
  for (const [s, x] of [[150, 40], [470, -42], [course.length - 60, 38], [course.length + 70, -30]] as const) {
    const base = new THREE.Group()
    const wheel = new THREE.Mesh(ferrisWheel(), glow)
    base.add(wheel, new THREE.Mesh(wheelStand(), lit))
    path.place(base, s, x, 13.5 + lift(s, x))
    base.rotation.set(0, -path.heading(s) - Math.sign(x) * 0.45, 0)
    base.scale.setScalar(1.12)
    group.add(base)
    moves.push((clock) => (wheel.rotation.z = clock * 0.18))
  }
}

export const fair: Locale = {
  lift: (s, x) => ease(x) * ripple(s, x) * 1.3,
  plot: 6,
  pave: (g, road, rng) => {
    dirt(g, road, rng)
    // เศษกระดาษสีบนทาง
    for (let i = 0; i < 70; i++) {
      g.fillStyle = ['#ff4f8b', '#38d0ff', '#ffd23f', '#ffffff'][i % 4]
      g.save()
      g.translate(20 + rng() * 472, 10 + rng() * 490)
      g.rotate(rng() * 6)
      g.fillRect(-5, -3, 10, 6)
      g.restore()
    }
    jagged(g, road.edge)
  },
  obstacle,
  crowd: chick,
  dress,
}
