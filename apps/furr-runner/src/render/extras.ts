import * as THREE from 'three'
import type { Runner } from '../core/runner'
import { dizzy, inkCloud, ironBall, springCoil } from './gadgets'
import { shell, toon } from './kit'

let shared: ReturnType<typeof make> | undefined
/** รูปทรงและวัสดุใช้ร่วมกันทั้ง 7 ตัว */
function make() {
  const lit = toon()
  const ink = new THREE.MeshBasicMaterial({ color: '#2b1d2a', side: THREE.BackSide })
  const solid = (geo: THREE.BufferGeometry, line = 0.02) => ({ geo, line: shell(geo, line) })
  return {
    lit, ink, weight: solid(ironBall()), cloud: solid(inkCloud()), coil: solid(springCoil(), 0.015), stars: solid(dizzy(), 0.012),
    film: new THREE.SphereGeometry(1, 28, 18),
    soap: new THREE.MeshBasicMaterial({ color: '#c9f3ff', transparent: true, opacity: 0.2, depthWrite: false }),
    rim: new THREE.MeshBasicMaterial({ color: '#7fdcff', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.BackSide }),
    glint: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }),
  }
}

/** สปริงใต้เท้ายกตัวขึ้นเท่านี้ */
export const SPRING_LIFT = 0.42

/** ของที่ติดตัวนักวิ่งระหว่างแข่ง: ลูกตุ้ม เมฆหมึก สปริง ฟองสบู่ และดาวตอนมึน */
export class Extras {
  readonly group = new THREE.Group()
  private readonly weight: THREE.Mesh
  private readonly cloud: THREE.Mesh
  private readonly coil: THREE.Mesh
  private readonly stars: THREE.Mesh
  private readonly bubble = new THREE.Group()

  constructor() {
    const s = shared ??= make()
    const solid = ({ geo, line }: { geo: THREE.BufferGeometry; line: THREE.BufferGeometry }): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, s.lit)
      mesh.castShadow = true
      mesh.add(new THREE.Mesh(line, s.ink))
      this.group.add(mesh)
      return mesh
    }
    this.weight = solid(s.weight)
    this.cloud = solid(s.cloud)
    this.coil = solid(s.coil)
    this.stars = solid(s.stars)
    const film = new THREE.Mesh(s.film, s.soap)
    const rim = new THREE.Mesh(s.film, s.rim)
    rim.scale.setScalar(1.05)
    const glint = new THREE.Mesh(s.film, s.glint)
    glint.scale.set(0.16, 0.1, 0.05)
    glint.position.set(-0.42, 0.62, 0.66)
    glint.lookAt(-0.84, 1.24, 1.32)
    this.bubble.add(film, rim, glint)
    this.group.add(this.bubble)
    this.group.visible = false
  }

  /** at = ตำแหน่งเท้า, turn = มุมหันของตัว, tall = ขนาดตัว, eye = ตำแหน่งกล้อง */
  update(r: Runner, at: THREE.Vector3, turn: number, tall: number, clock: number, eye: THREE.Vector3): void {
    const { group, weight, cloud, coil, stars, bubble } = this
    const racing = r.finish === null
    weight.visible = racing && r.heavy > 0
    cloud.visible = racing && r.inked > 0
    coil.visible = racing && r.springy > 0
    stars.visible = r.mode === 'stun' || r.mode === 'flat' || (r.mode === 'down' && r.modeTime > 0.3)
    bubble.visible = racing && r.shield > 0
    group.visible = weight.visible || cloud.visible || coil.visible || stars.visible || bubble.visible
    if (!group.visible) return
    group.position.copy(at)
    group.rotation.y = turn
    // ลูกตุ้มลากอยู่บนพื้นข้างหลังเสมอ แม้ตัวจะลอยอยู่
    weight.position.set(0.12, -r.y, -0.95 * tall)
    weight.rotation.z = Math.sin(clock * 9) * 0.12
    cloud.position.set(0, 2.35 * tall + Math.sin(clock * 5) * 0.06, 0)
    cloud.scale.setScalar(1.25 + Math.sin(clock * 8) * 0.05)
    coil.scale.set(1, r.grounded ? 0.7 : 1, 1)
    stars.position.set(0, (r.mode === 'stun' ? 2.15 : 1.1) * tall, 0)
    stars.rotation.y = clock * 5
    // ฟองใกล้หมดเวลากะพริบเตือน
    bubble.visible &&= r.shield > 1.5 || Math.floor(clock * 9) % 2 === 0
    bubble.position.y = 1.02 * tall
    const beat = 1 + Math.sin(clock * 6) * 0.025
    bubble.scale.set(0.98 * tall * beat, 1.2 * tall / beat, 0.98 * tall * beat)
    bubble.lookAt(eye)
  }
}
