import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type V3 = readonly [number, number, number]

const transform = (p: V3, s: V3 | number, r: V3): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))

/** รวมรูปทรงง่าย ๆ หลายชิ้นเป็น geometry เดียวที่มีสีต่อจุด เพื่อวาดด้วย draw call เดียว */
export class Kit {
  private readonly parts: THREE.BufferGeometry[] = []

  /** round = จำนวนเหลี่ยมของทรงกลม ของที่วางซ้ำเยอะ ๆ ในฉากใช้ค่าน้อย */
  constructor(private readonly round = 20) {}

  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, p: V3 = [0, 0, 0], s: V3 | number = 1, r: V3 = [0, 0, 0]): this {
    geo.applyMatrix4(transform(p, s, r))
    geo.deleteAttribute('uv')
    // รวมกันได้เฉพาะ geometry ที่มี index เหมือนกันหมด
    if (!geo.index) geo.setIndex([...Array(geo.getAttribute('position').count).keys()])
    const c = new THREE.Color(color)
    const n = geo.getAttribute('position').count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3)
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    this.parts.push(geo)
    return this
  }
  ball(color: THREE.ColorRepresentation, p: V3, s: V3 | number, r?: V3): this {
    // ชิ้นเล็กมองไม่เห็นเหลี่ยมอยู่แล้ว ใช้เหลี่ยมน้อยลง
    const big = typeof s === 'number' ? s : Math.max(...s)
    const n = Math.min(this.round, big < 0.1 ? 8 : big < 0.2 ? 11 : big < 0.32 ? 14 : 20)
    return this.add(new THREE.SphereGeometry(1, n, Math.max(5, Math.round(n * 0.7))), color, p, s, r)
  }
  box(color: THREE.ColorRepresentation, p: V3, s: V3, r?: V3): this {
    return this.add(new THREE.BoxGeometry(1, 1, 1), color, p, s, r)
  }
  cone(color: THREE.ColorRepresentation, p: V3, s: V3, r?: V3, sides = 16): this {
    return this.add(new THREE.ConeGeometry(1, 1, sides), color, p, s, r)
  }
  rod(color: THREE.ColorRepresentation, p: V3, radius: number, length: number, r?: V3, top = 1): this {
    return this.add(new THREE.CylinderGeometry(radius * top, radius, length, Math.min(12, this.round)), color, p, 1, r)
  }
  pill(color: THREE.ColorRepresentation, p: V3, radius: number, length: number, r?: V3): this {
    return this.add(new THREE.CapsuleGeometry(radius, length, 4, 10), color, p, 1, r)
  }
  /** ท่อโค้งตามจุด ปลายเรียวลงได้ */
  tube(color: THREE.ColorRepresentation, points: readonly V3[], radius: number, tip = 1): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const rings = 12
    const sides = 8
    const geo = new THREE.TubeGeometry(curve, rings, radius, sides, false)
    const pos = geo.getAttribute('position')
    for (let i = 0; i <= rings; i++) {
      const centre = curve.getPointAt(i / rings)
      const k = 1 + (tip - 1) * (i / rings)
      for (let j = 0; j <= sides; j++) {
        const at = i * (sides + 1) + j
        pos.setXYZ(at, centre.x + (pos.getX(at) - centre.x) * k, centre.y + (pos.getY(at) - centre.y) * k, centre.z + (pos.getZ(at) - centre.z) * k)
      }
    }
    this.add(geo, color)
    for (const [at, k] of [[0, 1], [1, tip]] as const) {
      const c = curve.getPointAt(at)
      this.ball(color, [c.x, c.y, c.z], radius * k)
    }
    return this
  }
  /** ย้ายทุกชิ้นของอีกชุดมารวม โดยวาง ขยาย และหมุนไปพร้อมกัน */
  join(other: Kit, p: V3 = [0, 0, 0], s: V3 | number = 1, r: V3 = [0, 0, 0]): this {
    const m = transform(p, s, r)
    for (const geo of other.parts.splice(0)) this.parts.push(geo.applyMatrix4(m))
    return this
  }
  get empty(): boolean {
    return this.parts.length === 0
  }
  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts)
    this.parts.forEach((g) => g.dispose())
    return merged
  }
}

let ramp: THREE.DataTexture | undefined
/** แสงเงาแบบการ์ตูน 3 ขั้น */
export function toon(options: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  if (!ramp) {
    ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255, 255]), 4, 1, THREE.RedFormat)
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter
    ramp.needsUpdate = true
  }
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...options })
}

/** เปลือกเส้นขอบ: geometry เดิมที่พองออกตาม normal วาดเฉพาะด้านใน จุดที่อยู่ตำแหน่งเดียวกัน (ปลายแหลม มุมกล่อง) ใช้ normal เฉลี่ย เปลือกจะได้ไม่แตก */
export function shell(geo: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const out = geo.clone()
  const p = out.getAttribute('position')
  const n = out.getAttribute('normal')
  const joined = new Map<string, THREE.Vector3>()
  const keys: string[] = []
  for (let i = 0; i < p.count; i++) {
    const key = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`
    keys.push(key)
    const sum = joined.get(key) ?? new THREE.Vector3()
    joined.set(key, sum.set(sum.x + n.getX(i), sum.y + n.getY(i), sum.z + n.getZ(i)))
  }
  for (const v of joined.values()) v.normalize().multiplyScalar(width)
  keys.forEach((key, i) => {
    const v = joined.get(key)
    if (v) p.setXYZ(i, p.getX(i) + v.x, p.getY(i) + v.y, p.getZ(i) + v.z)
  })
  out.deleteAttribute('color')
  return out
}

export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (g) draw(g)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** คืนหน่วยความจำการ์ดจอของทุกอย่างใต้ object นี้ */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose()
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments)) return
    o.geometry.dispose()
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const { map, emissiveMap } = m as THREE.MeshLambertMaterial
      map?.dispose()
      emissiveMap?.dispose()
      m.dispose()
    }
  })
}
