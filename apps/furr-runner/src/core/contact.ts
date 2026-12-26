import { HALF_WIDTH } from './course'
import { LASTS } from './items'
import type { Race } from './race'
import { might, type Runner } from './runner'

/** ระยะที่ตัวแตะกันตามแนวถนนและด้านข้าง */
const LONG = 0.95
const WIDE = 0.85
/** แรงชนเท่านี้ (ความเร็วเข้าหากันคูณสัดส่วนแรง) อีกฝ่ายถึงจะหยุด */
export const BUMP_FORCE = 3.4
const EDGE = HALF_WIDTH - 0.45
const clampX = (x: number): number => Math.max(-EDGE, Math.min(EDGE, x))

/** สิ่งที่ตัวหนึ่งทำกับอีกตัวได้ */
export const BLOWS = ['bump', 'stomp', 'ram', 'quake', 'ink', 'weight'] as const
export type Blow = (typeof BLOWS)[number]
/** รอเจ้าของตัวที่โดนตอบรับนานสุดเท่านี้ (วินาที) */
const GUESS = 1.5

/** by ทำใส่ to คืน true ถ้าโดนจริง ฝ่ายที่ลงมือเป็นคนตัดสินว่าโดน แล้วส่งข่าวให้เครื่องที่คุมอีกฝ่ายรับผลไป */
export function strike(race: Race, blow: Blow, by: Runner, to: Runner, speed = 0, vx = 0): boolean {
  if (!to.own) race.relay?.tell({ kind: 'blow', blow, by: by.index, to: to.index, speed, vx })
  return suffer(race, blow, by.index, to, speed, vx)
}

/** ผลที่เกิดกับตัวที่โดน กันไว้ได้คืน false */
export function suffer(race: Race, blow: Blow, by: number, to: Runner, speed: number, vx: number): boolean {
  if (race.guard(to)) return false
  if (blow === 'ink') to.inked = LASTS.ink
  else if (blow === 'weight') {
    to.heavy = LASTS.weight
    to.springy = 0
  } else {
    race.halt(to, blow === 'bump' ? 'stun' : blow === 'stomp' ? 'flat' : 'down')
    if (blow === 'ram') {
      to.y = Math.max(to.y, 0.1)
      to.vy = 9
      to.grounded = false
    }
    to.speed = speed
    to.vx = vx
    if (!to.own) to.guess = GUESS
  }
  race.emit(blow === 'quake' ? 'ram' : blow, to.index, by)
  return true
}

/** ตัวต่อตัวทุกคู่ในสนาม: เหยียบหัว ร่างเกรี้ยวกราดชนกระเด็น ชนให้หยุด หรือแค่เบียดกัน */
export function contacts(race: Race): void {
  const rs = race.runners
  for (let i = 0; i < rs.length; i++) {
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i]
      const b = rs[j]
      if (a.mode !== 'run' || b.mode !== 'run' || a.finish !== null || b.finish !== null || !(a.own || b.own)) continue
      const reach = a.rage > 0 || b.rage > 0 ? 1.4 : 1
      const ds = b.s - a.s
      const dx = b.x - a.x
      if (Math.abs(ds) > LONG * reach || Math.abs(dx) > WIDE * reach) continue
      if (a.rage > 0 !== b.rage > 0) {
        ram(race, a.rage > 0 ? a : b, a.rage > 0 ? b : a)
        continue
      }
      if (race.rules.stomp && (stomp(race, a, b) || stomp(race, b, a))) continue
      if (Math.abs(a.y - b.y) > 1) continue
      if (!bump(race, a, b, ds, dx)) shove(a, b, dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx), Math.abs(dx))
    }
  }
}

/** top ตกลงมาโดนหัว low พอดี: ตัวล่างแบน ตัวบนเด้งขึ้นและได้เกจ */
function stomp(race: Race, top: Runner, low: Runner): boolean {
  const over = top.y - low.y
  if (!top.own || top.grounded || top.vy >= 0 || over < 0.7 || over > 1.9 || low.safe > 0) return false
  top.y = low.y + 1.3
  race.bounce(top, 'stomp')
  // ฟองหรือร่างเกรี้ยวกราดรับไว้ได้: ตัวบนแค่เด้ง
  if (strike(race, 'stomp', top, low)) top.score.stomp += 1
  else race.emit('spring', top.index)
  return true
}

function ram(race: Race, hot: Runner, cold: Runner): void {
  // แกะลอยอยู่ข้างบนก็ยังทับคนข้างล่างได้
  if (!hot.own || Math.abs(hot.y - cold.y) > (hot.animal.skill.kind === 'float' ? 3.4 : 1.6) || cold.safe > 0) return
  if (strike(race, 'ram', hot, cold, hot.speed * 0.5, (cold.x >= hot.x ? 1 : -1) * 6.5)) hot.score.ram += 1
}

/** ฝ่ายที่พุ่งเข้าหาแรงกว่าทำให้อีกฝ่ายหยุด คืน false ถ้าชนเบาเกินไป */
function bump(race: Race, a: Runner, b: Runner, ds: number, dx: number): boolean {
  const far = Math.hypot(ds, dx) || 1
  const ns = ds / far
  const nx = dx / far
  const va = a.speed * ns + a.vx * nx
  const vb = b.speed * ns + b.vx * nx
  const closing = va - vb
  if (closing < 1.5) return false
  const pa = Math.max(0, va) * might(a.stats)
  const pb = Math.max(0, -vb) * might(b.stats)
  if (Math.abs(pa - pb) < 0.1 * Math.max(pa, pb)) return false
  const [hitter, victim, way] = pa > pb ? [a, b, 1] : [b, a, -1]
  if (!hitter.own || victim.safe > 0 || (closing * might(hitter.stats)) / might(victim.stats) < BUMP_FORCE) return false
  hitter.speed *= 1 - 0.12 * Math.abs(ns)
  hitter.vx *= 1 - 0.8 * Math.abs(nx)
  if (strike(race, 'bump', hitter, victim, ns * way * 3, nx * way * 5)) hitter.score.bump += 1
  return true
}

/** ดันออกจากกันด้านข้าง ตัวที่แรงกว่าขยับน้อยกว่า */
function shove(a: Runner, b: Runner, side: number, gap: number): void {
  const push = (WIDE - gap) * 0.22 * side
  if (push * side <= 0) return
  const wa = might(a.stats) ** 2
  const wb = might(b.stats) ** 2
  if (a.own) a.x = clampX(a.x - (push * wb) / (wa + wb))
  if (b.own) b.x = clampX(b.x + (push * wa) / (wa + wb))
}
