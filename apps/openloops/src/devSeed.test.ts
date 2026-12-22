import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { demoSnapshot } from './devSeed'
import { makeBackup, parseBackup } from './domain/backup'
import { LATER, pageRows, placeOf } from './domain/daypage'

const now = new Date(2026, 10, 4, 14)
const today = '2026-11-04'

describe('demo data', () => {
  it('is valid backup data', () => {
    const { loops, days, settings } = demoSnapshot(now)
    const parsed = parseBackup(JSON.stringify(makeBackup(loops, days, settings, now)))
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.backup.loops).toEqual(loops)
  })

  it('follows the date it is given, so it can be reloaded any day', () => {
    const titles = (at: Date) => demoSnapshot(at).loops.map((l) => [l.title, l.status, l.horizon])
    expect(titles(new Date(2027, 0, 15, 9))).toEqual(titles(now))
    expect(demoSnapshot(new Date(2027, 0, 15, 9)).loops[1].closedAt).toBe(new Date(2027, 0, 13, 9).toISOString())
  })

  it('covers what the screens need to show', () => {
    const { loops } = demoSnapshot(now)
    const on = (page: string) => pageRows(loops, page, today).map((l) => l.title)
    expect(on(today)).toContain('อ่านสัญญาเช่าออฟฟิศใหม่')
    expect(on(today)).toContain('สรุปยอดขายไตรมาส 3')
    expect(on(today)).toContain('ใบเสนอราคาลูกค้า ABC')
    expect(on('2026-11-02')).toContain('ส่งรายงานประจำเดือน')
    expect(on('2026-11-06')).toEqual(['ประชุมทีมฝ่ายขาย'])
    expect(on(LATER)).toEqual(expect.arrayContaining(['จัดตู้เอกสาร', 'สั่งหมึกพิมพ์']))
    expect(on('2026-11-14')).toEqual(['ทำคู่มือพนักงานใหม่'])
    expect(loops.some((l) => l.status === 'dropped' && placeOf(l) !== LATER)).toBe(true)
    expect(on(today)).not.toContain('งานที่ลบไปแล้ว')
  })
})
