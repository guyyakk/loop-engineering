import { describe, expect, it } from 'vitest'
import {
  LATER,
  isDoneOn,
  laterCount,
  moveOptions,
  moveTo,
  pageName,
  pageRows,
  pageTitle,
  placeOf,
  putOn,
  rename,
  rowNote,
  tallyOf,
  tick,
  weekSummary,
} from './daypage'
import { createLoop, emptyDraft, newStep, scheduleOn, setStatus, startDay, type Loop, type LoopDraft } from './loop'

const today = '2026-11-04' // พุธ
const at = (d: number, h = 9, m = 0) => new Date(2026, 10, d, h, m) // พฤศจิกายน
const now = at(4, 10)

let seq = 0
function mk(title: string, patch: Partial<LoopDraft> = {}, created = at(4, 8)): Loop {
  return createLoop({ ...emptyDraft('today'), title, ...patch }, created, `id-${++seq}`)
}

const titles = (loops: Loop[]) => loops.map((l) => l.title)
const onPage = (loops: Loop[], page: string) => titles(pageRows(loops, page, today))

describe('placeOf', () => {
  it('uses the first listed day for today loops, so a carry keeps its age', () => {
    const monday = mk('จันทร์', {}, at(2))
    const [carried] = startDay([monday], today)
    expect(carried.plannedDate).toBe(today)
    expect(placeOf(carried)).toBe('2026-11-02')
  })

  it('falls back for loops saved before listedOn existed', () => {
    const old = mk('เก่า')
    delete old.listedOn
    expect(placeOf({ ...old, plannedDate: today, carriedFrom: '2026-11-03' })).toBe('2026-11-03')
    expect(placeOf({ ...old, plannedDate: today })).toBe(today)
    expect(placeOf({ ...old, plannedDate: null })).toBe('2026-11-04')
  })

  it('puts other loops on their planned day, then due date, then later', () => {
    expect(placeOf(scheduleOn(mk('ลงวัน', { horizon: 'week' }), '2026-11-06', now))).toBe('2026-11-06')
    expect(placeOf(mk('มีกำหนด', { horizon: 'month', dueDate: '2026-11-30' }))).toBe('2026-11-30')
    expect(placeOf(mk('สัปดาห์', { horizon: 'week' }))).toBe(LATER)
    expect(placeOf(mk('ไว้ก่อน', { horizon: 'later' }))).toBe(LATER)
  })
})

describe('pageRows', () => {
  const carried = startDay([mk('ค้างจากจันทร์', {}, at(2))], today)[0]
  const doneToday = setStatus(mk('ทำวันนี้', {}, at(4, 8, 5)), 'done', at(4, 9))
  const openToday = mk('ยังไม่ทำ', {}, at(4, 8, 10))
  const doneMonday = setStatus(mk('ทำจันทร์', {}, at(2, 8)), 'done', at(2, 15))
  const friday = scheduleOn(mk('ของศุกร์', { horizon: 'week' }), '2026-11-06', now)
  const later = mk('กองไว้', { horizon: 'later' })
  const overdue = mk('เลยกำหนด', { horizon: 'week', dueDate: '2026-11-03' }, at(1))
  const dropped = setStatus(mk('ลบแล้ว'), 'dropped', now)
  const loops = [later, friday, doneMonday, openToday, doneToday, carried, overdue, dropped]

  it('today shows everything still to do plus what was ticked today, in the order written', () => {
    expect(onPage(loops, today)).toEqual(['เลยกำหนด', 'ค้างจากจันทร์', 'ทำวันนี้', 'ยังไม่ทำ'])
    expect(tallyOf(pageRows(loops, today, today), today, today)).toEqual({ left: 3, done: 1 })
  })

  it('a ticked row does not move', () => {
    const before = onPage(loops, today)
    const ticked = loops.map((l) => (l === openToday ? tick(l, today, today, now) : l))
    expect(onPage(ticked, today)).toEqual(before)
  })

  it('a past day shows what was done that day and what was left at its end', () => {
    expect(onPage(loops, '2026-11-02')).toEqual(['ทำจันทร์', 'ค้างจากจันทร์'])
    expect(tallyOf(pageRows(loops, '2026-11-02', today), '2026-11-02', today)).toEqual({ left: 1, done: 1 })
    expect(onPage(loops, '2026-11-01')).toEqual([])
  })

  it('a later day shows only what was placed on it, and stays visible when done early', () => {
    expect(onPage(loops, '2026-11-06')).toEqual(['ของศุกร์'])
    const early = setStatus(friday, 'done', now)
    expect(onPage([early], '2026-11-06')).toEqual(['ของศุกร์'])
    expect(isDoneOn(early, '2026-11-06', today)).toBe(true)
    expect(onPage([early], today)).toEqual(['ของศุกร์'])
  })

  it('later shows the pile, and keeps done rows for a week', () => {
    expect(onPage(loops, LATER)).toEqual(['กองไว้'])
    expect(laterCount(loops)).toBe(1)
    const recent = setStatus(mk('เพิ่งเสร็จ', { horizon: 'later' }), 'done', at(1))
    const old = setStatus(mk('นานแล้ว', { horizon: 'later' }, new Date(2026, 9, 1)), 'done', new Date(2026, 9, 2))
    expect(onPage([recent, old], LATER)).toEqual(['เพิ่งเสร็จ'])
  })

  it('a loop finished on a later day is still left on the earlier day', () => {
    const late = setStatus(mk('เสร็จช้า', {}, at(2)), 'done', at(3, 16))
    expect(onPage([late], '2026-11-02')).toEqual(['เสร็จช้า'])
    expect(isDoneOn(late, '2026-11-02', today)).toBe(false)
    expect(rowNote(late, '2026-11-02', today).text).toContain('เสร็จ')
    expect(onPage([late], '2026-11-03')).toEqual(['เสร็จช้า'])
    expect(isDoneOn(late, '2026-11-03', today)).toBe(true)
  })

  it('summarises a week for the side list', () => {
    const week = weekSummary(loops, '2026-11-02', today)
    expect(week).toHaveLength(7)
    expect(week[0]).toEqual({ date: '2026-11-02', left: 1, done: 1 })
    expect(week[2]).toEqual({ date: today, left: 3, done: 1 })
    expect(week[4]).toEqual({ date: '2026-11-06', left: 1, done: 0 })
  })
})

describe('rowNote', () => {
  const note = (l: Loop, page = today) => rowNote(l, page, today)

  it('tells how long a loop has been carried', () => {
    expect(note(startDay([mk('ก', {}, at(3))], today)[0])).toEqual({ text: 'จากเมื่อวาน', tone: '' })
    expect(note(startDay([mk('ข', {}, at(2))], today)[0])).toEqual({ text: 'ค้าง 2 วัน', tone: '' })
    expect(note(startDay([mk('ค', {}, at(1))], today)[0])).toEqual({ text: 'ค้าง 3 วัน', tone: 'warn' })
    expect(note(mk('ง')).text).toBe('')
  })

  it('prefers deadlines and who it is waiting on', () => {
    expect(note(mk('ก', { dueDate: '2026-11-02' }))).toEqual({ text: 'เลยกำหนด 2 วัน', tone: 'danger' })
    expect(note(mk('ข', { dueDate: today }))).toEqual({ text: 'ครบกำหนดวันนี้', tone: 'warn' })
    expect(note(mk('ค', { dueDate: '2026-11-05' })).text).toBe('ส่งพรุ่งนี้')
    const waiting = setStatus(mk('ง'), 'waiting', now, { waitingOn: 'พี่นก', followUpDate: '2026-11-06' })
    expect(note(waiting)).toEqual({ text: 'รอ พี่นก', tone: 'info' })
  })

  it('shows the tick time, but none when ticked after the fact', () => {
    const done = tick(mk('ก'), today, today, at(4, 10, 42))
    expect(note(done).text).toBe('10:42')
    const backdated = tick(mk('ข', {}, at(2)), '2026-11-03', today, now)
    expect(note(backdated, '2026-11-03').text).toBe('')
    expect(note(tick(mk('ค', { horizon: 'later' }), LATER, today, now), LATER).text).toContain('เสร็จ')
  })

  it('marks loops still open on a past day, and shows step progress', () => {
    expect(note(mk('ก', {}, at(2)), '2026-11-03').text).toBe('ยังค้าง')
    expect(note(mk('ข', { steps: [newStep('หนึ่ง'), newStep('สอง')] })).text).toBe('ขั้น 0/2')
  })
})

describe('tick', () => {
  it('records today, and untick brings the loop back', () => {
    const open = mk('ก')
    const done = tick(open, today, today, now)
    expect(done.status).toBe('done')
    expect(done.closedAt).toBe(now.toISOString())
    const back = tick(done, today, today, now)
    expect(back.status).toBe('active')
    expect(back.closedAt).toBeNull()
  })

  it('on a past day records that day', () => {
    const done = tick(mk('ก', {}, at(2)), '2026-11-03', today, now)
    expect(isDoneOn(done, '2026-11-03', today)).toBe(true)
    expect(pageRows([done], today, today)).toEqual([])
    // งานที่เสร็จวันหลัง ติ๊กที่วันก่อนหน้า = ย้ายวันที่เสร็จมาวันนั้น
    const later = setStatus(mk('ข', {}, at(2)), 'done', at(3))
    expect(isDoneOn(tick(later, '2026-11-02', today, now), '2026-11-02', today)).toBe(true)
  })

  it('done early is recorded on the day it was ticked', () => {
    const friday = scheduleOn(mk('ก', { horizon: 'week' }), '2026-11-06', now)
    const done = tick(friday, '2026-11-06', today, now)
    expect(pageRows([done], today, today)).toHaveLength(1)
    expect(rowNote(done, '2026-11-06', today).text).toContain('เสร็จ')
  })
})

describe('putOn', () => {
  it('places a new loop on the page it was written on', () => {
    expect(putOn(' ก ', today, today, now)).toMatchObject({ title: 'ก', horizon: 'today', plannedDate: today, listedOn: today, status: 'active' })
    expect(putOn('ข', '2026-11-06', today, now)).toMatchObject({ horizon: 'week', plannedDate: '2026-11-06', listedOn: '2026-11-06', rolloverCount: 0 })
    expect(putOn('ค', LATER, today, now)).toMatchObject({ horizon: 'later', plannedDate: null })
  })

  it('on a past day records something already done', () => {
    const made = putOn('ง', '2026-11-02', today, now)
    expect(made.status).toBe('done')
    expect(pageRows([made], '2026-11-02', today)).toHaveLength(1)
    expect(pageRows([made], today, today)).toEqual([])
    expect(rowNote(made, '2026-11-02', today).text).toBe('')
  })
})

describe('moving and editing', () => {
  it('moves between today, a day and later', () => {
    const open = mk('ก')
    expect(placeOf(moveTo(open, '2026-11-05', today, now))).toBe('2026-11-05')
    expect(moveTo(open, '2026-11-05', today, now).rolloverCount).toBe(1)
    expect(placeOf(moveTo(open, LATER, today, now))).toBe(LATER)
    const pile = mk('ข', { horizon: 'later' })
    expect(moveTo(pile, today, today, now)).toMatchObject({ horizon: 'today', plannedDate: today, listedOn: today })
  })

  it('moving to later clears a deadline, or the loop would jump back to it', () => {
    const due = mk('ก', { horizon: 'week', dueDate: '2026-11-03' })
    const moved = moveTo(due, LATER, today, now)
    expect(moved.dueDate).toBeNull()
    expect(placeOf(moved)).toBe(LATER)
  })

  it('offers only moves that change something', () => {
    const labels = (l: Loop) => moveOptions(l, today).map((o) => o.label)
    expect(labels(mk('ก'))).toEqual(['พรุ่งนี้', 'ไว้ก่อน'])
    expect(labels(mk('ข', { horizon: 'later' }))).toEqual(['ทำวันนี้', 'พรุ่งนี้'])
    expect(labels(scheduleOn(mk('ค', { horizon: 'week' }), '2026-11-05', now))).toEqual(['ทำวันนี้', 'ไว้ก่อน'])
    expect(labels(setStatus(mk('ง'), 'done', now))).toEqual([])
  })

  it('renames with a trimmed title', () => {
    const renamed = rename(mk('ก'), '  ใหม่ ', now)
    expect(renamed).toMatchObject({ title: 'ใหม่', updatedAt: now.toISOString() })
  })
})

describe('page names', () => {
  it('names nearby days plainly', () => {
    expect(pageTitle(today, today)[0]).toBe('วันนี้')
    expect(pageTitle('2026-11-05', today)[0]).toBe('พรุ่งนี้')
    expect(pageTitle('2026-11-03', today)[0]).toBe('เมื่อวาน')
    expect(pageTitle('2026-11-02', today)).toEqual(['วันจันทร์', '2 พฤศจิกายน'])
    expect(pageTitle(LATER, today)[0]).toBe('ไว้ก่อน')
    expect(pageName('2026-11-05', today)).toBe('พรุ่งนี้')
    expect(pageName(LATER, today)).toBe('ไว้ก่อน')
  })
})
