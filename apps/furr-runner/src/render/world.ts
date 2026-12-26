import * as THREE from 'three'
import { BACK_FENCE, gapAt, HALF_WIDTH, obstacleX, type Course, type CourseId, type Gap, type Obstacle } from '../core/course'
import type { Trap } from '../core/items'
import { makeRng, type Rng } from '../core/rng'
import { bananaPeel, boxBow, boxSide, melon } from './gadgets'
import { disposeTree, paint, shell, toon } from './kit'
import { Pads } from './pads'
import { Path } from './path'
import { beach } from './places/beach'
import { city } from './places/city'
import { fair } from './places/fair'
import type { Item, Locale, Scatter, Yard } from './places/locale'
import { mist } from './places/mist'
import { rice } from './places/rice'
import { snow } from './places/snow'
import * as props from './props'
import { makeSky } from './sky'
import { THEMES, type Theme } from './theme'

const PLACES: Record<CourseId, Locale> = { rice, beach, fair, snow, mist, city }
const COLUMNS = [-74, -54, -39, -28, -20, -14, -10, -7.4, -5.4, 5.4, 7.4, 10, 14, 20, 28, 39, 54, 74]
const CHUNK = 110
/** สีกล่องไอเทมของแต่ละเลน */
const BOXES = ['#ff5fa2', '#35b6ff', '#4fcf6a', '#a97bff']

export class World {
  readonly group = new THREE.Group()
  readonly path: Path
  readonly theme: Theme
  readonly id: CourseId
  private readonly place: Locale
  private readonly sky: THREE.Mesh
  private readonly far = new THREE.Mesh(new THREE.CircleGeometry(245, 48), new THREE.MeshBasicMaterial())
  private readonly obstacles: { o: Obstacle; view: THREE.Object3D; spin: THREE.Object3D | null }[] = []
  private readonly stars: THREE.InstancedMesh
  private readonly taken = new Set<number>()
  private readonly boxes: THREE.InstancedMesh[] = []
  private readonly opened = new Set<number>()
  private items = false
  /** ของที่วางหรือกลิ้งอยู่บนถนน สร้างเมื่อเจอครั้งแรก */
  private readonly traps = new Map<number, THREE.Mesh>()
  private readonly peel = bananaPeel()
  private readonly ball = melon()
  private readonly pads: Pads
  private readonly crowd: THREE.Object3D[] = []
  /** ของข้างทางที่ขยับเอง */
  private readonly moves: ((clock: number) => void)[] = []
  private readonly eye = new THREE.Vector3()
  private readonly rng: Rng
  private readonly lit = toon()
  private readonly edge = new THREE.MeshBasicMaterial({ color: '#3a2530', side: THREE.BackSide })
  private readonly outlines = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true })
  private readonly variants = new Map<string, THREE.Material>()
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly e = new THREE.Euler()
  private readonly v = new THREE.Vector3()
  private readonly one = new THREE.Vector3()

  constructor(readonly course: Course) {
    this.id = course.info.id
    this.theme = THEMES[this.id]
    this.place = PLACES[this.id]
    this.path = new Path(course.info)
    this.rng = makeRng(course.info.seed * 7 + 1)
    this.sky = makeSky(this.theme, course.info.seed)
    this.group.add(this.sky)
    this.ground()
    this.road()
    this.pads = new Pads(this.path, course)
    this.group.add(this.pads.group)
    this.build()
    this.fence()
    this.gifts()
    this.arches()
    this.scenery()
    this.stars = new THREE.InstancedMesh(props.star(), new THREE.MeshToonMaterial({ color: '#ffd21f', emissive: '#c77a00', emissiveIntensity: 0.55 }), course.stars.length)
    this.stars.frustumCulled = false
    this.group.add(this.stars)
  }

  // ---------- พื้น ----------

  /** sink = ลึกลงไปในหลุม */
  private groundPoint(s: number, x: number, sink: number, out: THREE.Vector3): THREE.Vector3 {
    return this.path.point(s, x, Math.max(this.place.lift(s, x) - sink, this.place.floor ?? -Infinity) - 0.06, out)
  }

  private ground(): void {
    const { path, course, theme, place } = this
    const { pit } = theme
    const columns = place.columns ?? COLUMNS
    const rows: { s: number; sink: number }[] = []
    for (let s = path.first; s <= path.last; s += 2) if (!course.gaps.some((g) => s > g.s0 - 0.6 && s < g.s1 + 0.6)) rows.push({ s, sink: 0 })
    for (const g of course.gaps) rows.push({ s: g.s0, sink: 0 }, { s: g.s0 + 0.25, sink: pit.depth }, { s: g.s1 - 0.25, sink: pit.depth }, { s: g.s1, sink: 0 })
    rows.sort((a, b) => a.s - b.s)

    const pos: number[] = []
    const col: number[] = []
    const c = new THREE.Color()
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const patch = new Map<string, string>()
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]
      const b = rows[i]
      const deep = a.sink > 0 || b.sink > 0
      for (let j = 1; j < columns.length; j++) {
        const x0 = columns[j - 1]
        const x1 = columns[j]
        this.groundPoint(a.s, x0, a.sink, p[0])
        this.groundPoint(a.s, x1, a.sink, p[1])
        this.groundPoint(b.s, x0, b.sink, p[2])
        this.groundPoint(b.s, x1, b.sink, p[3])
        for (const n of [0, 1, 2, 1, 3, 2]) pos.push(p[n].x, p[n].y, p[n].z)
        // นาแบ่งเป็นแปลงมีคันนา ที่อื่นเป็นพื้นหลายเฉด
        const key = `${Math.floor(a.s / place.plot)}:${place.paddy ? Math.floor(j / 2) : j}`
        if (!patch.has(key)) patch.set(key, theme.fields[Math.floor(this.rng() * theme.fields.length)])
        const near = Math.min(Math.abs(x0), Math.abs(x1)) < 7
        const bund = place.paddy && ((Math.floor(a.s) % place.plot) + place.plot) % place.plot < 2
        c.set(deep ? theme.soil : place.shade?.(x0, x1) ?? (bund || near ? theme.bund : (patch.get(key) ?? theme.fields[0])))
        for (let n = 0; n < 6; n++) col.push(c.r, c.g, c.b)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }))
    mesh.receiveShadow = true
    this.group.add(mesh)

    // พื้นไกลสุดสายตาใต้ขอบฉาก: ทุ่ง ทะเล หรือทะเลหมอกบนดอย
    let lowest = Infinity
    for (let s = path.first; s < path.last; s += 5) lowest = Math.min(lowest, path.height(s))
    this.far.position.y = lowest - theme.far[1]
    this.far.rotation.x = -Math.PI / 2
    this.far.material.color.set(theme.far[0])
    this.group.add(this.far)

    const water = new THREE.MeshBasicMaterial({ color: pit.water })
    const foam = new THREE.MeshBasicMaterial({ color: pit.foam, transparent: true, opacity: 0.55 })
    const bank = place.shore ?? -74
    for (const g of course.gaps) {
      this.group.add(new THREE.Mesh(path.strip(g.s0, g.s1, -74, 74, pit.level), water))
      this.group.add(new THREE.Mesh(path.strip(g.s0 + 0.1, g.s0 + 0.55, bank, 74, pit.level + 0.05), foam), new THREE.Mesh(path.strip(g.s1 - 0.5, g.s1 - 0.1, bank, 74, pit.level + 0.05), foam))
    }
  }

  // ---------- ถนน ----------

  private road(): void {
    const { path, course } = this
    const map = paint(512, 512, (g) => this.place.pave(g, this.theme.road, makeRng(5)))
    map.wrapT = THREE.RepeatWrapping
    const material = new THREE.MeshLambertMaterial({ map })
    const cuts = [path.first, ...[...course.gaps].sort((a, b) => a.s0 - b.s0).flatMap((g) => [g.s0, g.s1]), path.last]
    for (let i = 0; i < cuts.length; i += 2) {
      const geo = path.strip(cuts[i], cuts[i + 1], -HALF_WIDTH - 0.3, HALF_WIDTH + 0.3, 0)
      const uv = geo.getAttribute('uv')
      for (let n = 0; n < uv.count; n++) uv.setY(n, (uv.getY(n) + cuts[i]) / 10)
      const mesh = new THREE.Mesh(geo, material)
      mesh.receiveShadow = true
      this.group.add(mesh)
    }
    // แถบเตือนก่อนหลุม
    const teeth = paint(512, 64, (g) => {
      g.fillStyle = '#fffdf2'
      g.fillRect(0, 0, 512, 64)
      g.fillStyle = '#ff4b3a'
      for (let x = 0; x < 512; x += 64) {
        g.beginPath()
        g.moveTo(x, 64)
        g.lineTo(x + 32, 0)
        g.lineTo(x + 64, 64)
        g.fill()
      }
    })
    const warn = new THREE.MeshLambertMaterial({ map: teeth })
    for (const g of course.gaps) {
      const geo = path.strip(g.s0 - 1.1, g.s0, -HALF_WIDTH - 0.3, HALF_WIDTH + 0.3, 0.03)
      const uv = geo.getAttribute('uv')
      for (let n = 0; n < uv.count; n++) uv.setY(n, uv.getY(n) / 1.1)
      this.group.add(new THREE.Mesh(geo, warn))
    }
    // เส้นออกตัวและเส้นชัยลายตาราง
    const check = paint(256, 64, (g) => {
      for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 ? '#2b1d2a' : '#ffffff'
        g.fillRect(x * 32, y * 32, 32, 32)
      }
    })
    for (const [s0, s1] of [[1.1, 2.3], [course.length - 0.8, course.length + 0.8]] as const) {
      const geo = path.strip(s0, s1, -HALF_WIDTH, HALF_WIDTH, 0.035)
      const uv = geo.getAttribute('uv')
      for (let n = 0; n < uv.count; n++) uv.setY(n, uv.getY(n) / (s1 - s0))
      this.group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: check })))
    }
  }

  // ---------- สิ่งกีดขวาง ----------

  private build(): void {
    const groove = new THREE.MeshBasicMaterial({ color: this.theme.road.dark, transparent: true, opacity: 0.65 })
    for (const o of this.course.obstacles) {
      const geo = props.obstacleShape(o, this.place)
      const mesh = new THREE.Mesh(geo, this.lit)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.add(new THREE.Mesh(shell(geo, 0.03), this.edge))
      const view = new THREE.Group()
      view.add(mesh)
      const rolling = o.kind === 'roller'
      if (rolling) {
        mesh.position.y = 1
        // รอยบนถนนบอกแนวที่ลูกกลิ้งวิ่งผ่าน
        this.group.add(new THREE.Mesh(this.path.strip(o.s - 0.55, o.s + 0.55, -o.sway - 1.1, o.sway + 1.1, 0.025), groove))
      }
      this.path.place(view, o.s, o.x)
      this.obstacles.push({ o, view, spin: rolling ? mesh : null })
      this.group.add(view)
    }
  }

  /** รั้วกั้นหลังจุดออกตัว ถอยหลังได้ถึงตรงนี้ */
  private fence(): void {
    const geo = props.obstacleShape({ id: -1, kind: 'wall', s: 0, x: 0, w: HALF_WIDTH + 0.4, d: 0.4, h: 1.15, sway: 0, rate: 0, phase: 0 }, this.place)
    const mesh = new THREE.Mesh(geo, this.lit)
    mesh.castShadow = true
    this.path.place(mesh, BACK_FENCE - 1.1, 0)
    this.group.add(mesh)
  }

  private gifts(): void {
    const rows = this.course.boxes.length / BOXES.length
    const cube = new THREE.BoxGeometry(1, 1, 1)
    this.boxes.push(
      ...BOXES.map((color) => new THREE.InstancedMesh(cube, new THREE.MeshToonMaterial({ map: boxSide(color) }), rows)),
      new THREE.InstancedMesh(boxBow(), this.variant(false, false), this.course.boxes.length),
    )
    for (const mesh of this.boxes) {
      mesh.frustumCulled = false
      mesh.castShadow = true
      this.group.add(mesh)
    }
  }

  // ---------- ซุ้มและกองเชียร์ ----------

  private arches(): void {
    const { course, path, theme } = this
    // ซุ้มออกตัวไม่มีป้าย เพราะจะบังเลขนับถอยหลัง
    for (const [s, text] of [[-2.2, ''], [course.length, 'เส้นชัย']] as const) {
      const arch = new THREE.Group()
      const geo = props.balloonArch(theme.arch)
      const mesh = new THREE.Mesh(geo, theme.night ? this.glow : this.lit)
      mesh.castShadow = true
      arch.add(mesh)
      path.place(arch, s, 0)
      this.group.add(arch)
      if (!text) continue
      const map = paint(1024, 200, (g) => {
        g.fillStyle = '#fffdf5'
        g.beginPath()
        g.roundRect(4, 4, 1016, 192, 40)
        g.fill()
        g.lineWidth = 12
        g.strokeStyle = theme.arch[0]
        g.stroke()
        g.fillStyle = '#2b1d2a'
        g.font = '600 124px Mitr, sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(text, 512, 108)
      })
      const banner = new THREE.MeshBasicMaterial({ map, transparent: true })
      for (const back of [false, true]) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.25), banner)
        plate.position.set(0, 4.35, back ? -0.03 : 0.03)
        plate.rotation.y = back ? Math.PI : 0
        arch.add(plate)
      }
    }
    // กองเชียร์สองข้างทางตอนออกตัวและเข้าเส้น แบ่ง 3 กลุ่มให้กระโดดไม่พร้อมกัน
    const groups: Item[][] = [[], [], []]
    for (const [from, to] of [[-10, 34], [course.length - 46, course.length + 34]]) {
      for (let s = from; s < to; s += 1.05) {
        for (const side of [-1, 1]) for (const row of [0, 1]) {
          if (gapAt(course, s) || this.rng() < 0.18) continue
          groups[Math.floor(this.rng() * 3)].push({ s: s + this.rng() * 0.4, x: side * (6.5 + row * 0.95 + this.rng() * 0.3), size: 0.85 + this.rng() * 0.5, turn: side * -Math.PI / 2 + (this.rng() - 0.5) * 0.7 })
        }
      }
    }
    const fan = this.place.crowd()
    for (const items of groups) {
      const holder = new THREE.Group()
      this.scatter(fan, items, { into: holder })
      this.crowd.push(holder)
      this.group.add(holder)
    }
  }

  // ---------- ฉากข้างทาง ----------

  /** three.js คำนวณ shader ใหม่ทุกครั้งที่วัสดุเดียวสลับไปใช้กับของคนละแบบ ของที่วางซ้ำจึงมีวัสดุของตัวเอง */
  private variant(glow: boolean, tinted: boolean): THREE.Material {
    const key = `${glow}:${tinted}`
    const found = this.variants.get(key) ?? (glow ? this.glow : this.lit).clone()
    this.variants.set(key, found)
    return found
  }

  /** วางรูปทรงเดียวกันหลายที่ แบ่งเป็นช่วงตามระยะเพื่อให้ช่วงที่มองไม่เห็นไม่ถูกวาด */
  private scatter(geo: THREE.BufferGeometry, items: readonly Item[], options: Scatter = {}): void {
    const chunks = new Map<number, Item[]>()
    for (const item of items) {
      const key = Math.floor(item.s / CHUNK)
      const list = chunks.get(key)
      if (list) list.push(item)
      else chunks.set(key, [item])
    }
    const color = new THREE.Color()
    for (const list of chunks.values()) {
      const mesh = new THREE.InstancedMesh(geo, options.material ?? this.variant(options.glow ?? false, list.some((item) => item.tint)), list.length)
      list.forEach((item, i) => {
        this.path.point(item.s, item.x, this.place.lift(item.s, item.x) + (item.lift ?? 0) - 0.04, this.v)
        this.q.setFromEuler(this.e.set(0, -this.path.heading(item.s) + (item.turn ?? 0), 0))
        mesh.setMatrixAt(i, this.m.compose(this.v, this.q, this.one.setScalar(item.size ?? 1)))
        if (item.tint) mesh.setColorAt(i, color.set(item.tint))
      })
      mesh.castShadow = options.shadow ?? false
      ;(options.into ?? this.group).add(mesh)
    }
  }

  private scenery(): void {
    const { course, path, rng, group, lit, glow, moves, eye, place } = this
    const clear = (s: number, margin: number): boolean => !course.gaps.some((g) => s > g.s0 - margin && s < g.s1 + margin)
    const yard: Yard = {
      course, path, rng, group, lit, glow, moves, eye, clear,
      lift: place.lift,
      scatter: (geo, items, options) => this.scatter(geo, items, options),
      spots: (step, near, far, make) => {
        const out: Item[] = []
        for (let s = -40; s < course.length + 90; s += step * (0.6 + rng() * 0.8)) {
          const side = rng() < 0.5 ? -1 : 1
          const item: Item = { s, x: side * (near + rng() ** 1.6 * (far - near)), turn: rng() * 6.28, size: 0.85 + rng() * 0.4, ...make?.(side) }
          if (clear(s, 2.5)) out.push(item)
        }
        return out
      },
      rows: (step, x) => {
        const out: Item[] = []
        for (let s = -36; s < course.length + 60; s += step) if (clear(s, 1)) out.push({ s, x: -x }, { s, x })
        return out
      },
    }
    for (const [color, at] of [['#ff4b3a', (g: Gap) => g.s0 - 0.5], ['#2fbf71', (g: Gap) => g.s1 + 0.5]] as const) {
      this.scatter(props.flag(color), course.gaps.flatMap((g) => [-1, 1].map((side) => ({ s: at(g), x: side * 5.5 }))))
    }
    place.dress(yard)
  }

  // ---------- ระหว่างเล่น ----------

  reset(items: boolean): void {
    this.items = items
    this.taken.clear()
    this.opened.clear()
    this.showTraps([])
    for (const { view } of this.obstacles) view.visible = true
  }
  takeStar(id: number): void {
    this.taken.add(id)
  }
  openBox(id: number): void {
    this.opened.add(id)
  }
  showTraps(traps: readonly Trap[]): void {
    const live = new Set(traps.map((t) => t.id))
    for (const [id, mesh] of this.traps) {
      if (live.has(id)) continue
      mesh.removeFromParent()
      this.traps.delete(id)
    }
    for (const t of traps) {
      let mesh = this.traps.get(t.id)
      if (!mesh) {
        const geo = t.kind === 'banana' ? this.peel : this.ball
        mesh = new THREE.Mesh(geo, this.lit)
        mesh.castShadow = true
        mesh.add(new THREE.Mesh(this.outline(geo), this.edge))
        this.group.add(mesh)
        this.traps.set(t.id, mesh)
      }
      this.path.place(mesh, t.s, t.x, t.kind === 'banana' ? 0.02 : 0.55)
      if (t.kind === 'melon') mesh.rotation.x -= t.s / 0.55
    }
  }
  /** ซ่อนของที่ถูกพังแล้วคืนตำแหน่งให้ทำเศษกระจาย */
  breakObstacle(id: number, time: number, out: THREE.Vector3): void {
    const found = this.obstacles.find(({ o }) => o.id === id)
    if (!found) return
    found.view.visible = false
    this.path.point(found.o.s, obstacleX(found.o, time), found.o.h / 2, out)
  }

  /** time = เวลาในการแข่ง (ขยับลูกกลิ้ง), clock = เวลาจริงของภาพ, focus = ระยะที่กล้องอยู่ */
  update(time: number, clock: number, focus: number, eye: THREE.Vector3): void {
    this.eye.copy(eye)
    this.sky.position.copy(eye)
    this.far.position.x = eye.x
    this.far.position.z = eye.z
    for (const { o, view, spin } of this.obstacles) {
      if (!spin || Math.abs(o.s - focus) > 130) continue
      const x = obstacleX(o, time)
      this.path.place(view, o.s, x)
      spin.rotation.z = -x
    }
    this.course.stars.forEach((s, i) => {
      const show = !this.taken.has(s.id) && s.s > focus - 15 && s.s < focus + 140
      this.path.point(s.s, s.x, s.y + Math.sin(clock * 3 + s.s) * 0.08, this.v)
      this.q.setFromEuler(this.e.set(0, clock * 2.6 + s.s * 0.4, 0))
      this.stars.setMatrixAt(i, this.m.compose(this.v, this.q, this.one.setScalar(show ? 1 : 0)))
    })
    this.stars.instanceMatrix.needsUpdate = true
    const bows = this.boxes[BOXES.length]
    this.course.boxes.forEach((b, i) => {
      const show = this.items && !this.opened.has(b.id) && b.s > focus - 15 && b.s < focus + 140
      this.path.point(b.s, b.x, 0.85 + Math.sin(clock * 3 + b.x) * 0.1, this.v)
      this.q.setFromEuler(this.e.set(0, clock * 1.4 + b.x, 0))
      this.boxes[i % BOXES.length].setMatrixAt(Math.floor(i / BOXES.length), this.m.compose(this.v, this.q, this.one.setScalar(show ? 0.86 : 0)))
      this.v.y += 0.43
      bows.setMatrixAt(i, this.m.compose(this.v, this.q, this.one.setScalar(show ? 1.1 : 0)))
    })
    for (const mesh of this.boxes) mesh.instanceMatrix.needsUpdate = true
    this.pads.update(time, clock, focus)
    this.crowd.forEach((g, i) => (g.position.y = Math.abs(Math.sin(clock * 7 + i * 1.1)) * 0.32))
    for (const move of this.moves) move(clock)
  }

  private outline(geo: THREE.BufferGeometry): THREE.BufferGeometry {
    const found = this.outlines.get(geo) ?? shell(geo, 0.025)
    this.outlines.set(geo, found)
    return found
  }

  dispose(): void {
    for (const geo of [this.peel, this.ball, ...this.outlines.values()]) geo.dispose()
    disposeTree(this.group)
    this.group.removeFromParent()
  }
}
