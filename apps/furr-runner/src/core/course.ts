import { makeRng, type Rng } from './rng'

/** ครึ่งความกว้างของถนน (เมตร) — ทุกอย่างในสนามใช้พิกัด s = ระยะตามถนน, x = ซ้ายขวา (ขวาเป็นบวก), y = ความสูงจากพื้น */
export const HALF_WIDTH = 5
export const FALL_SECONDS = 0.95
/** ถอยหลังได้ไกลสุดแค่นี้ มีรั้วกั้นอยู่หลังจุดออกตัว */
export const BACK_FENCE = -7

export type CourseId = 'rice' | 'beach' | 'fair' | 'snow' | 'mist' | 'city'
export type ObstacleKind = 'hurdle' | 'bale' | 'wall' | 'roller'

export interface Obstacle {
  id: number
  kind: ObstacleKind
  s: number
  x: number
  /** ครึ่งกว้าง / ครึ่งลึก / สูง */
  w: number
  d: number
  h: number
  /** roller กลิ้งไปมาซ้ายขวา */
  sway: number
  rate: number
  phase: number
}
/** พื้นพิเศษ: ice ลื่นแต่เร็ว, belt ทางเลื่อน, wave คลื่นซัดข้ามทาง */
export type ZoneKind = 'boost' | 'spring' | 'mud' | 'ice' | 'belt' | 'wave'
export interface Zone {
  kind: ZoneKind
  s0: number
  s1: number
  x0: number
  x1: number
  /** belt: พาไปข้างหน้ากี่เมตรต่อวินาที (ลบ = ไหลย้อน), wave: ดันไปด้านข้างแรงสุดเท่าไร */
  push?: number
  /** wave: กี่ลูกต่อวินาที และเริ่มตรงไหนของรอบ */
  rate?: number
  phase?: number
}
export interface Gap { s0: number; s1: number }
export interface Star { id: number; s: number; x: number; y: number }
/** กล่องไอเทม มีผลเฉพาะโหมดเปิดไอเทม */
export interface Box { id: number; s: number; x: number }

export interface CourseInfo {
  id: CourseId
  name: string
  text: string
  level: string
  length: number
  seed: number
  spacing: number
  patterns: readonly Pattern[]
  bend: number
  hill: number
  /** ข้อความตอนตกหลุม */
  fall: string
}
type Pattern = 'hurdle' | 'twin' | 'bales' | 'roller' | 'gap' | 'wideGap' | 'mud' | 'wall' | 'boost' | 'bounce' | 'waves' | 'ice' | 'iceGap' | 'belts'

export const COURSES: readonly CourseInfo[] = [
  {
    id: 'rice', name: 'ทุ่งรวงทอง', text: 'ทางกว้าง ข้ามคลองและฟางก้อน', level: 'ง่าย',
    length: 820, seed: 11, spacing: 33, bend: 0.8, hill: 0.7, fall: 'ตกน้ำ!',
    patterns: ['hurdle', 'bales', 'bounce', 'gap', 'boost', 'mud', 'twin', 'bales', 'bounce', 'roller', 'boost', 'wideGap'],
  },
  {
    id: 'beach', name: 'หาดทรายแก้ว', text: 'คลื่นซัดข้ามทาง กระโดดหลบได้', level: 'ง่าย',
    length: 860, seed: 71, spacing: 32, bend: 0.95, hill: 0, fall: 'ตกน้ำ!',
    patterns: ['hurdle', 'waves', 'bounce', 'bales', 'boost', 'gap', 'waves', 'roller', 'bounce', 'twin', 'waves', 'boost', 'wideGap'],
  },
  {
    id: 'fair', name: 'งานวัดคืนเพ็ญ', text: 'ลูกบอลกลิ้งกับกำแพงลัง', level: 'กลาง',
    length: 940, seed: 29, spacing: 30, bend: 1.15, hill: 0.45, fall: 'ตกน้ำ!',
    patterns: ['twin', 'roller', 'bounce', 'boost', 'wall', 'bales', 'gap', 'bounce', 'roller', 'boost', 'mud', 'wall', 'wideGap'],
  },
  {
    id: 'snow', name: 'ภูหิมะขาว', text: 'พื้นน้ำแข็ง เร็วแต่ลื่น', level: 'กลาง',
    length: 960, seed: 37, spacing: 29, bend: 1.2, hill: 1.2, fall: 'ตกน้ำแข็ง!',
    patterns: ['hurdle', 'ice', 'bounce', 'roller', 'iceGap', 'boost', 'bales', 'ice', 'bounce', 'wall', 'gap', 'boost', 'iceGap'],
  },
  {
    id: 'mist', name: 'ดอยหมอกหนาว', text: 'เนินสูง เหวกว้าง โค้งต่อเนื่อง', level: 'ยาก',
    length: 1040, seed: 53, spacing: 27.5, bend: 1.4, hill: 1.7, fall: 'ตกเหว!',
    patterns: ['gap', 'twin', 'bounce', 'wall', 'boost', 'wideGap', 'roller', 'bounce', 'bales', 'gap', 'boost', 'wall', 'twin'],
  },
  {
    id: 'city', name: 'ดาดฟ้าเมืองไฟ', text: 'วิ่งบนหลังคา มีทางเลื่อน', level: 'ยาก',
    length: 1060, seed: 97, spacing: 27, bend: 1.05, hill: 0.55, fall: 'ตกตึก!',
    patterns: ['gap', 'belts', 'bounce', 'wall', 'boost', 'twin', 'belts', 'wideGap', 'bounce', 'roller', 'gap', 'belts', 'bales', 'wall'],
  },
]

export interface Course {
  info: CourseInfo
  length: number
  obstacles: Obstacle[]
  zones: Zone[]
  gaps: Gap[]
  stars: Star[]
  boxes: Box[]
}

export function courseInfo(id: CourseId): CourseInfo {
  const found = COURSES.find((c) => c.id === id)
  if (!found) throw new Error(`ไม่มีด่านชื่อ ${id}`)
  return found
}

export function buildCourse(id: CourseId): Course {
  const info = courseInfo(id)
  const rng = makeRng(info.seed)
  const course: Course = { info, length: info.length, obstacles: [], zones: [], gaps: [], stars: [], boxes: [] }
  const boxes = (at: number): void => {
    for (const x of [-3.3, -1.1, 1.1, 3.3]) course.boxes.push({ id: course.boxes.length, s: at, x })
  }
  boxes(32)
  let s = 48
  let turn = 0
  while (s < info.length - 45) {
    s = place(course, info.patterns[turn % info.patterns.length], s, rng)
    turn += 1
    if (turn % 3 === 0) {
      s += 11
      boxes(s)
    }
    s += info.spacing * (0.72 + rng() * 0.3)
  }
  return course
}

const lanes = [-3.4, 0, 3.4]

function place(c: Course, pattern: Pattern, s: number, rng: Rng): number {
  const obstacle = (kind: ObstacleKind, at: number, x: number, w: number, d: number, h: number, sway = 0, rate = 0): void => {
    c.obstacles.push({ id: c.obstacles.length, kind, s: at, x, w, d, h, sway, rate, phase: rng() * Math.PI * 2 })
  }
  const star = (at: number, x: number, y = 0.9): void => {
    c.stars.push({ id: c.stars.length, s: at, x, y })
  }
  const lane = Math.floor(rng() * 3)
  switch (pattern) {
    case 'hurdle':
      obstacle('hurdle', s, 0, HALF_WIDTH, 0.15, 0.95)
      for (let i = -1; i <= 1; i++) star(s + i * 2.2, lanes[lane], 2.3 - Math.abs(i) * 0.6)
      return s
    case 'twin':
      obstacle('hurdle', s, 0, HALF_WIDTH, 0.15, 0.95)
      obstacle('hurdle', s + 14, 0, HALF_WIDTH, 0.15, 0.95)
      star(s, lanes[lane], 2.2)
      star(s + 14, lanes[(lane + 1) % 3], 2.2)
      return s + 14
    case 'bales':
      // เหลือช่องว่างหนึ่งเลน แล้วสลับเลนในแถวถัดไป
      for (const row of [0, 1]) {
        const open = (lane + row) % 3
        for (let i = 0; i < 3; i++) if (i !== open) obstacle('bale', s + row * 15, lanes[i], 1.25, 0.85, 1.75)
        star(s + row * 15 - 1.5, lanes[open])
        star(s + row * 15 + 1.5, lanes[open])
      }
      return s + 15
    case 'wall': {
      const x = lanes[lane]
      const left = x - 1.5 + HALF_WIDTH
      const right = HALF_WIDTH - (x + 1.5)
      if (left > 0.6) obstacle('wall', s, -HALF_WIDTH + left / 2, left / 2, 0.6, 2.15)
      if (right > 0.6) obstacle('wall', s, HALF_WIDTH - right / 2, right / 2, 0.6, 2.15)
      star(s, x)
      star(s, lanes[(lane + 1) % 3], 3.2)
      return s
    }
    case 'roller':
      obstacle('roller', s, 0, 1.15, 1, 2, 3.6, 1.5 + rng() * 0.5)
      obstacle('roller', s + 13, 0, 1.15, 1, 2, 3.6, 1.7 + rng() * 0.5)
      star(s + 6.5, lanes[lane])
      return s + 13
    case 'gap': {
      const size = 5.4 + rng() * 1.6
      c.gaps.push({ s0: s, s1: s + size })
      for (let i = 0; i < 3; i++) star(s + size * (0.2 + i * 0.3), lanes[lane], i === 1 ? 2.4 : 1.9)
      return s + size
    }
    case 'wideGap': {
      const size = 11 + rng() * 2
      // แผ่นสปริงช่วยคนที่เข้าเลนถูก ที่เหลือต้องกระโดดสองจังหวะ
      c.zones.push({ kind: 'spring', s0: s - 2.4, s1: s - 0.4, x0: lanes[lane] - 1.4, x1: lanes[lane] + 1.4 })
      c.gaps.push({ s0: s, s1: s + size })
      for (let i = 0; i < 3; i++) star(s + size * (0.25 + i * 0.25), lanes[lane], i === 1 ? 4 : 3.4)
      return s + size
    }
    case 'mud': {
      const side = rng() < 0.5 ? -1 : 1
      c.zones.push({ kind: 'mud', s0: s, s1: s + 13, x0: side < 0 ? -HALF_WIDTH : -1.2, x1: side < 0 ? 1.2 : HALF_WIDTH })
      for (let i = 0; i < 3; i++) star(s + 2 + i * 4, -side * 3.2)
      return s + 13
    }
    case 'bounce': {
      // เด้งต่อกันสามแผ่นด้วยความเร็ววิ่งปกติ แดชอยู่จะเลยแผ่นถัดไป
      for (let i = 0; i < 3; i++) {
        const at = s + i * 12.6
        c.zones.push({ kind: 'spring', s0: at, s1: at + 2.8, x0: lanes[lane] - 1.4, x1: lanes[lane] + 1.4 })
        star(at + 7.7, lanes[lane], 4.4)
      }
      return s + 28
    }
    case 'waves':
      // คลื่นสองช่วงจังหวะไม่ตรงกัน มีของขวางอยู่ฝั่งที่คลื่นดันไป
      for (const i of [0, 1]) {
        const at = s + i * 15
        c.zones.push({ kind: 'wave', s0: at, s1: at + 10, x0: -HALF_WIDTH, x1: HALF_WIDTH, push: 6.2, rate: 0.27, phase: (lane / 3 + i * 0.4) % 1 })
        for (let n = 0; n < 3; n++) star(at + 2 + n * 3, lanes[(lane + i) % 3])
      }
      obstacle('bale', s + 12.5, lanes[2], 1.25, 0.85, 1.75)
      return s + 25
    case 'ice':
      c.zones.push({ kind: 'ice', s0: s, s1: s + 25, x0: -HALF_WIDTH, x1: HALF_WIDTH })
      for (const row of [0, 1]) {
        obstacle('bale', s + 9 + row * 12, lanes[(lane + row) % 3], 1.25, 0.85, 1.75)
        star(s + 9 + row * 12, lanes[(lane + row + 1) % 3])
        star(s + 9 + row * 12, lanes[(lane + row) % 3], 3)
      }
      return s + 25
    case 'iceGap': {
      const size = 7 + rng() * 1.2
      c.zones.push({ kind: 'ice', s0: s, s1: s + 11, x0: -HALF_WIDTH, x1: HALF_WIDTH })
      c.gaps.push({ s0: s + 11, s1: s + 11 + size })
      for (let i = 0; i < 3; i++) star(s + 11 + size * (0.2 + i * 0.3), lanes[lane], i === 1 ? 2.6 : 2)
      return s + 11 + size
    }
    case 'belts': {
      // เลนหนึ่งส่งไปข้างหน้า อีกเลนไหลย้อนแต่มีดาวล่อ เลนที่เหลืออยู่นิ่งหรือไหลย้อนด้วย
      const back = (lane + (rng() < 0.5 ? 1 : 2)) % 3
      const both = rng() < 0.35
      for (let i = 0; i < 3; i++) {
        const push = i === lane ? 5.5 : i === back || both ? -4.6 : 0
        if (push) c.zones.push({ kind: 'belt', s0: s, s1: s + 17, x0: lanes[i] - 1.6, x1: lanes[i] + 1.6, push })
      }
      for (let i = 0; i < 5; i++) star(s + 2.5 + i * 3, lanes[back])
      return s + 17
    }
    case 'boost':
      c.zones.push({ kind: 'boost', s0: s, s1: s + 3.2, x0: lanes[lane] - 1.3, x1: lanes[lane] + 1.3 })
      for (let i = 0; i < 4; i++) star(s + 6 + i * 2.6, lanes[lane])
      return s + 12
  }
}

/** ตำแหน่งซ้ายขวาของสิ่งกีดขวางตามเวลา (มีแค่ roller ที่ขยับ) */
export function obstacleX(o: Obstacle, time: number): number {
  return o.sway ? o.x + Math.sin(o.phase + time * o.rate) * o.sway : o.x
}

/** คลื่นหนึ่งรอบ ซัดเข้าแล้วไหลกลับกินเวลาเท่านี้ ที่เหลือเป็นช่วงเว้น */
export const SURF_PART = 0.75
/** คลื่นตอนนี้: reach = ท่วมจากขอบซ้ายไปกี่ส่วนของถนน (0-1), push = แรงดันด้านข้าง (ขวาเป็นบวก) ซัดเข้า ไหลกลับ แล้วเว้นช่วง */
export function surf(z: Zone, time: number): { reach: number; push: number } {
  const turn = time * (z.rate ?? 0) + (z.phase ?? 0)
  const part = (turn - Math.floor(turn)) / SURF_PART
  if (part >= 1) return { reach: 0, push: 0 }
  const a = part * Math.PI * 2
  return { reach: (1 - Math.cos(a)) / 2, push: Math.sin(a) * (z.push ?? 0) }
}
/** จุดนี้ของถนนเปียกอยู่ไหม */
export const soaked = (z: Zone, time: number, x: number): boolean => x < z.x0 + (z.x1 - z.x0) * surf(z, time).reach

export function gapAt(c: Course, s: number): Gap | undefined {
  return c.gaps.find((g) => s > g.s0 && s < g.s1)
}
