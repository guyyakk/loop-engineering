import { makeRng, type Rng } from './rng'

/** ครึ่งความกว้างของถนน (เมตร) — ทุกอย่างในสนามใช้พิกัด s = ระยะตามถนน, x = ซ้ายขวา (ขวาเป็นบวก), y = ความสูงจากพื้น */
export const HALF_WIDTH = 5
export const FALL_SECONDS = 0.95

export type CourseId = 'rice' | 'fair' | 'mist'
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
export interface Zone { kind: 'boost' | 'spring' | 'mud'; s0: number; s1: number; x0: number; x1: number }
export interface Gap { s0: number; s1: number }
export interface Star { id: number; s: number; x: number; y: number }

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
}
type Pattern = 'hurdle' | 'twin' | 'bales' | 'roller' | 'gap' | 'wideGap' | 'mud' | 'wall' | 'boost'

export const COURSES: readonly CourseInfo[] = [
  {
    id: 'rice', name: 'ทุ่งรวงทอง', text: 'ทางกว้าง ข้ามคลองและฟางก้อน', level: 'ง่าย',
    length: 820, seed: 11, spacing: 33, bend: 0.8, hill: 0.7,
    patterns: ['hurdle', 'bales', 'gap', 'boost', 'mud', 'twin', 'bales', 'roller', 'boost', 'wideGap'],
  },
  {
    id: 'fair', name: 'งานวัดคืนเพ็ญ', text: 'ลูกบอลกลิ้งกับกำแพงลัง', level: 'กลาง',
    length: 940, seed: 29, spacing: 30, bend: 1.15, hill: 0.45,
    patterns: ['twin', 'roller', 'boost', 'wall', 'bales', 'gap', 'roller', 'boost', 'mud', 'wall', 'wideGap'],
  },
  {
    id: 'mist', name: 'ดอยหมอกหนาว', text: 'เนินสูง เหวกว้าง โค้งต่อเนื่อง', level: 'ยาก',
    length: 1040, seed: 53, spacing: 27.5, bend: 1.4, hill: 1.7,
    patterns: ['gap', 'twin', 'wall', 'boost', 'wideGap', 'roller', 'bales', 'gap', 'boost', 'wall', 'twin'],
  },
]

export interface Course {
  info: CourseInfo
  length: number
  obstacles: Obstacle[]
  zones: Zone[]
  gaps: Gap[]
  stars: Star[]
}

export function courseInfo(id: CourseId): CourseInfo {
  const found = COURSES.find((c) => c.id === id)
  if (!found) throw new Error(`ไม่มีด่านชื่อ ${id}`)
  return found
}

export function buildCourse(id: CourseId): Course {
  const info = courseInfo(id)
  const rng = makeRng(info.seed)
  const course: Course = { info, length: info.length, obstacles: [], zones: [], gaps: [], stars: [] }
  let s = 48
  let turn = 0
  while (s < info.length - 45) {
    s = place(course, info.patterns[turn % info.patterns.length], s, rng)
    s += info.spacing * (0.72 + rng() * 0.3)
    turn += 1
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

export function gapAt(c: Course, s: number): Gap | undefined {
  return c.gaps.find((g) => s > g.s0 && s < g.s1)
}
