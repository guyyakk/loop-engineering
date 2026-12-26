import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { planks } from './clubhouse'
import { Kit, paint, shell, toon, type V3 } from './kit'

/** ห้องนั่งเล่นตอนค่ำ: โซฟายาวบนยกพื้น เบาะกลม จอใหญ่ฉายสนามที่จะลง ไฟราว และของว่าง หันหน้าไปทาง +z */

/** ที่นั่งตามลำดับคนเข้า: คู่กลางโซฟา เบาะหน้า แล้วริมโซฟา */
export const COUCH: readonly V3[] = [[-0.82, 1.2, -0.2], [0.82, 1.2, -0.2], [0, 0.5, 1.05], [-1.65, 0.5, 1.05], [1.65, 0.5, 1.05], [-2.45, 1.2, -0.2], [2.45, 1.2, -0.2]]
const WALL = -3
const INK = '#2b1d2a'
const CREAM = '#fff1d6'
const SOFA = '#4a57b5'
const DARK = '#35408c'
const WOOD = ['#c98a4d', '#8a4f34']
const FLAT = Math.PI / 2

const soft = (k: Kit, color: string, p: V3, [w, h, d]: V3, round = 0.12, r?: V3): Kit => k.add(new RoundedBoxGeometry(w, h, d, 3, round), color, p, 1, r)

export class Lounge {
  readonly group = new THREE.Group()
  private readonly bulbs: THREE.MeshBasicMaterial

  /** view = ภาพสนามเดียวกับที่เห็นผ่านหน้าต่างห้องนั่งรอ */
  constructor(view: THREE.Texture) {
    this.group.add(planks(['#a9683f', '#a06138', '#b37247', '#a5643b'], '#7a4327'), ...this.walls())
    const [lit, ink] = [toon(), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })]
    for (const [cast, parts] of [[true, [this.sofa, this.cushions, this.corners]], [false, [this.wallThings]]] as const) {
      const k = new Kit(18)
      for (const add of parts) add(k)
      const geo = k.build()
      const mesh = new THREE.Mesh(geo, lit)
      mesh.castShadow = cast
      mesh.receiveShadow = true
      this.group.add(mesh, new THREE.Mesh(shell(geo, 0.018), ink))
    }
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.725), new THREE.MeshBasicMaterial({ map: view }))
    screen.position.set(0, 4.02, WALL + 0.19)
    this.group.add(screen, this.glow())

    const lamps = new Kit(10)
    for (const [x, y] of wire()) lamps.ball('#ffffff', [x, y - 0.13, WALL + 0.45], 0.075)
    this.bulbs = new THREE.MeshBasicMaterial({ color: '#ffe9a0' })
    this.group.add(new THREE.Mesh(lamps.build(), this.bulbs))
  }

  /** วอลเปเปอร์รอยเท้าจาง ๆ และแผงไม้ครึ่งล่าง */
  private walls(): THREE.Mesh[] {
    const map = paint(256, 256, (g) => {
      g.fillStyle = '#ffc797'
      g.fillRect(0, 0, 256, 256)
      g.fillStyle = '#fbb983'
      for (const [x, y, turn] of [[64, 64, -0.3], [192, 192, 0.3]]) {
        g.save()
        g.translate(x, y)
        g.rotate(turn)
        for (const [dx, dy, rx, ry] of [[0, 9, 15, 12], [-19, -5, 6, 8], [-7, -16, 6, 8], [7, -16, 6, 8], [19, -5, 6, 8]]) {
          g.beginPath()
          g.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2)
          g.fill()
        }
        g.restore()
      }
    })
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(26, 13 / 3)
    const plane = (y: number, high: number, z: number, material: THREE.MeshLambertMaterialParameters): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(78, high), new THREE.MeshLambertMaterial(material))
      m.position.set(0, y + high / 2, z)
      m.receiveShadow = true
      return m
    }
    return [plane(1.5, 13, WALL, { map }), plane(0, 1.5, WALL + 0.01, { color: '#9c4f3d' }), plane(1.46, 0.13, WALL + 0.02, { color: CREAM }), plane(0, 0.2, WALL + 0.02, { color: '#6d3329' })]
  }

  private sofa(k: Kit): void {
    // ยกพื้นไม้ให้แถวหลังมองข้ามหัวแถวหน้าได้
    k.box(WOOD[0], [0, 0.27, -1.1], [8.8, 0.54, 3]).box(CREAM, [0, 0.46, 0.41], [8.8, 0.07, 0.03])
    soft(k, DARK, [0, 0.78, -0.42], [7, 0.46, 1.34])
    soft(k, DARK, [0, 1.5, -1.22], [7.2, 1.7, 0.4], 0.16)
    for (const x of [-2.45, -0.82, 0.82, 2.45]) {
      soft(k, SOFA, [x, 1.02, -0.36], [1.61, 0.36, 1.32], 0.14)
      soft(k, SOFA, [x, 1.74, -0.93], [1.6, 1.1, 0.4], 0.17, [-0.14, 0, 0])
    }
    for (const side of [-1, 1]) {
      soft(k, SOFA, [side * 3.56, 1.14, -0.4], [0.56, 1.2, 1.5], 0.2)
      soft(k, side < 0 ? '#ffcf3d' : '#ff7a66', [side * 3.12, 1.55, -0.62], [0.68, 0.66, 0.24], 0.1, [-0.2, side * -0.35, side * 0.22])
    }
  }

  private cushions(k: Kit): void {
    const rug = (color: string, wide: number, y: number): Kit => k.add(new THREE.CylinderGeometry(1, 1, 0.02, 56), color, [0, y, 1.35], [wide, 1, wide * 0.42])
    rug('#1f8a80', 4.1, 0.012)
    rug(CREAM, 3.75, 0.022)
    rug('#2aa79a', 3.55, 0.032)
    rug('#ffcf3d', 2.2, 0.042)
    rug('#2aa79a', 2.06, 0.052)
    ;[['#ff7a66', -1.65], ['#ffcf3d', 0], ['#7fd6c2', 1.65]].forEach(([color, x]) => {
      const at = (y: number): V3 => [x as number, y, 1.05]
      k.ball(color, at(0.29), [0.66, 0.25, 0.62]).add(new THREE.TorusGeometry(0.655, 0.03, 6, 44), CREAM, at(0.29), [1, 0.94, 1], [FLAT, 0, 0])
    })
    // ข้าวโพดคั่วกับน้ำส้มวางระหว่างเบาะ
    const [px, pz] = [-0.83, 1.5]
    k.add(new THREE.CylinderGeometry(0.19, 0.14, 0.36, 14), '#e2371f', [px, 0.24, pz])
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      k.box(CREAM, [px + Math.sin(a) * 0.168, 0.24, pz + Math.cos(a) * 0.168], [0.07, 0.355, 0.02], [-0.139, a, 0])
      k.ball('#fff3c4', [px + Math.sin(a) * 0.11, 0.44, pz + Math.cos(a) * 0.11], 0.075)
    }
    k.ball('#ffe9a0', [px, 0.5, pz], 0.1)
    k.add(new THREE.CylinderGeometry(0.115, 0.09, 0.3, 14), '#ffa62b', [0.83, 0.21, 1.5]).rod('#e2371f', [0.87, 0.42, 1.5], 0.018, 0.34, [0, 0, -0.22]).rod(CREAM, [0.83, 0.365, 1.5], 0.118, 0.025)
  }

  private corners(k: Kit): void {
    // โคมไฟตั้งพื้นทางซ้าย ต้นไม้ทางขวา
    k.rod(INK, [-4.75, 1.75, -1.95], 0.045, 3.5).rod(INK, [-4.75, 0.05, -1.95], 0.42, 0.1)
    k.add(new THREE.CylinderGeometry(0.42, 0.78, 0.86, 22), '#fff0b5', [-4.75, 3.5, -1.95]).add(new THREE.TorusGeometry(0.78, 0.035, 6, 30), '#ff9d3c', [-4.75, 3.07, -1.95], 1, [FLAT, 0, 0])
    const [x, z] = [4.85, -1.85]
    k.add(new THREE.CylinderGeometry(0.52, 0.36, 0.86, 18), '#e2553f', [x, 0.43, z]).add(new THREE.TorusGeometry(0.52, 0.06, 6, 30), '#c23f2b', [x, 0.84, z], 1, [FLAT, 0, 0]).rod('#5a3626', [x, 0.84, z], 0.47, 0.06)
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const lean = 0.3 + (i % 3) * 0.24
      const high = 2.75 - (i % 3) * 0.5
      const [sx, sz] = [Math.sin(a), Math.cos(a)]
      k.tube('#3b7d45', [[x, 0.85, z], [x + sx * lean * 0.4, high * 0.62, z + sz * lean * 0.4], [x + sx * lean, high, z + sz * lean]], 0.03)
      k.ball(i % 2 ? '#4aa85c' : '#63c070', [x + sx * (lean + 0.13), high + 0.12, z + sz * (lean + 0.13)], [0.23, 0.42, 0.06], [lean * 1.1, a, 0])
    }
    // ชั้นหนังสือซ้ายสุด เห็นเฉพาะจอกว้าง
    k.box(WOOD[1], [-7.1, 1.7, WALL + 0.28], [2.3, 3.4, 0.5])
    const spines = ['#e2553f', '#ffcf3d', '#2aa79a', '#4a57b5', '#ff8fbf', CREAM]
    for (let row = 0; row < 4; row++) {
      k.box('#5f3322', [-7.1, 0.52 + row * 0.8, WALL + 0.51], [2.08, 0.66, 0.08])
      for (let i = 0; i < 11; i++) {
        if ((i * 7 + row * 5) % 9 === 0) continue
        const high = 0.44 + ((i * 5 + row * 3) % 4) * 0.045
        k.box(spines[(i * 5 + row * 2) % 6], [-8.02 + i * 0.184, 0.2 + row * 0.8 + high / 2, WALL + 0.58], [0.15, high, 0.12])
      }
    }
  }

  private wallThings(k: Kit): void {
    // จอใหญ่กับลำโพงสองข้าง
    soft(k, INK, [0, 4.02, WALL + 0.09], [4.92, 2.04, 0.18], 0.07)
    for (const side of [-1, 1]) {
      soft(k, '#6b4a8f', [side * 2.92, 4.02, WALL + 0.16], [0.6, 1.5, 0.3], 0.08)
      for (const [y, r] of [[3.72, 0.2], [4.36, 0.13]]) k.rod(INK, [side * 2.92, y, WALL + 0.32], r, 0.05, [FLAT, 0, 0]).rod('#b59ad6', [side * 2.92, y, WALL + 0.35], r * 0.55, 0.05, [FLAT, 0, 0])
    }
    // สายไฟราว
    const points = wire()
    points.slice(1).forEach(([x, y], i) => {
      const [x0, y0] = points[i]
      k.rod(INK, [(x + x0) / 2, (y + y0) / 2, WALL + 0.45], 0.014, Math.hypot(x - x0, y - y0), [0, 0, Math.atan2(y - y0, x - x0) + FLAT])
    })
    // กรอบรูปขวามือ: ถ้วยกับเหรียญ
    soft(k, WOOD[1], [4.75, 4.05, WALL + 0.07], [1.35, 1.6, 0.14], 0.04)
    k.box(CREAM, [4.75, 4.05, WALL + 0.15], [1.12, 1.37, 0.03])
    k.cone('#ffc928', [4.75, 4.18, WALL + 0.22], [0.27, 0.5, 0.06], [Math.PI, 0, 0]).rod('#ffc928', [4.75, 3.86, WALL + 0.2], 0.045, 0.24).box('#c23f2b', [4.75, 3.7, WALL + 0.2], [0.42, 0.12, 0.06])
    for (const side of [-1, 1]) k.add(new THREE.TorusGeometry(0.11, 0.03, 6, 16), '#ffc928', [4.75 + side * 0.25, 4.28, WALL + 0.2])
  }

  /** แสงโคมไฟที่ตกบนผนัง */
  private glow(): THREE.Mesh {
    const map = paint(128, 128, (g) => {
      const light = g.createRadialGradient(64, 64, 4, 64, 64, 64)
      light.addColorStop(0, 'rgba(255, 244, 190, .95)')
      light.addColorStop(0.4, 'rgba(255, 226, 140, .5)')
      light.addColorStop(1, 'rgba(255, 214, 120, 0)')
      g.fillStyle = light
      g.fillRect(0, 0, 128, 128)
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
    mesh.position.set(-4.75, 3.4, WALL + 0.03)
    return mesh
  }

  update(clock: number): void {
    this.bulbs.color.setRGB(1, 0.86 + Math.sin(clock * 1.6) * 0.05, 0.5 + Math.sin(clock * 1.6) * 0.1)
  }
}

/** จุดแขวนหลอดไฟบนสายที่ห้อยเป็นช่วง ๆ */
function wire(): [number, number][] {
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40
    return [-9 + t * 18, 5.75 - Math.abs(Math.sin(t * Math.PI * 5)) * 0.5]
  })
}
