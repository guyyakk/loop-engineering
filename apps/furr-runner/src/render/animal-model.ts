import * as THREE from 'three'
import type { Animal, AnimalId } from '../core/animals'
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
const INK = '#2b1d2a'
/** สีเสื้อประจำตัว ใช้เป็นสีทีมบนหน้าจอด้วย */
export const teamColor = (id: AnimalId): string => LOOKS[id].shirt
const JOINTS = ['torso', 'head', 'earL', 'earR', 'armL', 'armR', 'legL', 'legR', 'tail'] as const
type Joint = (typeof JOINTS)[number]
const PIVOT: Record<Joint, V3> = {
  torso: [0, 0.6, 0], head: [0, 1.2, 0], earL: [0.3, 0.62, 0], earR: [-0.3, 0.62, 0],
  armL: [0.33, 1.08, 0], armR: [-0.33, 1.08, 0], legL: [0.16, 0.6, 0], legR: [-0.16, 0.6, 0], tail: [0, 0.72, -0.28],
}

type Kits = Record<Joint, Kit>
const SIDES = [['earL', 1], ['earR', -1]] as const

function face(k: Kits, look: Look, o: { eyeY?: number; eyeX?: number; eyeZ?: number; size?: number } = {}): void {
  const { eyeY = 0.46, eyeX = 0.19, eyeZ = 0.4, size = 1 } = o
  for (const side of [1, -1]) {
    k.head.ball(INK, [side * eyeX, eyeY, eyeZ], [0.075 * size, 0.108 * size, 0.05])
    k.head.ball('#ffffff', [side * eyeX + 0.022, eyeY + 0.042, eyeZ + 0.042], [0.028 * size, 0.034 * size, 0.018])
    k.head.ball('#ff9c93', [side * (eyeX + 0.13), eyeY - 0.13, eyeZ - 0.07], [0.06, 0.038, 0.04])
  }
  k.head.ball(look.fur, [0, 0.4, 0], [0.47, 0.44, 0.43])
}

/** ลักษณะเฉพาะของแต่ละตัว หันหน้าไปทาง +z */
const FEATURES: Record<AnimalId, (k: Kits, l: Look) => void> = {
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
  sheep(k, l) {
    const skin = { ...l, fur: l.belly }
    face(k, skin, { eyeY: 0.42 })
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i / 25) * 1.35
      const r = Math.sqrt(1 - Math.min(1, y * y))
      const a = i * 2.4
      const p: V3 = [Math.cos(a) * r * 0.43, 0.5 + y * 0.36, Math.sin(a) * r * 0.4 - 0.07]
      if (p[2] < 0.17 || p[1] > 0.72) k.head.ball(l.fur, p, 0.16)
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
  horse(k, l) {
    face(k, l, { eyeX: 0.23, eyeZ: 0.35, eyeY: 0.5 })
    k.head.ball(l.fur, [0, 0.24, 0.36], [0.21, 0.2, 0.32], [0.35, 0, 0])
    k.head.ball(l.belly, [0, 0.15, 0.55], [0.19, 0.15, 0.15])
    k.head.ball('#fff6e6', [0, 0.52, 0.41], [0.06, 0.18, 0.05], [-0.15, 0, 0])
    for (const [ear, side] of SIDES) {
      k[ear].cone(l.fur, [-side * 0.12, 0.22, 0], [0.095, 0.34, 0.07], [0, 0, -side * 0.12])
      k.head.ball(INK, [side * 0.08, 0.18, 0.68], [0.028, 0.035, 0.02])
    }
    for (const [y, z, r] of [[0.8, 0.26, 0.13], [0.9, 0.08, 0.16], [0.85, -0.14, 0.18], [0.7, -0.33, 0.18], [0.48, -0.43, 0.17], [0.26, -0.42, 0.15], [0.06, -0.36, 0.13]] as const) {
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

export interface Pose {
  time: number
  dt: number
  speed: number
  grounded: boolean
  vy: number
  mode: 'run' | 'down' | 'fall' | 'idle' | 'cheer'
  modeTime: number
  dashing: boolean
  steer: number
  flip: number
  /** ความทึบ 1 = ปกติ น้อยกว่านั้นเป็นเงาโปร่งแสง */
  solid: number
  blink: boolean
}

const ease = (now: number, to: number, dt: number, rate = 14): number => now + (to - now) * (1 - Math.exp(-rate * dt))

export class AnimalModel {
  /** วางบนพื้น หันหน้าไปทาง +z */
  readonly root = new THREE.Group()
  private readonly body = new THREE.Group()
  private readonly joints = {} as Record<Joint, THREE.Group>
  private readonly skin = toon()
  private readonly ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  private readonly bib: THREE.MeshBasicMaterial
  /** ใช้เฉพาะตอนโปร่งแสง: วาดความลึกก่อนโดยไม่ลงสี จะได้ไม่เห็นชิ้นส่วนซ้อนกันข้างใน */
  private readonly depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })
  private readonly solidOnly: THREE.Object3D[] = []
  private readonly ghostOnly: THREE.Object3D[] = []
  private solid = 1
  private readonly phase: number
  private cycle = 0
  private lean = 0
  private pitch = 0

  constructor(readonly animal: Animal) {
    const look = LOOKS[animal.id]
    this.phase = animal.bib
    const kits = Object.fromEntries(JOINTS.map((j) => [j, new Kit()])) as Kits
    this.buildBody(kits, look)
    FEATURES[animal.id](kits, look)
    for (const name of JOINTS) {
      const g = new THREE.Group()
      g.position.set(...PIVOT[name])
      const geo = kits[name].build()
      const mesh = new THREE.Mesh(geo, this.skin)
      mesh.castShadow = true
      mesh.renderOrder = 2
      const line = new THREE.Mesh(shell(geo, 0.022), this.ink)
      const pre = new THREE.Mesh(geo, this.depth)
      pre.renderOrder = 1
      pre.visible = false
      this.solidOnly.push(line)
      this.ghostOnly.push(pre)
      g.add(mesh, line, pre)
      this.joints[name] = g
      if (name === 'earL' || name === 'earR') this.joints.head.add(g)
      else this.body.add(g)
    }
    this.joints.torso.scale.set(look.girth, 1, look.girth)
    for (const [name, side] of [['armL', 1], ['armR', -1]] as const) this.joints[name].position.x = side * 0.33 * look.girth
    for (const [name, side] of [['legL', 1], ['legR', -1]] as const) this.joints[name].position.x = side * 0.16 * look.girth
    this.bib = new THREE.MeshBasicMaterial({ map: bibTexture(animal.bib, look.shirt), alphaTest: 0.5 })
    for (const back of [true, false]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.32), this.bib)
      plate.position.set(0, back ? 0.36 : 0.26, back ? -0.36 : 0.375)
      plate.rotation.set(back ? 0.12 : -0.05, back ? Math.PI : 0, 0)
      plate.renderOrder = 3
      this.joints.torso.add(plate)
    }
    this.root.add(this.body)
    this.root.scale.setScalar(look.size)
  }

  private buildBody(k: Kits, l: Look): void {
    k.torso.ball(l.shorts, [0, 0.12, 0], [0.33, 0.24, 0.3])
    k.torso.ball(l.shirt, [0, 0.32, 0], [0.35, 0.34, 0.32])
    for (const [arm, leg, side] of [['armL', 'legL', 1], ['armR', 'legR', -1]] as const) {
      k[arm].pill(l.shirt, [side * 0.03, -0.05, 0], 0.11, 0.08, [0, 0, side * 0.25])
      k[arm].pill(l.fur, [side * 0.09, -0.24, 0], 0.085, 0.2, [0, 0, side * 0.2])
      k[arm].ball(l.belly, [side * 0.13, -0.41, 0], 0.105)
      k[leg].pill(l.shorts, [0, -0.06, 0], 0.135, 0.08)
      k[leg].pill(l.fur, [0, -0.27, 0], 0.095, 0.22)
      k[leg].ball(l.shoe, [0, -0.49, 0.06], [0.125, 0.105, 0.2])
      k[leg].ball(l.shirt, [0, -0.44, 0.12], [0.08, 0.075, 0.1])
    }
  }

  update(p: Pose): void {
    const { joints: j, body } = this
    const t = p.time + this.phase
    const { dt } = p
    this.cycle += dt * (4 + p.speed * 1.15)
    this.lean = ease(this.lean, p.steer, dt, 10)
    let armL: number, armR: number
    let legL = 0, legR = 0, spread = 0.12, pitch = 0, bob = 0, headX = 0, tilt = 0
    const wave = Math.sin(this.cycle)
    if (p.mode === 'down') {
      // หน้าทิ่ม แล้วลุกนั่งมึน
      const k = Math.min(1, p.modeTime / 0.18)
      const up = THREE.MathUtils.smoothstep(p.modeTime, 0.5, 0.8)
      pitch = 1.45 * k * (1 - up)
      bob = 0.1 * k
      legL = -0.5 * k
      legR = 0.3 * k
      armL = armR = -2.6 * k * (1 - up)
      tilt = Math.sin(t * 12) * 0.12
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
    j.head.rotation.z = tilt
    const flap = Math.min(1, p.speed / 10) * (0.12 + Math.abs(wave) * 0.22) + (p.grounded ? 0 : 0.3)
    j.earL.rotation.z = ease(j.earL.rotation.z, flap, dt)
    j.earR.rotation.z = ease(j.earR.rotation.z, -flap, dt)
    j.tail.rotation.y = Math.sin(t * (p.speed > 1 ? 11 : 4)) * 0.35
    j.tail.rotation.x = ease(j.tail.rotation.x, p.grounded ? 0 : THREE.MathUtils.clamp(-p.vy * 0.06, -0.5, 0.6), dt)
    this.pitch = ease(this.pitch, pitch, dt, 12)
    body.rotation.set(this.pitch, 0, this.lean * 0.2)
    body.position.set(0, bob, 0)
    // ตีลังกาตอนกระโดดจังหวะสอง หมุนรอบกลางตัว
    if (p.flip > 0) {
      const a = (1 - p.flip) * Math.PI * 2
      body.rotation.x += a
      body.position.set(0, bob + 0.9 - Math.cos(a) * 0.9, -Math.sin(a) * 0.9)
    }
    if (this.solid !== p.solid) {
      this.solid = p.solid
      const ghost = p.solid < 1
      for (const m of [this.skin, this.bib]) {
        if (m.transparent !== ghost) m.needsUpdate = true
        m.transparent = ghost
        m.opacity = p.solid
        m.alphaTest = m === this.bib ? p.solid * 0.5 : 0
      }
      for (const o of this.solidOnly) o.visible = !ghost
      for (const o of this.ghostOnly) o.visible = ghost
    }
    body.visible = !p.blink || Math.floor(p.time * 14) % 2 === 0
  }
}
