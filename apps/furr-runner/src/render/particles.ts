import * as THREE from 'three'

interface Bit { life: number; span: number; size: number; p: THREE.Vector3; v: THREE.Vector3; fall: number; roll: number; spin: number }
export interface Motion { speed?: number; up?: number; size?: number; span?: number; fall?: number; spread?: number; spin?: number }
const FACING = new THREE.Vector3(0, 0, 1)

/** ฝุ่น เศษฟาง ประกาย และของที่โปรยตอนวิ่ง: รูปแบนหันเข้าหากล้องแล้วหดหายไป ใช้ draw call เดียวต่อรูปทรง */
export class Particles {
  readonly mesh: THREE.InstancedMesh
  private readonly bits: Bit[] = []
  private next = 0
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly color = new THREE.Color()
  private readonly scale = new THREE.Vector3()

  constructor(shape: THREE.BufferGeometry = new THREE.CircleGeometry(1, 20), private readonly max = 320) {
    this.mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ vertexColors: shape.hasAttribute('color') }), max)
    this.mesh.frustumCulled = false
    for (let i = 0; i < max; i++) {
      this.bits.push({ life: 0, span: 1, size: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), fall: 0, roll: 0, spin: 0 })
      this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0))
      this.mesh.setColorAt(i, this.color.set('#ffffff'))
    }
  }

  /** flow = ความเร็วที่ทุกชิ้นไหลไปพร้อมกัน */
  burst(at: THREE.Vector3, count: number, colors: readonly string[], o: Motion = {}, flow?: THREE.Vector3): void {
    const { speed = 2, up = 1.5, size = 0.16, span = 0.5, fall = 3, spread = 0.3, spin = 0 } = o
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.next]
      const a = Math.random() * Math.PI * 2
      const r = speed * (0.3 + Math.random() * 0.7)
      b.p.set(at.x + (Math.random() - 0.5) * spread, at.y + Math.random() * spread * 0.6, at.z + (Math.random() - 0.5) * spread)
      b.v.set(Math.cos(a) * r, up * (0.4 + Math.random() * 0.8), Math.sin(a) * r)
      if (flow) b.v.add(flow)
      b.life = b.span = span * (0.7 + Math.random() * 0.6)
      b.size = size * (0.6 + Math.random() * 0.8)
      b.fall = fall
      b.roll = spin ? (Math.random() - 0.5) * 1.2 : 0
      b.spin = spin * (Math.random() - 0.5) * 2
      this.mesh.setColorAt(this.next, this.color.set(colors[Math.floor(Math.random() * colors.length)]))
      this.next = (this.next + 1) % this.max
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }

  update(dt: number, camera: THREE.Camera): void {
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return
      b.life -= dt
      b.v.y -= b.fall * dt
      b.p.addScaledVector(b.v, dt)
      b.roll += b.spin * dt
      const k = Math.max(0, b.life / b.span)
      // ใกล้เลนส์มากจะกลายเป็นวงใหญ่บังจอ จึงหดลงตามระยะ
      const near = THREE.MathUtils.smoothstep(b.p.distanceTo(camera.position), 1.6, 4)
      this.q.copy(camera.quaternion)
      if (b.roll) this.q.multiply(ROLL.setFromAxisAngle(FACING, b.roll))
      this.mesh.setMatrixAt(i, this.m.compose(b.p, this.q, this.scale.setScalar(b.size * Math.sqrt(k) * near)))
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
const ROLL = new THREE.Quaternion()
