import { HALF_WIDTH, obstacleX, type Obstacle } from './course'
import type { Rng } from './rng'
import type { Input, Race, Runner } from './race'

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface Brain {
  rng: Rng
  /** ตำแหน่งซ้ายขวาที่กำลังมุ่งไป */
  goal: number
  think: number
  /** สิ่งกีดขวาง/หลุมที่ตัดสินใจไปแล้วว่าจะพลาดหรือไม่ */
  judged: Map<string, boolean>
  dashing: boolean
  skillWait: number
  /** ฝีมือออกตัว (0-1) สุ่มครั้งเดียวต่อรอบ */
  start: number
}

export function makeBrain(rng: Rng): Brain {
  return { rng, goal: 0, think: 0, judged: new Map(), dashing: false, skillWait: 0.5 + rng() * 3, start: rng() }
}

const MISTAKE = { easy: 0.2, normal: 0.1, hard: 0.035 }
/** โอกาสที่คู่แข่งกดแดชตรงสัญญาณจนได้ออกตัวพุ่ง */
const SHARP_START = { easy: 0.1, normal: 0.3, hard: 0.6 }

function blunder(race: Race, r: Runner, key: string): boolean {
  const known = r.brain.judged.get(key)
  if (known !== undefined) return known
  const slip = r.brain.rng() < MISTAKE[race.difficulty]
  r.brain.judged.set(key, slip)
  return slip
}

/** สิ่งกีดขวางที่จะชนถ้าวิ่งที่ตำแหน่ง x นี้ ณ เวลาที่ไปถึง */
function blocks(race: Race, r: Runner, o: Obstacle, x: number): boolean {
  const arrive = race.time + Math.max(0, o.s - r.s) / Math.max(6, r.speed)
  return Math.abs(obstacleX(o, arrive) - x) < o.w + 0.6
}

function chooseLane(race: Race, r: Runner): number {
  const { course } = race
  const ahead = course.obstacles.filter((o) => o.s > r.s - 0.5 && o.s < r.s + 21 && o.kind !== 'hurdle' && !race.broken.has(o.id))
  let best = r.brain.goal
  let bestCost = Infinity
  for (let x = -HALF_WIDTH + 0.7; x <= HALF_WIDTH - 0.6; x += 0.6) {
    let cost = Math.abs(x - r.x) * 0.35 + Math.abs(x - r.brain.goal) * 0.12
    for (const o of ahead) if (blocks(race, r, o, x)) cost += 30 - (o.s - r.s)
    for (const z of course.zones) {
      if (z.s1 < r.s || z.s0 > r.s + 20 || x < z.x0 || x > z.x1) continue
      cost += z.kind === 'mud' ? 6 : -3.5
    }
    for (const star of course.stars) {
      if (star.s > r.s + 2 && star.s < r.s + 16 && Math.abs(star.x - x) < 0.9 && !r.stars.has(star.id)) cost -= 0.8
    }
    for (const o of race.runners) if (o !== r && o.s > r.s && o.s < r.s + 4 && Math.abs(o.x - x) < 0.9) cost += 1.2
    if (cost < bestCost) {
      bestCost = cost
      best = x
    }
  }
  return best
}

/** ตัดสินใจของคู่แข่งคอมพิวเตอร์ ใช้ปุ่มชุดเดียวกับผู้เล่น ไม่มีทางลัด */
export function decide(race: Race, r: Runner): Input {
  const { brain, animal } = r
  const input: Input = { steer: 0, jump: false, dash: false, skill: false }
  if (race.time < 0) return input
  brain.think -= 1
  if (brain.think <= 0) {
    brain.think = 8 + Math.floor(brain.rng() * 8)
    brain.goal = chooseLane(race, r)
  }
  const off = brain.goal - r.x
  input.steer = Math.abs(off) < 0.12 ? 0 : Math.max(-1, Math.min(1, off * 0.9))

  // กระโดดข้ามสิ่งที่ขวางหน้า
  for (const o of race.course.obstacles) {
    const front = o.s - o.d - r.s
    if (front < 0 || front > r.speed * 0.55 || race.broken.has(o.id) || !blocks(race, r, o, r.x)) continue
    if (blunder(race, r, `o${o.id}`)) continue
    const tall = o.h > 1.2
    if (r.grounded && front < r.speed * (tall ? 0.46 : 0.22)) input.jump = true
    else if (tall && !r.grounded && r.jumps === 1 && r.vy < 2) input.jump = true
  }
  for (const [i, g] of race.course.gaps.entries()) {
    if (r.s > g.s1 || g.s0 - r.s > 4) continue
    const slip = blunder(race, r, `g${i}`)
    if (r.grounded && g.s0 - r.s < r.speed * 0.07 && !slip) input.jump = true
    if (r.grounded || r.jumps >= 2 || r.vy > 0.5 || slip) continue
    const airLeft = (r.vy + Math.sqrt(r.vy * r.vy + 60 * Math.max(0, r.y))) / 30
    if (r.s + r.speed * airLeft < g.s1 + 0.6 && r.y < 1.3) input.jump = true
  }

  // แดชเป็นช่วง เก็บแรงไว้ให้ฟื้นก่อน แล้วใส่หมดตอนท้าย
  const last = race.course.length - r.s < 70
  if (r.stamina > 88 || last) brain.dashing = true
  if (r.stamina < 7) brain.dashing = false
  const reaction = brain.start < SHARP_START[race.difficulty] ? 0 : 0.35 + brain.start * 0.5
  input.dash = brain.dashing && r.skillTime <= 0 && race.time > reaction

  if (r.gauge >= 100) {
    brain.skillWait -= 1 / 60
    const near = race.runners.some((o) => o !== r && o.finish === null && Math.abs(o.s - r.s) < 8)
    if (brain.skillWait <= 0 && (animal.skill.kind !== 'quake' || near || brain.skillWait < -5)) {
      input.skill = true
      brain.skillWait = 0.5 + brain.rng() * 3
    }
  }
  // ปุ่มกระโดดต้องปล่อยก่อนกดใหม่ เหมือนผู้เล่นจริง
  if (r.prev.jump) input.jump = false
  return input
}
