// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fromDateKey, type DateKey } from '../domain/dates'
import { cancelNcr, closeNcr, createNcr, decide, type Ncr, type NcrDraft } from '../domain/ncr'
import { Overview } from './Overview'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const today = '2026-12-08'
const on = (day: DateKey, hour = 9) => {
  const d = fromDateKey(day)
  d.setHours(hour)
  return d
}

let seq = 0
function ncr(patch: Partial<NcrDraft> & { foundOn: DateKey }, then?: { decided?: DateKey; closed?: DateKey; cancelled?: boolean }): Ncr {
  seq++
  const draft: NcrDraft = {
    stage: 'in-process',
    origin: 'ไลน์ปั๊ม 2',
    product: 'ฝาครอบ A-120',
    lot: '',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
    qty: 10,
    unit: 'ชิ้น',
    description: '',
    containment: '',
    reportedBy: 'อนันต์',
    ...patch,
  }
  let n = createNcr(draft, `NCR-2026-${String(seq).padStart(4, '0')}`, [], on(draft.foundOn, 8), `id-${seq}`)
  if (then?.decided) n = decide(n, { lines: [{ kind: 'scrap', qty: draft.qty }], by: 'วิภา', approvedBy: null, note: '' }, on(then.decided, 10))
  if (then?.closed) n = closeNcr(n, { by: 'วิภา', note: 'ผ่าน' }, on(then.closed, 15))
  if (then?.cancelled) n = cancelNcr(n, { by: 'วิภา', reason: 'ซ้ำ' }, on(draft.foundOn, 11))
  return n
}

const ncrs = [
  ncr({ foundOn: '2026-10-20' }, { decided: '2026-10-20', closed: '2026-10-22' }),
  ncr({ foundOn: '2026-11-03' }, { decided: '2026-11-04', closed: '2026-11-10' }),
  ncr({ foundOn: '2026-11-05', defectType: 'ขนาดไม่ได้ตามสเปก' }, { decided: '2026-11-05', closed: '2026-11-08' }),
  ncr({ foundOn: '2026-11-06', stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท', defectType: 'บุบ แตก ร้าว' }),
  ncr({ foundOn: '2026-11-07' }, { cancelled: true }),
  ncr({ foundOn: '2026-12-07', product: 'ตลับ C-9', lot: 'C9-01' }),
]

function show(month: string, demo = false, list = ncrs) {
  render(<Overview ncrs={list} month={month} today={today} demo={demo} />)
  return userEvent.setup()
}

describe('Overview', () => {
  it('sums up the month without cancelled NCRs and compares with the month before', () => {
    show('2026-11')
    expect(screen.getByText('พฤศจิกายน 2569')).toBeTruthy()
    const kpis = screen.getAllByRole('term').map((dt) => [dt.textContent, dt.parentElement?.querySelector('.kpi-value')?.textContent])
    expect(kpis).toEqual([
      ['NCR ที่พบ', '3 ใบ'],
      ['ลูกค้าแจ้ง', '1 ใบ'],
      ['ปิดแล้ว', '2 จาก 3 ใบ'],
      ['ค้างอยู่ตอนนี้ (ทุกเดือน)', '2 ใบ'],
    ])
    expect(screen.getByText('เดือนก่อน 1 ใบ')).toBeTruthy()
    // ช่องตัวเลขหลักและหัวรายการใบเกินกำหนดต้องตรงกัน
    expect(screen.getAllByText('เกินกำหนด 1 ใบ')).toHaveLength(2)
    expect(screen.getByText(/เดือนนี้ยกเลิก 1 ใบ/)).toBeTruthy()
  })

  it('moves between months that have data, but not into the future', () => {
    show('2026-11')
    expect(screen.getByRole('link', { name: 'เดือนก่อน: ตุลาคม 2569' }).getAttribute('href')).toBe('#overview/2026-10')
    expect(screen.getByRole('link', { name: 'เดือนถัดไป: ธันวาคม 2569' }).getAttribute('href')).toBe('#overview/2026-12')
    expect(screen.getByRole('link', { name: 'เดือนนี้' }).getAttribute('href')).toBe('#overview')
    cleanup()

    show('2026-12')
    expect(screen.queryByRole('link', { name: /เดือนถัดไป/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'เดือนนี้' })).toBeNull()
    cleanup()

    show('2026-10')
    expect(screen.queryByRole('link', { name: /เดือนก่อน/ })).toBeNull()
  })

  it('shows Pareto tables with the 80% line, and says when a view has no data', () => {
    const september = [
      'รอยขีดข่วนหรือผิวไม่สวย',
      'รอยขีดข่วนหรือผิวไม่สวย',
      'รอยขีดข่วนหรือผิวไม่สวย',
      'ขนาดไม่ได้ตามสเปก',
      'ขนาดไม่ได้ตามสเปก',
      'บุบ แตก ร้าว',
    ].map((defectType) => ncr({ foundOn: '2026-09-10', defectType }))
    show('2026-09', false, [...ncrs, ...september])
    const defects = screen.getByRole('table', { name: 'Pareto ประเภทของเสีย' })
    // แต่ละแถว: ชื่อ, จำนวนของเสีย, ใบ, %, สะสม
    expect(within(defects).getAllByRole('row').map((r) => r.textContent)).toEqual([
      'รายการใบ%สะสม',
      'รอยขีดข่วนหรือผิวไม่สวย30 ชิ้น350%50%',
      'ขนาดไม่ได้ตามสเปก20 ชิ้น233%83%',
      '↑ 2 รายการแรกรวมกันเป็น 83% ของ 6 ใบ — แก้กลุ่มนี้ก่อน',
      'บุบ แตก ร้าว10 ชิ้น117%100%',
    ])
    expect(screen.getByText('ไม่มี NCR ที่พบตอนรับเข้าในเดือนนี้')).toBeTruthy()
    cleanup()

    // รายการบนสุดรายการเดียวก็ถึง 80%
    const august = ['รอยขีดข่วนหรือผิวไม่สวย', 'รอยขีดข่วนหรือผิวไม่สวย', 'รอยขีดข่วนหรือผิวไม่สวย', 'รอยขีดข่วนหรือผิวไม่สวย', 'บุบ แตก ร้าว'].map(
      (defectType) => ncr({ foundOn: '2026-08-10', defectType }),
    )
    show('2026-08', false, [...ncrs, ...august])
    expect(screen.getByText('↑ รายการบนสุดเป็น 80% ของ 5 ใบ — แก้รายการนี้ก่อน')).toBeTruthy()
    cleanup()

    // พฤศจิกายนมีของเสียอย่างละ 1 ใบ: ทุกรายการอยู่ในกลุ่ม 80% ไม่มีเส้นแบ่ง บอกเป็นข้อความใต้ตารางแทน
    // ส่วนมุมที่มีรายการเดียว (สินค้า, ไลน์) ตารางบอกเองแล้ว ไม่ต้องมีข้อความ
    show('2026-11')
    expect(screen.queryByText(/^↑/)).toBeNull()
    expect(screen.getAllByText('ต้องนับทุกรายการถึงจะได้ 80% จึงยังชี้กลุ่มที่ควรแก้ก่อนไม่ได้')).toHaveLength(1)
    expect(screen.queryByText(/รายการแรกรวมกัน/)).toBeNull()
  })

  it('gives screen readers a table for each trend chart', () => {
    show('2026-11')
    const monthly = screen.getByRole('table', { name: 'รายเดือน (12 เดือน)' })
    expect(within(monthly).getAllByRole('row')).toHaveLength(13)
    expect(within(monthly).getByRole('rowheader', { name: 'พฤศจิกายน 2569 — เดือนที่เลือก' })).toBeTruthy()
    const weekly = screen.getByRole('table', { name: 'รายสัปดาห์ (13 สัปดาห์ เริ่มวันจันทร์)' })
    expect(within(weekly).getAllByRole('row')).toHaveLength(14)
  })

  it('lists overdue NCRs with links to their pages', () => {
    show('2026-11')
    const link = screen.getByRole('link', { name: /NCR-2026-0004/ })
    expect(link.getAttribute('href')).toBe('#ncr/NCR-2026-0004')
    expect(link.textContent).toContain('เกินกำหนดปิด 14 วัน')
  })

  it('prints with the report title as the file name and marks demo data', async () => {
    document.title = 'QMS'
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      window.dispatchEvent(new Event('beforeprint'))
      expect(document.title).toBe('รายงานคุณภาพ พฤศจิกายน 2569')
      window.dispatchEvent(new Event('afterprint'))
    })
    const user = show('2026-11', true)
    await user.click(screen.getByRole('button', { name: 'พิมพ์รายงาน' }))
    expect(print).toHaveBeenCalledTimes(1)
    expect(document.title).toBe('QMS')
    expect(screen.getByText('รายงานคุณภาพประจำเดือน พฤศจิกายน 2569')).toBeTruthy()
    expect(screen.getByText(/ข้อมูลตัวอย่าง \(ไม่ใช่ข้อมูลจริง\)/)).toBeTruthy()
  })

  it('points to the demo when there is nothing to sum up yet', () => {
    show('2026-12', false, [])
    expect(screen.getByText(/ยังไม่มี NCR ให้สรุป/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'ลองดูด้วยข้อมูลตัวอย่าง' }).getAttribute('href')).toBe('/?demo#overview')
  })
})
