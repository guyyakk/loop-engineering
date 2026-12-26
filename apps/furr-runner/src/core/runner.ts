import type { Brain } from './ai'
import type { Animal, Stats } from './animals'
import type { Gap } from './course'
import type { Outfit } from './gear'
import type { ItemKind } from './items'

export const STEP = 1 / 60
export const GRAVITY = 30

/** move = หน้า(+)/หลัง(-), steer = ขวา(+)/ซ้าย(-) ค่า -1 ถึง 1 ที่เหลือเป็นปุ่ม */
export interface Input { move: number; steer: number; jump: boolean; dash: boolean; rage: boolean; item: boolean }
export const idle = (): Input => ({ move: 0, steer: 0, jump: false, dash: false, rage: false, item: false })

/** down = ล้มหรือกระเด็น, stun = ถูกชนจนหยุด, flat = ถูกเหยียบแบน, fall = ตกหลุม */
export type Mode = 'run' | 'down' | 'stun' | 'flat' | 'fall'

export interface Runner {
  index: number
  animal: Animal
  /** ค่าพลังรวมชุดที่ใส่แล้ว */
  stats: Stats
  outfit: Outfit
  /** ตัวของผู้เล่นเครื่องนี้ */
  human: boolean
  /** ตัวของคนจริง ไม่ว่าเครื่องนี้หรือเครื่องเพื่อน */
  person: boolean
  /** เครื่องนี้เป็นคนเดินตัวนี้ เล่นคนเดียวเป็นจริงทุกตัว */
  own: boolean
  /** ตัวของเครื่องอื่นที่เพิ่งโดนอะไรเข้า: ยังแสดงผลที่คาดไว้อีกกี่วินาที ระหว่างรอเจ้าของยืนยัน */
  guess: number
  s: number
  x: number
  y: number
  vx: number
  vy: number
  /** ความเร็วตามแนวถนน ติดลบคือวิ่งย้อนกลับ */
  speed: number
  grounded: boolean
  jumps: number
  mode: Mode
  modeTime: number
  /** ช่วงที่เพิ่งลุก ไม่มีอะไรทำให้ล้มซ้ำได้ */
  safe: number
  stamina: number
  tired: boolean
  dashing: boolean
  gauge: number
  /** เวลาที่เหลือของร่างเกรี้ยวกราด */
  rage: number
  boostTime: number
  /** พริก: เหมือนแผ่นเร่ง แต่แยกไว้ให้วาดไฟ */
  hot: number
  item: ItemKind | null
  /** ผลของไอเทมที่ติดตัวอยู่ (วินาทีที่เหลือ) */
  inked: number
  heavy: number
  springy: number
  shield: number
  stars: Set<number>
  boxes: Set<number>
  finish: number | null
  stumbles: number
  /** ทำอะไรคนอื่นไปบ้าง แสดงตอนจบ */
  score: { bump: number; stomp: number; ram: number }
  brain: Brain
  prev: Input
  jumpBuffer: number
  coyote: number
  /** เวลาที่กระโดดจังหวะแรกครั้งล่าสุด และครั้งที่กลายเป็นกระโดดพุ่งไปแล้ว */
  jumpAt: number
  flashAt: number
  gap: Gap | null
}

export type EventKind =
  | 'count' | 'go' | 'perfect' | 'jump' | 'jump2' | 'flash' | 'land' | 'stumble' | 'fall' | 'respawn'
  | 'boost' | 'spring' | 'star' | 'smash' | 'finish' | 'ready' | 'rage' | 'calm'
  | 'bump' | 'stomp' | 'ram' | 'box' | 'use' | 'ink' | 'weight' | 'slip' | 'block' | 'stuck' | 'far'
/** runner = ตัวที่เจอเหตุการณ์ value = id ของสิ่งที่เกี่ยวข้อง หรือ index ของตัวที่เป็นคนทำ */
export interface RaceEvent { kind: EventKind; runner: number; value: number }

export const topSpeed = (s: Stats): number => 12 + s.speed * 0.12
export const acceleration = (s: Stats): number => 8 + s.accel * 2
export const jumpSpeed = (s: Stats): number => 9.9 + s.jump * 0.24
export const staminaRegen = (s: Stats): number => 8 + s.stamina * 1.5
export const might = (s: Stats): number => 1 + s.power * 0.22
/** เร็วสุดตอนไปด้านข้าง และความไวที่เปลี่ยนทิศ */
export const sideSpeed = (s: Stats): number => 7.4 + s.control * 0.3
export const grip = (s: Stats, grounded: boolean): number => (grounded ? 9 + s.control * 1.4 : 5.5 + s.control * 0.8)
export const braking = (s: Stats): number => 20 + s.control * 2
