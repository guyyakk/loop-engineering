import * as THREE from 'three'
import type { CourseId, Obstacle } from '../core/course'
import { Kit } from './kit'

/** รูปทรงของฉากและสิ่งกีดขวาง ทุกอันวางบนพื้นที่ y = 0 ด้านหน้าสนามคือ -z */
const LOW = 9

export const palm = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  k.tube('#8a6a4c', [[0, 0, 0], [0.12, 2.4, 0], [0.02, 5, 0.1], [0, 7.2, 0]], 0.26, 0.7)
  // ใบตาลเป็นพัดหยัก แผ่ออกรอบยอดเป็นทรงกลม
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4
    const up = -0.7 + (i / 16) * 2
    const out = Math.cos(up)
    const leaf = fan()
    leaf.lookAt(new THREE.Vector3(Math.cos(a + 1.2) * 0.6, 1, Math.sin(a + 1.2) * 0.6))
    k.add(leaf, (['#3f8f4a', '#57a84f', '#2f7d45'] as const)[i % 3], [Math.cos(a) * out * 1.15, 7.45 + Math.sin(up) * 1.15, Math.sin(a) * out * 1.15], 0.95, [Math.sin(a) * (1.3 - up) * 0.75, 0, -Math.cos(a) * (1.3 - up) * 0.75])
  }
  for (let i = 0; i < 5; i++) k.ball('#5b2f3a', [Math.cos(i * 1.25) * 0.42, 6.95, Math.sin(i * 1.25) * 0.42], 0.2)
  return k.build()
}
/** พัดหยักสองด้าน */
function fan(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const r = i % 2 ? 0.72 : 1.12
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false })
}
export const haystack = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).ball('#e3ab35', [0, 0.7, 0], [1.7, 1.25, 1.7]).cone('#f3c451', [0, 1.95, 0], [1.38, 1.5, 1.38], undefined, 12).rod('#8a6a4c', [0, 2.8, 0], 0.06, 1).build()
export const hut = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) k.rod('#7a5638', [x, 1.5, z], 0.1, 3)
  k.box('#b07c48', [0, 1.1, 0], [3.5, 0.16, 2.9]).box('#d2a468', [0, 1.9, 1.15], [3, 1.5, 0.1]).box('#c4935a', [-1.45, 1.9, 0], [0.1, 1.5, 2.3])
  for (const side of [1, -1]) k.box(side > 0 ? '#c98f3f' : '#b57c33', [0, 3.35, side * 0.95], [4.3, 0.2, 2.3], [side * 0.62, 0, 0])
  k.box('#9a6a3c', [1.1, 0.55, -1.7], [0.7, 0.1, 1.5], [0.75, 0, 0])
  return k.build()
}
export const scarecrow = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).rod('#8a6a4c', [0, 1, 0], 0.06, 2).rod('#8a6a4c', [0, 1.45, 0], 0.05, 1.9, [0, 0, Math.PI / 2]).cone('#3f7fd0', [0, 1.2, 0], [0.5, 1, 0.34], undefined, 8)
    .box('#3f7fd0', [0, 1.45, 0], [1.5, 0.24, 0.2]).ball('#f3d79a', [0, 1.95, 0], 0.27).cone('#e0a63a', [0, 2.28, 0], [0.55, 0.4, 0.55], undefined, 10).build()
export const buffalo = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 3)
  k.ball('#5b5360', [0, 1.05, 0], [0.62, 0.58, 1.1]).ball('#675e6d', [0, 1.2, 1.2], [0.33, 0.33, 0.45]).ball('#8b7f8c', [0, 1.05, 1.58], [0.24, 0.2, 0.16])
  for (const x of [-0.32, 0.32]) {
    for (const z of [-0.65, 0.65]) k.rod('#4b4450', [x, 0.35, z], 0.13, 0.75)
    k.tube('#cfc5b4', [[x * 0.6, 1.45, 1.1], [x * 2.3, 1.6, 0.95], [x * 2.7, 1.85, 0.6]], 0.09, 0.3).ball('#5b5360', [x * 1.4, 1.28, 1.05], [0.2, 0.08, 0.1])
  }
  return k.build()
}
export const egret = (): THREE.BufferGeometry =>
  new Kit(LOW).ball('#ffffff', [0, 0.62, 0], [0.15, 0.17, 0.34], [-0.4, 0, 0]).tube('#ffffff', [[0, 0.7, 0.2], [0, 0.95, 0.34], [0, 1.18, 0.24]], 0.05).ball('#ffffff', [0, 1.22, 0.27], [0.07, 0.07, 0.1])
    .cone('#ffb02e', [0, 1.2, 0.45], [0.03, 0.26, 0.03], [Math.PI / 2, 0, 0], 6).rod('#4a4038', [0.05, 0.24, 0], 0.016, 0.5).rod('#4a4038', [-0.05, 0.24, 0], 0.016, 0.5).build()
export const riceTuft = (): THREE.BufferGeometry => {
  const k = new Kit(6)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7
    k.cone(i % 2 ? '#dfe06a' : '#ffffff', [Math.cos(a) * 0.12, 0.34, Math.sin(a) * 0.12], [0.075, 0.8, 0.075], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], 4)
  }
  return k.build()
}

export const pine = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).rod('#6b4a3a', [0, 0.7, 0], 0.22, 1.4)
  ;(['#2c6656', '#35755f', '#3f8468', '#4d9474'] as const).forEach((c, i) => k.cone(c, [0, 1.9 + i * 1.15, 0], [1.7 - i * 0.36, 1.9, 1.7 - i * 0.36], [0, i, 0], 9))
  return k.build()
}
export const cherry = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).tube('#6f4a4a', [[0, 0, 0], [0.15, 1.2, 0.05], [-0.1, 2.3, 0]], 0.2, 0.7).tube('#6f4a4a', [[0.1, 1.5, 0], [0.7, 2.3, 0.2], [1, 2.8, 0.2]], 0.1, 0.6)
  for (const [c, x, y, z, r] of [['#ff9cc0', 0, 3.2, 0, 1.15], ['#ffb3cf', 1, 3, 0.3, 0.85], ['#ff8bb4', -0.95, 2.9, 0.2, 0.85], ['#ffc6da', 0.2, 3.9, -0.2, 0.8], ['#ff9cc0', 0.1, 2.9, -0.9, 0.8]] as const) k.ball(c, [x, y, z], [r, r * 0.8, r])
  return k.build()
}
export const teaBush = (): THREE.BufferGeometry => new Kit(LOW).ball('#ffffff', [0, 0.3, 0], [0.95, 0.5, 0.62]).build()
export const rock = (): THREE.BufferGeometry => new Kit(7).ball('#9d93a0', [0, 0.3, 0], [0.9, 0.62, 0.75], [0.2, 0.5, 0.1]).ball('#b4abb5', [0.5, 0.15, 0.3], [0.45, 0.35, 0.4]).build()
export const cloudPuff = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).ball('#ffffff', [0, 0, 0], [5, 1.7, 3.4]).ball('#ffffff', [3.8, -0.3, 0.6], [3.4, 1.2, 2.6]).ball('#fdf5f7', [-3.9, -0.4, 0.2], [3.6, 1.2, 2.8]).ball('#ffffff', [0.8, 0.9, -0.4], [2.6, 1.2, 2]).build()

export const stall = (color: string): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const x of [-1.5, 1.5]) for (const z of [-0.8, 0.8]) k.rod('#e9ddd0', [x, 1.25, z], 0.06, 2.5)
  k.box(color, [0, 0.5, 0.8], [3.1, 1, 0.12]).box('#f3d9b0', [0, 1.03, 0.45], [3.2, 0.08, 1]).box('#5d3f63', [0, 1.2, -0.85], [3.1, 2.3, 0.08])
  for (let i = 0; i < 8; i++) k.box(i % 2 ? '#fff7ea' : color, [-1.54 + i * 0.44, 2.6, 0.25], [0.44, 0.1, 2.5], [0.24, 0, 0])
  const goods = ['#ff6b57', '#ffd23f', '#5fd38d', '#ff9ed0', '#7fd6ff']
  for (let i = 0; i < 9; i++) k.ball(goods[i % 5], [-1.3 + i * 0.32, 1.2, 0.45 + (i % 2) * 0.2], 0.15)
  return k.build()
}
export const lampPost = (): THREE.BufferGeometry => new Kit(LOW).rod('#5b4470', [0, 3.15, 0], 0.075, 6.3).ball('#5b4470', [0, 0.1, 0], [0.25, 0.14, 0.25]).build()
export const roundTree = (): THREE.BufferGeometry =>
  new Kit(LOW).rod('#4a3550', [0, 1, 0], 0.22, 2).ball('#2f6a63', [0, 3, 0], [1.7, 1.5, 1.7]).ball('#3a7d6e', [0.8, 3.6, 0.4], [1.1, 1, 1.1]).ball('#2a5d5b', [-0.9, 2.6, 0.2], [1.1, 0.9, 1.1]).build()
export const balloons = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 3)
  ;(['#ff5a6b', '#ffd23f', '#4fd1ff', '#ff9ed0', '#8ee07a'] as const).forEach((c, i) => {
    const x = Math.cos(i * 1.26) * 0.5
    const z = Math.sin(i * 1.26) * 0.5
    k.ball(c, [x, 3.2 + (i % 2) * 0.5, z], [0.34, 0.42, 0.34]).tube('#f3e6d8', [[0, 1, 0], [x * 0.4, 2, z * 0.4], [x, 2.8 + (i % 2) * 0.5, z]], 0.012)
  })
  return k.build()
}
/** ชิงช้าสวรรค์ หมุนรอบแกน z จุดศูนย์กลางอยู่ที่ 0 */
export const ferrisWheel = (): THREE.BufferGeometry => {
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
export const wheelStand = (): THREE.BufferGeometry =>
  new Kit(LOW).box('#6a4f93', [-3.2, -6.5, 0], [0.5, 14, 0.5], [0, 0, -0.46]).box('#6a4f93', [3.2, -6.5, 0], [0.5, 14, 0.5], [0, 0, 0.46]).build()

export const chick = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 1).ball('#ffd84a', [0, 0.36, 0], [0.32, 0.36, 0.3]).ball('#ffe27a', [0, 0.72, 0.02], 0.25).cone('#ff8a2e', [0, 0.7, 0.3], [0.07, 0.15, 0.06], [Math.PI / 2, 0, 0], 6)
  for (const x of [-0.1, 0.1]) k.ball('#2b1d2a', [x, 0.78, 0.22], 0.04).ball('#ffc42e', [x * 3.1, 0.42, 0.02], [0.08, 0.18, 0.14], [0, 0, x * 4])
  return k.build()
}
export const flag = (color: string): THREE.BufferGeometry =>
  new Kit(LOW).rod('#fffdf2', [0, 0.95, 0], 0.045, 1.9).cone(color, [0.36, 1.6, 0], [0.26, 0.72, 0.03], [0, 0, -Math.PI / 2], 3).build()
export const post = (id: CourseId): THREE.BufferGeometry =>
  id === 'mist'
    ? new Kit(LOW).rod('#8b6350', [0, 0.45, 0], 0.09, 0.95).ball('#f3e8de', [0, 0.95, 0], 0.11).build()
    : new Kit(LOW).rod('#f6e7bd', [0, 0.4, 0], 0.075, 0.85).rod('#ff5a36', [0, 0.72, 0], 0.08, 0.16).build()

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

const STRAW = ['#efc255', '#e2b040', '#f5d071']
const CRATE = ['#d9914f', '#c67d3e', '#e6a565']

export function obstacleShape(o: Obstacle, id: CourseId): THREE.BufferGeometry {
  const k = new Kit(16)
  const width = o.w * 2
  switch (o.kind) {
    case 'hurdle': {
      const n = 10
      for (let i = 0; i < n; i++) k.box(i % 2 ? '#ffffff' : '#ff4b3a', [-o.w + ((i + 0.5) * width) / n, 0.8, 0], [width / n, 0.24, 0.12])
      for (const x of [-4.9, -1.7, 1.7, 4.9]) k.box('#fff6e2', [x, 0.42, 0.02], [0.13, 0.86, 0.13]).box('#e9d9bd', [x, 0.04, 0.12], [0.16, 0.08, 0.6])
      return k.build()
    }
    case 'bale':
      if (id === 'rice') {
        k.add(new THREE.CylinderGeometry(0.87, 0.87, width, 20), STRAW[0], [0, 0.87, 0], 1, [0, 0, Math.PI / 2])
        for (const x of [-0.75, 0, 0.75]) k.add(new THREE.TorusGeometry(0.87, 0.035, 6, 24), '#c8902c', [x, 0.87, 0], 1, [0, Math.PI / 2, 0])
        for (const side of [-1, 1]) for (const r of [0.62, 0.36, 0.14]) k.add(new THREE.TorusGeometry(r, 0.04, 6, 20), '#c8902c', [side * o.w, 0.87, 0], 1, [0, Math.PI / 2, 0])
      } else if (id === 'fair') {
        for (const x of [-0.62, 0.62]) crate(k, x, 0.45, 1.2, 0.88, 1.5)
        crate(k, 0.05, 1.32, 1.3, 0.86, 1.3)
      } else {
        k.ball('#8f8896', [0, 0.72, 0], [1.25, 0.98, 0.86], [0, 0.3, 0.06]).ball('#a59eaa', [0.45, 1.02, 0.12], [0.72, 0.62, 0.68]).ball('#79b06f', [-0.25, 1.42, 0], [0.78, 0.26, 0.6], [0, 0, 0.14])
      }
      return k.build()
    case 'wall': {
      const rows = id === 'mist' ? 4 : 3
      const high = o.h / rows
      for (let row = 0; row < rows; row++) {
        const y = (row + 0.5) * high
        const n = Math.max(1, Math.round(width / 1.35))
        if (id === 'mist') {
          k.add(new THREE.CylinderGeometry(high * 0.52, high * 0.52, width, 12), row % 2 ? '#9a6a4c' : '#ac7a58', [0, y, 0], 1, [0, 0, Math.PI / 2])
          for (const side of [-1, 1]) k.add(new THREE.CylinderGeometry(high * 0.4, high * 0.4, 0.04, 12), '#f0d2a8', [side * o.w, y, 0], 1, [0, 0, Math.PI / 2])
          continue
        }
        for (let i = 0; i < n; i++) {
          const x = -o.w + ((i + 0.5) * width) / n
          if (id === 'fair') crate(k, x, y, width / n - 0.04, high - 0.03, o.d * 1.9)
          else {
            k.box(STRAW[(i + row) % 3], [x, y, 0], [width / n - 0.05, high - 0.04, o.d * 1.9])
            for (const dx of [-0.28, 0.28]) k.box('#b98328', [x + (dx * width) / n, y, 0], [0.05, high - 0.02, o.d * 1.94])
          }
        }
      }
      return k.build()
    }
    case 'roller':
      if (id === 'rice') {
        k.add(new THREE.CylinderGeometry(1, 1, 1.9, 24), STRAW[2], [0, 0, 0], 1, [Math.PI / 2, 0, 0])
        for (const z of [-0.96, 0.96]) {
          for (const r of [0.82, 0.55, 0.28]) k.add(new THREE.TorusGeometry(r, 0.05, 6, 24), '#c8902c', [0, 0, z])
          k.box('#ff4b3a', [0, 0, z], [1.9, 0.16, 0.05])
        }
      } else {
        const colors = id === 'fair' ? ['#ff4f8b', '#fff7ea', '#38b6ff', '#fff7ea', '#ffd23f', '#fff7ea'] : ['#a59eaa', '#958d9b', '#b1aab6', '#8a8391', '#a59eaa', '#79b06f']
        colors.forEach((c, i) => k.add(new THREE.SphereGeometry(1.02, 6, 16, (i / 6) * Math.PI * 2, Math.PI / 3), c, [0, 0, 0], 1, [Math.PI / 2, 0, 0]))
      }
      return k.build()
  }
}

function crate(k: Kit, x: number, y: number, w: number, h: number, d: number): void {
  k.box(CRATE[0], [x, y, 0], [w * 0.94, h * 0.94, d * 0.94])
  for (const side of [-1, 1]) {
    k.box(CRATE[2], [x, y + side * h * 0.42, 0], [w, h * 0.16, d]).box(CRATE[1], [x + side * w * 0.43, y, 0], [w * 0.14, h * 0.7, d * 0.99])
  }
}
