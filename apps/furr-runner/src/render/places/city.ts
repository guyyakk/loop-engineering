import * as THREE from 'three'
import type { Obstacle } from '../../core/course'
import { Kit, paint } from '../kit'
import type { Path } from '../path'
import type { Item, Locale, Yard } from './locale'

/** ดาดฟ้ากลางเมืองตอนพระอาทิตย์ตก: วิ่งข้ามตึก มีป้ายไฟ แท็งก์น้ำ และรถไฟฟ้า */
const LOW = 9
/** ขอบดาดฟ้า และพื้นเมืองข้างล่าง */
const EDGE = 10.2
const STREET = -20
const STEEL = '#b9c0d2'

/** ตึกหนึ่งหลัง ฐานอยู่ที่ y = 0 หน้าต่างใหญ่เท่ากันทุกตึก uv จึงคิดจากขนาดจริง */
function tower(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d)
  const [uv, normal] = [geo.getAttribute('uv'), geo.getAttribute('normal')]
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(normal.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01)
    else uv.setXY(i, (uv.getX(i) * (Math.abs(normal.getX(i)) > 0.5 ? d : w)) / 8, (uv.getY(i) * h) / 9)
  }
  return geo.translate(0, h / 2, 0)
}
/** ผนังแนวตั้งตามจุด (s, x) จากความสูง top ลงถึง bottom ใช้ทำผนังตึกใต้เท้าและขอบกันตก */
function curtain(path: Path, line: readonly (readonly [number, number])[], top: number, bottom: number): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const p = new THREE.Vector3()
  const last = new THREE.Vector3()
  let along = 0
  line.forEach(([s, x], i) => {
    path.point(s, x, 0, p)
    if (i) along += Math.hypot(p.x - last.x, p.z - last.z)
    last.copy(p)
    for (const y of [top, bottom]) {
      pos.push(p.x, p.y + y, p.z)
      uv.push(along / 8, y / 9)
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}
/** ผนังลายหน้าต่าง กว้าง 8 สูง 9 เมตรต่อแผ่น: lights = เฉพาะบานที่เปิดไฟ */
function windows(rng: Yard['rng']): { map: THREE.Texture; lights: THREE.Texture } {
  const on = Array.from({ length: 12 }, () => rng())
  const draw = (base: string, off: string): THREE.Texture => {
    const map = paint(256, 256, (g) => {
      g.fillStyle = base
      g.fillRect(0, 0, 256, 256)
      on.forEach((n, i) => {
        const [x, y] = [(i % 4) * 64 + 13, Math.floor(i / 4) * 85 + 18]
        g.fillStyle = n < 0.42 ? (n < 0.12 ? '#ffb7dc' : '#ffe08a') : off
        g.fillRect(x, y, 38, 50)
        if (base === '#000000') return
        g.fillStyle = 'rgba(255,255,255,.55)'
        g.fillRect(x - 3, y + 50, 44, 5)
        g.fillStyle = 'rgba(40,24,70,.35)'
        g.fillRect(x + 17, y, 4, 50)
      })
    })
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    return map
  }
  return { map: draw('#f1eaf7', '#5d5596'), lights: draw('#000000', '#000000') }
}
function neon(text: string, color: string): THREE.Material {
  const map = paint(640, 224, (g) => {
    g.fillStyle = '#251a45'
    g.fillRect(0, 0, 640, 224)
    g.shadowColor = color
    g.shadowBlur = 26
    g.strokeStyle = color
    g.lineWidth = 9
    g.beginPath()
    g.roundRect(22, 22, 596, 180, 34)
    g.stroke()
    g.font = '600 112px Mitr, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#ffffff'
    for (let i = 0; i < 2; i++) g.fillText(text, 320, 120, 540)
  })
  return new THREE.MeshBasicMaterial({ map })
}
const signFrame = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).box('#33264f', [0, 3.5, -0.14], [5.9, 2.2, 0.2])
  for (const x of [-2.2, 2.2]) k.rod('#6c6488', [x, 1.5, -0.25], 0.09, 3).rod('#6c6488', [x, 1.5, -1.0], 0.06, 3.3, [0.45, 0, 0])
  return k.build()
}
const tank = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as const) k.rod('#7a7292', [x, 0.7, z], 0.07, 1.4)
  k.add(new THREE.CylinderGeometry(1.15, 1.15, 2.1, 18), STEEL, [0, 2.45, 0]).add(new THREE.ConeGeometry(1.22, 0.5, 18), '#dfe5f2', [0, 3.72, 0])
  for (const y of [1.75, 2.45, 3.15]) k.add(new THREE.TorusGeometry(1.16, 0.045, 5, 22), '#e9eef8', [0, y, 0], 1, [Math.PI / 2, 0, 0])
  return k.build()
}
const planter = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).box('#c4735a', [0, 0.32, 0], [2.2, 0.64, 0.9]).box('#6b4a3a', [0, 0.65, 0], [2, 0.06, 0.7])
  for (const [x, y, r] of [[-0.65, 1, 0.42], [0, 1.2, 0.55], [0.66, 1, 0.44]] as const) k.ball(r > 0.5 ? '#5fc27a' : '#45a867', [x, y, 0], [r, r * 0.95, r * 0.85])
  for (const [x, y] of [[-0.6, 1.36], [0.15, 1.7], [0.75, 1.36]] as const) k.ball('#ff7fb8', [x, y, 0.3], 0.11)
  return k.build()
}
const antenna = (): THREE.BufferGeometry => {
  const k = new Kit(LOW).rod('#5d5680', [0, 2, 0], 0.06, 4)
  for (let i = 0; i < 4; i++) k.rod('#5d5680', [0, 2.6 + i * 0.36, 0], 0.03, 1.7 - i * 0.3, [0, 0, Math.PI / 2])
  return k.ball('#ff4b5c', [0, 4.05, 0], 0.13).build()
}
const dish = (): THREE.BufferGeometry =>
  new Kit(LOW).rod('#7a7292', [0, 0.6, 0], 0.08, 1.2).add(new THREE.SphereGeometry(0.95, 16, 6, 0, Math.PI * 2, 0, 0.95), '#f4f1fb', [0, 1.35, 0.35], 1, [-2.2, 0, 0]).rod('#5d5680', [0, 1.55, -0.1], 0.03, 0.9, [-0.65, 0, 0]).build()
/** ราวตากผ้า */
const laundry = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (const x of [-1.8, 1.8]) k.rod('#8b84a8', [x, 0.95, 0], 0.05, 1.9)
  k.rod('#f4f1fb', [0, 1.82, 0], 0.02, 3.6, [0, 0, Math.PI / 2])
  ;['#ff6b8b', '#ffffff', '#38b6ff', '#ffd23f', '#5fd38d'].forEach((c, i) => k.box(c, [-1.35 + i * 0.68, 1.42 - (i % 2) * 0.08, 0], [0.52, 0.76 + (i % 2) * 0.16, 0.05]))
  return k.build()
}
const coneMark = (): THREE.BufferGeometry =>
  new Kit(LOW).box('#ff7a2e', [0, 0.04, 0], [0.46, 0.08, 0.46]).cone('#ff7a2e', [0, 0.42, 0], [0.18, 0.78, 0.18], undefined, 12).add(new THREE.CylinderGeometry(0.085, 0.125, 0.18, 12), '#ffffff', [0, 0.46, 0]).build()
const pigeon = (): THREE.BufferGeometry => {
  const k = new Kit(LOW + 1).ball('#9aa3bd', [0, 0.36, -0.04], [0.27, 0.27, 0.36], [-0.35, 0, 0]).ball('#8fd0b4', [0, 0.6, 0.18], [0.16, 0.2, 0.15]).ball('#8891ae', [0, 0.8, 0.22], 0.16).cone('#ffb02e', [0, 0.78, 0.42], [0.045, 0.14, 0.045], [Math.PI / 2, 0, 0], 6).box('#6d7694', [0, 0.3, -0.46], [0.26, 0.05, 0.34], [0.2, 0, 0])
  for (const x of [-1, 1]) k.ball('#ff7a2e', [x * 0.09, 0.84, 0.33], 0.045).ball('#7a83a2', [x * 0.24, 0.38, -0.08], [0.08, 0.18, 0.3], [-0.35, 0, 0]).rod('#ff8a8a', [x * 0.1, 0.07, 0], 0.03, 0.16)
  return k.build()
}
const train = (): THREE.BufferGeometry => {
  const k = new Kit(LOW)
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 9.4
    k.box('#f6f4fb', [0, 1.5, z], [2.7, 2.6, 9]).box('#2f3f86', [0, 1.85, z], [2.76, 0.95, 8.4]).box('#ff4f6f', [0, 0.72, z], [2.78, 0.32, 9.02]).box('#d8d4e6', [0, 2.88, z], [2.2, 0.24, 8.4])
    for (const dz of [-3, 0, 3]) k.box('#ffe9a8', [0, 1.88, z + dz], [2.8, 0.62, 1.9])
  }
  return k.build()
}
const pillar = (): THREE.BufferGeometry => new Kit(LOW).box('#8d83aa', [0, 9, 0], [1.4, 18, 1.4]).box('#a197bd', [0, 18.1, 0], [4.4, 0.8, 1.8]).build()

function obstacle(k: Kit, o: Obstacle): void {
  if (o.kind === 'roller') {
    // ล้อยางใหญ่ แกนหมุนอยู่ตามแนวถนน
    k.add(new THREE.TorusGeometry(0.68, 0.36, 12, 28), '#3a3350', [0, 0, 0], [1, 1, 1.5])
    for (const z of [-0.5, 0.5]) k.add(new THREE.TorusGeometry(0.68, 0.05, 6, 28), '#ffffff', [0, 0, z])
    k.add(new THREE.CylinderGeometry(0.4, 0.4, 0.74, 18), '#ffd23f', [0, 0, 0], 1, [Math.PI / 2, 0, 0])
    for (const z of [-0.39, 0.39]) k.box('#ff4f6f', [0, 0, z], [0.66, 0.15, 0.06]).box('#ff4f6f', [0, 0, z], [0.15, 0.66, 0.06])
    return
  }
  if (o.kind === 'bale') {
    // คอยล์ร้อนแอร์
    for (const side of [-1, 1]) {
      const x = side * 0.6
      k.box('#eceff8', [x, 0.78, 0], [1.12, 1.36, 1.2]).box('#c6cce0', [x, 1.5, 0], [1.18, 0.1, 1.26]).box('#6c6488', [x, 0.06, 0], [1, 0.12, 1])
      for (const z of [-0.62, 0.62]) {
        k.add(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 20), '#5a5480', [x, 0.86, z], 1, [Math.PI / 2, 0, 0])
        for (const r of [0.44, 0.26]) k.add(new THREE.TorusGeometry(r, 0.03, 5, 20), '#ffffff', [x, 0.86, z * 1.04])
        for (let i = 0; i < 3; i++) k.box('#b9c0d2', [x, 0.86, z * 1.02], [0.8, 0.12, 0.03], [0, 0, (i * Math.PI) / 3])
      }
    }
    k.tube('#c6cce0', [[-0.5, 1.5, 0.3], [-0.2, 1.75, 0.3], [0.25, 1.75, 0.3], [0.5, 1.5, 0.3]], 0.07)
    return
  }
  // แผงกั้นลายเหลืองดำ มีไฟกะพริบบนหัว
  const n = Math.max(2, Math.round((o.w * 2) / 0.55))
  const step = (o.w * 2) / n
  for (const [y, high] of [[o.h * 0.3, o.h * 0.42], [o.h * 0.76, o.h * 0.42]]) for (let i = 0; i < n; i++) {
    k.box((i + (y > o.h / 2 ? 1 : 0)) % 2 ? '#3a3350' : '#ffd23f', [-o.w + (i + 0.5) * step, y, 0], [step, high, o.d * 1.3])
  }
  for (let x = -o.w + 0.25; x <= o.w - 0.2; x += Math.max(1, (o.w * 2 - 0.5) / Math.max(1, Math.round((o.w * 2) / 2.6)))) {
    k.box('#8d83aa', [x, o.h / 2, 0], [0.16, o.h, o.d * 1.7]).ball('#ff7a2e', [x, o.h + 0.12, 0], 0.17)
  }
}

function dress({ course, path, rng, group, lit, moves, scatter, spots, rows, clear }: Yard): void {
  scatter(coneMark(), rows(6, 5.75))
  const { map, lights } = windows(rng)
  const wall = new THREE.MeshLambertMaterial({ map, emissiveMap: lights, emissive: '#ffffff', emissiveIntensity: 0.85, side: THREE.DoubleSide })
  const add = (geo: THREE.BufferGeometry, material: THREE.Material): void => {
    group.add(new THREE.Mesh(geo, material))
  }
  // ตึกที่วิ่งอยู่ข้างบน: ผนังสองข้าง ผนังหัวท้ายตรงช่องว่าง และขอบกันตก
  const rim = new THREE.MeshLambertMaterial({ color: '#d3cbe6', side: THREE.DoubleSide })
  const cuts = [path.first, ...[...course.gaps].sort((a, b) => a.s0 - b.s0).flatMap((g) => [g.s0, g.s1]), path.last]
  for (let i = 0; i < cuts.length; i += 2) {
    const [a, b] = [cuts[i], cuts[i + 1]]
    const n = Math.max(1, Math.ceil((b - a) / 3))
    for (const side of [-1, 1]) {
      const line = (x: number): (readonly [number, number])[] => Array.from({ length: n + 1 }, (_, j) => [a + ((b - a) * j) / n, side * x] as const)
      add(curtain(path, line(EDGE + 0.16), 0, STREET), wall)
      for (const x of [EDGE - 0.3, EDGE + 0.18]) add(curtain(path, line(x), 0.75, -0.3), rim)
      add(path.strip(a, b, side > 0 ? EDGE - 0.3 : -EDGE - 0.18, side > 0 ? EDGE + 0.18 : -EDGE + 0.3, 0.75), rim)
    }
    for (const s of [a - 0.3, b + 0.3]) add(curtain(path, [-EDGE - 0.16, -5, 0, 5, EDGE + 0.16].map((x) => [s, x] as const), -0.1, STREET), wall)
  }
  // ตึกรอบ ๆ ยิ่งไกลยิ่งสูง
  const tint = ['#ffffff', '#ffd9e8', '#d9dcff', '#ffe7c9', '#cfeef2', '#e6d3ff']
  // ฝั่งขวาเว้นที่ให้รางรถไฟฟ้า
  const around = (step: number, near: number, far: number): Item[] => spots(step, near, far, () => ({ size: 0.9 + rng() * 0.25, turn: (rng() - 0.5) * 0.24, tint: tint[Math.floor(rng() * tint.length)] })).map((i) => ({ ...i, x: i.x > 0 ? i.x + 7.5 : i.x }))
  for (const [w, h, d, step, near, far] of [[11, 13, 12, 26, 18, 24], [12, 22, 13, 24, 19, 34], [14, 31, 13, 24, 34, 52], [13, 40, 15, 26, 44, 66], [17, 52, 16, 34, 56, 74], [9, 62, 9, 70, 52, 72]]) scatter(tower(w, h, d), around(step, near, far), { material: wall })

  // ของบนดาดฟ้า ชิดขอบ ไม่ขวางกองเชียร์
  const top = (step: number, near = 8.4, far = 9.2): Item[] => spots(step, near, far, (side) => ({ size: 0.9 + rng() * 0.25, turn: side * -Math.PI / 2 }))
  scatter(tank(), top(44), { shadow: true })
  scatter(planter(), top(15, 8.8, 9.3), { shadow: true })
  scatter(dish(), top(40))
  scatter(laundry(), top(38, 8.4, 9))
  const signs: Item[] = []
  for (let s = 26, side = 1; s < course.length + 60; s += 24 + rng() * 14, side = -side) if (clear(s, 3)) signs.push({ s, x: side * 9, turn: side * -0.55 })
  scatter(signFrame(), signs)
  // เสาอากาศไม่บังป้ายไฟ
  scatter(antenna(), top(30, 8.6, 9.6).filter((i) => signs.every((o) => o.x * i.x < 0 || Math.abs(o.s - i.s) > 6)))
  const board = new THREE.PlaneGeometry(5.6, 1.96).translate(0, 3.5, 0)
  ;([['ก๋วยเตี๋ยว', '#ff4f8b'], ['ชานมไข่มุก', '#38d0ff'], ['คาราโอเกะ', '#b98aff'], ['หมูกระทะ', '#ff8a2e'], ['ตลาดโต้รุ่ง', '#ffd23f'], ['โรงแรม', '#4fe0a0']] as const).forEach(([text, color], i, all) => {
    scatter(board, signs.filter((_, n) => n % all.length === i), { material: neon(text, color) })
  })

  // รถไฟฟ้าวิ่งสวนอยู่ข้างทาง
  const [track, deck] = [15.6, -1.4]
  add(path.strip(path.first, path.last, track - 2, track + 2, deck), new THREE.MeshLambertMaterial({ color: '#a197bd', side: THREE.DoubleSide }))
  for (const x of [track - 2, track + 2]) add(curtain(path, Array.from({ length: Math.ceil((path.last - path.first) / 4) }, (_, i) => [path.first + i * 4, x] as const), deck + 0.55, deck - 0.8), rim)
  scatter(pillar(), Array.from({ length: Math.floor((course.length + 120) / 18) }, (_, i) => ({ s: i * 18 - 30, x: track })))
  const cars = new THREE.Mesh(train(), lit)
  group.add(cars)
  const loop = course.length + 170
  moves.push((clock) => path.place(cars, course.length + 95 - ((clock * 24) % loop), track, deck))

  // ไฟแดงบนยอดเสากะพริบ
  const beacons = new Kit(7).ball('#ffffff', [0, 0, 0], 0.3).build()
  const blink = new THREE.Group()
  scatter(beacons, spots(14, 24, 70, () => ({ size: 1 })).map((i) => ({ ...i, lift: 24 + rng() * 30, tint: '#ff4b5c' })), { glow: true, into: blink })
  group.add(blink)
  moves.push((clock) => (blink.visible = clock % 1.4 < 0.8))
}

export const city: Locale = {
  // ดาดฟ้าเรียบแล้วตกลงไปที่ถนนข้างล่าง
  lift: (_s, x) => (Math.abs(x) <= EDGE + 0.05 ? 0 : STREET),
  floor: STREET,
  columns: [-74, -54, -39, -28, -20, -14, -EDGE - 0.1, -EDGE, -7.4, -5.4, 5.4, 7.4, EDGE, EDGE + 0.1, 14, 20, 28, 39, 54, 74],
  plot: 9,
  shade: (x0, x1) => (Math.max(Math.abs(x0), Math.abs(x1)) <= EDGE ? (Math.max(Math.abs(x0), Math.abs(x1)) > 7.5 ? '#9a92b4' : '#a79fc0') : null),
  pave: (g, road, rng) => {
    g.fillStyle = road.base
    g.fillRect(0, 0, 512, 512)
    // แผ่นคอนกรีต
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = rng() < 0.5 ? road.light : road.base
      g.fillRect(x * 128 + 2, y * 128 + 2, 124, 124)
    }
    for (let i = 0; i < 26; i++) {
      g.fillStyle = road.dark
      g.globalAlpha = 0.12 + rng() * 0.16
      g.beginPath()
      g.ellipse(rng() * 512, 30 + rng() * 452, 8 + rng() * 30, 5 + rng() * 14, rng() * 3, 0, 7)
      g.fill()
    }
    g.globalAlpha = 0.8
    g.fillStyle = '#ffffff'
    for (const x of [171, 341]) for (const y of [40, 296]) g.fillRect(x - 4, y, 8, 130)
    g.globalAlpha = 1
    for (const x of [0, 494]) {
      g.fillStyle = road.edge
      g.fillRect(x, 0, 18, 512)
      g.fillStyle = '#3a3350'
      for (let y = 0; y < 512; y += 64) {
        g.beginPath()
        g.moveTo(x, y + 32)
        g.lineTo(x + 18, y + 8)
        g.lineTo(x + 18, y + 38)
        g.lineTo(x, y + 62)
        g.fill()
      }
    }
  },
  obstacle,
  crowd: pigeon,
  dress,
}
