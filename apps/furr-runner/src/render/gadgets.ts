import * as THREE from 'three'
import type { ItemKind } from '../core/items'
import { Kit, paint, type V3 } from './kit'

/** รูปทรงของไอเทม ใช้ทั้งเป็นรูปในช่องไอเทมและของจริงในสนาม วางบนพื้น y = 0 */
const INK = '#2b1d2a'

function coil(turns: number, radius: number, high: number, wire: number): THREE.BufferGeometry {
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= turns * 8; i++) points.push(new THREE.Vector3(Math.cos((i * Math.PI) / 4) * radius, (i / (turns * 8)) * high, Math.sin((i * Math.PI) / 4) * radius))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), turns * 14, wire, 6, false)
}
export const springCoil = (): THREE.BufferGeometry =>
  new Kit().add(coil(3, 0.24, 0.42, 0.045), '#e2371f', [0, 0.04, 0]).rod('#ffd23f', [0, 0.03, 0], 0.32, 0.06).rod('#ffd23f', [0, 0.48, 0], 0.32, 0.06).build()

/** ลูกเหล็กมีห่วง โซ่ลากไปหาข้อเท้า */
export const ironBall = (): THREE.BufferGeometry => {
  const k = new Kit().ball('#4b4a5c', [0, 0.34, 0], 0.34).ball('#7d7c92', [-0.13, 0.47, 0.16], [0.09, 0.07, 0.06]).add(new THREE.TorusGeometry(0.09, 0.03, 6, 14), '#8f8ea3', [0, 0.68, 0.06])
  for (let i = 0; i < 4; i++) k.add(new THREE.TorusGeometry(0.075, 0.026, 6, 12), '#8f8ea3', [0, 0.6 - i * 0.13, 0.22 + i * 0.13], [1, 1.4, 1], [0.8, (i % 2) * 1.57, 0])
  return k.build()
}
export const inkCloud = (): THREE.BufferGeometry => {
  const k = new Kit()
  for (const [x, y, z, r] of [[0, 0.12, 0, 0.27], [-0.27, 0.05, 0.02, 0.2], [0.28, 0.06, 0, 0.21], [0.08, 0.27, -0.03, 0.2], [-0.13, 0.22, 0.05, 0.18]] as const) k.ball(r > 0.2 ? '#3b2a5e' : '#4d3a78', [x, y, z], [r, r * 0.85, r])
  return k.build()
}
export const bananaPeel = (): THREE.BufferGeometry => {
  const k = new Kit()
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4
    const at = (r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r]
    k.tube(i % 2 ? '#ffd83a' : '#ffe680', [at(0.03, 0.42), at(0.16, 0.38), at(0.34, 0.16), at(0.54, 0.06)], 0.1, 0.45).ball('#7a5a2a', at(0.55, 0.06), 0.05)
  }
  return k.rod('#ffd83a', [0, 0.52, 0], 0.07, 0.22, undefined, 0.6).ball('#7a5a2a', [0, 0.64, 0], 0.05).build()
}
/** กลางลูกอยู่ที่ 0 หมุนรอบแกน x ขณะกลิ้งไปข้างหน้า */
export const melon = (): THREE.BufferGeometry => {
  const k = new Kit()
  for (let i = 0; i < 12; i++) k.add(new THREE.SphereGeometry(0.55, 4, 14, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? '#2f8f43' : '#8fd45a', [0, 0, 0], 1, [0, 0, Math.PI / 2])
  return k.tube('#6b8f3a', [[0.54, 0, 0], [0.64, 0.04, 0], [0.68, 0.14, 0]], 0.03).build()
}
const chili = (): THREE.BufferGeometry =>
  new Kit().tube('#e2371f', [[0.02, 0.86, 0], [0.12, 0.6, 0], [0.06, 0.3, 0], [-0.2, 0.06, 0]], 0.17, 0.12).ball('#ff8a75', [0.06, 0.66, 0.13], [0.04, 0.12, 0.04]).ball('#3f9a4a', [0.02, 0.9, 0], [0.15, 0.07, 0.15]).tube('#3f9a4a', [[0.02, 0.94, 0], [0.02, 1.06, 0], [0.12, 1.14, 0]], 0.04).build()
const bubble = (): THREE.BufferGeometry =>
  new Kit().ball('#8fe0ff', [0, 0.5, 0], 0.46).ball('#ffffff', [-0.16, 0.7, 0.36], [0.12, 0.08, 0.05], [0, 0, 0.5]).ball('#ffffff', [0.2, 0.28, 0.38], [0.05, 0.05, 0.03]).ball('#c4f0ff', [0.46, 0.96, 0], 0.13).build()

export const ITEM_SHAPE: Record<ItemKind, () => THREE.BufferGeometry> = {
  chili, bubble, ink: inkCloud, weight: ironBall, banana: bananaPeel, melon, spring: springCoil,
}

/** ดาวสามดวงหมุนรอบหัวตอนมึน */
export const dizzy = (): THREE.BufferGeometry => {
  const k = new Kit()
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const shape = new THREE.Shape()
    for (let n = 0; n < 10; n++) {
      const r = n % 2 ? 0.06 : 0.14
      shape[n ? 'lineTo' : 'moveTo'](Math.cos((n / 5) * Math.PI) * r, Math.sin((n / 5) * Math.PI) * r)
    }
    k.add(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), '#ffd23f', [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], 1, [0, -a + Math.PI / 2, 0])
  }
  return k.build()
}

/** กล่องไอเทม: ด้านข้างเป็นเครื่องหมายคำถาม ขอบเข้มวาดในรูปแทนเส้นขอบ */
export function boxSide(color: string): THREE.CanvasTexture {
  return paint(256, 256, (g) => {
    g.fillStyle = INK
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = color
    g.fillRect(13, 13, 230, 230)
    g.fillStyle = '#ffd23f'
    g.fillRect(108, 13, 40, 230)
    g.fillRect(13, 108, 230, 40)
    g.fillStyle = INK
    g.font = '600 190px Mitr, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineWidth = 30
    g.strokeStyle = '#fffdf5'
    g.strokeText('?', 128, 142)
    g.fillText('?', 128, 142)
  })
}
/** โบว์บนฝากล่อง */
export const boxBow = (): THREE.BufferGeometry => {
  const k = new Kit().ball('#ff8a2e', [0, 0.06, 0], 0.08)
  for (const side of [-1, 1]) k.add(new THREE.TorusGeometry(0.13, 0.05, 7, 14), '#ffd23f', [side * 0.15, 0.13, 0], [1, 0.8, 1], [0, 0, side * 0.5])
  return k.build()
}
