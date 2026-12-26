import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit, paint } from '../kit'
import { wedgeBall } from '../props'
import { ease, jagged, ripple, type Item, type Locale, type Yard } from './locale'

/** ภูหิมะ: สนคลุมหิมะ อิกลู บ้านไม้ไฟอุ่น และเพนกวิน มีหิมะโปรย */
const LOW = 9
const WHITE = '#ffffff'

const snowPine = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).rod('#6b4a3a', [0, 0.7, 0], 0.22, 1.4)
  ;['#2f6f68', '#38807a', '#439088', '#52a095'].forEach((c, i) => {
    const wide = 1.75 - i * 0.37
    k.cone(c, [0, 1.9 + i * 1.12, 0], [wide, 1.9, wide], [0, i, 0], 9).cone(WHITE, [0, 2.24 + i * 1.12, 0], [wide * 0.8, 1.32, wide * 0.8], [0, i + 0.3, 0], 9)
  })
  return k.build()
}
/** ตัวกลม ๆ ใส่หมวก ผ้าพันคอ และจมูกแครอต */
function snowman(k: Kit, x: number, size: number, scarf: string): void {
  const at = (y: number, z = 0, dx = 0): [number, number, number] => [x + dx * size, y * size, z * size]
  k.ball(WHITE, at(0.55), 0.62 * size).ball(WHITE, at(1.3), 0.43 * size)
  k.add(new THREE.TorusGeometry(0.34 * size, 0.1 * size, 8, 16), scarf, at(0.98), 1, [Math.PI / 2, 0, 0]).box(scarf, at(0.8, -0.42, 0.18), [0.16 * size, 0.4 * size, 0.1 * size], [-0.3, 0, 0])
  k.rod('#3a3350', at(1.66), 0.4 * size, 0.07 * size).rod('#3a3350', at(1.86), 0.27 * size, 0.36 * size)
  k.cone('#ff8a2e', at(1.3, -0.52), [0.07 * size, 0.34 * size, 0.07 * size], [-Math.PI / 2, 0, 0], 8)
  for (const dx of [-0.15, 0.15]) k.ball('#2b1d2a', at(1.42, -0.38, dx), 0.055 * size)
  for (const y of [0.45, 0.7]) k.ball('#2b1d2a', at(y, -0.59), 0.055 * size)
}
const buddy = (): THREE.BufferGeometry => {
  const k = new Kit(14)
  snowman(k, 0, 1.25, '#35b6ff')
  return k.build()
}
const igloo = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).add(new THREE.SphereGeometry(2.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#eef7fd')
  for (const [y, r] of [[0.7, 2.21], [1.35, 1.88], [1.9, 1.32]] as const) k.add(new THREE.TorusGeometry(r, 0.035, 5, 28), '#b9d8ec', [0, y, 0], 1, [Math.PI / 2, 0, 0])
  return k.add(new THREE.CylinderGeometry(0.95, 0.95, 1.5, 14, 1, false, -Math.PI / 2, Math.PI), '#dcecf7', [0, 0, 2.4], 1, [Math.PI / 2, Math.PI, 0]).ball('#3f6f96', [0, 0.1, 3.05], [0.66, 0.7, 0.14]).build()
}
const cabin = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (let i = 0; i < 5; i++) k.box(i % 2 ? '#9a6545' : '#a97351', [0, 0.25 + i * 0.46, 0], [4.2, 0.44, 3.4])
  for (const side of [1, -1]) k.box(WHITE, [0, 3.25, side * 1.12], [5, 0.34, 2.9], [side * 0.68, 0, 0]).box('#ffd98a', [side * 1.2, 1.35, 1.72], [0.9, 0.8, 0.06]).box('#6b4a3a', [side * 1.2, 1.35, 1.75], [0.08, 0.8, 0.06])
  return k.box('#6b4a3a', [0, 0.95, 1.72], [0.9, 1.8, 0.08]).box('#8d5a4a', [1.3, 3.9, -0.4], [0.6, 1.3, 0.6]).box(WHITE, [1.3, 4.6, -0.4], [0.7, 0.18, 0.7]).build()
}
const crystal = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const [x, z, h, lean] of [[0, 0, 2.2, 0], [0.5, 0.1, 1.4, -0.3], [-0.45, 0.2, 1.6, 0.28], [0.1, -0.5, 1.1, 0.1], [-0.1, 0.5, 0.9, -0.12]] as const) k.cone(h > 1.5 ? '#9fdcf6' : '#c6effd', [x, h / 2, z], [0.32, h, 0.32], [0, h, lean], 5)
  return k.build()
}
const mound = (): THREE.BufferGeometry => new Kit(LOW + 2).ball(WHITE, [0, 0, 0], [1.7, 0.6, 1.3]).ball('#f2f8fd', [1.1, -0.05, 0.3], [1, 0.42, 0.9]).build()
const floe = (): THREE.BufferGeometry => new Kit(7).ball(WHITE, [0, 0, 0], [1.5, 0.22, 1.1]).ball('#cfeefb', [0, -0.08, 0], [1.65, 0.2, 1.25]).build()
/** เสาลายไม้เท้าขนม */
const candy = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (let i = 0; i < 4; i++) k.rod(i % 2 ? WHITE : '#ff4b5c', [0, 0.12 + i * 0.24, 0], 0.09, 0.24)
  return k.ball(WHITE, [0, 1, 0], 0.15).build()
}
const penguin = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 1).ball('#33406a', [0, 0.44, 0], [0.31, 0.43, 0.28]).ball(WHITE, [0, 0.42, 0.08], [0.23, 0.35, 0.23]).ball('#33406a', [0, 0.88, 0], 0.25).ball(WHITE, [0, 0.85, 0.09], [0.18, 0.16, 0.18])
  k.cone('#ffb02e', [0, 0.84, 0.32], [0.07, 0.17, 0.06], [Math.PI / 2, 0, 0], 6).add(new THREE.TorusGeometry(0.2, 0.06, 6, 12), '#ff4b5c', [0, 0.68, 0.02], 1, [Math.PI / 2, 0, 0])
  for (const x of [-1, 1]) k.ball('#2b1d2a', [x * 0.09, 0.93, 0.23], 0.04).ball('#33406a', [x * 0.33, 0.55, 0], [0.07, 0.26, 0.14], [0, 0, x * 0.75]).ball('#ffb02e', [x * 0.14, 0.04, 0.12], [0.11, 0.05, 0.16])
  return k.build()
}

function obstacle(k: Kit, o: Obstacle): void {
  if (o.kind === 'roller') return wedgeBall(k, [WHITE, '#a9cdea', WHITE, '#c0dcf2', WHITE, '#9cc5e6'])
  if (o.kind === 'bale') {
    k.ball('#e6f1fa', [0, 0.2, 0], [1.25, 0.46, 0.85])
    snowman(k, 0, 0.92, '#ff4b5c')
    for (const x of [-0.88, 0.9]) k.ball(WHITE, [x, 0.5, 0.05], x < 0 ? 0.36 : 0.32)
    return
  }
  // กำแพงก้อนน้ำแข็ง
  const high = o.h / 3
  const n = Math.max(1, Math.round((o.w * 2) / 1.3))
  for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
    k.box(['#a5dbf5', '#c9effd', '#b7e5f9'][(i + row) % 3], [-o.w + ((i + 0.5) * o.w * 2) / n, (row + 0.5) * high, 0], [(o.w * 2) / n - 0.05, high - 0.05, o.d * 1.9])
  }
  k.box(WHITE, [0, o.h - 0.02, 0], [o.w * 2, 0.16, o.d * 2])
}

/** เกล็ดหิมะลอยรอบกล้อง ใช้จุดชุดเดียววนซ้ำ */
function flakes({ group, moves, rng, eye }: Yard): void {
  const COUNT = 420
  const [wide, high] = [34, 15]
  const seed = Array.from({ length: COUNT }, () => [rng() * wide, rng() * high, rng() * wide, 0.8 + rng() * 1.3, rng() * 7])
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3)
  geo.setAttribute('position', pos)
  const map = paint(32, 32, (g) => {
    g.fillStyle = WHITE
    g.arc(16, 16, 15, 0, 7)
    g.fill()
  })
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map, alphaTest: 0.5, size: 0.14, fog: false }))
  points.frustumCulled = false
  const wrap = (v: number, size: number): number => ((v % size) + size) % size - size / 2
  group.add(points)
  moves.push((clock) => {
    seed.forEach(([x, y, z, fall, sway], i) => {
      pos.setXYZ(i, eye.x + wrap(x - eye.x + Math.sin(clock * 0.7 + sway) * 0.7, wide), eye.y + wrap(y - clock * fall - eye.y, high), eye.z + wrap(z - eye.z, wide))
    })
    pos.needsUpdate = true
  })
}

function dress(yard: Yard): void {
  const { course, rng, scatter, spots, rows } = yard
  scatter(candy(), rows(6, 5.75))
  scatter(snowPine(), spots(3.4, 11, 66, () => ({ size: 0.9 + rng() * 0.8 })), { shadow: true })
  scatter(mound(), spots(3.2, 7.6, 26, () => ({ size: 0.7 + rng() * 0.9 })))
  scatter(crystal(), spots(13, 7.4, 20, () => ({ size: 0.8 + rng() * 0.7 })))
  scatter(buddy(), spots(38, 8.4, 13, (side) => ({ turn: Math.PI + side * 0.5 })), { shadow: true })
  scatter(igloo(), spots(80, 14, 24, (side) => ({ turn: side * -Math.PI / 2 })), { shadow: true })
  scatter(cabin(), spots(95, 17, 30, (side) => ({ turn: side * -Math.PI / 2 })), { shadow: true })
  const ice: Item[] = course.gaps.flatMap((g) => Array.from({ length: 9 }, () => {
    const x = (rng() - 0.5) * 60
    const s = g.s0 + 1.2 + rng() * (g.s1 - g.s0 - 2.4)
    return { s, x, lift: -1.52 - snow.lift(s, x), size: 0.5 + rng() * 0.5, turn: rng() * 6 }
  }))
  scatter(floe(), ice)
  flakes(yard)
}

export const snow: Locale = {
  // หุบเขา: สองข้างสูงขึ้นไป ขวาสูงกว่า
  lift: (s, x) => ease(x) * (ripple(s, x) * 1.3 + (x > 0 ? 10 : 4)),
  plot: 7,
  pave: (g, road, rng) => {
    g.fillStyle = road.base
    g.fillRect(0, 0, 512, 512)
    // รอยเลื่อนหิมะสามเลน
    for (const x of [128, 256, 384]) {
      g.fillStyle = road.light
      g.fillRect(x - 40, 0, 80, 512)
      g.fillStyle = road.dark
      g.globalAlpha = 0.5
      for (const dx of [-24, 18]) g.fillRect(x + dx, 0, 6, 512)
      g.globalAlpha = 1
    }
    for (let i = 0; i < 150; i++) {
      g.fillStyle = rng() < 0.6 ? WHITE : road.dark
      g.globalAlpha = 0.7
      g.beginPath()
      g.ellipse(rng() * 512, 8 + rng() * 496, 3 + rng() * 7, 2 + rng() * 3, 0, 0, 7)
      g.fill()
    }
    g.globalAlpha = 1
    jagged(g, road.edge)
  },
  obstacle,
  crowd: penguin,
  dress,
}
