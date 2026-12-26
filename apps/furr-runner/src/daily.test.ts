import { describe, expect, it } from 'vitest'
import { buildCourse, COURSES } from './core/course'
import { Race } from './core/race'
import { dayKey, doneToday, missions, parseDaily, PER_DAY, settle, streakNow, type Daily, type Run } from './daily'

const NOON = new Date(2026, 11, 26, 12).getTime()
const DAY = 864e5
const empty = (): Daily => parseDaily(null)
/** รอบแข่งที่ทำครบทุกภารกิจ */
const perfect = (course = COURSES[0].id): Run => {
  const race = new Race({ course: buildCourse(course), player: 'dog', field: ['dog'], difficulty: 'hard', seed: 1 })
  const me = race.runners[0]
  for (let i = 0; i < 40; i++) me.stars.add(i)
  me.score = { bump: 5, stomp: 5, ram: 5 }
  return { race, me, place: 1, tally: { falls: 0, rages: 5, flashes: 9 } }
}
/** ด่านที่ภารกิจของวันนั้นขอ ถ้าไม่ได้ขอก็ด่านแรก */
const wantedCourse = (now: number) => COURSES[Number(missions(dayKey(now)).find((m) => m.key.startsWith('course-'))?.key.split('-')[1] ?? 0)].id

describe('ภารกิจประจำวัน', () => {
  it('วันเดียวกันได้ชุดเดียวกัน 3 ข้อไม่ซ้ำ และทั้งปีเจอครบทุกแบบ', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 365; i++) {
      const list = missions(dayKey(NOON, i))
      expect(missions(dayKey(NOON, i)).map((m) => m.key)).toEqual(list.map((m) => m.key))
      const kinds = list.map((m) => m.key.split('-')[0])
      expect(new Set(kinds).size).toBe(PER_DAY)
      for (const m of list) {
        expect(m.text).not.toContain('undefined')
        seen.add(m.key.startsWith('course') ? m.key : m.key.split('-')[0])
      }
    }
    expect(seen.size).toBe(8 + COURSES.length)
  })
  it('ทำครบแล้วนับวันติดกัน ทำซ้ำวันเดิมไม่นับเพิ่ม ขาดหนึ่งวันเริ่มใหม่', () => {
    const d = empty()
    const play = (now: number) => settle(d, perfect(wantedCourse(now)), now)
    expect(play(NOON)).toMatchObject({ full: 1, fresh: { length: PER_DAY } })
    expect(play(NOON)).toEqual({ full: null, fresh: [] })
    expect(play(NOON + DAY).full).toBe(2)
    expect(streakNow(d, NOON + DAY)).toBe(2)
    expect(streakNow(d, NOON + 2 * DAY)).toBe(2)
    expect(streakNow(d, NOON + 3 * DAY)).toBe(0)
    expect(doneToday(d, NOON + 2 * DAY)).toEqual([])
    expect(play(NOON + 3 * DAY).full).toBe(1)
  })
  it('รอบที่ทำไม่ได้เลยไม่นับ และรายการที่ไม่ใช่ของวันนี้ไม่ช่วยให้ครบ', () => {
    const d: Daily = { day: dayKey(NOON), done: ['เก่า-1', 'เก่า-2'], streak: 4, last: dayKey(NOON, -1) }
    const bad = perfect()
    bad.me.stars.clear()
    bad.me.score = { bump: 0, stomp: 0, ram: 0 }
    const run: Run = { ...bad, place: 7, tally: { falls: 3, rages: 0, flashes: 0 } }
    const left = missions(dayKey(NOON)).filter((m) => m.ok(run)).length
    expect(settle(d, run, NOON).full).toBeNull()
    expect(d.done).toHaveLength(left)
    expect(d.streak).toBe(4)
  })
})
