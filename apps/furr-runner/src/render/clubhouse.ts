import * as THREE from 'three'
import { ANIMALS } from '../core/animals'
import { teamColor } from './animal-model'
import { hat, shoe } from './garments'
import { Kit, paint, shell, toon, type V3 } from './kit'

/** ห้องนั่งรอแข่งแบบห้องพักนักกีฬาสี: อัฒจันทร์ไม้ ตู้ล็อกเกอร์ หน้าต่างมองเห็นสนาม และมุมแต่งตัวอยู่ถัดไปทางขวา หันหน้าไปทาง +z */

/** ที่นั่ง: ตัวแรกคือผู้เล่นกลางแถวหน้า ที่เหลือเรียงจากที่ของตัวเล็กไปตัวใหญ่ */
export const SEATS: readonly V3[] = [[0, 0.5, 0.85], [-1.6, 0.5, 0.85], [1.6, 0.5, 0.85], [-0.82, 1.32, -0.2], [0.82, 1.32, -0.2], [-2.45, 1.32, -0.2], [2.45, 1.32, -0.2]]
/** กลางแท่นยืนของมุมแต่งตัว */
export const PODIUM: V3 = [13.5, 0.26, 0.4]
const WALL = -3
const WOOD = ['#e3a962', '#d99a54', '#ebb673']
const GREEN = '#2a7d72'
const CREAM = '#fff6e2'
const INK = '#2b1d2a'
const FLAT = Math.PI / 2

/** พื้นไม้กระดานเต็มห้อง */
export function planks(tones: readonly string[], seam: string): THREE.Mesh {
  const map = paint(512, 512, (g) => {
    for (let row = 0; row < 8; row++) {
      const cut = [120, 390, 250, 60, 330, 190, 440, 280][row]
      for (const [from, to, tone] of [[0, cut, row], [cut, 512, row + 2]] as const) {
        g.fillStyle = tones[tone % tones.length]
        g.fillRect(from, row * 64, to - from, 64)
      }
      g.fillStyle = seam
      g.fillRect(0, row * 64, 512, 4)
      g.fillRect(cut, row * 64, 4, 64)
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(26, 11)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(78, 33), new THREE.MeshLambertMaterial({ map }))
  floor.rotation.x = -FLAT
  floor.position.set(4, 0, WALL + 16.5)
  floor.receiveShadow = true
  return floor
}

export class Clubhouse {
  readonly group = new THREE.Group()
  /** ภาพสนามที่เห็นผ่านหน้าต่าง ถ่ายใหม่เมื่อเปลี่ยนด่าน */
  readonly view = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType, samples: 4 })
  private readonly bulbs: THREE.MeshBasicMaterial

  constructor() {
    this.group.add(planks(['#dd9c5c', '#d69252', '#e5a868', '#da9756'], '#b4733f'), ...this.walls())
    const [lit, ink] = [toon(), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })]
    // ของแขวนผนังไม่ทอดเงา ไม่งั้นผนังเป็นปื้นดำของสิ่งที่อยู่นอกจอ
    for (const [cast, parts] of [[true, [this.bleachers, this.clutter, this.dressing]], [false, [this.wallThings]]] as const) {
      const k = new Kit(14)
      for (const add of parts) add(k)
      const geo = k.build()
      const mesh = new THREE.Mesh(geo, lit)
      mesh.castShadow = cast
      mesh.receiveShadow = true
      this.group.add(mesh, new THREE.Mesh(shell(geo, 0.018), ink))
    }

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 2.475), new THREE.MeshBasicMaterial({ map: this.view.texture }))
    glass.position.set(0, 3.95, WALL + 0.03)
    this.group.add(glass, this.numbers(), this.mirror())

    const lamps = new Kit(12)
    for (const [x, y] of [[-1.62, 0.75], [-1.62, 1.55], [-1.62, 2.35], [-1.62, 3.15], [1.62, 0.75], [1.62, 1.55], [1.62, 2.35], [1.62, 3.15], [-0.9, 3.92], [0, 4.05], [0.9, 3.92]] as const) lamps.ball('#ffffff', [PODIUM[0] + x, y, WALL + 0.32], 0.13)
    this.bulbs = new THREE.MeshBasicMaterial({ color: '#fff1b8' })
    this.group.add(new THREE.Mesh(lamps.build(), this.bulbs))
  }

  /** ผนังสองสีแบบโรงเรียน ครึ่งล่างสีเข้มกันเปื้อน */
  private walls(): THREE.Mesh[] {
    const plane = (color: string, y: number, high: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(78, high), new THREE.MeshLambertMaterial({ color }))
      m.position.set(4, y + high / 2, z)
      m.receiveShadow = true
      return m
    }
    return [plane('#b5e3d2', 1.5, 13, WALL), plane(GREEN, 0, 1.5, WALL + 0.01), plane('#ffc928', 1.47, 0.12, WALL + 0.02), plane('#1f5f57', 0, 0.2, WALL + 0.02)]
  }

  private bleachers(k: Kit): void {
    for (const [y, z, colors] of [[0.5, 0.9, 0], [1.32, -0.18, 1]] as const) {
      ;[-0.32, 0, 0.32].forEach((dz, i) => k.box(WOOD[(i + colors) % 3], [0, y - 0.05, z + dz], [7, 0.1, 0.29]))
      k.box(colors ? '#e2553f' : '#2f7fd6', [0, y - 0.3, z + 0.36], [6.8, 0.36, 0.06]).box(CREAM, [0, y - 0.3, z + 0.395], [6.8, 0.07, 0.02])
      for (const x of [-3.35, -1.15, 1.15, 3.35]) k.box('#8a5a34', [x, (y - 0.1) / 2, z], [0.14, y - 0.1, 0.7])
    }
    // พนักหลังแถวบน
    for (const x of [-3.35, 3.35]) k.rod('#8a5a34', [x, 1.1, -0.62], 0.06, 2.2)
    k.rod('#8a5a34', [0, 2.2, -0.62], 0.06, 6.9, [0, 0, FLAT])
  }

  private wallThings(k: Kit): void {
    // กรอบหน้าต่างและม่านม้วน
    for (const y of [2.68, 5.22]) k.box(CREAM, [0, y, WALL + 0.1], [7, 0.16, 0.2])
    for (const x of [-3.4, -1.12, 1.12, 3.4]) k.box(CREAM, [x, 3.95, WALL + 0.09], [x * x > 4 ? 0.18 : 0.1, 2.5, 0.16])
    k.box(CREAM, [0, 2.6, WALL + 0.24], [7.3, 0.1, 0.4])
    // ธงราวสองเส้น
    const colors = ['#ff4b3a', '#ffc928', '#2f7fd6', '#4fb86a', '#ff8fbf']
    for (const [from, to, high] of [[-13, 4, 6.3], [2, 22, 6.55]] as const) {
      const count = Math.round((to - from) / 0.62)
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count
        const y = high - Math.sin(((t * 3) % 1) * Math.PI) * 0.7
        k.cone(colors[i % 5], [from + t * (to - from), y - 0.27, WALL + 0.35], [0.25, 0.5, 0.025], [Math.PI, 0, 0], 3)
      }
    }
    // ลำโพงฮอร์นและนาฬิกา
    k.cone('#8d97a8', [-4.6, 5.1, WALL + 0.5], [0.42, 0.6, 0.42], [-FLAT, 0, 0]).box('#5c6470', [-4.6, 5.1, WALL + 0.14], [0.26, 0.26, 0.26])
    k.rod(INK, [4.6, 5.05, WALL + 0.08], 0.5, 0.12, [FLAT, 0, 0]).rod('#fffdf5', [4.6, 5.05, WALL + 0.12], 0.43, 0.1, [FLAT, 0, 0])
    const now = new Date()
    for (const [angle, long, wide] of [[((now.getHours() % 12) + now.getMinutes() / 60) / 12, 0.2, 0.06], [now.getMinutes() / 60, 0.31, 0.04]] as const) {
      const a = angle * Math.PI * 2
      k.box(INK, [4.6 + (Math.sin(a) * long) / 2, 5.05 + (Math.cos(a) * long) / 2, WALL + 0.19], [wide, long, 0.03], [0, 0, -a])
    }
    // ตู้ล็อกเกอร์สีทีม ตัวละหนึ่งใบ
    ANIMALS.forEach((a, i) => {
      const x = lockerX(i)
      k.box(teamColor(a.id), [x, 1.15, WALL + 0.32], [0.94, 2.3, 0.6])
      for (const y of [1.98, 1.86, 0.42, 0.3]) k.box(INK, [x, y, WALL + 0.625], [0.5, 0.035, 0.02])
      k.box('#f4f1ea', [x + 0.34, 1.05, WALL + 0.65], [0.05, 0.24, 0.06])
    })
    // ถ้วยรางวัลบนตู้
    for (const [x, s, c] of [[-5.2, 1, '#ffc928'], [-6.3, 0.75, '#d5dbe4'], [5.5, 0.85, '#ffc928'], [7.3, 0.7, '#e09a5a']] as const) {
      const at = (y: number, z = 0): V3 => [x, 2.3 + y * s, WALL + 0.32 + z]
      k.box('#6a4430', at(0.07), [0.34 * s, 0.14 * s, 0.3 * s]).rod(c, at(0.24), 0.05 * s, 0.24 * s).cone(c, at(0.52), [0.25 * s, 0.42 * s, 0.25 * s], [Math.PI, 0, 0]).ball(c, at(0.66), [0.25 * s, 0.09 * s, 0.25 * s])
      for (const side of [-1, 1]) k.add(new THREE.TorusGeometry(0.1, 0.028, 6, 14), c, [x + side * 0.25 * s, 2.3 + 0.55 * s, WALL + 0.32], s)
    }
  }

  private clutter(k: Kit): void {
    // กระติกน้ำแข็งงานกีฬาสี ลูกบอล และกรวย
    k.rod('#e2371f', [-4.35, 0.42, 1.5], 0.44, 0.84).rod(CREAM, [-4.35, 0.9, 1.5], 0.47, 0.16).box(CREAM, [-4.35, 1.02, 1.5], [0.34, 0.09, 0.1]).rod(CREAM, [-4.35, 0.26, 1.98], 0.055, 0.18, [FLAT, 0, 0])
    for (let i = 0; i < 3; i++) k.rod(['#7fdcff', '#ffd23f', '#ff8fbf'][i], [-3.72 - (i % 2) * 0.05, 0.08 + i * 0.12, 2.1], 0.1, 0.16, undefined, 1.2)
    k.add(new THREE.SphereGeometry(0.34, 18, 12), '#ff8a2e', [4.35, 0.34, 1.6]).add(new THREE.TorusGeometry(0.342, 0.014, 5, 28), INK, [4.35, 0.34, 1.6], 1, [0.4, 0.5, 0]).add(new THREE.TorusGeometry(0.342, 0.014, 5, 28), INK, [4.35, 0.34, 1.6], 1, [1.9, 0.2, 0])
    for (const [x, z] of [[5.1, 1], [5.55, 1.9]] as const) {
      k.box('#e2371f', [x, 0.04, z], [0.6, 0.08, 0.6]).cone('#ff6a3d', [x, 0.46, z], [0.24, 0.8, 0.24]).add(new THREE.CylinderGeometry(0.115, 0.16, 0.17, 14), CREAM, [x, 0.46, z])
    }
  }

  private dressing(k: Kit): void {
    const [x0, high, z0] = PODIUM
    k.rod('#e2553f', [x0, 0.012, z0], 2.5, 0.024).add(new THREE.TorusGeometry(2.2, 0.06, 5, 48), '#ffc928', [x0, 0.02, z0], [1, 1, 0.4], [FLAT, 0, 0])
    k.add(new THREE.CylinderGeometry(1.06, 1.16, high, 40), CREAM, [x0, high / 2, z0]).add(new THREE.TorusGeometry(1.07, 0.05, 6, 44), '#ffc928', [x0, high - 0.02, z0], 1, [FLAT, 0, 0])
    // กรอบกระจก
    for (const side of [-1, 1]) k.box('#f2b632', [x0 + side * 1.42, 2, WALL + 0.12], [0.2, 3.5, 0.2])
    for (const y of [0.3, 3.7]) k.box('#f2b632', [x0, y, WALL + 0.12], [3.04, 0.2, 0.2])
    // ราวแขวนเสื้อสีทีม
    const rack = x0 - 3
    for (const side of [-1, 1]) k.rod('#5c6470', [rack + side * 0.95, 0.95, -1.5], 0.045, 1.9).rod('#5c6470', [rack + side * 0.95, 0.05, -1.5], 0.05, 0.7, [FLAT, 0, 0])
    k.rod('#5c6470', [rack, 1.9, -1.5], 0.045, 1.95, [0, 0, FLAT])
    ANIMALS.slice(0, 6).forEach((a, i) => {
      const x = rack - 0.75 + i * 0.3
      k.rod(INK, [x, 1.8, -1.5], 0.016, 0.18).box(teamColor(a.id), [x, 1.35, -1.5], [0.12, 0.72, 0.5]).box(teamColor(a.id), [x, 1.6, -1.5], [0.13, 0.22, 0.78]).box(CREAM, [x, 1.28, -1.5], [0.135, 0.1, 0.51])
    })
    // ชั้นวางหมวกและรองเท้าของจริง
    const shelf = x0 + 3.1
    for (const y of [0.55, 1.35, 2.15]) k.box(WOOD[1], [shelf, y, -2.35], [2.1, 0.09, 0.75])
    for (const side of [-1, 1]) k.box('#8a5a34', [shelf + side * 1.05, 1.15, -2.35], [0.1, 2.3, 0.75])
    ;(['power', 'control'] as const).forEach((perk, i) => k.join(hat(perk), [shelf - 0.5 + i, 0.98 + 0.62, -2.35], 0.86, [0, 0.4 - i * 0.7, 0]))
    ;(['accel', 'speed'] as const).forEach((perk, i) => k.join(hat(perk), [shelf - 0.5 + i, 1.78, -2.35], 0.86, [0, 0.4 - i * 0.7, 0]))
    ;(['speed', 'power', 'control'] as const).forEach((perk, i) => {
      for (const side of [-1, 1]) {
        const one = new Kit()
        shoe(one, perk, side, { shoe: CREAM, trim: INK })
        k.join(one, [shelf - 0.66 + i * 0.66 + side * 0.14, 0.6 + 0.6, -2.3])
      }
    })
    // ม่านห้องลองชุด
    const pleats = new THREE.BoxGeometry(2.2, 4.3, 0.1, 44, 1, 1)
    const p = pleats.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 14) * 0.1)
    pleats.computeVertexNormals()
    k.add(pleats, '#e2553f', [x0 + 5.6, 2.2, -2.3]).rod('#f2b632', [x0 + 5.6, 4.4, -2.3], 0.07, 2.9, [0, 0, FLAT])
  }

  /** ป้ายเบอร์บนตู้ วาดรวมในภาพเดียว */
  private numbers(): THREE.Mesh {
    const n = ANIMALS.length
    const map = paint(128 * n, 96, (g) => {
      ANIMALS.forEach((a, i) => {
        g.fillStyle = '#fffdf5'
        g.beginPath()
        g.roundRect(i * 128 + 8, 6, 112, 84, 14)
        g.fill()
        g.fillStyle = INK
        g.font = '600 62px Mitr, sans-serif'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(String(a.bib), i * 128 + 64, 53)
      })
    })
    const pos: number[] = []
    const uv: number[] = []
    const index: number[] = []
    ANIMALS.forEach((_, i) => {
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        pos.push(lockerX(i) - 0.3 + dx * 0.6, 1.32 + dy * 0.44, WALL + 0.63)
        uv.push((i + dx) / n, dy)
      }
      const at = i * 4
      index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2)
    })
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(index)
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true }))
  }

  private mirror(): THREE.Mesh {
    const map = paint(256, 320, (g) => {
      const air = g.createLinearGradient(0, 0, 256, 320)
      air.addColorStop(0, '#dff6ff')
      air.addColorStop(1, '#9cd3e6')
      g.fillStyle = air
      g.fillRect(0, 0, 256, 320)
      g.fillStyle = '#ffffff'
      g.globalAlpha = 0.55
      for (const [x, w] of [[40, 34], [92, 14], [190, 22]]) {
        g.beginPath()
        g.moveTo(x + 90, 0)
        g.lineTo(x + 90 + w, 0)
        g.lineTo(x + w - 60, 320)
        g.lineTo(x - 60, 320)
        g.fill()
      }
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.3), new THREE.MeshBasicMaterial({ map }))
    mesh.position.set(PODIUM[0], 2, WALL + 0.05)
    return mesh
  }

  update(clock: number): void {
    this.bulbs.color.setRGB(1, 0.9 + Math.sin(clock * 2.2) * 0.05, 0.6 + Math.sin(clock * 2.2) * 0.12)
  }
}

/** ตู้ 3 ใบซ้ายหน้าต่าง 4 ใบขวา */
function lockerX(i: number): number {
  return i < 3 ? -6.9 + i * 1 : 4.6 + (i - 3) * 1
}
