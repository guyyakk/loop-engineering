import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { TrailId } from '../core/shop'
import { Particles, type Motion } from './particles'

type Loose = Exclude<TrailId, 'rainbow'>
const INK = '#2b1d2a'
/** รูปแต่ละแบบสูงกว้างราว 2 หน่วย จุดกลางอยู่ที่ 0 ใช้ทั้งในสนามและทำรูปปุ่ม */
const OUTLINE: Record<Loose, (s: THREE.Shape) => void> = {
  petal(s) {
    s.moveTo(0, -1)
    s.bezierCurveTo(0.95, -0.5, 0.95, 0.6, 0.34, 1)
    s.lineTo(0, 0.66)
    s.lineTo(-0.34, 1)
    s.bezierCurveTo(-0.95, 0.6, -0.95, -0.5, 0, -1)
  },
  bubble(s) {
    s.absarc(0, 0, 1, 0, Math.PI * 2, false)
  },
  star(s) {
    for (let i = 0; i < 10; i++) {
      const [a, r] = [(i / 10) * Math.PI * 2 + Math.PI / 2, i % 2 ? 0.5 : 1.05]
      s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r)
    }
  },
  heart(s) {
    s.moveTo(0, -0.95)
    s.bezierCurveTo(-0.5, -0.5, -1.15, 0, -0.98, 0.52)
    s.bezierCurveTo(-0.78, 1.02, -0.2, 0.95, 0, 0.45)
    s.bezierCurveTo(0.2, 0.95, 0.78, 1.02, 0.98, 0.52)
    s.bezierCurveTo(1.15, 0, 0.5, -0.5, 0, -0.95)
  },
  note(s) {
    s.moveTo(0, -0.45)
    s.lineTo(0, 1.05)
    s.lineTo(0.24, 1.05)
    s.quadraticCurveTo(0.3, 0.68, 0.72, 0.5)
    s.quadraticCurveTo(1.02, 0.2, 0.72, -0.2)
    s.quadraticCurveTo(0.76, 0.16, 0.24, 0.3)
    s.lineTo(0.24, -0.62)
    s.absellipse(-0.24, -0.62, 0.48, 0.38, 0, -Math.PI * 1.85, true, 0)
  },
}
/** every = โปรยทุกกี่เมตร */
const RECIPE: Record<Loose, Motion & { every: number; colors: readonly string[] }> = {
  petal: { every: 0.42, colors: ['#ff9cc4', '#ffc4dc', '#ff7fb0'], size: 0.16, speed: 0.9, up: 1.5, span: 1.05, fall: 1.7, spin: 4 },
  bubble: { every: 0.5, colors: ['#9fe9ff', '#ffc2ec', '#d5fbff'], size: 0.2, speed: 0.7, up: 1.2, span: 1.15, fall: -0.7, spin: 0.4 },
  star: { every: 0.46, colors: ['#ffd21f', '#ffe77a', '#ffb02e'], size: 0.18, speed: 1.1, up: 2.6, span: 0.9, fall: 4.5, spin: 5 },
  heart: { every: 0.52, colors: ['#ff4f7b', '#ff86ab', '#ff6a5c'], size: 0.17, speed: 0.6, up: 1.5, span: 1, fall: -0.2, spin: 1.4 },
  note: { every: 0.62, colors: ['#8f5cf0', '#2f9fe0', '#ff6fae', '#35c46a'], size: 0.22, speed: 0.7, up: 1.7, span: 1.05, fall: 0, spin: 1.2 },
}
const RAINBOW = ['#ff4b4b', '#ff9d2e', '#ffe14a', '#4fd06a', '#3fa9ff', '#9a63f0']
const RIBBON = { every: 0.5, wide: 1.15, span: 0.8, max: 300 }
/** โปรยตอนลองใส่ในห้อง: ทุกอย่างไหลไปข้างหลังด้วยความเร็วนี้ */
export const JOG = 4.6

const outline = (id: Loose): THREE.Shape => {
  const s = new THREE.Shape()
  OUTLINE[id](s)
  return s
}
const tinted = (geo: THREE.BufferGeometry, color: string, z = 0): THREE.BufferGeometry => {
  const c = new THREE.Color(color)
  const n = geo.getAttribute('position').count
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
  geo.deleteAttribute('uv')
  return geo.translate(0, 0, z)
}
/** ตัวรูปเป็นสีขาวเพื่อรับสีของแต่ละชิ้น ขอบเป็นสีหมึก ฟองสบู่เป็นวงใสมีแสงสะท้อน */
function piece(id: Loose): THREE.BufferGeometry {
  if (id === 'bubble') return mergeGeometries([tinted(new THREE.RingGeometry(0.8, 1, 26), '#ffffff'), tinted(new THREE.CircleGeometry(0.2, 12).scale(1, 0.7, 1).rotateZ(0.7).translate(-0.36, 0.38, 0), '#ffffff')])
  const back = new THREE.ShapeGeometry(outline(id), 6)
  return mergeGeometries([tinted(back.scale(1.26, 1.22, 1), INK, -0.04), tinted(new THREE.ShapeGeometry(outline(id), 6), '#ffffff')])
}

/** แถบสีรุ้งต่อกันทีละแผ่นตามทางที่วิ่ง ปลายแถบเรียวลงจนหาย */
class Ribbon {
  readonly mesh: THREE.InstancedMesh
  private readonly tiles = Array.from({ length: RIBBON.max }, () => ({ life: 0, long: 1, p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3() }))
  private next = 0
  private readonly m = new THREE.Matrix4()
  private readonly s = new THREE.Vector3()

  constructor() {
    const w = 1 / RAINBOW.length
    const tile = mergeGeometries(RAINBOW.map((c, i) => tinted(new THREE.PlaneGeometry(w, 1).rotateX(-Math.PI / 2).translate((i + 0.5) * w - 0.5, 0, 0), c)))
    this.mesh = new THREE.InstancedMesh(tile, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), RIBBON.max)
    this.mesh.frustumCulled = false
    for (let i = 0; i < RIBBON.max; i++) this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0))
  }
  lay(from: THREE.Vector3, to: THREE.Vector3, flow?: THREE.Vector3): void {
    const t = this.tiles[this.next]
    this.next = (this.next + 1) % RIBBON.max
    t.life = 1
    t.long = from.distanceTo(to) * 1.06
    t.p.lerpVectors(from, to, 0.5)
    t.q.setFromRotationMatrix(this.m.lookAt(to, from, THREE.Object3D.DEFAULT_UP))
    t.v.set(0, 0, 0)
    if (flow) t.v.copy(flow)
  }
  update(dt: number): void {
    this.tiles.forEach((t, i) => {
      if (t.life <= 0) return
      t.life -= dt / RIBBON.span
      t.p.addScaledVector(t.v, dt)
      this.mesh.setMatrixAt(i, t.life > 0 ? this.m.compose(t.p, t.q, this.s.set(RIBBON.wide * Math.sqrt(t.life), 1, t.long)) : this.m.makeScale(0, 0, 0))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** ของที่โปรยตามหลังตัวละคร สร้างเฉพาะแบบที่มีคนใช้ */
export class Trails {
  readonly group = new THREE.Group()
  private readonly loose = new Map<Loose, Particles>()
  private ribbon: Ribbon | null = null

  /** ตัวละครขยับจาก from มา to (จุดใต้เท้า) คืน true เมื่อโปรยแล้ว ให้เริ่มนับระยะใหม่จาก to */
  follow(id: TrailId, from: THREE.Vector3, to: THREE.Vector3, flow?: THREE.Vector3): boolean {
    const far = from.distanceTo(to)
    // กลับมาจากหลุมหรือเพิ่งเริ่ม ไม่ลากเส้นข้ามไป
    if (far > 4) return true
    if (far < (id === 'rainbow' ? RIBBON.every : RECIPE[id].every)) return false
    if (id === 'rainbow') {
      if (!this.ribbon) this.group.add((this.ribbon = new Ribbon()).mesh)
      this.ribbon.lay(from, to, flow)
      return true
    }
    let bits = this.loose.get(id)
    if (!bits) {
      bits = new Particles(piece(id), 260)
      this.loose.set(id, bits)
      this.group.add(bits.mesh)
    }
    bits.burst(to, 1, RECIPE[id].colors, { ...RECIPE[id], spread: 0.6 }, flow)
    return true
  }
  update(dt: number, camera: THREE.Camera): void {
    this.ribbon?.update(dt)
    for (const bits of this.loose.values()) bits.update(dt, camera)
  }
}

/** รูปปุ่มวาดจากรูปทรงเดียวกับที่โปรยในสนาม */
export function trailIcon(id: TrailId): string {
  const svg = (body: string): string => `<svg class="art" viewBox="-30 -30 60 60" aria-hidden="true">${body}</svg>`
  if (id === 'rainbow') return svg(RAINBOW.map((c, i) => `<path d="M${-25 + i * 3} 17a${25 - i * 3} ${25 - i * 3} 0 0 1 ${50 - i * 6} 0" stroke="${c}" stroke-width="3.6" stroke-linecap="butt"/>`).join(''))
  const d = `M${outline(id).getPoints(8).map((p) => `${p.x.toFixed(2)} ${(-p.y).toFixed(2)}`).join('L')}Z`
  const line = id === 'bubble'
  return svg(([[-9, 7, 14, -14], [14, -10, 10, 16], [14, 17, 6.5, -8]] as const).map(([x, y, size, turn], i) =>
    `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><path d="${d}" vector-effect="non-scaling-stroke" fill="${line ? '#e9fbff' : RECIPE[id].colors[i]}" stroke="${line ? ['#4fc3e8', '#f08fd0', '#4fc3e8'][i] : INK}" stroke-width="${line ? 3 : 2.2}"/>${line ? '<ellipse cx="-.34" cy="-.36" rx=".22" ry=".15" transform="rotate(-40 -.34 -.36)" fill="#fff" stroke="none"/>' : ''}</g>`).join(''))
}
