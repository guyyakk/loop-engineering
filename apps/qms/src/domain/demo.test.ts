import { describe, expect, it } from 'vitest'
import { toDateKey } from './dates'
import { demoData } from './demo'
import { monthOf, monthlyTrend, pareto } from './report'

describe('demoData', () => {
  it('never records anything after now, even before the working day starts', () => {
    const now = new Date(2026, 11, 3, 0, 30)
    const { ncrs, photos } = demoData(now)
    const times = [
      ...ncrs.flatMap((n) => [n.createdAt, n.updatedAt, ...n.history.map((h) => h.at)]),
      ...photos.map((p) => p.createdAt),
    ]
    expect(times.filter((t) => new Date(t) > now)).toEqual([])
    // ใบที่พบวันนี้ยังบันทึกในวันนี้
    const found = ncrs.filter((n) => n.foundOn === toDateKey(now))
    expect(found).toHaveLength(2)
    expect(found.map((n) => toDateKey(new Date(n.createdAt)))).toEqual(['2026-12-03', '2026-12-03'])
  })

  it('keeps the usual morning times once the day has started', () => {
    const { ncrs } = demoData(new Date(2026, 11, 3, 14))
    const found = ncrs.filter((n) => n.foundOn === '2026-12-03')
    expect(found.map((n) => new Date(n.createdAt).getHours())).toEqual([8, 8])
  })

  it('has about a year of history for the overview, the same every time on the same day', () => {
    const now = new Date(2026, 11, 8, 10)
    const today = toDateKey(now)
    const { ncrs } = demoData(now)
    const trend = monthlyTrend(ncrs, monthOf(today), today)
    expect(trend.every((p) => p.count > 0)).toBe(true)
    expect(ncrs.length).toBeGreaterThan(100)
    // ประวัติย้อนหลังปิดหมดแล้ว งานค้างมาจากตัวอย่างล่าสุดเท่านั้น
    expect(ncrs.filter((n) => n.status === 'open' || n.status === 'dispositioned')).toHaveLength(8)
    // Pareto มีหัวชัด: ประเภทที่มากที่สุดมากกว่าน้อยที่สุดหลายเท่า
    const types = pareto(ncrs, (n) => n.defectType).rows
    expect(types[0].count).toBeGreaterThan(types[types.length - 1].count * 3)

    const shape = (list: typeof ncrs) => list.map((n) => [n.no, n.foundOn, n.product, n.defectType, n.qty, n.status, n.history.length])
    expect(shape(demoData(new Date(2026, 11, 8, 16)).ncrs)).toEqual(shape(ncrs))
  })

  it('numbers NCRs in the order they were recorded, restarting each year', () => {
    const { ncrs } = demoData(new Date(2027, 0, 20, 10))
    const byTime = [...ncrs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    expect(byTime.map((n) => n.no)).toEqual([...ncrs].map((n) => n.no))
    expect(new Set(ncrs.map((n) => n.no)).size).toBe(ncrs.length)
    expect(ncrs.find((n) => n.foundOn.startsWith('2027'))?.no).toBe('NCR-2027-0001')
    for (const n of ncrs) {
      const times = [n.createdAt, ...n.history.map((h) => h.at)]
      expect([...times].sort()).toEqual(times)
    }
  })
})
