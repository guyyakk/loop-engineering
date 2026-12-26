import * as THREE from 'three'
import { PERKS, SLOTS, type Perk, type Slot } from '../core/gear'
import { ITEMS, type ItemKind } from '../core/items'
import { REST, type AnimalModel } from './animal-model'
import { ITEM_SHAPE } from './gadgets'
import { garmentShape, garmentTurn } from './garments'
import { shell, toon } from './kit'

export interface Icons {
  gear: Record<Slot, Record<Perk, string>>
  items: Record<ItemKind, string>
}

/** ถ่ายรูปโมเดลจริงไปใช้บนหน้าจอ วาดที่มุมของ canvas หลักแล้วคัดลอกออกมา ภาพเกมเฟรมถัดไปวาดทับก่อนขึ้นจอ */
export class Booth {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40)
  private readonly v = new THREE.Vector3()
  private readonly lit = toon()
  private readonly ink = new THREE.MeshBasicMaterial({ color: '#2b1d2a', side: THREE.BackSide })

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const key = new THREE.DirectionalLight('#ffffff', 2.4)
    key.position.set(2, 4, 5)
    this.scene.add(key, new THREE.HemisphereLight('#ffffff', '#e8c9a8', 1.9))
  }

  private shoot(size: number): string {
    const { renderer } = this
    const canvas = renderer.domElement
    const n = Math.min(size, canvas.width, canvas.height)
    const ratio = renderer.getPixelRatio()
    const color = renderer.getClearColor(new THREE.Color())
    const alpha = renderer.getClearAlpha()
    const view = renderer.getViewport(new THREE.Vector4())
    renderer.setClearColor('#000000', 0)
    renderer.setViewport(0, 0, n / ratio, n / ratio)
    renderer.setScissor(0, 0, n / ratio, n / ratio)
    renderer.setScissorTest(true)
    renderer.render(this.scene, this.camera)
    const copy = document.createElement('canvas')
    copy.width = copy.height = size
    copy.getContext('2d')?.drawImage(canvas, 0, canvas.height - n, n, n, 0, 0, size, size)
    renderer.setScissorTest(false)
    renderer.setViewport(view)
    renderer.setClearColor(color, alpha)
    return copy.toDataURL('image/png')
  }

  face(model: AnimalModel, rage = false): string {
    const { root } = model
    const { parent, visible } = root
    const [at, turn] = [root.position.clone(), root.rotation.clone()]
    root.position.set(0, 0, 0)
    root.rotation.set(0, 0.32, 0)
    model.update({ ...REST, dt: 1, rage })
    // ตัวที่ไม่อยู่ในห้องนั่งเล่นถูกซ่อนไว้ ก็ยังต้องถ่ายรูปติด
    root.visible = true
    this.scene.add(root)
    const tall = root.scale.y
    this.camera.position.set(0, 1.8 * tall, 4.5 * tall)
    this.camera.lookAt(0, 1.72 * tall, 0)
    const url = this.shoot(176)
    model.update({ ...REST, dt: 1 })
    parent?.add(root)
    root.position.copy(at)
    root.rotation.copy(turn)
    root.visible = visible
    return url
  }

  private icon(geo: THREE.BufferGeometry, turn: number): string {
    geo.center()
    geo.computeBoundingSphere()
    const r = geo.boundingSphere?.radius ?? 1
    const mesh = new THREE.Mesh(geo, this.lit)
    const line = new THREE.Mesh(shell(geo, r * 0.045), this.ink)
    mesh.add(line)
    mesh.rotation.y = turn
    this.scene.add(mesh)
    const { camera } = this
    camera.position.set(0, r * 1.5, r * 4.5)
    camera.lookAt(0, 0, 0)
    // ซูมให้ของเต็มกรอบพอดี ของแบนกว้างอย่างรองเท้าจะได้ไม่เล็กกว่าเพื่อน
    this.scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    const p = geo.getAttribute('position')
    const [low, high] = [new THREE.Vector2(9, 9), new THREE.Vector2(-9, -9)]
    for (let i = 0; i < p.count; i++) {
      const { x, y } = this.v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).project(camera)
      low.set(Math.min(low.x, x), Math.min(low.y, y))
      high.set(Math.max(high.x, x), Math.max(high.y, y))
    }
    const wide = Math.max(high.x - low.x, high.y - low.y) / 1.82
    camera.setViewOffset(1, 1, (low.x + high.x) / 4 + (1 - wide) / 2, -(low.y + high.y) / 4 + (1 - wide) / 2, wide, wide)
    const url = this.shoot(128)
    camera.clearViewOffset()
    mesh.removeFromParent()
    geo.dispose()
    line.geometry.dispose()
    return url
  }

  icons(): Icons {
    const all = <K extends string, V>(keys: readonly { id: K }[], make: (id: K) => V): Record<K, V> => Object.fromEntries(keys.map(({ id }) => [id, make(id)])) as Record<K, V>
    return {
      gear: all(SLOTS, (slot) => all(PERKS, (perk) => this.icon(garmentShape(slot, perk), garmentTurn(slot, perk)))),
      items: all(ITEMS, (item) => this.icon(ITEM_SHAPE[item](), 0.5)),
    }
  }
}
