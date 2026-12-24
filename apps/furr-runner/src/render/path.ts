import * as THREE from 'three'
import type { CourseInfo } from '../core/course'

const START = -60
const AFTER = 120

/** เส้นกลางถนนในโลก 3 มิติ แปลงพิกัดสนาม (s, x, y) เป็นตำแหน่งจริง */
export class Path {
  readonly first = START
  readonly last: number
  private readonly px: number[] = []
  private readonly py: number[] = []
  private readonly pz: number[] = []
  private readonly th: number[] = []

  constructor(info: CourseInfo) {
    this.last = info.length + AFTER
    let x = 0
    let z = 0
    let heading = 0
    for (let s = START; s <= this.last + 1; s++) {
      const ease = THREE.MathUtils.smoothstep(s, 10, 80)
      this.px.push(x)
      this.pz.push(z)
      this.th.push(heading)
      this.py.push(info.hill * ease * (2.6 * Math.sin(s / 47 + info.seed) + 1.1 * Math.sin(s / 21)))
      heading += info.bend * ease * (0.0055 * Math.sin(s / 66 + info.seed) + 0.0035 * Math.sin(s / 29))
      x += Math.sin(heading)
      z -= Math.cos(heading)
    }
  }
  private at(list: number[], s: number): number {
    const f = Math.max(0, Math.min(list.length - 1.001, s - START))
    const i = Math.floor(f)
    return list[i] + (list[i + 1] - list[i]) * (f - i)
  }
  heading(s: number): number {
    return this.at(this.th, s)
  }
  height(s: number): number {
    return this.at(this.py, s)
  }
  point(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    const h = this.heading(s)
    return out.set(this.at(this.px, s) + Math.cos(h) * x, this.height(s) + y, this.at(this.pz, s) + Math.sin(h) * x)
  }
  /** ความชันของถนน (เรเดียน) */
  pitch(s: number): number {
    return Math.atan2(this.height(s + 0.7) - this.height(s - 0.7), 1.4)
  }
  place(o: THREE.Object3D, s: number, x: number, y = 0): void {
    this.point(s, x, y, o.position)
    o.rotation.set(this.pitch(s), -this.heading(s), 0, 'YXZ')
  }
  /** แผ่นยาวแนบถนน uv: u ขวางถนน v ตามระยะเป็นเมตร */
  strip(s0: number, s1: number, x0: number, x1: number, lift: number): THREE.BufferGeometry {
    const n = Math.max(1, Math.ceil(s1 - s0))
    const pos: number[] = []
    const uv: number[] = []
    const index: number[] = []
    const p = new THREE.Vector3()
    for (let i = 0; i <= n; i++) {
      const s = s0 + ((s1 - s0) * i) / n
      for (const [x, u] of [[x0, 0], [x1, 1]] as const) {
        this.point(s, x, lift, p)
        pos.push(p.x, p.y, p.z)
        uv.push(u, s - s0)
      }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(index)
    geo.computeVertexNormals()
    return geo
  }
}
