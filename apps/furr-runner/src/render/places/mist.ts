import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit } from '../kit'
import { chick, wedgeBall } from '../props'
import { ease, jagged, ripple, type Item, type Locale } from './locale'

/** ดอยยามเช้า: ไร่ชา ซากุระ ต้นสน และทะเลหมอกฝั่งซ้าย */
const LOW = 9

const pine = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).rod('#6b4a3a', [0, 0.7, 0], 0.22, 1.4)
  ;(['#2c6656', '#35755f', '#3f8468', '#4d9474'] as const).forEach((c, i) => k.cone(c, [0, 1.9 + i * 1.15, 0], [1.7 - i * 0.36, 1.9, 1.7 - i * 0.36], [0, i, 0], 9))
  return k.build()
}
const cherry = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).tube('#6f4a4a', [[0, 0, 0], [0.15, 1.2, 0.05], [-0.1, 2.3, 0]], 0.2, 0.7).tube('#6f4a4a', [[0.1, 1.5, 0], [0.7, 2.3, 0.2], [1, 2.8, 0.2]], 0.1, 0.6)
  for (const [c, x, y, z, r] of [['#ff9cc0', 0, 3.2, 0, 1.15], ['#ffb3cf', 1, 3, 0.3, 0.85], ['#ff8bb4', -0.95, 2.9, 0.2, 0.85], ['#ffc6da', 0.2, 3.9, -0.2, 0.8], ['#ff9cc0', 0.1, 2.9, -0.9, 0.8]] as const) k.ball(c, [x, y, z], [r, r * 0.8, r])
  return k.build()
}
const teaBush = (): THREE.BufferGeometry => new Kit(LOW).ball('#ffffff', [0, 0.3, 0], [0.95, 0.5, 0.62]).build()
const rock = (): THREE.BufferGeometry => new Kit(7).ball('#9d93a0', [0, 0.3, 0], [0.9, 0.62, 0.75], [0.2, 0.5, 0.1]).ball('#b4abb5', [0.5, 0.15, 0.3], [0.45, 0.35, 0.4]).build()
const cloudPuff = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).ball('#ffffff', [0, 0, 0], [5, 1.7, 3.4]).ball('#ffffff', [3.8, -0.3, 0.6], [3.4, 1.2, 2.6]).ball('#fdf5f7', [-3.9, -0.4, 0.2], [3.6, 1.2, 2.8]).ball('#ffffff', [0.8, 0.9, -0.4], [2.6, 1.2, 2]).build()
const post = (): THREE.BufferGeometry => new Kit(LOW).rod('#8b6350', [0, 0.45, 0], 0.09, 0.95).ball('#f3e8de', [0, 0.95, 0], 0.11).build()

function obstacle(k: Kit, o: Obstacle): void {
  if (o.kind === 'bale') {
    k.ball('#8f8896', [0, 0.72, 0], [1.25, 0.98, 0.86], [0, 0.3, 0.06]).ball('#a59eaa', [0.45, 1.02, 0.12], [0.72, 0.62, 0.68]).ball('#79b06f', [-0.25, 1.42, 0], [0.78, 0.26, 0.6], [0, 0, 0.14])
    return
  }
  if (o.kind === 'roller') return wedgeBall(k, ['#a59eaa', '#958d9b', '#b1aab6', '#8a8391', '#a59eaa', '#79b06f'])
  // ซุงซ้อนกัน
  const high = o.h / 4
  for (let row = 0; row < 4; row++) {
    const y = (row + 0.5) * high
    k.add(new THREE.CylinderGeometry(high * 0.52, high * 0.52, o.w * 2, 12), row % 2 ? '#9a6a4c' : '#ac7a58', [0, y, 0], 1, [0, 0, Math.PI / 2])
    for (const side of [-1, 1]) k.add(new THREE.CylinderGeometry(high * 0.4, high * 0.4, 0.04, 12), '#f0d2a8', [side * o.w, y, 0], 1, [0, 0, Math.PI / 2])
  }
}

export const mist: Locale = {
  // ขวาเป็นไหล่เขา ซ้ายเป็นหุบที่มีทะเลหมอก
  lift: (s, x) => ease(x) * (ripple(s, x) * 1.5 + (x > 0 ? 17 : -15)),
  plot: 6,
  pave: (g, road, rng) => {
    g.fillStyle = road.base
    g.fillRect(0, 0, 512, 512)
    // ทางปูหิน แถวละ 7 ก้อน เหลื่อมกัน
    for (let row = 0; row < 8; row++) for (let i = -1; i < 7; i++) {
      g.fillStyle = rng() < 0.45 ? road.light : rng() < 0.5 ? road.dark : road.base
      g.beginPath()
      g.roundRect(30 + i * 68 + (row % 2) * 34, row * 64 + 5, 60, 54, 18)
      g.fill()
    }
    jagged(g, road.edge)
  },
  obstacle,
  crowd: chick,
  dress: ({ course, rng, scatter, spots, rows, clear }) => {
    scatter(post(), rows(6, 5.75))
    const tea = ['#4f9a55', '#5fae5c', '#78bd62']
    const bushes: Item[] = []
    for (let s = -36; s < course.length + 60; s += 1.7) for (const x of [9.5, 12.2, 15, 18, 21.5]) {
      if (Math.sin(s * 0.05) > -0.35 && clear(s, 1.5)) bushes.push({ s: s + rng() * 0.3, x: x + Math.sin(s * 0.1) * 0.5, turn: Math.PI / 2, tint: tea[Math.floor(rng() * 3)], size: 0.95 + rng() * 0.2 })
    }
    scatter(teaBush(), bushes)
    scatter(cherry(), spots(9, 7.6, 24, () => ({ size: 0.9 + rng() * 0.6 })), { shadow: true })
    scatter(pine(), spots(4.2, 13, 68, () => ({ size: 1 + rng() * 0.9 })), { shadow: true })
    scatter(rock(), spots(12, 7.2, 30))
    const fog = spots(6, 34, 72, () => ({ size: 1 + rng() * 1.3 })).map((i) => ({ ...i, x: -Math.abs(i.x), lift: 2 + rng() * 3 }))
    scatter(cloudPuff(), fog, { glow: true })
  },
}
