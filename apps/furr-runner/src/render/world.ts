import * as THREE from 'three'
import { gapAt, HALF_WIDTH, obstacleX, type Course, type CourseId, type Obstacle } from '../core/course'
import { makeRng, type Rng } from '../core/rng'
import { disposeTree, paint, shell, toon } from './kit'
import { Path } from './path'
import * as props from './props'
import { makeSky } from './sky'
import { THEMES, type Theme } from './theme'

/** ของตกแต่งหนึ่งชิ้น: ระยะตามถนน, ซ้ายขวา, ยกสูง, ขนาด, หมุน, สี */
interface Item { s: number; x: number; lift?: number; size?: number; turn?: number; tint?: string }
const COLUMNS = [-74, -54, -39, -28, -20, -14, -10, -7.4, -5.4, 5.4, 7.4, 10, 14, 20, 28, 39, 54, 74]
const CHUNK = 110
const GAP_DEPTH = 6
const WATER = -1.6

export class World {
  readonly group = new THREE.Group()
  readonly path: Path
  readonly theme: Theme
  readonly id: CourseId
  private readonly sky: THREE.Mesh
  private readonly far = new THREE.Mesh(new THREE.CircleGeometry(245, 48), new THREE.MeshBasicMaterial())
  private readonly obstacles: { o: Obstacle; view: THREE.Object3D; spin: THREE.Object3D | null }[] = []
  private readonly stars: THREE.InstancedMesh
  private readonly taken = new Set<number>()
  private readonly boostMaps: THREE.Texture[] = []
  private readonly crowd: THREE.Object3D[] = []
  private readonly wheels: THREE.Object3D[] = []
  private readonly rng: Rng
  private readonly lit = toon()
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
    this.path = new Path(course.info)
    this.rng = makeRng(course.info.seed * 7 + 1)
    this.sky = makeSky(this.theme, course.info.seed)
    this.group.add(this.sky)
    this.ground()
    this.road()
    this.pads()
    this.build()
    this.arches()
    this.scenery()
    this.stars = new THREE.InstancedMesh(props.star(), new THREE.MeshToonMaterial({ color: '#ffd21f', emissive: '#c77a00', emissiveIntensity: 0.55 }), course.stars.length)
    this.stars.frustumCulled = false
    this.group.add(this.stars)
  }

  // ---------- พื้น ----------

  /** ความสูงของพื้นข้างทางเทียบกับถนน */
  private lift(s: number, x: number): number {
    const a = Math.abs(x)
    const k = THREE.MathUtils.smoothstep(a, 6, 46)
    const wave = Math.sin(s * 0.043 + x * 0.06) + Math.sin(s * 0.019 - x * 0.041)
    // ดอย: ขวาเป็นไหล่เขา ซ้ายเป็นหุบที่มีทะเลหมอก
    if (this.id === 'mist') return k * (wave * 1.5 + (x > 0 ? 17 : -15))
    return k * wave * (this.id === 'rice' ? 0.9 : 1.3)
  }

  private groundPoint(s: number, x: number, sink: number, out: THREE.Vector3): THREE.Vector3 {
    return this.path.point(s, x, this.lift(s, x) - 0.06 - sink, out)
  }

  private ground(): void {
    const { path, course, theme } = this
    const rows: { s: number; sink: number }[] = []
    for (let s = path.first; s <= path.last; s += 2) if (!course.gaps.some((g) => s > g.s0 - 0.6 && s < g.s1 + 0.6)) rows.push({ s, sink: 0 })
    for (const g of course.gaps) rows.push({ s: g.s0, sink: 0 }, { s: g.s0 + 0.25, sink: GAP_DEPTH }, { s: g.s1 - 0.25, sink: GAP_DEPTH }, { s: g.s1, sink: 0 })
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
      for (let j = 1; j < COLUMNS.length; j++) {
        const x0 = COLUMNS[j - 1]
        const x1 = COLUMNS[j]
        this.groundPoint(a.s, x0, a.sink, p[0])
        this.groundPoint(a.s, x1, a.sink, p[1])
        this.groundPoint(b.s, x0, b.sink, p[2])
        this.groundPoint(b.s, x1, b.sink, p[3])
        for (const n of [0, 1, 2, 1, 3, 2]) pos.push(p[n].x, p[n].y, p[n].z)
        // นาแบ่งเป็นแปลงมีคันนา ที่อื่นเป็นหญ้าหลายเฉด
        const plot = this.id === 'rice' ? 18 : 6
        const key = `${Math.floor(a.s / plot)}:${this.id === 'rice' ? Math.floor(j / 2) : j}`
        if (!patch.has(key)) patch.set(key, theme.fields[Math.floor(this.rng() * theme.fields.length)])
        const near = Math.min(Math.abs(x0), Math.abs(x1)) < 7
        const bund = this.id === 'rice' && ((((Math.floor(a.s) % plot) + plot) % plot) < 2 || near)
        c.set(deep ? theme.soil : bund || near ? theme.bund : (patch.get(key) ?? theme.fields[0]))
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

    // พื้นไกลสุดสายตาใต้ขอบฉาก: ทุ่ง หรือทะเลหมอกบนดอย
    let lowest = Infinity
    for (let s = path.first; s < path.last; s += 5) lowest = Math.min(lowest, path.height(s))
    this.far.position.y = lowest - (this.id === 'mist' ? 14 : 4)
    this.far.rotation.x = -Math.PI / 2
    this.far.material.color.set(this.id === 'mist' ? '#ffffff' : theme.fields[0])
    this.group.add(this.far)

    const water = new THREE.MeshBasicMaterial({ color: theme.water })
    const foam = new THREE.MeshBasicMaterial({ color: this.id === 'mist' ? '#ffffff' : '#bfeaf2', transparent: true, opacity: 0.55 })
    for (const g of course.gaps) {
      this.group.add(new THREE.Mesh(path.strip(g.s0, g.s1, -74, 74, WATER), water))
      this.group.add(new THREE.Mesh(path.strip(g.s0 + 0.1, g.s0 + 0.55, -74, 74, WATER + 0.05), foam), new THREE.Mesh(path.strip(g.s1 - 0.5, g.s1 - 0.1, -74, 74, WATER + 0.05), foam))
    }
  }

  // ---------- ถนน ----------

  private road(): void {
    const { path, course } = this
    const map = this.roadTexture()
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

  private roadTexture(): THREE.Texture {
    const { road } = this.theme
    const rng = makeRng(5)
    const map = paint(512, 512, (g) => {
      g.fillStyle = road.base
      g.fillRect(0, 0, 512, 512)
      if (this.id === 'mist') {
        // ทางปูหิน แถวละ 7 ก้อน เหลื่อมกัน
        for (let row = 0; row < 8; row++) for (let i = -1; i < 7; i++) {
          g.fillStyle = rng() < 0.45 ? road.light : rng() < 0.5 ? road.dark : road.base
          g.beginPath()
          g.roundRect(30 + i * 68 + (row % 2) * 34, row * 64 + 5, 60, 54, 18)
          g.fill()
        }
      } else {
        for (const x of [128, 256, 384]) {
          g.fillStyle = road.light
          g.globalAlpha = 0.6
          g.fillRect(x - 38, 0, 76, 512)
        }
        g.globalAlpha = 1
        for (let i = 0; i < 260; i++) {
          g.fillStyle = rng() < 0.5 ? road.dark : road.light
          g.beginPath()
          g.ellipse(rng() * 512, 8 + rng() * 496, 2 + rng() * 5, 1.5 + rng() * 2.5, 0, 0, 7)
          g.fill()
        }
        if (this.theme.night) {
          for (let i = 0; i < 70; i++) {
            g.fillStyle = ['#ff4f8b', '#38d0ff', '#ffd23f', '#ffffff'][i % 4]
            g.save()
            g.translate(20 + rng() * 472, 10 + rng() * 490)
            g.rotate(rng() * 6)
            g.fillRect(-5, -3, 10, 6)
            g.restore()
          }
        }
      }
      // ขอบทางหยัก
      for (const side of [0, 1]) {
        g.fillStyle = road.edge
        g.beginPath()
        g.moveTo(side * 512, 0)
        for (let y = 0; y <= 512; y += 32) g.lineTo(side ? 512 - (y % 64 ? 24 : 13) : y % 64 ? 24 : 13, y)
        g.lineTo(side * 512, 512)
        g.fill()
      }
    })
    map.wrapT = THREE.RepeatWrapping
    return map
  }

  private pads(): void {
    const { path, course } = this
    const chevron = paint(128, 128, (g) => {
      g.fillStyle = '#12b9f0'
      g.fillRect(0, 0, 128, 128)
      g.strokeStyle = '#ffffff'
      g.lineWidth = 22
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(22, 88)
      g.lineTo(64, 42)
      g.lineTo(106, 88)
      g.stroke()
    })
    chevron.wrapT = THREE.RepeatWrapping
    this.boostMaps.push(chevron)
    const boost = new THREE.MeshBasicMaterial({ map: chevron })
    const rim = new THREE.MeshBasicMaterial({ color: '#0a5f9c' })
    const mud = new THREE.MeshLambertMaterial({ color: this.id === 'mist' ? '#6b5349' : '#6e4329', transparent: true, map: this.mudTexture(), alphaTest: 0.4 })
    for (const z of course.zones) {
      if (z.kind === 'boost') {
        this.group.add(new THREE.Mesh(path.strip(z.s0 - 0.15, z.s1 + 0.15, z.x0 - 0.15, z.x1 + 0.15, 0.03), rim))
        const geo = path.strip(z.s0, z.s1, z.x0, z.x1, 0.05)
        const uv = geo.getAttribute('uv')
        for (let n = 0; n < uv.count; n++) uv.setY(n, uv.getY(n) / 1.6)
        this.group.add(new THREE.Mesh(geo, boost))
      } else if (z.kind === 'mud') {
        const geo = path.strip(z.s0, z.s1, z.x0, z.x1, 0.03)
        const uv = geo.getAttribute('uv')
        for (let n = 0; n < uv.count; n++) uv.setY(n, uv.getY(n) / (z.s1 - z.s0))
        const mesh = new THREE.Mesh(geo, mud)
        mesh.receiveShadow = true
        this.group.add(mesh)
      } else {
        const pad = new THREE.Group()
        const r = (z.x1 - z.x0) / 2
        const layers = [['#2b1d2a', r, 0.1], ['#ff4b3a', r * 0.94, 0.16], ['#ffffff', r * 0.68, 0.2], ['#ff4b3a', r * 0.4, 0.24]] as const
        for (const [color, radius, high] of layers) {
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, high, 28), new THREE.MeshToonMaterial({ color }))
          disc.position.y = high / 2
          pad.add(disc)
        }
        path.place(pad, (z.s0 + z.s1) / 2, (z.x0 + z.x1) / 2)
        pad.scale.z = (z.s1 - z.s0) / (z.x1 - z.x0)
        this.group.add(pad)
      }
    }
  }

  private mudTexture(): THREE.Texture {
    return paint(256, 512, (g) => {
      const blob = (color: string, grow: number): void => {
        g.fillStyle = color
        for (const [x, y, rx, ry] of [[128, 256, 100, 170], [92, 130, 74, 92], [168, 160, 72, 86], [100, 390, 78, 92], [172, 350, 66, 100], [128, 72, 40, 46], [130, 450, 52, 44]] as const) {
          g.beginPath()
          g.ellipse(x, y, rx * grow, ry * grow, 0, 0, 7)
          g.fill()
        }
      }
      blob('#d8d8d8', 1)
      blob('#ffffff', 0.82)
      g.strokeStyle = '#ececec'
      g.lineWidth = 7
      for (const [x, y, r] of [[95, 150, 24], [165, 250, 30], [100, 360, 27]] as const) {
        g.beginPath()
        g.ellipse(x, y, r, r * 0.55, 0, 0, 7)
        g.stroke()
      }
    })
  }

  // ---------- สิ่งกีดขวาง ----------

  private build(): void {
    const ink = new THREE.MeshBasicMaterial({ color: '#3a2530', side: THREE.BackSide })
    const groove = new THREE.MeshBasicMaterial({ color: this.theme.road.dark, transparent: true, opacity: 0.65 })
    for (const o of this.course.obstacles) {
      const geo = props.obstacleShape(o, this.id)
      const mesh = new THREE.Mesh(geo, this.lit)
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.add(new THREE.Mesh(shell(geo, 0.03), ink))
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
    // ลูกเจี๊ยบเชียร์สองข้างทางตอนออกตัวและเข้าเส้น แบ่ง 3 กลุ่มให้กระโดดไม่พร้อมกัน
    const groups: Item[][] = [[], [], []]
    for (const [from, to] of [[-10, 34], [course.length - 46, course.length + 34]]) {
      for (let s = from; s < to; s += 1.05) {
        for (const side of [-1, 1]) for (const row of [0, 1]) {
          if (gapAt(course, s) || this.rng() < 0.18) continue
          groups[Math.floor(this.rng() * 3)].push({ s: s + this.rng() * 0.4, x: side * (6.5 + row * 0.95 + this.rng() * 0.3), size: 0.85 + this.rng() * 0.5, turn: side * -Math.PI / 2 + (this.rng() - 0.5) * 0.7 })
        }
      }
    }
    const chick = props.chick()
    for (const items of groups) {
      const holder = new THREE.Group()
      this.scatter(chick, items, { into: holder })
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
  private scatter(geo: THREE.BufferGeometry, items: readonly Item[], options: { glow?: boolean; shadow?: boolean; into?: THREE.Object3D } = {}): void {
    const chunks = new Map<number, Item[]>()
    for (const item of items) {
      const key = Math.floor(item.s / CHUNK)
      const list = chunks.get(key)
      if (list) list.push(item)
      else chunks.set(key, [item])
    }
    const color = new THREE.Color()
    for (const list of chunks.values()) {
      const mesh = new THREE.InstancedMesh(geo, this.variant(options.glow ?? false, list.some((item) => item.tint)), list.length)
      list.forEach((item, i) => {
        this.path.point(item.s, item.x, this.lift(item.s, item.x) + (item.lift ?? 0) - 0.04, this.v)
        this.q.setFromEuler(this.e.set(0, -this.path.heading(item.s) + (item.turn ?? 0), 0))
        mesh.setMatrixAt(i, this.m.compose(this.v, this.q, this.one.setScalar(item.size ?? 1)))
        if (item.tint) mesh.setColorAt(i, color.set(item.tint))
      })
      mesh.castShadow = options.shadow ?? false
      ;(options.into ?? this.group).add(mesh)
    }
  }

  /** สุ่มตำแหน่งข้างทาง เว้นหลุมไว้ */
  private spots(step: number, near: number, far: number, make: (side: number) => Partial<Item> = () => ({}), from = -40, to = this.course.length + 90): Item[] {
    const out: Item[] = []
    for (let s = from; s < to; s += step * (0.6 + this.rng() * 0.8)) {
      const side = this.rng() < 0.5 ? -1 : 1
      const item: Item = { s, x: side * (near + this.rng() ** 1.6 * (far - near)), turn: this.rng() * 6.28, size: 0.85 + this.rng() * 0.4, ...make(side) }
      if (!this.course.gaps.some((g) => item.s > g.s0 - 2.5 && item.s < g.s1 + 2.5)) out.push(item)
    }
    return out
  }

  private scenery(): void {
    const { course, id } = this
    const posts: Item[] = []
    for (let s = -36; s < course.length + 60; s += id === 'fair' ? 12 : 6) for (const side of [-1, 1]) if (!course.gaps.some((g) => s > g.s0 - 1 && s < g.s1 + 1)) posts.push({ s, x: side * 5.75 })
    if (id !== 'fair') this.scatter(props.post(id), posts)
    this.scatter(props.flag('#ff4b3a'), course.gaps.flatMap((g) => [-1, 1].map((side) => ({ s: g.s0 - 0.5, x: side * 5.5 }))))
    this.scatter(props.flag('#2fbf71'), course.gaps.flatMap((g) => [-1, 1].map((side) => ({ s: g.s1 + 0.5, x: side * 5.5 }))))

    if (id === 'rice') {
      const tint = ['#ffd84f', '#f6c638', '#ffe37a', '#c4d84a']
      this.scatter(props.riceTuft(), this.spots(0.3, 6.6, 15, () => ({ tint: tint[Math.floor(this.rng() * 4)], size: 0.8 + this.rng() * 0.5 })))
      this.scatter(props.riceTuft(), this.spots(0.55, 14, 34, () => ({ tint: tint[Math.floor(this.rng() * 4)], size: 1 + this.rng() * 0.5 })))
      this.scatter(props.palm(), this.spots(8.5, 11, 64), { shadow: true })
      this.scatter(props.haystack(), this.spots(26, 10, 34), { shadow: true })
      this.scatter(props.hut(), this.spots(85, 15, 30, (side) => ({ turn: side > 0 ? -1.4 : 1.4, size: 1.15 })), { shadow: true })
      this.scatter(props.scarecrow(), this.spots(48, 8.6, 13, (side) => ({ turn: side * -0.6 + Math.PI })))
      this.scatter(props.buffalo(), this.spots(70, 11, 24, () => ({ size: 1.25 })))
      this.scatter(props.egret(), this.spots(15, 8, 22, () => ({ size: 1.1 })))
    } else if (id === 'fair') this.fair(posts)
    else {
      const tea = ['#4f9a55', '#5fae5c', '#78bd62']
      const rows: Item[] = []
      for (let s = -36; s < course.length + 60; s += 1.7) for (const x of [9.5, 12.2, 15, 18, 21.5]) {
        if (Math.sin(s * 0.05) > -0.35 && !course.gaps.some((g) => s > g.s0 - 1.5 && s < g.s1 + 1.5)) rows.push({ s: s + this.rng() * 0.3, x: x + Math.sin(s * 0.1) * 0.5, turn: Math.PI / 2, tint: tea[Math.floor(this.rng() * 3)], size: 0.95 + this.rng() * 0.2 })
      }
      this.scatter(props.teaBush(), rows)
      this.scatter(props.cherry(), this.spots(9, 7.6, 24, () => ({ size: 0.9 + this.rng() * 0.6 })), { shadow: true })
      this.scatter(props.pine(), this.spots(4.2, 13, 68, () => ({ size: 1 + this.rng() * 0.9 })), { shadow: true })
      this.scatter(props.rock(), this.spots(12, 7.2, 30))
      const mist = this.spots(6, 34, 72, () => ({ size: 1 + this.rng() * 1.3 })).map((i) => ({ ...i, x: -Math.abs(i.x), lift: 2 + this.rng() * 3 }))
      this.scatter(props.cloudPuff(), mist, { glow: true })
    }
  }

  private fair(posts: readonly Item[]): void {
    const { course } = this
    this.scatter(props.lampPost(), posts.map((p) => ({ ...p, x: Math.sign(p.x) * 6.1 })))
    const bulbs: Item[] = []
    const wire: number[] = []
    const colors = ['#fff0b0', '#ff8fbf', '#8fe6ff', '#ffd75a', '#b6ff9e']
    /** สายไฟหย่อนระหว่างสองจุด พร้อมหลอดไฟ */
    const string = (s0: number, x0: number, s1: number, x1: number, sag: number, count: number): void => {
      const last = new THREE.Vector3()
      for (let i = 0; i <= count; i++) {
        const t = i / count
        const s = s0 + (s1 - s0) * t
        const x = x0 + (x1 - x0) * t
        const y = 6.2 - Math.sin(t * Math.PI) * sag
        if (i && i < count) bulbs.push({ s, x, lift: y - this.lift(s, x) - 0.12, tint: colors[bulbs.length % 5] })
        this.path.point(s, x, y, this.v)
        if (i) wire.push(last.x, last.y, last.z, this.v.x, this.v.y, this.v.z)
        last.copy(this.v)
      }
    }
    for (let s = -36; s < course.length + 48; s += 12) {
      for (const side of [-1, 1]) string(s, side * 6.1, s + 12, side * 6.1, 0.8, 8)
      const side = (s / 12) % 2 === 0 ? 1 : -1
      string(s, side * 6.1, s + 12, -side * 6.1, 0.5, 11)
    }
    const lines = new THREE.BufferGeometry()
    lines.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3))
    this.group.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#3a2a5a' })))
    const bulb = new THREE.SphereGeometry(0.12, 10, 7)
    bulb.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(bulb.getAttribute('position').count * 3).fill(1), 3))
    this.scatter(bulb, bulbs, { glow: true })

    const awnings = ['#ff4f8b', '#38b6ff', '#ffb02e', '#3fc28a']
    const stalls: Item[][] = awnings.map(() => [])
    for (let s = -30; s < course.length + 60; s += 5.2) for (const side of [-1, 1]) {
      if (this.rng() < 0.3 || course.gaps.some((g) => s > g.s0 - 2.4 && s < g.s1 + 2.4) || s < 40 || Math.abs(s - course.length) < 50) continue
      stalls[Math.floor(this.rng() * 4)].push({ s, x: side * (9 + this.rng() * 1.2), turn: side * -Math.PI / 2, size: 1.05 + this.rng() * 0.15 })
    }
    // ร้านสว่างเหมือนเปิดไฟอยู่
    awnings.forEach((c, i) => this.scatter(props.stall(c), stalls[i], { glow: true }))
    this.scatter(props.balloons(), this.spots(17, 7.4, 8.4), { glow: true })
    this.scatter(props.roundTree(), this.spots(5.5, 15, 62, () => ({ size: 1 + this.rng() * 0.7 })))
    for (const [s, x] of [[150, 40], [470, -42], [course.length - 60, 38], [course.length + 70, -30]] as const) {
      const base = new THREE.Group()
      const wheel = new THREE.Mesh(props.ferrisWheel(), this.glow)
      base.add(wheel, new THREE.Mesh(props.wheelStand(), this.lit))
      this.path.place(base, s, x, 13.5 + this.lift(s, x))
      base.rotation.set(0, -this.path.heading(s) - Math.sign(x) * 0.45, 0)
      base.scale.setScalar(1.12)
      this.wheels.push(wheel)
      this.group.add(base)
    }
  }

  // ---------- ระหว่างเล่น ----------

  reset(): void {
    this.taken.clear()
    for (const { view } of this.obstacles) view.visible = true
  }
  takeStar(id: number): void {
    this.taken.add(id)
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
    for (const map of this.boostMaps) map.offset.y = -(clock * 1.8) % 1
    this.crowd.forEach((g, i) => (g.position.y = Math.abs(Math.sin(clock * 7 + i * 1.1)) * 0.32))
    for (const w of this.wheels) w.rotation.z = clock * 0.18
  }

  dispose(): void {
    disposeTree(this.group)
    this.group.removeFromParent()
  }
}
