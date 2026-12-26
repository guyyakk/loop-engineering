import { HALF_WIDTH, obstacleX, type Obstacle, type ZoneKind } from './course'
import type { Race } from './race'
import type { Rng } from './rng'
import { GRAVITY, idle, jumpSpeed, STEP, type Input, type Runner } from './runner'

export type Difficulty = 'easy' | 'normal' | 'hard'

export interface Brain {
  rng: Rng
  /** ตำแหน่งซ้ายขวาที่กำลังมุ่งไป */
  goal: number
  think: number
  /** สิ่งกีดขวาง/หลุมที่ตัดสินใจไปแล้วว่าจะพลาดหรือไม่ */
  judged: Map<string, boolean>
  dashing: boolean
  rageWait: number
  itemWait: number
  /** index ของตัวที่กำลังจะเบียดชน (-1 = ไม่มี) และกำลังจะกระโดดเหยียบหัวไหม */
  prey: number
  hop: boolean
  /** ฝีมือออกตัว (0-1) สุ่มครั้งเดียวต่อรอบ */
  start: number
}

export function makeBrain(rng: Rng): Brain {
  return { rng, goal: 0, think: 0, judged: new Map(), dashing: false, rageWait: 0.5 + rng() * 3, itemWait: 0.8 + rng() * 2, prey: -1, hop: false, start: rng() }
}

const MISTAKE = { easy: 0.2, normal: 0.1, hard: 0.035 }
/** โอกาสที่คู่แข่งกดแดชตรงสัญญาณจนได้ออกตัวพุ่ง */
const SHARP_START = { easy: 0.1, normal: 0.3, hard: 0.6 }
/** นิสัยหาเรื่อง: โอกาสต่อการคิดหนึ่งครั้ง (ราว 0.2 วินาที) ที่จะเข้าไปเบียดหรือเหยียบหัวเมื่อจังหวะเปิด */
const MISCHIEF = { easy: 0.04, normal: 0.1, hard: 0.2 }

/** อยากเข้าไปแค่ไหน (ลบ = อยาก) ทางเลื่อนคิดเพิ่มตามทิศที่พาไป */
const ZONE_COST: Record<ZoneKind, number> = { boost: -3.5, spring: -3.5, mud: 6, ice: 0, wave: 0, belt: 0 }

function blunder(race: Race, r: Runner, key: string): boolean {
  const known = r.brain.judged.get(key)
  if (known !== undefined) return known
  const slip = r.brain.rng() < (r.inked > 0 ? 0.5 : MISTAKE[race.difficulty])
  r.brain.judged.set(key, slip)
  return slip
}

/** สิ่งกีดขวางที่จะชนถ้าวิ่งที่ตำแหน่ง x นี้ ณ เวลาที่ไปถึง */
function blocks(race: Race, r: Runner, o: Obstacle, x: number): boolean {
  const arrive = race.time + Math.max(0, o.s - r.s) / Math.max(6, r.speed)
  return Math.abs(obstacleX(o, arrive) - x) < o.w + 0.6
}

function chooseLane(race: Race, r: Runner): number {
  const { course, rules } = race
  const ahead = course.obstacles.filter((o) => o.s > r.s - 0.5 && o.s < r.s + 21 && o.kind !== 'hurdle' && !race.broken.has(o.id))
  const boxes = rules.items && !r.item ? course.boxes.filter((b) => b.s > r.s + 1 && b.s < r.s + 18 && !r.boxes.has(b.id)) : []
  // คัดเฉพาะของที่อยู่ใกล้ก่อนเทียบทีละเลน
  const zones = course.zones.filter((z) => z.s1 >= r.s && z.s0 <= r.s + 20)
  const stars = course.stars.filter((star) => star.s > r.s + 2 && star.s < r.s + 16 && !r.stars.has(star.id))
  const traps = race.traps.filter((t) => t.speed === 0 && t.s > r.s && t.s < r.s + 12)
  const others = race.runners.filter((o) => o !== r && o.finish === null && o.mode === 'run' && Math.abs(o.s - r.s) < 9)
  let best = r.brain.goal
  let bestCost = Infinity
  for (let x = -HALF_WIDTH + 0.7; x <= HALF_WIDTH - 0.6; x += 0.6) {
    let cost = Math.abs(x - r.x) * 0.35 + Math.abs(x - r.brain.goal) * 0.12
    for (const o of ahead) if (blocks(race, r, o, x)) cost += 30 - (o.s - r.s)
    for (const z of zones) if (x >= z.x0 && x <= z.x1) cost += ZONE_COST[z.kind] + (z.kind === 'belt' ? -(z.push ?? 0) : 0)
    for (const star of stars) if (Math.abs(star.x - x) < 0.9) cost -= 0.8
    if (boxes.some((b) => Math.abs(b.x - x) < 0.7)) cost -= 3
    for (const t of traps) if (Math.abs(t.x - x) < 1) cost += 7
    for (const o of others) {
      const gap = o.s - r.s
      if (gap > 0 && gap < 4 && Math.abs(o.x - x) < 0.9) cost += 1.2
      // ตัวข้าง ๆ ขวางอยู่ ข้ามไปอีกฝั่งก็จะชนกัน
      if (Math.abs(gap) < 1.5 && (o.x - r.x) * (x - o.x) > -0.8 && Math.abs(x - r.x) > 0.5) cost += 3
      // หลบร่างเกรี้ยวกราดที่ไล่มา
      if (o.rage > 0 && r.rage <= 0 && gap < 0 && gap > -9 && Math.abs(o.x - x) < 1.6) cost += 5
    }
    if (cost < bestCost) {
      bestCost = cost
      best = x
    }
  }
  return best
}

const free = (o: Runner, r: Runner): boolean => o !== r && o.finish === null && o.mode === 'run' && o.safe <= 0

function pickPrey(race: Race, r: Runner): number {
  if (r.brain.rng() > (MISCHIEF[race.difficulty] * r.stats.power) / 3) return -1
  return race.runners.find((o) => free(o, r) && o.rage <= 0 && Math.abs(o.s - r.s) < 0.9 && Math.abs(o.x - r.x) < 2.6)?.index ?? -1
}

/** กระโดดตอนนี้แล้วจะลงบนหัวใครพอดีไหม */
function wantsHop(race: Race, r: Runner): boolean {
  if (!race.rules.stomp || !r.grounded || r.heavy > 0 || r.brain.rng() > MISCHIEF[race.difficulty] * 2.5) return false
  const air = (jumpSpeed(r.stats) / GRAVITY) * 1.6
  return race.runners.some((o) => free(o, r) && o.grounded && Math.abs(o.x - r.x) < 0.7 && Math.abs(o.s - r.s - (r.speed - o.speed) * air) < 0.6)
}

function worthUsing(race: Race, r: Runner): boolean {
  const late = r.brain.itemWait < -4
  const near = (from: number, to: number, wide = 99): boolean => race.runners.some((o) => free(o, r) && o.s - r.s > from && o.s - r.s < to && Math.abs(o.x - r.x) < wide)
  switch (r.item) {
    case 'chili': return !race.course.obstacles.some((o) => o.s > r.s && o.s < r.s + 9 && blocks(race, r, o, r.x))
    case 'ink': case 'weight': return near(0, 45) || late
    case 'banana': return (near(-13, -1) && !race.course.gaps.some((g) => r.s > g.s0 && r.s < g.s1 + 2)) || late
    case 'melon': return near(3, 28, 1.7) || late
    default: return true
  }
}

/** ตัดสินใจของคู่แข่งคอมพิวเตอร์ ใช้ปุ่มชุดเดียวกับผู้เล่น ไม่มีทางลัด */
export function decide(race: Race, r: Runner): Input {
  const { brain, animal } = r
  const input = idle()
  input.move = 1
  if (race.time < 0) return input
  brain.think -= 1
  if (brain.think <= 0) {
    brain.think = 8 + Math.floor(brain.rng() * 8)
    brain.prey = pickPrey(race, r)
    brain.hop = wantsHop(race, r)
    // โดนหมึกบังตา: วิ่งส่ายมั่ว
    brain.goal = r.inked > 0 ? (brain.rng() * 2 - 1) * 4 : chooseLane(race, r)
  }
  const prey = brain.prey >= 0 ? race.runners[brain.prey] : null
  const off = (prey ? prey.x : brain.goal) - r.x
  input.steer = prey ? Math.sign(off) : Math.abs(off) < 0.12 ? 0 : Math.max(-1, Math.min(1, off * 0.9))
  if (brain.hop) {
    input.jump = true
    brain.hop = false
  }

  // กระโดดข้ามสิ่งที่ขวางหน้า ถ้ายืนติดอยู่ก็ต้องกระโดดเหมือนกัน
  for (const o of race.course.obstacles) {
    const front = o.s - o.d - r.s
    if (front < 0 || front > Math.max(1, r.speed * 0.55) || race.broken.has(o.id) || !blocks(race, r, o, r.x)) continue
    if (r.speed > 5 && blunder(race, r, `o${o.id}`)) continue
    const tall = o.h > 1.2
    if (r.grounded && front < Math.max(0.6, r.speed * (tall ? 0.46 : 0.22))) input.jump = true
    else if (tall && !r.grounded && r.jumps === 1 && r.vy < 2) input.jump = true
  }
  for (const [i, g] of race.course.gaps.entries()) {
    if (r.s > g.s1 || g.s0 - r.s > 4) continue
    const slip = blunder(race, r, `g${i}`)
    if (r.grounded && g.s0 - r.s < Math.max(0.25, r.speed * 0.07) && !slip) input.jump = true
    if (r.grounded || r.jumps >= 2 || r.vy > 0.5 || slip) continue
    const airLeft = (r.vy + Math.sqrt(r.vy * r.vy + 60 * Math.max(0, r.y))) / 30
    if (r.s + r.speed * airLeft < g.s1 + 0.6 && r.y < 1.3) input.jump = true
  }

  // แดชเป็นช่วง เก็บแรงไว้ให้ฟื้นก่อน แล้วใส่หมดตอนท้าย
  const last = race.course.length - r.s < 70
  if (r.stamina > 88 || last) brain.dashing = true
  if (r.stamina < 7) brain.dashing = false
  const reaction = brain.start < SHARP_START[race.difficulty] ? 0 : 0.35 + brain.start * 0.5
  input.dash = brain.dashing && r.rage <= 0 && race.time > reaction

  if (r.item) {
    brain.itemWait -= STEP
    if (brain.itemWait <= 0 && r.mode === 'run' && worthUsing(race, r)) {
      input.item = true
      brain.itemWait = 0.8 + brain.rng() * 2.4
    }
  }
  if (r.gauge >= 100) {
    brain.rageWait -= STEP
    const near = race.runners.some((o) => o !== r && o.finish === null && Math.abs(o.s - r.s) < 8)
    if (brain.rageWait <= 0 && (animal.skill.kind !== 'quake' || near || brain.rageWait < -5)) {
      input.rage = true
      brain.rageWait = 0.5 + brain.rng() * 3
    }
  }
  // ปุ่มกระโดดต้องปล่อยก่อนกดใหม่ เหมือนผู้เล่นจริง
  if (r.prev.jump) input.jump = false
  return input
}
