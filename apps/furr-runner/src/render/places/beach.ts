import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit } from '../kit'
import { flag, post, star, wedgeBall } from '../props'
import { ease, jagged, ripple, type Locale, type Yard } from './locale'

/** หาดทราย: ทะเลฝั่งซ้าย มะพร้าวกับร่มชายหาดฝั่งขวา เรือหางยาว และเกาะหินปูน */
const LOW = 9
const SEA = -0.72
const BOARDS = ['#ff6b57', '#ffd23f', '#2fb4e8', '#5fd38d', '#ff9ed0']

const coconut = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).tube('#b08a5e', [[0, -0.3, 0], [0.45, 2.2, 0], [1.2, 4.4, 0.1], [2.2, 6.3, 0.1]], 0.27, 0.6)
  // ทางมะพร้าวโค้งห้อย สองท่อนต่อก้าน
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7
    for (const [out, y, tilt, long] of [[0.95, 0.42, 0.12, 1.1], [2.45, -0.2, 0.72, 0.95]] as const) {
      k.ball(i % 2 ? '#3f9f54' : '#5bbb5c', [2.2 + Math.cos(a) * out, 6.4 + y, 0.1 + Math.sin(a) * out], [long, 0.1, 0.36], [0, -a, -tilt])
    }
  }
  for (const [x, z] of [[2.45, 0.35], [2.0, -0.2], [1.95, 0.4]] as const) k.ball('#7a5230', [x, 6.05, z], 0.24)
  return k.build()
}
/** ร่มชายหาดแปดกลีบ กับเตียงผ้าใบสองตัว */
const parasol = (color: string): THREE.BufferGeometry => {
  const k = new Kit(LOW).rod('#fffdf2', [0, 1.3, 0], 0.05, 2.7)
  for (let i = 0; i < 8; i++) k.add(new THREE.ConeGeometry(1.75, 0.8, 2, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? '#ffffff' : color, [0, 2.5, 0])
  for (const x of [-0.95, 0.95]) k.box(color, [x, 0.36, 0.2], [0.72, 0.1, 1.5]).box('#ffffff', [x, 0.7, -0.75], [0.72, 0.1, 0.9], [-0.95, 0, 0]).box('#c8965c', [x, 0.16, 0.2], [0.6, 0.3, 1.2])
  return k.rod('#c8965c', [0, 0.25, 0.3], 0.3, 0.5).build()
}
const board = (k: Kit, x: number, color: string, high: number): void => {
  k.ball(color, [x, high / 2, 0], [0.44, high / 2, 0.11]).ball('#ffffff', [x, high / 2, 0], [0.13, high * 0.46, 0.13])
}
const boards = (): THREE.BufferGeometry => {
  const k = new Kit(12)
  BOARDS.slice(0, 3).forEach((c, i) => board(k, (i - 1) * 0.95, c, 2.5 - i * 0.2))
  return k.box('#a97843', [0, 1.1, 0.12], [3, 0.1, 0.1]).build()
}
/** เรือหางยาวหัวเชิด ผูกผ้าสีที่หัวเรือ */
const longtail = (): THREE.BufferGeometry => {
  const side = new THREE.Shape()
  ;[[-4, 1], [-3.7, 0], [2.6, 0], [4.4, 0.9], [5.7, 2.5], [5.3, 2.6], [3.9, 1.25], [2, 0.95]].forEach(([x, y], i) => side[i ? 'lineTo' : 'moveTo'](x, y))
  const hull = new THREE.ExtrudeGeometry(side, { depth: 1.5, bevelEnabled: false })
  hull.translate(0, -0.25, -0.75)
  const k = new Kit(LOW).add(hull, '#a5602f').box('#ff6b57', [-0.6, 0.62, 0], [6.4, 0.2, 1.56]).box('#e7c089', [-0.8, 0.8, 0], [5.6, 0.1, 1.3])
  for (const x of [-2.6, 0.8]) for (const z of [-0.6, 0.6]) k.rod('#fffdf2', [x, 1.5, z], 0.05, 1.6)
  k.box('#2fb4e8', [-0.9, 2.35, 0], [4.2, 0.12, 1.7])
  ;['#ff4b7d', '#ffd23f', '#5fd38d'].forEach((c, i) => k.tube(c, [[5.1, 2.1 - i * 0.18, 0], [5.3, 1.5 - i * 0.2, 0.2], [5.15 - i * 0.1, 0.9 - i * 0.15, 0.1]], 0.09, 0.6))
  return k.build()
}
/** เกาะหินปูนโผล่จากทะเล มีต้นไม้คลุมยอด */
const isle = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const [x, y, z, w, h] of [[0, 5, 0, 4.4, 11], [4.4, 2.5, 1, 3.2, 7], [-3.8, 1.5, -1, 3, 5.5]] as const) {
    k.ball('#a9ada3', [x, y, z], [w, h, w * 0.9]).ball('#8f958f', [x + w * 0.4, y - h * 0.25, z + 0.6], [w * 0.75, h * 0.7, w * 0.75])
    k.ball('#4f9f5f', [x, y + h * 0.62, z], [w * 0.8, h * 0.42, w * 0.76]).ball('#6fbb68', [x - w * 0.35, y + h * 0.4, z + w * 0.3], [w * 0.55, h * 0.3, w * 0.55])
  }
  return k.ball('#e9fbff', [0, -0.1, 0], [8.6, 0.16, 5.6]).build()
}
const crab = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 1).ball('#ff5f45', [0, 0.32, 0], [0.38, 0.23, 0.28]).ball('#ff8c70', [0, 0.27, 0.16], [0.24, 0.12, 0.14])
  for (const x of [-1, 1]) {
    k.rod('#ff5f45', [x * 0.13, 0.6, 0.1], 0.03, 0.22).ball('#ffffff', [x * 0.13, 0.74, 0.12], 0.09).ball('#2b1d2a', [x * 0.13, 0.75, 0.2], 0.045)
    k.tube('#ff5f45', [[x * 0.32, 0.36, 0.12], [x * 0.52, 0.5, 0.18], [x * 0.5, 0.72, 0.18]], 0.05).ball('#ff4630', [x * 0.44, 0.88, 0.18], [0.1, 0.16, 0.1], [0, 0, x * 0.5]).ball('#ff4630', [x * 0.6, 0.85, 0.18], [0.08, 0.14, 0.09], [0, 0, x * -0.5])
    for (const z of [-0.14, 0.02]) k.rod('#e04a33', [x * 0.42, 0.14, z], 0.035, 0.34, [0, 0, x * 0.7])
  }
  return k.build()
}
const gull = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).ball('#ffffff', [0, 0, 0], [0.17, 0.15, 0.42]).cone('#ffb02e', [0, 0.02, -0.5], [0.04, 0.2, 0.04], [-Math.PI / 2, 0, 0], 6)
  for (const x of [-1, 1]) k.box('#f4f8fb', [x * 0.45, 0.14, 0], [0.72, 0.04, 0.26], [0, 0, x * 0.35]).box('#8c9cab', [x * 1.05, 0.2, 0.03], [0.6, 0.04, 0.2], [0, x * 0.25, x * -0.16])
  return k.build()
}
const starfish = (): THREE.BufferGeometry => new Kit().add(star(), '#ffffff', [0, 0.05, 0], [1, 1, 0.8], [-Math.PI / 2, 0, 0]).build()
const shellfish = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (let i = 0; i < 5; i++) k.ball(i % 2 ? '#ffffff' : '#ffe1d6', [(i - 2) * 0.1, 0.1, -Math.abs(i - 2) * 0.05], [0.07, 0.06, 0.24], [0, (i - 2) * -0.3, 0])
  return k.build()
}
const crest = (): THREE.BufferGeometry => new Kit(LOW).ball('#ffffff', [0, 0, 0], [0.14, 0.02, 1.9]).ball('#ffffff', [0.3, 0, 1.4], [0.1, 0.02, 1.1]).build()

function obstacle(k: Kit, o: Obstacle): void {
  if (o.kind === 'roller') return wedgeBall(k, ['#ff5a4a', '#ffffff', '#ffd23f', '#ffffff', '#2fb4e8', '#ffffff'])
  if (o.kind === 'wall') {
    // แผงกระดานโต้คลื่นปักทราย
    const n = Math.max(1, Math.round((o.w * 2) / 0.92))
    for (let i = 0; i < n; i++) board(k, -o.w + ((i + 0.5) * o.w * 2) / n, BOARDS[(i + o.id) % 5], o.h * (i % 2 ? 0.94 : 1))
    k.box('#e8c37c', [0, 0.14, 0], [o.w * 2, 0.28, o.d * 1.9]).box('#a97843', [0, o.h * 0.55, 0.16], [o.w * 2, 0.11, 0.1])
    return
  }
  // ปราสาททราย
  k.box('#e8c37c', [0, 0.32, 0], [2.4, 0.64, 1.6]).box('#8a5a30', [0, 0.3, -0.8], [0.42, 0.5, 0.06])
  for (const [x, z, r, h] of [[-0.88, -0.45, 0.33, 1.05], [0.88, -0.45, 0.33, 1.05], [-0.88, 0.45, 0.33, 1.05], [0.88, 0.45, 0.33, 1.05], [0, 0.1, 0.46, 1.3]] as const) {
    k.rod('#f3d796', [x, h / 2, z], r, h).cone(r > 0.4 ? '#ff6b57' : '#2fb4e8', [x, h + 0.2, z], [r * 1.15, 0.42, r * 1.15], undefined, 12)
  }
  for (const x of [-0.45, 0, 0.45]) k.box('#f3d796', [x, 0.72, -0.68], [0.2, 0.18, 0.18])
}

function dress({ course, path, rng, group, lit, moves, scatter, spots, rows, clear }: Yard): void {
  // ฝั่งขวาเป็นหาด ฝั่งซ้ายเป็นทะเล จึงย้ายของแต่ละอย่างไปฝั่งของมัน
  const land = (step: number, near: number, far: number, size = 1): ReturnType<Yard['spots']> => spots(step, near, far, () => ({ size: size * (0.85 + rng() * 0.4) })).map((i) => ({ ...i, x: Math.abs(i.x) }))
  const sea = (step: number, near: number, far: number, size = 1): ReturnType<Yard['spots']> => spots(step, near, far, () => ({ size: size * (0.85 + rng() * 0.4) })).map((i) => ({ ...i, x: -Math.abs(i.x) }))
  /** วางบนผิวน้ำ: พื้นใต้น้ำอยู่ต่ำกว่าผิว จึงยกขึ้นเท่าส่วนต่าง */
  const afloat = (items: ReturnType<Yard['spots']>, up = 0): ReturnType<Yard['spots']> => items.map((i) => ({ ...i, lift: SEA - beach.lift(i.s, i.x) + 0.04 + up }))
  scatter(post(), rows(6, 5.75))
  scatter(coconut(), land(7, 9, 60), { shadow: true })
  for (const c of ['#ff6b57', '#ffb02e', '#2fb4e8', '#ff7fb8']) scatter(parasol(c), land(34, 8.6, 20), { shadow: true })
  scatter(boards(), land(46, 8, 12).map((i) => ({ ...i, turn: -0.5 })), { shadow: true })
  scatter(starfish(), [...land(7, 6, 11, 0.8), ...sea(16, 6, 7.6, 0.8)].map((i) => ({ ...i, tint: ['#ff8a5c', '#ff6f91', '#ffb347'][Math.floor(rng() * 3)] })))
  scatter(shellfish(), [...land(4, 5.8, 13), ...sea(7, 5.8, 7.6)])
  scatter(longtail(), afloat(sea(62, 15, 34)).map((i) => ({ ...i, turn: Math.PI / 2 + (rng() - 0.5) * 0.9 })))
  scatter(isle(), afloat(sea(70, 50, 72, 1.15)))
  scatter(crest(), afloat(sea(2.6, 11, 72)).map((i) => ({ ...i, turn: (rng() - 0.5) * 0.3 })), { glow: true })
  // ธงบอกว่าช่วงนี้มีคลื่นซัดข้ามทาง
  scatter(flag('#2fb4e8'), course.zones.filter((z) => z.kind === 'wave' && clear(z.s0, 1)).flatMap((z) => [-1, 1].map((side) => ({ s: z.s0 - 0.4, x: side * 5.5 }))))
  // แนวฟองที่ชายหาด
  const water = (color: string, opacity: number, x0: number, x1: number, lift: number): void => {
    group.add(new THREE.Mesh(path.strip(path.first, path.last, x0, x1, SEA + lift), new THREE.MeshBasicMaterial({ color, opacity, transparent: true })))
  }
  water('#9df0e4', 0.5, -13.5, -8.6, 0.02)
  water('#ffffff', 0.85, -9.35, -8.75, 0.04)
  // นกนางนวลบินวน
  const shape = gull()
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Mesh(shape, lit)
    const s = 20 + (i * course.length) / 8
    const at = path.point(s, i % 3 ? -16 - rng() * 14 : 14, 0)
    const [wide, high, speed, from] = [5 + rng() * 6, 7 + rng() * 5, 0.35 + rng() * 0.25, rng() * 7]
    group.add(bird)
    moves.push((clock) => {
      const a = from + clock * speed
      bird.position.set(at.x + Math.cos(a) * wide, high + Math.sin(a * 1.7) * 0.8, at.z + Math.sin(a) * wide)
      bird.rotation.set(0, -a + Math.PI, Math.sin(a * 2) * 0.25)
    })
  }
}

export const beach: Locale = {
  // ซ้ายลาดลงทะเล ขวาเป็นเนินทราย
  lift: (s, x) => {
    if (x > 0) return ease(x) * (ripple(s, x) + 1.6)
    const t = Math.max(0, Math.min(1, (-x - 6.2) / 6))
    return -2.8 * t * t * (3 - 2 * t)
  },
  shore: -9,
  plot: 5,
  shade: (_x0, x1) => (x1 <= -10 ? '#7fd3cf' : x1 <= -7.4 ? '#dcbc80' : null),
  pave: (g, road, rng) => {
    // ทางเดินไม้กระดาน
    g.fillStyle = road.dark
    g.fillRect(0, 0, 512, 512)
    for (let row = 0; row < 16; row++) {
      g.fillStyle = [road.base, road.light, '#d3a269', road.base][Math.floor(rng() * 4)]
      g.fillRect(0, row * 32 + 2, 512, 28)
      g.fillStyle = road.dark
      g.globalAlpha = 0.35
      for (let i = 0; i < 4; i++) g.fillRect(rng() * 440, row * 32 + 7 + rng() * 18, 40 + rng() * 90, 2)
      g.globalAlpha = 1
      for (const x of [52, 258, 460]) g.fillRect(x, row * 32 + 14, 5, 5)
    }
    jagged(g, road.edge)
  },
  obstacle,
  crowd: crab,
  dress,
}
