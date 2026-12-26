import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit } from '../kit'
import { chick, post } from '../props'
import { dirt, ease, jagged, ripple, type Locale } from './locale'

/** ทุ่งนา: ฟางก้อน ต้นตาล กระท่อม และควาย */
const LOW = 9
const STRAW = ['#efc255', '#e2b040', '#f5d071']
const ROPE = '#c8902c'

const palm = (): THREE.BufferGeometry => {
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
const haystack = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).ball('#e3ab35', [0, 0.7, 0], [1.7, 1.25, 1.7]).cone('#f3c451', [0, 1.95, 0], [1.38, 1.5, 1.38], undefined, 12).rod('#8a6a4c', [0, 2.8, 0], 0.06, 1).build()
export const hut = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) k.rod('#7a5638', [x, 1.5, z], 0.1, 3)
  k.box('#b07c48', [0, 1.1, 0], [3.5, 0.16, 2.9]).box('#d2a468', [0, 1.9, 1.15], [3, 1.5, 0.1]).box('#c4935a', [-1.45, 1.9, 0], [0.1, 1.5, 2.3])
  for (const side of [1, -1]) k.box(side > 0 ? '#c98f3f' : '#b57c33', [0, 3.35, side * 0.95], [4.3, 0.2, 2.3], [side * 0.62, 0, 0])
  k.box('#9a6a3c', [1.1, 0.55, -1.7], [0.7, 0.1, 1.5], [0.75, 0, 0])
  return k.build()
}
const scarecrow = (): THREE.BufferGeometry =>
  new Kit(LOW + 3).rod('#8a6a4c', [0, 1, 0], 0.06, 2).rod('#8a6a4c', [0, 1.45, 0], 0.05, 1.9, [0, 0, Math.PI / 2]).cone('#3f7fd0', [0, 1.2, 0], [0.5, 1, 0.34], undefined, 8)
    .box('#3f7fd0', [0, 1.45, 0], [1.5, 0.24, 0.2]).ball('#f3d79a', [0, 1.95, 0], 0.27).cone('#e0a63a', [0, 2.28, 0], [0.55, 0.4, 0.55], undefined, 10).build()
const buffalo = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 3)
  k.ball('#5b5360', [0, 1.05, 0], [0.62, 0.58, 1.1]).ball('#675e6d', [0, 1.2, 1.2], [0.33, 0.33, 0.45]).ball('#8b7f8c', [0, 1.05, 1.58], [0.24, 0.2, 0.16])
  for (const x of [-0.32, 0.32]) {
    for (const z of [-0.65, 0.65]) k.rod('#4b4450', [x, 0.35, z], 0.13, 0.75)
    k.tube('#cfc5b4', [[x * 0.6, 1.45, 1.1], [x * 2.3, 1.6, 0.95], [x * 2.7, 1.85, 0.6]], 0.09, 0.3).ball('#5b5360', [x * 1.4, 1.28, 1.05], [0.2, 0.08, 0.1])
  }
  return k.build()
}
const egret = (): THREE.BufferGeometry =>
  new Kit(LOW).ball('#ffffff', [0, 0.62, 0], [0.15, 0.17, 0.34], [-0.4, 0, 0]).tube('#ffffff', [[0, 0.7, 0.2], [0, 0.95, 0.34], [0, 1.18, 0.24]], 0.05).ball('#ffffff', [0, 1.22, 0.27], [0.07, 0.07, 0.1])
    .cone('#ffb02e', [0, 1.2, 0.45], [0.03, 0.26, 0.03], [Math.PI / 2, 0, 0], 6).rod('#4a4038', [0.05, 0.24, 0], 0.016, 0.5).rod('#4a4038', [-0.05, 0.24, 0], 0.016, 0.5).build()
const riceTuft = (): THREE.BufferGeometry => {
  const k = new Kit(6)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7
    k.cone(i % 2 ? '#dfe06a' : '#ffffff', [Math.cos(a) * 0.12, 0.34, Math.sin(a) * 0.12], [0.075, 0.8, 0.075], [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], 4)
  }
  return k.build()
}

function obstacle(k: Kit, o: Obstacle): void {
  const width = o.w * 2
  if (o.kind === 'bale') {
    k.add(new THREE.CylinderGeometry(0.87, 0.87, width, 20), STRAW[0], [0, 0.87, 0], 1, [0, 0, Math.PI / 2])
    for (const x of [-0.75, 0, 0.75]) k.add(new THREE.TorusGeometry(0.87, 0.035, 6, 24), ROPE, [x, 0.87, 0], 1, [0, Math.PI / 2, 0])
    for (const side of [-1, 1]) for (const r of [0.62, 0.36, 0.14]) k.add(new THREE.TorusGeometry(r, 0.04, 6, 20), ROPE, [side * o.w, 0.87, 0], 1, [0, Math.PI / 2, 0])
    return
  }
  if (o.kind === 'roller') {
    k.add(new THREE.CylinderGeometry(1, 1, 1.9, 24), STRAW[2], [0, 0, 0], 1, [Math.PI / 2, 0, 0])
    for (const z of [-0.96, 0.96]) {
      for (const r of [0.82, 0.55, 0.28]) k.add(new THREE.TorusGeometry(r, 0.05, 6, 24), ROPE, [0, 0, z])
      k.box('#ff4b3a', [0, 0, z], [1.9, 0.16, 0.05])
    }
    return
  }
  const high = o.h / 3
  const n = Math.max(1, Math.round(width / 1.35))
  for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
    const x = -o.w + ((i + 0.5) * width) / n
    const y = (row + 0.5) * high
    k.box(STRAW[(i + row) % 3], [x, y, 0], [width / n - 0.05, high - 0.04, o.d * 1.9])
    for (const dx of [-0.28, 0.28]) k.box('#b98328', [x + (dx * width) / n, y, 0], [0.05, high - 0.02, o.d * 1.94])
  }
}

export const rice: Locale = {
  lift: (s, x) => ease(x) * ripple(s, x) * 0.9,
  plot: 18,
  paddy: true,
  pave: (g, road, rng) => {
    dirt(g, road, rng)
    jagged(g, road.edge)
  },
  obstacle,
  crowd: chick,
  dress: ({ rng, scatter, spots, rows }) => {
    scatter(post(), rows(6, 5.75))
    const tint = ['#ffd84f', '#f6c638', '#ffe37a', '#c4d84a']
    scatter(riceTuft(), spots(0.3, 6.6, 15, () => ({ tint: tint[Math.floor(rng() * 4)], size: 0.8 + rng() * 0.5 })))
    scatter(riceTuft(), spots(0.55, 14, 34, () => ({ tint: tint[Math.floor(rng() * 4)], size: 1 + rng() * 0.5 })))
    scatter(palm(), spots(8.5, 11, 64), { shadow: true })
    scatter(haystack(), spots(26, 10, 34), { shadow: true })
    scatter(hut(), spots(85, 15, 30, (side) => ({ turn: side > 0 ? -1.4 : 1.4, size: 1.15 })), { shadow: true })
    scatter(scarecrow(), spots(48, 8.6, 13, (side) => ({ turn: side * -0.6 + Math.PI })))
    scatter(buffalo(), spots(70, 11, 24, () => ({ size: 1.25 })))
    scatter(egret(), spots(15, 8, 22, () => ({ size: 1.1 })))
  },
}
