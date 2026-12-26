import * as THREE from 'three'
import { HALF_WIDTH, surf, SURF_PART, type Course, type Zone } from '../core/course'
import { paint } from './kit'
import type { Path } from './path'

/** จุดตามขวางของแผ่นคลื่นนับจากหน้าคลื่น: [ถอยจากหน้าคลื่น, สูงตอนซัดเข้า, สี, ทึบ] */
const CREST = [[3.4, 0.1, '#4fcbe0', 0.72], [1.5, 0.2, '#8be4ee', 0.82], [0.75, 0.42, '#e9fbff', 0.95], [0.2, 0.3, '#ffffff', 1], [0, 0.04, '#ffffff', 0.9]] as const
const SHORE = 9.2

interface Wave { z: Zone; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; rows: number }

/** พื้นพิเศษบนถนน: แผ่นเร่ง สปริง โคลน น้ำแข็ง ทางเลื่อน และคลื่น */
export class Pads {
  readonly group = new THREE.Group()
  /** ลายที่เลื่อนตามเวลา เป็นรอบต่อวินาที */
  private readonly slides: { map: THREE.Texture; rate: number }[] = []
  private readonly waves: Wave[] = []
  private readonly v = new THREE.Vector3()

  constructor(private readonly path: Path, course: Course) {
    const boost = this.chevrons('#12b9f0', '#ffffff', 1.8)
    const rim = new THREE.MeshBasicMaterial({ color: '#0a5f9c' })
    const mud = new THREE.MeshLambertMaterial({ color: course.info.id === 'mist' ? '#6b5349' : '#6e4329', transparent: true, map: mudMap(), alphaTest: 0.4 })
    const ice = new THREE.MeshBasicMaterial({ map: iceMap(), transparent: true })
    const rail = new THREE.MeshLambertMaterial({ color: '#fff6e2' })
    const belts = new Map<number, THREE.Material>()
    for (const z of course.zones) {
      switch (z.kind) {
        case 'boost':
          this.group.add(new THREE.Mesh(path.strip(z.s0 - 0.15, z.s1 + 0.15, z.x0 - 0.15, z.x1 + 0.15, 0.03), rim))
          this.sheet(z, 0.05, 1.6, boost)
          break
        case 'mud':
          this.sheet(z, 0.03, z.s1 - z.s0, mud).receiveShadow = true
          break
        case 'ice':
          this.sheet(z, 0.03, 12, ice)
          break
        case 'belt': {
          const push = z.push ?? 0
          const found = belts.get(push) ?? this.chevrons(push > 0 ? '#1f8f5a' : '#a3304a', push > 0 ? '#7dffb5' : '#ff9aa8', push / 1.6, push < 0)
          belts.set(push, found)
          this.sheet(z, 0.05, 1.6, found)
          for (const x of [z.x0, z.x1]) this.group.add(new THREE.Mesh(path.strip(z.s0, z.s1, x - 0.07, x + 0.07, 0.08), rail))
          break
        }
        case 'wave':
          this.wave(z)
          break
        case 'spring':
          this.spring(z)
      }
    }
  }

  /** แผ่นแนบถนน ลายซ้ำทุก every เมตร */
  private sheet(z: Zone, lift: number, every: number, material: THREE.Material): THREE.Mesh {
    const geo = this.path.strip(z.s0, z.s1, z.x0, z.x1, lift)
    const uv = geo.getAttribute('uv')
    for (let n = 0; n < uv.count; n++) uv.setY(n, uv.getY(n) / every)
    const mesh = new THREE.Mesh(geo, material)
    this.group.add(mesh)
    return mesh
  }

  private chevrons(base: string, mark: string, rate: number, down = false): THREE.Material {
    const map = paint(128, 128, (g) => {
      g.fillStyle = base
      g.fillRect(0, 0, 128, 128)
      g.strokeStyle = mark
      g.lineWidth = 22
      g.lineJoin = 'round'
      g.beginPath()
      g.moveTo(22, down ? 42 : 88)
      g.lineTo(64, down ? 88 : 42)
      g.lineTo(106, down ? 42 : 88)
      g.stroke()
    })
    map.wrapT = THREE.RepeatWrapping
    this.slides.push({ map, rate })
    return new THREE.MeshBasicMaterial({ map })
  }

  private spring(z: Zone): void {
    const pad = new THREE.Group()
    const r = (z.x1 - z.x0) / 2
    for (const [color, radius, high] of [['#2b1d2a', r, 0.1], ['#ff4b3a', r * 0.94, 0.16], ['#ffffff', r * 0.68, 0.2], ['#ff4b3a', r * 0.4, 0.24]] as const) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, high, 28), new THREE.MeshToonMaterial({ color }))
      disc.position.y = high / 2
      pad.add(disc)
    }
    this.path.place(pad, (z.s0 + z.s1) / 2, (z.x0 + z.x1) / 2)
    pad.scale.z = (z.s1 - z.s0) / (z.x1 - z.x0)
    this.group.add(pad)
  }

  private wave(z: Zone): void {
    const rows = Math.ceil(z.s1 - z.s0) + 1
    const cols = CREST.length + 1
    const color: number[] = []
    const index: number[] = []
    const c = new THREE.Color()
    for (let i = 0; i < rows; i++) {
      // หัวท้ายของคลื่นจางลง ไม่เป็นขอบตัด
      const end = i === 0 || i === rows - 1 ? 0 : 1
      for (const [tone, solid] of [['#2bb8d0', 0.9] as const, ...CREST.map(([, , t, a]) => [t, a] as const)]) {
        c.set(tone)
        color.push(c.r, c.g, c.b, solid * end)
      }
      if (i) for (let j = 1; j < cols; j++) {
        const [a, b] = [(i - 1) * cols + j, i * cols + j]
        index.push(a - 1, a, b - 1, a, b, b - 1)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rows * cols * 3), 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
    geo.setIndex(index)
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
    mesh.frustumCulled = false
    this.group.add(mesh)
    this.waves.push({ z, mesh, rows })
  }

  /** time = เวลาในการแข่ง (คลื่นต้องตรงกับกติกา), clock = เวลาของภาพ */
  update(time: number, clock: number, focus: number): void {
    for (const { map, rate } of this.slides) map.offset.y = -(clock * rate) % 1
    for (const { z, mesh, rows } of this.waves) {
      mesh.visible = Math.abs(z.s0 - focus) < 130
      if (!mesh.visible) continue
      const { reach, push } = surf(z, time)
      const turn = time * (z.rate ?? 0) + (z.phase ?? 0)
      const rest = Math.max(0, (turn - Math.floor(turn) - SURF_PART) / (1 - SURF_PART))
      // ช่วงเว้น หน้าคลื่นถอยลงทะเลแล้วกลับมาถึงขอบทางพอดีตอนลูกใหม่เริ่ม
      const front = -HALF_WIDTH + reach * HALF_WIDTH * 2 - Math.sin(rest * Math.PI) * 3
      const swell = push > 0 ? 0.35 + 0.65 * Math.min(1, push / 4) : 0.25
      const pos = mesh.geometry.getAttribute('position')
      for (let i = 0; i < rows; i++) {
        const s = z.s0 + ((z.s1 - z.s0) * i) / (rows - 1)
        const edge = front + (Math.sin(i * 1.1 + clock * 2.2) + Math.sin(i * 2.3 - clock * 1.4)) * 0.14
        this.path.point(s, -SHORE, -0.66, this.v)
        pos.setXYZ(i * (CREST.length + 1), this.v.x, this.v.y, this.v.z)
        CREST.forEach(([behind, high], j) => {
          const x = Math.max(-SHORE, edge - behind)
          // นอกถนนพื้นลาดลงทะเล ผิวน้ำจึงต่ำลงตาม
          const low = Math.max(-0.66, Math.min(0, (x + HALF_WIDTH + 1.2) * 0.22))
          this.path.point(s, x, low + 0.05 + high * swell, this.v)
          pos.setXYZ(i * (CREST.length + 1) + j + 1, this.v.x, this.v.y, this.v.z)
        })
      }
      pos.needsUpdate = true
    }
  }
}

function mudMap(): THREE.Texture {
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

/** น้ำแข็งใส มีแถบสะท้อนแสงเฉียงและรอยร้าว ขอบซ้ายขวาเป็นหิมะ */
function iceMap(): THREE.Texture {
  const map = paint(512, 512, (g) => {
    g.fillStyle = '#7fcdf0'
    g.fillRect(0, 0, 512, 512)
    g.fillStyle = 'rgba(255,255,255,.55)'
    for (const [x, w] of [[-330, 58], [-230, 18], [30, 70], [140, 20], [350, 46]] as const) for (const lift of [-512, 0, 512]) {
      g.beginPath()
      g.moveTo(x + 260, lift)
      g.lineTo(x + 260 + w, lift)
      g.lineTo(x + w - 40, lift + 512)
      g.lineTo(x - 40, lift + 512)
      g.fill()
    }
    g.strokeStyle = 'rgba(60,140,190,.55)'
    g.lineWidth = 4
    for (const [x, y] of [[120, 130], [360, 300], [180, 420]] as const) {
      g.beginPath()
      g.moveTo(x, y)
      for (const [dx, dy] of [[34, 18], [52, 50], [96, 58]] as const) g.lineTo(x + dx, y + dy)
      g.moveTo(x + 34, y + 18)
      g.lineTo(x + 20, y + 58)
      g.stroke()
    }
    g.fillStyle = '#ffffff'
    for (const side of [0, 1]) for (let y = 0; y < 512; y += 32) {
      g.beginPath()
      g.arc(side * 512, y + 16, 17 + (y % 64 ? 9 : 0), 0, 7)
      g.fill()
    }
  })
  map.wrapT = THREE.RepeatWrapping
  return map
}
