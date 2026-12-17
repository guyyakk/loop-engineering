import { describe, expect, it } from 'vitest'
import { capaNext, recurringWithoutCapa } from './capa'
import { toDateKey } from './dates'
import { demoData } from './demo'
import { monthOf, monthlyTrend, pareto } from './report'

describe('demoData', () => {
  it('never records anything after now, even before the working day starts', () => {
    const now = new Date(2026, 11, 3, 0, 30)
    const { ncrs, photos, capas } = demoData(now)
    const times = [
      ...ncrs.flatMap((n) => [n.createdAt, n.updatedAt, ...n.history.map((h) => h.at)]),
      ...photos.map((p) => p.createdAt),
      ...capas.flatMap((c) => [c.createdAt, c.updatedAt, ...c.history.map((h) => h.at)]),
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

  it('has a CAPA in every status, linked to its NCRs, the same every time on the same day', () => {
    const now = new Date(2026, 11, 9, 10)
    const today = toDateKey(now)
    const { ncrs, capas } = demoData(now)
    expect(capas.map((c) => c.status)).toEqual(['closed', 'verify', 'action', 'analysis', 'cancelled'])
    expect(capas.map((c) => c.no)).toEqual(['CAPA-2026-0001', 'CAPA-2026-0002', 'CAPA-2026-0003', 'CAPA-2026-0004', 'CAPA-2026-0005'])
    const ids = new Set(ncrs.map((n) => n.id))
    expect(capas.every((c) => c.ncrIds.every((id) => ids.has(id)))).toBe(true)
    // ในรายการเห็นทั้งงานเลยกำหนดและหาสาเหตุเกินกำหนด
    expect(capas.map((c) => capaNext(c, ncrs, today).text)).toEqual([
      'ปิดเมื่อ 14 พ.ย. 69',
      'ตรวจผลได้ 31 ธ.ค. 69',
      'งานเลยกำหนด 1 งาน · เสร็จ 1/3',
      'เกินกำหนดหาสาเหตุ 7 วัน',
      'ยกเลิกแล้ว',
    ])
    // ปัญหาที่ CAPA ใบแรกแก้ไปแล้วเกิดซ้ำ ขึ้นในกล่อง "เกิดซ้ำแต่ยังไม่มี CAPA"
    expect(recurringWithoutCapa(ncrs, capas, today).some((r) => r.fixedBy?.capa.no === 'CAPA-2026-0001')).toBe(true)
    const shape = (list: typeof capas) => list.map((c) => [c.no, c.status, c.ncrIds.length, c.actions.length, c.history.length])
    expect(shape(demoData(new Date(2026, 11, 9, 16)).capas)).toEqual(shape(capas))
  })

  it('tells the same CAPA stories whichever day the demo is opened', () => {
    for (let month = 0; month < 12; month++) {
      const now = new Date(2027, month, 1 + month * 2, 10)
      const { ncrs, capas } = demoData(now)
      expect(capas.map((c) => c.status)).toEqual(['closed', 'verify', 'action', 'analysis', 'cancelled'])
      expect(recurringWithoutCapa(ncrs, capas, toDateKey(now)).some((r) => r.fixedBy)).toBe(true)
    }
  })
})
