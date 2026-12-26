import * as THREE from 'three'
import type { AnimalId } from '../core/animals'
import type { Perk, Slot } from '../core/gear'
import { Kit } from './kit'

/** สีประจำค่าพลัง ชุดที่เพิ่มค่าเดียวกันใช้สีกลุ่มเดียวกัน จะได้จำง่าย */
const YELLOW = '#ffd23f'
const ORANGE = '#ff6a3d'
const STEEL = '#a9b7c9'
const TEAL = '#18a58f'
const GOLD = '#f2b632'
const INK = '#2b1d2a'
const VIOLET = '#8f5cf0'
const LILAC = '#d9c4ff'
const LEAF = '#4fb84a'

/** หัวแต่ละตัวสูงและฟูไม่เท่ากัน: ยกหมวกขึ้น y แล้วขยาย s เท่า */
export const HAT_FIT: Record<AnimalId, { y: number; s: number }> = {
  cat: { y: 0, s: 1 }, dog: { y: 0.02, s: 1.02 }, sheep: { y: -0.02, s: 1.17 }, goat: { y: 0.03, s: 1 }, elephant: { y: 0.09, s: 1 }, horse: { y: 0.11, s: 1.05 }, cow: { y: 0, s: 1.06 },
}
/** แกนใบพัดบนหมวก (ก่อนปรับตามหัว) */
export const PROPELLER_Y = 1.02

const half = (sides = 22, from = 0, arc = Math.PI * 2): THREE.BufferGeometry => new THREE.SphereGeometry(1, sides, 9, from, arc, 0, Math.PI / 2)
const FLAT = Math.PI / 2

function bolt(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  ;([[0.1, 0.5], [-0.32, -0.06], [-0.04, -0.06], [-0.12, -0.5], [0.32, 0.1], [0.04, 0.1]] as const).forEach(([x, y], i) => shape[i ? 'lineTo' : 'moveTo'](x, y))
  return new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false })
}

/** หมวกในพิกัดของหัวมาตรฐาน (กลางหัวอยู่ที่ y 0.4 ขอบบนของตาอยู่ราว 0.57) */
export function hat(perk: Perk): Kit {
  const k = new Kit()
  switch (perk) {
    case 'speed':
      k.add(new THREE.TorusGeometry(1, 0.13, 8, 30), YELLOW, [0, 0.64, -0.01], [0.43, 0.395, 0.58], [FLAT - 0.12, 0, 0])
      k.add(bolt(), '#e2371f', [0, 0.7, 0.4], [0.3, 0.3, 0.34], [-0.12, 0, 0])
      k.ball('#e2371f', [0, 0.59, -0.43], 0.075).box(YELLOW, [0.11, 0.5, -0.55], [0.11, 0.3, 0.025], [0.75, 0, 0.5]).box(YELLOW, [-0.09, 0.44, -0.52], [0.11, 0.34, 0.025], [0.5, 0, -0.32])
      return k
    case 'accel':
      for (let i = 0; i < 6; i++) k.add(half(5, (i * Math.PI) / 3, Math.PI / 3), [ORANGE, '#fff6e2', '#2f9fe0'][i % 3], [0, 0.58, -0.02], [0.455, 0.37, 0.43], [-0.1, 0, 0])
      k.add(new THREE.TorusGeometry(1, 0.1, 8, 28), '#fff6e2', [0, 0.58, -0.02], [0.45, 0.425, 0.5], [FLAT - 0.1, 0, 0])
      return k.rod(INK, [0, 0.97, -0.02], 0.025, 0.12)
    case 'power':
      k.add(half(), STEEL, [0, 0.57, -0.02], [0.475, 0.4, 0.45], [-0.1, 0, 0])
      k.add(new THREE.TorusGeometry(1, 0.11, 8, 28), GOLD, [0, 0.57, -0.02], [0.47, 0.445, 0.62], [FLAT - 0.1, 0, 0])
      // หงอนแดงพาดหน้าไปหลัง
      k.add(new THREE.TorusGeometry(1, 0.17, 8, 18, Math.PI), '#d8382c', [0, 0.57, -0.02], [0.46, 0.45, 0.32], [0, FLAT, 0])
      for (const side of [-1, 1]) for (const z of [0.2, -0.24]) k.ball(GOLD, [side * 0.41, 0.72, z], 0.035)
      return k
    case 'control':
      k.add(half(), TEAL, [0, 0.57, -0.02], [0.465, 0.38, 0.44], [-0.1, 0, 0])
      k.ball('#0f7466', [0, 0.6, 0.47], [0.33, 0.035, 0.27], [0.14, 0, 0])
      // รอยอุ้งเท้าขาวหน้าหมวก
      k.ball('#fffdf5', [0, 0.72, 0.365], [0.075, 0.055, 0.04], [-0.5, 0, 0])
      for (const [x, y, z] of [[-0.09, 0.79, 0.325], [0, 0.825, 0.32], [0.09, 0.79, 0.325]] as const) k.ball('#fffdf5', [x, y, z], [0.033, 0.036, 0.03])
      return k.ball('#fffdf5', [0, 0.95, -0.05], 0.045)
    case 'jump':
      // ที่คาดผมหูกระต่าย ข้างหนึ่งพับปลาย
      k.add(new THREE.TorusGeometry(1, 0.09, 8, 26, Math.PI), VIOLET, [0, 0.46, -0.03], [0.475, 0.45, 0.62])
      k.ball('#fffdf5', [0.17, 1.17, -0.03], [0.095, 0.33, 0.06], [0, 0, -0.16]).ball('#ff9fc0', [0.17, 1.16, 0.015], [0.052, 0.24, 0.035], [0, 0, -0.16])
      k.ball('#fffdf5', [-0.16, 1.06, -0.03], [0.095, 0.22, 0.06], [0, 0, 0.14]).ball('#ff9fc0', [-0.16, 1.05, 0.015], [0.052, 0.15, 0.035], [0, 0, 0.14])
      return k.ball('#fffdf5', [-0.3, 1.21, 0], [0.17, 0.082, 0.06], [0, 0, 0.5]).ball('#ff9fc0', [-0.3, 1.19, 0.035], [0.11, 0.045, 0.035], [0, 0, 0.5])
    case 'stamina':
      k.add(new THREE.TorusGeometry(1, 0.1, 8, 30), LEAF, [0, 0.66, -0.01], [0.43, 0.395, 0.6], [FLAT - 0.12, 0, 0])
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2
        const [x, y, z] = [Math.sin(a) * 0.45, 0.67 + Math.cos(a) * 0.05, Math.cos(a) * 0.42]
        const petal = ['#ff7fb0', '#fffdf5', '#ffb13d'][i % 3]
        for (let n = 0; n < 5; n++) {
          const [side, up] = [Math.cos(n * 1.257) * 0.062, Math.sin(n * 1.257) * 0.062]
          k.ball(petal, [x + Math.cos(a) * side, y + up, z - Math.sin(a) * side], 0.046)
        }
        k.ball(i % 3 === 2 ? '#fffdf5' : YELLOW, [x * 1.08, y, z * 1.08], 0.036)
      }
      return k
  }
}
export function propeller(k: Kit): void {
  k.ball(YELLOW, [0, 0, 0], 0.055)
  for (const side of [-1, 1]) k.ball(side > 0 ? '#e2371f' : '#2f9fe0', [side * 0.2, 0.01, 0], [0.2, 0.02, 0.075], [side * 0.35, 0, 0])
}

/** ผืนผ้าคลุมตั้งแต่ระดับ v0 ถึง v1 (0 = คอ 1 = ชาย) โค้งโอบหลัง */
function sheet(v0: number, v1: number, thick: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, 10, 8, 1)
  const p = geo.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const v = v0 + (0.5 - p.getY(i)) * (v1 - v0)
    p.setXYZ(i, x * (0.5 + v * 0.4), 0.03 - v * 0.82, -0.05 - 0.13 * Math.sin(Math.min(1, v * 1.7) * FLAT) - v * 0.05 + x * x * 0.55 + p.getZ(i) * thick)
  }
  geo.computeVertexNormals()
  return geo
}

/** เสื้อ: torso ใช้พิกัดลำตัว back เริ่มที่ต้นคอด้านหลัง */
export function top(perk: Perk, torso: Kit, back: Kit): void {
  switch (perk) {
    case 'speed':
      // แถบเหลืองพาดเฉียงกับขอบเสื้อ แขนกุดทำที่ตัวละคร
      torso.add(new THREE.TorusGeometry(1, 0.15, 8, 30), YELLOW, [0, 0.33, 0], [0.352, 0.325, 0.62], [FLAT, 0.62, 0])
      torso.add(new THREE.TorusGeometry(1, 0.07, 8, 30), '#fffdf5', [0, 0.35, 0], [0.352, 0.325, 0.62], [FLAT, 0.62, 0])
      for (const side of [-1, 1]) torso.add(new THREE.TorusGeometry(0.11, 0.028, 6, 16), YELLOW, [side * 0.31, 0.47, 0], 1, [0, FLAT, side * 0.4])
      return
    case 'accel':
      for (const side of [-1, 1]) {
        torso.tube('#7a3b2a', [[side * 0.17, 0.56, -0.2], [side * 0.22, 0.65, 0.02], [side * 0.2, 0.5, 0.27], [side * 0.19, 0.22, 0.32]], 0.036)
        back.rod('#f4f1ea', [side * 0.145, -0.24, -0.25], 0.125, 0.4).cone('#e2371f', [side * 0.145, 0.05, -0.25], [0.13, 0.2, 0.13])
        back.add(new THREE.TorusGeometry(0.125, 0.022, 6, 18), ORANGE, [side * 0.145, -0.16, -0.25], 1, [FLAT, 0, 0])
        back.rod('#5c6470', [side * 0.145, -0.49, -0.25], 0.12, 0.12, undefined, 0.6)
      }
      back.box('#5c6470', [0, -0.24, -0.14], [0.34, 0.3, 0.12])
      return
    case 'power':
      for (const side of [-1, 1]) {
        torso.ball(STEEL, [side * 0.36, 0.53, 0], [0.21, 0.15, 0.22], [0, 0, -side * 0.35])
        torso.add(new THREE.TorusGeometry(1, 0.12, 8, 22), '#d8382c', [side * 0.385, 0.475, 0], [0.2, 0.215, 0.3], [FLAT, side * 0.35, 0])
        torso.cone(GOLD, [side * 0.43, 0.71, 0], [0.055, 0.16, 0.055], [0, 0, -side * 0.35], 8)
        torso.tube('#7a3b2a', [[side * 0.27, 0.58, 0.14], [side * 0.12, 0.52, 0.27], [-side * 0.12, 0.3, 0.335]], 0.032)
      }
      return
    case 'control':
      back.add(sheet(0, 1, 0.045), TEAL).add(sheet(0.86, 1.03, 0.075), YELLOW)
      torso.add(new THREE.TorusGeometry(1, 0.13, 8, 24), TEAL, [0, 0.58, -0.01], [0.25, 0.25, 0.4], [FLAT, 0, 0])
      torso.ball(YELLOW, [0, 0.54, 0.25], 0.06)
      return
    case 'jump':
      // ปีกสามชั้นกางจากกลางหลัง
      for (const side of [-1, 1]) {
        for (const [x, y, long, tilt, color] of [[0.36, 0.1, 0.33, 0.62, '#fffdf5'], [0.33, -0.07, 0.27, 0.2, LILAC], [0.26, -0.21, 0.19, -0.2, VIOLET]] as const) back.ball(color, [side * x, y, -0.1], [long, 0.115, 0.045], [0, side * 0.35, side * tilt])
        torso.tube(VIOLET, [[side * 0.17, 0.56, -0.2], [side * 0.22, 0.64, 0.02], [side * 0.2, 0.5, 0.27], [side * 0.12, 0.42, 0.31]], 0.03)
      }
      return void torso.ball(YELLOW, [0, 0.42, 0.33], [0.06, 0.06, 0.04])
    case 'stamina':
      back.pill('#5ec8f2', [0, -0.2, -0.19], 0.185, 0.2).rod('#fffdf5', [0, 0.1, -0.19], 0.1, 0.07).ball('#e2371f', [0, 0.16, -0.19], [0.085, 0.05, 0.085])
      back.add(new THREE.TorusGeometry(0.187, 0.03, 6, 20), LEAF, [0, -0.1, -0.19], 1, [FLAT, 0, 0]).add(new THREE.TorusGeometry(0.187, 0.03, 6, 20), LEAF, [0, -0.31, -0.19], 1, [FLAT, 0, 0])
      for (const side of [-1, 1]) torso.tube(LEAF, [[side * 0.17, 0.56, -0.2], [side * 0.22, 0.65, 0.02], [side * 0.2, 0.5, 0.27], [side * 0.19, 0.22, 0.32]], 0.036)
      // หลอดน้ำพาดบ่ามาที่อก
      return void torso.tube('#fffdf5', [[0.06, 0.66, -0.26], [0.3, 0.72, -0.05], [0.27, 0.56, 0.24], [0.13, 0.5, 0.33]], 0.026).ball('#e2371f', [0.12, 0.5, 0.34], 0.04)
  }
}

/** รองเท้าหนึ่งข้างในพิกัดของขา พื้นอยู่ที่ y -0.6 */
export function shoe(k: Kit, perk: Perk | null, side: number, own: { shoe: string; trim: string }): void {
  switch (perk) {
    case null:
      k.ball(own.shoe, [0, -0.49, 0.06], [0.125, 0.105, 0.2]).ball(own.trim, [0, -0.44, 0.12], [0.08, 0.075, 0.1])
      return
    case 'speed':
      k.ball(YELLOW, [0, -0.49, 0.06], [0.13, 0.107, 0.21]).ball('#e2371f', [0, -0.44, 0.13], [0.085, 0.075, 0.1])
      for (let i = 0; i < 3; i++) k.ball('#ffffff', [side * 0.145, -0.43 + i * 0.07, -0.1 - i * 0.035], [0.03, 0.045, 0.17 - i * 0.025], [0.35 + i * 0.28, -side * 0.35, 0])
      return
    case 'accel':
      k.ball(ORANGE, [0, -0.43, 0.06], [0.13, 0.1, 0.2]).ball('#fff6e2', [0, -0.385, 0.12], [0.085, 0.07, 0.1]).box(INK, [0, -0.505, 0.05], [0.12, 0.04, 0.32])
      for (const z of [-0.08, 0.17]) k.rod('#ffe27a', [0, -0.545, z], 0.056, 0.19, [0, 0, FLAT])
      k.cone(ORANGE, [0, -0.47, -0.24], [0.075, 0.26, 0.075], [-FLAT - 0.15, 0, 0], 8).cone('#ffe27a', [0, -0.47, -0.2], [0.05, 0.2, 0.05], [-FLAT - 0.15, 0, 0], 8)
      return
    case 'power':
      k.ball(STEEL, [0, -0.47, 0.07], [0.165, 0.13, 0.24]).pill('#8a99ad', [0, -0.31, -0.01], 0.14, 0.1).ball('#d8382c', [0, -0.46, 0.2], [0.125, 0.095, 0.125])
      k.add(new THREE.TorusGeometry(0.135, 0.032, 6, 18), GOLD, [0, -0.22, -0.01], 1, [FLAT, 0, 0])
      return
    case 'control':
      k.ball(TEAL, [0, -0.47, 0.06], [0.13, 0.1, 0.205]).ball('#fffdf5', [0, -0.42, 0.13], [0.085, 0.07, 0.1])
      for (const x of [-0.06, 0.06]) for (const z of [-0.05, 0.17]) k.rod('#fffdf5', [x, -0.565, z], 0.042, 0.06)
      for (const z of [-0.01, 0.06]) k.box('#fffdf5', [side * 0.118, -0.46, z], [0.03, 0.12, 0.03], [0.45, 0, 0])
      return
    case 'jump':
      k.ball(VIOLET, [0, -0.4, 0.05], [0.13, 0.095, 0.205]).ball('#fffdf5', [0, -0.35, 0.12], [0.085, 0.07, 0.1]).box('#fffdf5', [0, -0.475, 0.04], [0.2, 0.03, 0.34])
      for (const z of [-0.07, 0.15]) for (let i = 0; i < 2; i++) k.add(new THREE.TorusGeometry(0.066, 0.02, 6, 14), YELLOW, [0, -0.52 - i * 0.05, z], 1, [FLAT + 0.18, 0, 0])
      return
    case 'stamina':
      for (let i = 0; i < 6; i++) k.rod(i % 2 ? '#fffdf5' : LEAF, [0, -0.17 - i * 0.045, 0], 0.112, 0.046)
      k.ball('#fffdf5', [0, -0.49, 0.06], [0.13, 0.107, 0.21]).ball('#ff7fb0', [0, -0.44, 0.13], [0.085, 0.075, 0.1]).box(LEAF, [side * 0.112, -0.47, 0.05], [0.04, 0.05, 0.2])
  }
}

/** ชุดหนึ่งชิ้นสำหรับทำรูปปุ่ม เสื้อวางบนหุ่นเปล่าให้เห็นว่าใส่ตรงไหน */
export function garmentShape(slot: Slot, perk: Perk): THREE.BufferGeometry {
  const k = new Kit()
  if (slot === 'hat') {
    k.join(hat(perk))
    if (perk === 'accel') {
      const spin = new Kit()
      propeller(spin)
      k.join(spin, [0, PROPELLER_Y, 0])
    }
  } else if (slot === 'top') {
    const back = new Kit()
    const cloth = perk === 'speed' ? '#3f8fe0' : '#efe6d6'
    k.ball(cloth, [0, 0.32, 0], [0.35, 0.34, 0.32]).ball(cloth, [0, 0.08, 0], [0.32, 0.2, 0.29]).rod('#c79a6b', [0, 0.68, 0], 0.1, 0.16).ball('#c79a6b', [0, 0.76, 0], [0.1, 0.05, 0.1])
    // เสื้อกล้ามโชว์แขนเปล่า เสื้ออื่นมีแขนเสื้อ
    for (const side of [-1, 1]) k.pill(perk === 'speed' ? '#c79a6b' : cloth, [side * 0.37, 0.42, 0], 0.11, 0.09, [0, 0, side * 0.35])
    top(perk, k, back)
    k.join(back, [0, 0.52, -0.24])
  } else {
    for (const side of [-1, 1]) {
      const one = new Kit()
      shoe(one, perk, side, { shoe: '#fff', trim: '#fff' })
      k.join(one, [side * 0.16, 0, side * 0.12])
    }
  }
  return k.build()
}
/** ของที่อยู่ข้างหลังต้องหันหลังให้ดู */
export const garmentTurn = (slot: Slot, perk: Perk): number => (slot === 'top' && perk !== 'speed' && perk !== 'power' ? 2.6 : slot === 'shoes' ? 0.75 : 0.45)
