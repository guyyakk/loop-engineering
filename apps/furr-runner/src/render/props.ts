import * as THREE from 'three'
import type { Obstacle } from '../core/course'
import { Kit } from './kit'
import type { Locale } from './places/locale'

/** รูปทรงที่ใช้ร่วมกันหลายสถานที่ ทุกอันวางบนพื้นที่ y = 0 ด้านหน้าสนามคือ -z */
const LOW = 9

export const chick = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 1).ball('#ffd84a', [0, 0.36, 0], [0.32, 0.36, 0.3]).ball('#ffe27a', [0, 0.72, 0.02], 0.25).cone('#ff8a2e', [0, 0.7, 0.3], [0.07, 0.15, 0.06], [Math.PI / 2, 0, 0], 6)
  for (const x of [-0.1, 0.1]) k.ball('#2b1d2a', [x, 0.78, 0.22], 0.04).ball('#ffc42e', [x * 3.1, 0.42, 0.02], [0.08, 0.18, 0.14], [0, 0, x * 4])
  return k.build()
}
export const flag = (color: string): THREE.BufferGeometry =>
  new Kit(LOW).rod('#fffdf2', [0, 0.95, 0], 0.045, 1.9).cone(color, [0.36, 1.6, 0], [0.26, 0.72, 0.03], [0, 0, -Math.PI / 2], 3).build()
export const post = (): THREE.BufferGeometry => new Kit(LOW).rod('#f6e7bd', [0, 0.4, 0], 0.075, 0.85).rod('#ff5a36', [0, 0.72, 0], 0.08, 0.16).build()

/** ซุ้มลูกโป่งคร่อมถนน */
export const balloonArch = (colors: readonly string[]): THREE.BufferGeometry => {
  const k = new Kit(14)
  const n = 27
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI
    const big = i % 2 === 0
    k.ball(colors[i % colors.length], [Math.cos(a) * 6.1, Math.sin(a) * 5.3 + 0.35, big ? 0.1 : -0.12], big ? 0.56 : 0.48)
  }
  return k.build()
}

export const star = (): THREE.BufferGeometry => {
  const shape = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? 0.2 : 0.42
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 })
  geo.translate(0, 0, -0.05)
  return geo
}

/** ลูกบอลรัศมี 1 แบ่งหกกลีบสี จุดศูนย์กลางอยู่ที่ 0 ทุกลูกกลิ้งใช้ จะได้เห็นว่ามันหมุน */
export function wedgeBall(k: Kit, colors: readonly string[]): void {
  colors.forEach((c, i) => k.add(new THREE.SphereGeometry(1.02, 6, 16, (i / colors.length) * Math.PI * 2, (Math.PI * 2) / colors.length), c, [0, 0, 0], 1, [Math.PI / 2, 0, 0]))
}

export function obstacleShape(o: Obstacle, place: Locale): THREE.BufferGeometry {
  const k = new Kit(16)
  if (o.kind !== 'hurdle') {
    place.obstacle(k, o)
    return k.build()
  }
  const n = 10
  const width = o.w * 2
  for (let i = 0; i < n; i++) k.box(i % 2 ? '#ffffff' : '#ff4b3a', [-o.w + ((i + 0.5) * width) / n, 0.8, 0], [width / n, 0.24, 0.12])
  for (const x of [-4.9, -1.7, 1.7, 4.9]) k.box('#fff6e2', [x, 0.42, 0.02], [0.13, 0.86, 0.13]).box('#e9d9bd', [x, 0.04, 0.12], [0.16, 0.08, 0.6])
  return k.build()
}
