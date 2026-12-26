import { COURSES } from './core/course'
import type { Race } from './core/race'
import { makeRng } from './core/rng'
import type { Runner } from './core/runner'

/** สิ่งที่นับระหว่างแข่งหนึ่งรอบ ใช้ตัดสินภารกิจ */
export interface Tally { falls: number; rages: number; flashes: number }
export interface Run { race: Race; me: Runner; place: number; tally: Tally }
/** ภารกิจที่ทำแล้วของวันล่าสุดที่เล่น และจำนวนวันที่ทำครบติดกัน */
export interface Daily { day: string; done: string[]; streak: number; last: string }
export interface Mission { key: string; text: string; ok: (run: Run) => boolean }

const POOL: readonly { id: string; counts: readonly number[]; text: (n: number) => string; ok: (run: Run, n: number) => boolean }[] = [
  { id: 'stars', counts: [25, 30, 35], text: (n) => `เก็บดาวให้ได้ ${n} ดวงในรอบเดียว`, ok: ({ me }, n) => me.stars.size >= n },
  { id: 'stomp', counts: [1, 2], text: (n) => `เหยียบหัวคู่แข่ง ${n} ครั้ง (เปิดกติกาเหยียบหัว)`, ok: ({ me }, n) => me.score.stomp >= n },
  { id: 'bump', counts: [1, 2], text: (n) => `วิ่งชนคู่แข่งจนหยุด ${n} ครั้ง`, ok: ({ me }, n) => me.score.bump >= n },
  { id: 'podium', counts: [3], text: () => 'เข้าเส้นชัยใน 3 อันดับแรก', ok: ({ place }) => place <= 3 },
  { id: 'win', counts: [1], text: () => 'ชนะที่ 1 ในระดับปกติหรือดุเดือด', ok: ({ race, place }) => place === 1 && race.difficulty !== 'easy' },
  { id: 'dry', counts: [0], text: () => 'วิ่งจบโดยไม่ตกหลุมเลยสักครั้ง', ok: ({ tally }) => tally.falls === 0 },
  { id: 'flash', counts: [3, 5], text: (n) => `กระโดดพุ่ง ${n} ครั้งในรอบเดียว`, ok: ({ tally }, n) => tally.flashes >= n },
  { id: 'rage', counts: [1, 2], text: (n) => `แปลงร่าง ${n} ครั้งในรอบเดียว`, ok: ({ tally }, n) => tally.rages >= n },
  { id: 'course', counts: COURSES.map((_, i) => i), text: (n) => `วิ่งจบด่าน${COURSES[n].name}`, ok: ({ race }, n) => race.course.info.id === COURSES[n].id },
]
export const PER_DAY = 3
const DAY_MS = 864e5

/** วันที่ตามเวลาเครื่องของผู้เล่น เช่น 2026-12-26 */
export function dayKey(now: number, offset = 0): string {
  const d = new Date(now + offset * DAY_MS)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** ภารกิจของวันนั้น วันเดียวกันได้ชุดเดียวกันทุกครั้งที่เปิดเกม */
export function missions(day: string): Mission[] {
  let seed = 0
  for (const c of day) seed = Math.imul(seed ^ c.charCodeAt(0), 0x9e3779b1) >>> 0
  const rng = makeRng(seed)
  const pool = [...POOL]
  return Array.from({ length: PER_DAY }, () => {
    const [def] = pool.splice(Math.floor(rng() * pool.length), 1)
    const n = def.counts[Math.floor(rng() * def.counts.length)]
    return { key: `${def.id}-${n}`, text: def.text(n), ok: (run) => def.ok(run, n) }
  })
}

/** จำนวนวันติดกันที่ยังไม่ขาดช่วง: ทำครบวันนี้หรือเมื่อวาน */
export const streakNow = (d: Daily, now: number): number => (d.last === dayKey(now) || d.last === dayKey(now, -1) ? d.streak : 0)
export const doneToday = (d: Daily, now: number): readonly string[] => (d.day === dayKey(now) ? d.done : [])

/** นับภารกิจที่เพิ่งทำสำเร็จในรอบนี้ full = จำนวนวันติดกัน ถ้ารอบนี้ทำให้ครบพอดี */
export function settle(d: Daily, run: Run, now: number): { fresh: Mission[]; full: number | null } {
  const day = dayKey(now)
  const list = missions(day)
  if (d.day !== day) {
    d.day = day
    d.done = []
  }
  // เผื่อรายการของวันนี้เปลี่ยนไปหลังเกมอัปเดต
  d.done = d.done.filter((key) => list.some((m) => m.key === key))
  const fresh = list.filter((m) => !d.done.includes(m.key) && m.ok(run))
  d.done.push(...fresh.map((m) => m.key))
  if (!fresh.length || d.done.length < PER_DAY) return { fresh, full: null }
  d.streak = d.last === dayKey(now, -1) ? d.streak + 1 : d.last === day ? d.streak : 1
  d.last = day
  return { fresh, full: d.streak }
}

export function parseDaily(raw: unknown): Daily {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    day: typeof o.day === 'string' ? o.day : '',
    done: Array.isArray(o.done) ? o.done.filter((k): k is string => typeof k === 'string').slice(0, PER_DAY) : [],
    streak: Number.isInteger(o.streak) && (o.streak as number) > 0 ? (o.streak as number) : 0,
    last: typeof o.last === 'string' ? o.last : '',
  }
}
