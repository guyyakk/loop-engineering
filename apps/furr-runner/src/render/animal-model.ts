import * as THREE from 'three'
import type { Animal, AnimalId } from '../core/animals'
import { BARE, type Outfit } from '../core/gear'
import type { DyeId } from '../core/shop'
import { HAT_FIT, hat, propeller, PROPELLER_Y, shoe, top } from './garments'
import { Kit, paint, shell, toon, type V3 } from './kit'

interface Look { fur: string; belly: string; dark: string; shirt: string; shorts: string; shoe: string; size: number; girth: number }
const LOOKS: Record<AnimalId, Look> = {
  cat: { fur: '#f39a3d', belly: '#fff3dc', dark: '#c9641c', shirt: '#2f6fd0', shorts: '#1d3f86', shoe: '#ffffff', size: 0.96, girth: 0.92 },
  dog: { fur: '#c98546', belly: '#fbe6c4', dark: '#7a4823', shirt: '#e2403a', shorts: '#8e1f28', shoe: '#ffd23f', size: 1, girth: 1 },
  sheep: { fur: '#fff8ea', belly: '#f3d9bd', dark: '#4b3a3a', shirt: '#f47fa6', shorts: '#b8447a', shoe: '#7fd6e8', size: 0.95, girth: 1.06 },
  goat: { fur: '#d9d6cf', belly: '#f7f4ec', dark: '#6b5a4a', shirt: '#37a267', shorts: '#1c6443', shoe: '#ff8a3c', size: 1, girth: 0.92 },
  elephant: { fur: '#8fa9c4', belly: '#b9cbdd', dark: '#5f7a98', shirt: '#ffc928', shorts: '#d97a12', shoe: '#e2403a', size: 1.16, girth: 1.24 },
  horse: { fur: '#a4552d', belly: '#d99a63', dark: '#3b2119', shirt: '#7a4fc4', shorts: '#4a2b86', shoe: '#5fe0b0', size: 1.1, girth: 0.96 },
  cow: { fur: '#fdfaf4', belly: '#f6b9ad', dark: '#2e2a2f', shirt: '#19a7a0', shorts: '#0d625f', shoe: '#ff7fa0', size: 1.06, girth: 1.14 },
}
/** สีขนจากร้านค้า ทับสีเดิมสามส่วน: ขน ท้องกับปาก และลาย */
export const COATS: Record<DyeId, Pick<Look, 'fur' | 'belly' | 'dark'>> = {
  peach: { fur: '#ffb08f', belly: '#fff0e3', dark: '#e4744f' },
  mint: { fur: '#8fe0c2', belly: '#effff7', dark: '#2f9880' },
  sky: { fur: '#79c3f7', belly: '#ecf8ff', dark: '#2a6fb8' },
  grape: { fur: '#b596f2', belly: '#f3ebff', dark: '#6440b4' },
  candy: { fur: '#ff9ccb', belly: '#e4fbff', dark: '#58c5ea' },
  night: { fur: '#4a5188', belly: '#c3ccf5', dark: '#20244d' },
  gold: { fur: '#ffc72e', belly: '#fff4c9', dark: '#d88706' },
}
const INK = '#2b1d2a'
/** สีเสื้อประจำตัว ใช้เป็นสีทีมบนหน้าจอด้วย */
export const teamColor = (id: AnimalId): string => LOOKS[id].shirt
/** สีขนที่เห็นจริง: สีเดิมของตัวนั้นหรือสีที่ย้อม */
export const coat = (id: AnimalId, dye: DyeId | null): Pick<Look, 'fur' | 'belly' | 'dark'> => (dye ? COATS[dye] : LOOKS[id])
/** ตัวกว้างแค่ไหนเมื่อเทียบกัน ใช้เลือกที่นั่ง */
export const bulk = (id: AnimalId): number => LOOKS[id].size * LOOKS[id].girth
/** back = ของที่สะพายหลัง, brow/blaze = คิ้วโกรธและเปลวไฟของร่างเกรี้ยวกราด, spin = ใบพัดบนหมวก */
const JOINTS = ['torso', 'head', 'earL', 'earR', 'armL', 'armR', 'legL', 'legR', 'tail', 'back', 'brow', 'spin', 'blaze'] as const
type Joint = (typeof JOINTS)[number]
const ON_HEAD: readonly Joint[] = ['earL', 'earR', 'brow', 'spin']
const PIVOT: Record<Joint, V3> = {
  torso: [0, 0.6, 0], head: [0, 1.2, 0], earL: [0.3, 0.62, 0], earR: [-0.3, 0.62, 0],
  armL: [0.33, 1.08, 0], armR: [-0.33, 1.08, 0], legL: [0.16, 0.6, 0], legR: [-0.16, 0.6, 0], tail: [0, 0.72, -0.28],
  back: [0, 1.12, -0.24], brow: [0, 0, 0], spin: [0, PROPELLER_Y, 0], blaze: [0, 0, 0],
}

type Kits = Record<Joint, Kit>
const SIDES = [['earL', 1], ['earR', -1]] as const

function face(k: Kits, look: Look, o: { eyeY?: number; eyeX?: number; eyeZ?: number; size?: number } = {}): void {
  const { eyeY = 0.46, eyeX = 0.19, eyeZ = 0.4, size = 1 } = o
  for (const side of [1, -1]) {
    k.head.ball(INK, [side * eyeX, eyeY, eyeZ], [0.075 * size, 0.108 * size, 0.05])
    k.head.ball('#ffffff', [side * eyeX + 0.022, eyeY + 0.042, eyeZ + 0.042], [0.028 * size, 0.034 * size, 0.018])
    k.brow.box(INK, [side * eyeX, eyeY + 0.125 * size, eyeZ + 0.05], [0.19, 0.06, 0.06], [-0.15, side * 0.2, side * 0.5])
    k.head.ball('#ff9c93', [side * (eyeX + 0.13), eyeY - 0.13, eyeZ - 0.07], [0.06, 0.038, 0.04])
  }
  k.head.ball(look.fur, [0, 0.4, 0], [0.47, 0.44, 0.43])
}

/** ลักษณะเฉพาะของแต่ละตัว หันหน้าไปทาง +z, covered = ใส่หมวกคลุมหัว ขนบนหัวต้องลู่ลงไม่ให้ทะลุหมวก */
const FEATURES: Record<AnimalId, (k: Kits, l: Look, covered: boolean) => void> = {
  cat(k, l) {
    face(k, l)
    for (const [ear, side] of SIDES) {
      k[ear].cone(l.fur, [-side * 0.02, 0.18, 0], [0.19, 0.38, 0.11], [0, 0, -side * 0.2])
      k[ear].cone('#ffb3a7', [-side * 0.02, 0.15, 0.06], [0.11, 0.25, 0.06], [0, 0, -side * 0.2])
      k.head.ball(l.belly, [side * 0.09, 0.26, 0.38], [0.12, 0.09, 0.09])
      for (const y of [0.29, 0.23]) k.head.rod('#fffaf0', [side * 0.38, y, 0.34], 0.008, 0.34, [0, side * 0.5, Math.PI / 2 + side * (y - 0.26) * 3])
      k.head.ball(l.dark, [side * 0.4, 0.42, -0.06], [0.08, 0.035, 0.16])
      k.head.ball(l.dark, [side * 0.38, 0.3, -0.08], [0.08, 0.03, 0.14])
    }
    k.head.ball('#e8606a', [0, 0.32, 0.46], [0.045, 0.032, 0.03])
    for (const [y, z, w] of [[0.8, 0.12, 0.13], [0.83, -0.05, 0.2], [0.72, -0.27, 0.22], [0.55, -0.39, 0.2]] as const) k.head.ball(l.dark, [0, y, z], [w, 0.035, 0.05])
    k.tail.tube(l.fur, [[0, 0, 0], [0, 0.02, -0.25], [0.05, 0.25, -0.45], [0.02, 0.55, -0.42], [-0.08, 0.72, -0.5]], 0.075, 0.8)
    k.tail.ball(l.dark, [-0.08, 0.72, -0.5], [0.085, 0.1, 0.085])
  },
  dog(k, l) {
    face(k, l)
    k.head.ball(l.belly, [0, 0.27, 0.37], [0.21, 0.15, 0.2])
    k.head.ball(INK, [0, 0.35, 0.56], [0.075, 0.055, 0.045])
    k.head.ball('#f0697a', [0.05, 0.13, 0.48], [0.06, 0.09, 0.03], [0.3, 0, 0])
    k.head.ball(l.dark, [0, 0.6, -0.12], [0.36, 0.26, 0.33])
    for (const [ear, side] of SIDES) {
      k[ear].ball(l.dark, [side * 0.15, -0.1, 0], [0.11, 0.27, 0.16], [0, 0, side * 0.45])
      k.head.ball(l.belly, [side * 0.18, 0.63, 0.35], [0.06, 0.04, 0.04])
    }
    k.tail.tube(l.fur, [[0, 0, 0], [0, 0.16, -0.18], [0, 0.42, -0.2], [0, 0.5, 0], [0, 0.34, 0.05]], 0.095, 0.7)
    k.torso.add(new THREE.TorusGeometry(0.22, 0.045, 8, 20), '#ffd23f', [0, 0.58, 0], 1, [Math.PI / 2, 0, 0])
  },
  sheep(k, l, covered) {
    const skin = { ...l, fur: l.belly }
    face(k, skin, { eyeY: 0.42 })
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i / 25) * 1.35
      const r = Math.sqrt(1 - Math.min(1, y * y))
      const a = i * 2.4
      const p: V3 = [Math.cos(a) * r * 0.43, 0.5 + y * 0.36, Math.sin(a) * r * 0.4 - 0.07]
      if (p[2] < 0.17 || p[1] > 0.72) k.head.ball(l.fur, p, covered && p[1] > 0.58 ? 0.08 : 0.16)
    }
    k.head.ball(l.dark, [0, 0.28, 0.42], [0.05, 0.03, 0.03])
    for (const [ear, side] of SIDES) k[ear].ball(skin.fur, [side * 0.22, -0.16, 0.05], [0.2, 0.08, 0.11], [0, 0, -side * 0.35])
    for (let i = 0; i < 9; i++) k.torso.ball(l.fur, [Math.cos((i / 9) * 6.28) * 0.3, 0.54, Math.sin((i / 9) * 6.28) * 0.26], 0.12)
    for (const p of [[0, 0.05, -0.08], [0.09, 0, -0.03], [-0.09, 0, -0.03], [0, -0.06, -0.06]] as const) k.tail.ball(l.fur, p, 0.12)
  },
  goat(k, l) {
    face(k, l, { eyeX: 0.22, eyeZ: 0.36 })
    k.head.ball(l.belly, [0, 0.24, 0.38], [0.18, 0.16, 0.22])
    k.head.ball(l.dark, [0, 0.31, 0.58], [0.07, 0.035, 0.03])
    k.head.cone(l.belly, [0, -0.02, 0.44], [0.1, 0.36, 0.08], [Math.PI - 0.15, 0, 0])
    k.head.ball(l.dark, [0, 0.72, 0.12], [0.11, 0.17, 0.24])
    for (const [ear, side] of SIDES) {
      k.head.tube('#8a7560', [[side * 0.15, 0.72, 0.08], [side * 0.2, 1.02, 0], [side * 0.27, 1.14, -0.24], [side * 0.34, 1, -0.46]], 0.085, 0.3)
      k[ear].ball(l.fur, [side * 0.23, -0.12, 0], [0.22, 0.075, 0.12], [0, 0, -side * 0.25])
    }
    k.tail.cone(l.belly, [0, 0.14, -0.08], [0.09, 0.34, 0.07], [-0.5, 0, 0])
  },
  elephant(k, l) {
    face(k, l, { eyeX: 0.24, eyeZ: 0.36, eyeY: 0.48, size: 0.9 })
    k.head.ball(l.fur, [0, 0.68, 0.05], [0.33, 0.24, 0.32])
    k.head.tube(l.fur, [[0, 0.34, 0.36], [0, 0.18, 0.58], [0, -0.1, 0.64], [0, -0.22, 0.8], [0, -0.1, 0.92]], 0.135, 0.62)
    for (const [ear, side] of SIDES) {
      k.head.tube('#fffdf2', [[side * 0.17, 0.2, 0.36], [side * 0.2, 0.08, 0.5], [side * 0.19, 0.12, 0.62]], 0.045, 0.4)
      k[ear].ball(l.fur, [side * 0.34, -0.14, -0.06], [0.37, 0.42, 0.075], [0, -side * 0.25, 0])
      k[ear].ball('#f2b6bd', [side * 0.36, -0.16, 0.005], [0.26, 0.31, 0.06], [0, -side * 0.25, 0])
    }
    k.tail.tube(l.dark, [[0, 0, 0], [0, -0.06, -0.2], [0, -0.3, -0.26]], 0.04, 0.7)
    k.tail.ball(INK, [0, -0.36, -0.26], [0.06, 0.09, 0.06])
  },
  horse(k, l, covered) {
    face(k, l, { eyeX: 0.23, eyeZ: 0.35, eyeY: 0.5 })
    k.head.ball(l.fur, [0, 0.24, 0.36], [0.21, 0.2, 0.32], [0.35, 0, 0])
    k.head.ball(l.belly, [0, 0.15, 0.55], [0.19, 0.15, 0.15])
    k.head.ball('#fff6e6', [0, 0.52, 0.41], [0.06, 0.18, 0.05], [-0.15, 0, 0])
    for (const [ear, side] of SIDES) {
      k[ear].cone(l.fur, [-side * 0.12, 0.22, 0], [0.095, 0.34, 0.07], [0, 0, -side * 0.12])
      k.head.ball(INK, [side * 0.08, 0.18, 0.68], [0.028, 0.035, 0.02])
    }
    for (const [y, z, r] of [[0.8, 0.26, 0.13], [0.9, 0.08, 0.16], [0.85, -0.14, 0.18], [0.7, -0.33, 0.18], [0.48, -0.43, 0.17], [0.26, -0.42, 0.15], [0.06, -0.36, 0.13]] as const) {
      if (covered && y > 0.75) continue
      k.head.ball(l.dark, [0, y, z], [0.1, r, r])
    }
    k.tail.tube(l.dark, [[0, 0.02, 0], [0, 0.14, -0.2], [0, 0, -0.42], [0, -0.32, -0.5]], 0.12, 0.45)
  },
  cow(k, l) {
    face(k, l, { eyeX: 0.23, eyeZ: 0.36, eyeY: 0.5 })
    k.head.ball(l.belly, [0, 0.22, 0.38], [0.27, 0.17, 0.19])
    k.head.ball(l.dark, [0.25, 0.55, 0.1], [0.24, 0.28, 0.33])
    k.head.ball(l.dark, [-0.2, 0.45, -0.24], [0.24, 0.25, 0.22])
    for (const [ear, side] of SIDES) {
      k.head.ball('#a8584f', [side * 0.11, 0.26, 0.55], [0.035, 0.045, 0.02])
      k.head.tube('#efd9a8', [[side * 0.2, 0.74, 0], [side * 0.36, 0.84, 0], [side * 0.4, 1.04, 0.03]], 0.075, 0.3)
      k[ear].ball(side > 0 ? l.dark : l.fur, [side * 0.24, -0.1, 0], [0.2, 0.09, 0.12], [0, 0, -side * 0.3])
    }
    k.torso.add(new THREE.TorusGeometry(0.24, 0.045, 8, 20), '#e2403a', [0, 0.57, 0], 1, [Math.PI / 2, 0, 0])
    k.torso.ball('#ffc928', [0, 0.45, 0.33], [0.09, 0.1, 0.08])
    k.tail.tube(l.fur, [[0, 0, 0], [0, 0.02, -0.22], [0, -0.25, -0.32]], 0.04)
    k.tail.ball(l.dark, [0, -0.34, -0.33], [0.075, 0.13, 0.075])
  },
}

function bibTexture(bib: number, color: string): THREE.Texture {
  return paint(128, 112, (g) => {
    g.fillStyle = '#fffdf5'
    g.beginPath()
    g.roundRect(3, 3, 122, 106, 14)
    g.fill()
    g.fillStyle = color
    g.fillRect(3, 14, 122, 12)
    g.fillStyle = INK
    g.font = `600 ${bib > 99 ? 58 : 72}px Mitr, sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(bib), 64, 72)
  })
}

/** เปลวไฟหยดน้ำปลายสะบัด สูง 1 หน่วย */
export function flame(): THREE.BufferGeometry {
  const side = [[0, 0], [0.42, 0.06], [0.56, 0.2], [0.5, 0.38], [0.3, 0.62], [0.12, 0.84], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y))
  const geo = new THREE.LatheGeometry(side, 9)
  const p = geo.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.sin(p.getY(i) * 4.2) * 0.14)
  geo.computeVertexNormals()
  return geo
}

export interface Pose {
  time: number
  dt: number
  speed: number
  grounded: boolean
  vy: number
  mode: 'run' | 'down' | 'stun' | 'flat' | 'fall' | 'idle' | 'cheer' | 'sit'
  modeTime: number
  dashing: boolean
  steer: number
  flip: number
  /** ความทึบ 1 = ปกติ น้อยกว่านั้นเป็นเงาโปร่งแสง */
  solid: number
  blink: boolean
  /** กำลังอยู่ในร่างเกรี้ยวกราด */
  rage: boolean
}

/** ยืนเฉย ๆ ใช้เป็นฐานของท่าอื่น */
export const REST: Pose = { time: 0, dt: 0, speed: 0, grounded: true, vy: 0, mode: 'idle', modeTime: 0, dashing: false, steer: 0, flip: 0, solid: 1, blink: false, rage: false }

const ease = (now: number, to: number, dt: number, rate = 14): number => now + (to - now) * (1 - Math.exp(-rate * dt))
/** ร่างเกรี้ยวกราดตัวโตขึ้นเท่านี้ */
const GROW = 0.32
const CALM = new THREE.Color(INK)
const FURY = new THREE.Color('#c21a00')

interface Part { joint: THREE.Group; skin: THREE.Mesh; line: THREE.Mesh; pre: THREE.Mesh }

export class AnimalModel {
  /** วางบนพื้น หันหน้าไปทาง +z */
  readonly root = new THREE.Group()
  private readonly body = new THREE.Group()
  private readonly parts = {} as Record<Joint, Part>
  private readonly skin = toon()
  private readonly ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  private readonly fire = new THREE.MeshBasicMaterial({ vertexColors: true })
  private readonly bib: THREE.MeshBasicMaterial
  private readonly plates: THREE.Mesh[] = []
  /** ใช้เฉพาะตอนโปร่งแสง: วาดความลึกก่อนโดยไม่ลงสี จะได้ไม่เห็นชิ้นส่วนซ้อนกันข้างใน */
  private readonly depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })
  private readonly look: Look
  private outfit: Outfit | null = null
  private dye: DyeId | null = null
  private solid = 1
  private readonly phase: number
  private cycle = 0
  private lean = 0
  private pitch = 0
  private rage = 0

  constructor(readonly animal: Animal) {
    const look = this.look = LOOKS[animal.id]
    this.phase = animal.bib
    for (const name of JOINTS) {
      const joint = new THREE.Group()
      joint.position.set(...PIVOT[name])
      const skin = new THREE.Mesh(undefined, name === 'blaze' ? this.fire : this.skin)
      skin.castShadow = name !== 'blaze'
      skin.renderOrder = 2
      const line = new THREE.Mesh(undefined, this.ink)
      const pre = new THREE.Mesh(undefined, this.depth)
      pre.renderOrder = 1
      pre.visible = false
      joint.add(skin, line, pre)
      this.parts[name] = { joint, skin, line, pre }
    }
    for (const name of JOINTS) (ON_HEAD.includes(name) ? this.parts.head.joint : this.body).add(this.parts[name].joint)
    for (const name of ['torso', 'back'] as const) this.parts[name].joint.scale.set(look.girth, 1, look.girth)
    this.parts.back.joint.position.z *= look.girth
    for (const [arm, leg, side] of [['armL', 'legL', 1], ['armR', 'legR', -1]] as const) {
      this.parts[arm].joint.position.x = side * 0.33 * look.girth
      this.parts[leg].joint.position.x = side * 0.16 * look.girth
    }
    this.bib = new THREE.MeshBasicMaterial({ map: bibTexture(animal.bib, look.shirt), alphaTest: 0.5 })
    for (const on of ['torso', 'back'] as const) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.32), this.bib)
      plate.renderOrder = 3
      this.parts[on].joint.add(plate)
      this.plates.push(plate)
    }
    this.plates[0].position.set(0, 0.26, 0.375)
    this.plates[0].rotation.x = -0.05
    this.root.add(this.body)
    this.root.scale.setScalar(look.size)
    this.dress(BARE)
  }

  /** ปั้นตัวใหม่ตามชุด ทุกชิ้นรวมอยู่ใน geometry ของข้อต่อเดิม จำนวนครั้งที่วาดจึงเท่าเดิม */
  dress(outfit: Outfit, dye: DyeId | null = null): boolean {
    const old = this.outfit
    if (old && old.hat === outfit.hat && old.top === outfit.top && old.shoes === outfit.shoes && this.dye === dye) return false
    this.outfit = { ...outfit }
    this.dye = dye
    const { parts, animal: { id } } = this
    const look = dye ? { ...this.look, ...COATS[dye] } : this.look
    const kits = Object.fromEntries(JOINTS.map((j) => [j, new Kit()])) as Kits
    this.buildBody(kits, look, outfit)
    FEATURES[id](kits, look, outfit.hat === 'accel' || outfit.hat === 'power' || outfit.hat === 'control')
    if (outfit.hat) {
      const fit = HAT_FIT[id]
      kits.head.join(hat(outfit.hat), [0, fit.y, 0], fit.s)
      if (outfit.hat === 'accel') propeller(kits.spin)
      parts.spin.joint.position.y = PROPELLER_Y * fit.s + fit.y
    }
    if (outfit.top) top(outfit.top, kits.torso, kits.back)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4
      const out = 0.42 + (i % 2) * 0.13
      kits.blaze.add(flame(), ['#ff5a1f', '#ffb02e', '#ffe27a'][i % 3], [Math.cos(a) * out, 0, Math.sin(a) * out], [0.24, 0.62 + (i % 3) * 0.2, 0.24], [Math.sin(a) * 0.3, i, -Math.cos(a) * 0.3])
    }
    for (const name of JOINTS) {
      const { joint, skin, line, pre } = parts[name]
      skin.geometry.dispose()
      line.geometry.dispose()
      const bare = kits[name].empty
      for (const mesh of [skin, line, pre]) mesh.visible = !bare
      joint.userData.bare = bare
      if (bare) continue
      skin.geometry = pre.geometry = kits[name].build()
      line.geometry = shell(skin.geometry, 0.022)
    }
    // เบอร์หลังย้ายไปอยู่บนผ้าคลุม เป้บังมิดจึงซ่อน
    const cape = outfit.top === 'control'
    this.plates[1].visible = outfit.top !== 'accel' && outfit.top !== 'stamina'
    this.plates[1].position.set(0, cape ? -0.38 : -0.16, cape ? -0.262 : outfit.top === 'speed' ? -0.155 : -0.12)
    this.plates[1].rotation.set(cape ? -0.06 : 0.12, Math.PI, 0)
    this.see(this.solid)
    return true
  }

  private buildBody(k: Kits, l: Look, outfit: Outfit): void {
    k.torso.ball(l.shorts, [0, 0.12, 0], [0.33, 0.24, 0.3])
    k.torso.ball(l.shirt, [0, 0.32, 0], [0.35, 0.34, 0.32])
    const sleeve = outfit.top === 'speed' ? l.fur : l.shirt
    for (const [arm, leg, side] of [['armL', 'legL', 1], ['armR', 'legR', -1]] as const) {
      k[arm].pill(sleeve, [side * 0.03, -0.05, 0], 0.11, 0.08, [0, 0, side * 0.25])
      k[arm].pill(l.fur, [side * 0.09, -0.24, 0], 0.085, 0.2, [0, 0, side * 0.2])
      k[arm].ball(l.belly, [side * 0.13, -0.41, 0], 0.105)
      k[leg].pill(l.shorts, [0, -0.06, 0], 0.135, 0.08)
      k[leg].pill(l.fur, [0, -0.27, 0], 0.095, 0.22)
      shoe(k[leg], outfit.shoes, side, { shoe: l.shoe, trim: l.shirt })
    }
  }

  /** สลับระหว่างตัวทึบกับเงาโปร่งแสง */
  private see(solid: number): void {
    this.solid = solid
    const ghost = solid < 1
    for (const m of [this.skin, this.bib, this.fire]) {
      if (m.transparent !== ghost) m.needsUpdate = true
      m.transparent = ghost
      m.opacity = solid
      m.alphaTest = m === this.bib ? solid * 0.5 : 0
    }
    for (const { joint, line, pre } of Object.values(this.parts)) {
      line.visible = !ghost && !joint.userData.bare && joint !== this.parts.blaze.joint
      pre.visible = ghost && !joint.userData.bare
    }
  }

  update(p: Pose): void {
    const { body, look, outfit } = this
    const j = Object.fromEntries(JOINTS.map((n) => [n, this.parts[n].joint])) as Record<Joint, THREE.Group>
    const t = p.time + this.phase
    const { dt } = p
    this.cycle += dt * (4 + p.speed * 1.15)
    this.lean = ease(this.lean, p.steer, dt, 10)
    let armL: number, armR: number
    let legL = 0, legR = 0, spread = 0.12, pitch = 0, bob = 0, headX = 0, headY = 0, tilt = 0, roll = 0, squash = 1
    const wave = Math.sin(this.cycle)
    if (p.mode === 'down') {
      // หน้าทิ่ม แล้วลุกนั่งมึน
      const k = Math.min(1, p.modeTime / 0.18)
      const up = THREE.MathUtils.smoothstep(p.modeTime, 0.55, 0.9)
      pitch = 1.45 * k * (1 - up)
      bob = 0.1 * k
      legL = -0.5 * k
      legR = 0.3 * k
      armL = armR = -2.6 * k * (1 - up)
      tilt = Math.sin(t * 12) * 0.12
    } else if (p.mode === 'stun') {
      // ยืนโงนเงนเห็นดาว
      const w = Math.sin(t * 9)
      roll = w * 0.16
      pitch = 0.1
      headX = Math.cos(t * 9) * 0.22
      tilt = w * 0.3
      legL = -0.12
      legR = 0.12
      armL = armR = 0.25
      spread = 0.55
    } else if (p.mode === 'flat') {
      // แบนติดพื้นแล้วเด้งกลับ
      const up = THREE.MathUtils.smoothstep(p.modeTime, 0.55, 0.8)
      squash = 0.24 + up * 0.76 + Math.sin(up * Math.PI) * 0.22
      armL = armR = -1.2 * (1 - up)
      spread = 1.3 - up
    } else if (p.mode === 'fall') {
      armL = -2.7 + Math.sin(t * 26) * 0.5
      armR = -2.7 - Math.sin(t * 26) * 0.5
      legL = Math.sin(t * 22) * 0.8
      legR = -legL
      spread = 0.6
      headX = -0.4
    } else if (p.mode === 'cheer') {
      bob = Math.abs(Math.sin(t * 6)) * 0.28
      armL = armR = -2.8 + Math.sin(t * 12) * 0.25
      spread = 0.35
      tilt = Math.sin(t * 6) * 0.1
    } else if (p.mode === 'sit') {
      // นั่งแกว่งขา หันมองเพื่อน นาน ๆ ทีชูมือ
      const joy = (t * 0.11) % 1 > 0.86
      legL = -1.32 + Math.sin(t * 2.4) * 0.2
      legR = -1.32 - Math.sin(t * 2.4) * 0.2
      armL = joy ? -2.7 + Math.sin(t * 13) * 0.3 : -0.5 + Math.sin(t * 1.3) * 0.06
      armR = joy ? -2.7 - Math.sin(t * 13) * 0.3 : -0.5 - Math.sin(t * 1.3) * 0.06
      spread = joy ? 0.35 : 0.22
      bob = -0.47 + (joy ? Math.abs(Math.sin(t * 6.5)) * 0.08 : Math.sin(t * 2) * 0.012)
      headY = Math.sin(t * 0.45) * 0.5 * Math.min(1, Math.abs(Math.sin(t * 0.21)) * 1.6)
      headX = Math.sin(t * 0.9) * 0.05
      tilt = Math.sin(t * 0.7) * 0.07
    } else if (p.mode === 'idle' || (p.grounded && p.speed < 0.5)) {
      bob = Math.sin(t * 3) * 0.02
      armL = Math.sin(t * 3) * 0.08
      armR = -armL
      headX = Math.sin(t * 1.5) * 0.05
      tilt = Math.sin(t * 1.1) * 0.05
    } else if (!p.grounded) {
      const rise = THREE.MathUtils.clamp(p.vy / 9, -1, 1)
      legL = -0.9 - rise * 0.35
      legR = 0.55 + rise * 0.35
      armL = armR = -2.1 - rise * 0.5
      spread = 0.4
      pitch = 0.1 - rise * 0.15
    } else {
      const stride = 0.55 + Math.min(1, p.speed / 14) * 0.55
      legL = wave * stride
      legR = -wave * stride
      armL = p.dashing ? 1.15 + wave * 0.12 : -wave * stride * 0.95 - 0.2
      armR = p.dashing ? 1.15 - wave * 0.12 : wave * stride * 0.95 - 0.2
      if (p.dashing) spread = 0.35
      bob = Math.abs(Math.cos(this.cycle)) * 0.09
      pitch = p.dashing ? 0.42 : 0.13 + p.speed * 0.006
      headX = p.dashing ? -0.28 : -0.08
      tilt = wave * 0.035
    }
    const rate = p.mode === 'run' && p.grounded ? 40 : 16
    j.legL.rotation.x = ease(j.legL.rotation.x, legL, dt, rate)
    j.legR.rotation.x = ease(j.legR.rotation.x, legR, dt, rate)
    j.armL.rotation.x = ease(j.armL.rotation.x, armL, dt, rate)
    j.armR.rotation.x = ease(j.armR.rotation.x, armR, dt, rate)
    j.armL.rotation.z = ease(j.armL.rotation.z, spread, dt)
    j.armR.rotation.z = ease(j.armR.rotation.z, -spread, dt)
    j.head.rotation.x = ease(j.head.rotation.x, headX, dt)
    j.head.rotation.y = ease(j.head.rotation.y, headY, dt, 6)
    j.head.rotation.z = tilt
    const flap = Math.min(1, p.speed / 10) * (0.12 + Math.abs(wave) * 0.22) + (p.grounded ? 0 : 0.3)
    j.earL.rotation.z = ease(j.earL.rotation.z, flap, dt)
    j.earR.rotation.z = ease(j.earR.rotation.z, -flap, dt)
    j.tail.rotation.y = Math.sin(t * (p.speed > 1 ? 11 : 4)) * 0.35
    j.tail.rotation.x = ease(j.tail.rotation.x, p.grounded ? 0 : THREE.MathUtils.clamp(-p.vy * 0.06, -0.5, 0.6), dt)
    // ผ้าคลุมปลิวตามความเร็ว นั่งอยู่ก็พาดไปข้างหลัง
    const blown = outfit?.top !== 'control' ? 0 : p.mode === 'sit' ? 0.5 : 0.06 + Math.min(1, p.speed / 13) * 0.75 + Math.sin(t * 13) * Math.min(1, p.speed / 8) * 0.07 + (p.grounded ? 0 : 0.25)
    j.back.rotation.x = ease(j.back.rotation.x, blown, dt, 9)
    j.spin.rotation.y += dt * (3 + p.speed * 2.2)
    this.pitch = ease(this.pitch, pitch, dt, 12)
    body.rotation.set(this.pitch, 0, this.lean * 0.2 + roll)
    body.position.set(0, bob, 0)
    body.scale.set(1.45 - squash * 0.45, squash, 1.45 - squash * 0.45)
    // ตีลังกาตอนกระโดดจังหวะสอง หมุนรอบกลางตัว
    if (p.flip > 0) {
      const a = (1 - p.flip) * Math.PI * 2
      body.rotation.x += a
      body.position.set(0, bob + 0.9 - Math.cos(a) * 0.9, -Math.sin(a) * 0.9)
    }
    // ร่างเกรี้ยวกราด: โตขึ้น ตัวแดงเรื่อ เส้นขอบแดง คิ้วขมวด ไฟลุกรอบเท้า
    this.rage = ease(this.rage, p.rage ? 1 : 0, dt, 9)
    const k = this.rage < 0.01 ? 0 : this.rage
    this.root.scale.setScalar(look.size * (1 + GROW * k))
    this.skin.emissive.setRGB(k * (0.3 + Math.sin(t * 15) * 0.09), k * 0.02, 0)
    this.ink.color.lerpColors(CALM, FURY, k)
    j.brow.visible = k > 0.25
    j.blaze.visible = k > 0
    j.blaze.scale.set(k, k * (1 + Math.sin(t * 23) * 0.16), k)
    j.blaze.rotation.y = t * 3
    if (this.solid !== p.solid) this.see(p.solid)
    body.visible = !p.blink || Math.floor(p.time * 14) % 2 === 0
  }
}
