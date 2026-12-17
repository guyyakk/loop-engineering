// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { addAction, cancelCapa, checkCapa, openCapa, saveCause, tickAction, type Capa } from '../domain/capa'
import { createNcr, type NcrDraft } from '../domain/ncr'
import { CapaList } from './CapaList'

afterEach(cleanup)

const today = '2026-12-09'
let seq = 0
const at = (day: string, hour = 9) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`)

const base: NcrDraft = {
  foundOn: today,
  stage: 'in-process',
  origin: 'ไลน์ปั๊ม 2',
  product: 'ฝาครอบ A-120',
  lot: '',
  defectType: 'รอยขีดข่วน',
  qty: 10,
  unit: 'ชิ้น',
  description: '',
  containment: '',
  reportedBy: 'อนันต์',
}
const ncr = (foundOn: string, over: Partial<NcrDraft> = {}) => createNcr({ ...base, ...over, foundOn }, `NCR-2026-${String(++seq).padStart(4, '0')}`, [], at(foundOn))

// สนิมที่ชุดประกอบ B-45 เกิด 3 ครั้งใน 90 วันแต่ยังไม่มี CAPA
const rust = [ncr('2026-10-01', { defectType: 'สนิม', product: 'ชุดประกอบ B-45' }), ncr('2026-11-10', { defectType: 'สนิม', product: 'ชุดประกอบ B-45' }), ncr('2026-12-07', { defectType: 'สนิม', product: 'ชุดประกอบ B-45' })]
const scratch = ncr('2026-11-18')
const color = ncr('2026-11-20', { defectType: 'สีผิด', product: 'ตลับ C-9' })
const crack = ncr('2026-10-02', { defectType: 'ร้าว', product: 'ฐาน D-1' })
const wrong = ncr('2026-12-01', { defectType: 'ขนาดผิด', product: 'สกรู M4' })
const ncrs = [...rust, scratch, color, crack, wrong]

// เกินกำหนดหาสาเหตุ (เปิด 20 พ.ย. ครบ 27 พ.ย.)
const overdue = openCapa(color, 'สมชาย', 'CAPA-2026-0001', at('2026-11-20', 10))
// กำลังแก้ไข งานยังไม่เลยกำหนด
const working = addAction(
  saveCause(openCapa(scratch, 'วิภา', 'CAPA-2026-0002', at('2026-11-18', 10)), { whys: ['ใบมีดสึก'], by: 'วิภา' }, at('2026-11-19')),
  { text: 'เปลี่ยนใบมีด', owner: 'สมชาย', due: '2026-12-12' },
  at('2026-11-19'),
  'w1',
)
const closed = checkCapa(
  tickAction(addAction(saveCause(openCapa(crack, 'วิภา', 'CAPA-2026-0003', at('2026-10-02', 10)), { whys: ['แม่พิมพ์ร้าว'], by: 'วิภา' }, at('2026-10-03')), { text: 'ซ่อมแม่พิมพ์', owner: 'อนันต์', due: '2026-10-10' }, at('2026-10-03'), 'c1'), 'c1', at('2026-10-05')),
  { effective: true, note: '', by: 'ประเสริฐ' },
  'ไม่พบซ้ำใน 35 วันหลังแก้เสร็จ (5 ต.ค. 69)',
  at('2026-11-09'),
)
const cancelled = cancelCapa(openCapa(wrong, 'วิภา', 'CAPA-2026-0004', at('2026-12-01', 10)), { by: 'วิภา', reason: 'เปิดผิดใบ' }, at('2026-12-01', 11))
const capas: Capa[] = [overdue, working, closed, cancelled]

describe('CapaList', () => {
  it('counts each tab and lists what needs attention first', () => {
    render(<CapaList capas={capas} ncrs={ncrs} tab="active" today={today} />)
    const tabs = within(screen.getByRole('navigation', { name: 'สถานะ CAPA' })).getAllByRole('link')
    expect(tabs.map((t) => t.textContent)).toEqual(['ค้างอยู่2', 'ปิดแล้ว1', 'ทั้งหมด4'])
    expect(tabs.map((t) => t.getAttribute('href'))).toEqual(['#capa', '#capa/closed', '#capa/all'])
    expect(tabs[0].getAttribute('aria-current')).toBe('page')
    expect(screen.getByText('เกินกำหนดหรือเกิดซ้ำ 1 ใบ')).toBeTruthy()

    const cards = screen.getAllByRole('link', { name: /^CAPA-2026-/ })
    expect(cards.map((c) => c.getAttribute('href'))).toEqual(['#capa/CAPA-2026-0001', '#capa/CAPA-2026-0002'])
    expect(cards[0].textContent).toContain('สีผิด · ตลับ C-9')
    expect(cards[0].textContent).toContain('ยังไม่มีสาเหตุ')
    expect(cards[0].textContent).toContain('เกินกำหนดหาสาเหตุ 7 วัน')
    expect(cards[0].getAttribute('data-tone')).toBe('danger')
    expect(cards[1].textContent).toContain('สาเหตุ: ใบมีดสึก')
    expect(cards[1].textContent).toContain('งานเสร็จ 0/1 · ถัดไป 12 ธ.ค. 69')
  })

  it('shows closed and cancelled CAPAs in their tabs', () => {
    render(<CapaList capas={capas} ncrs={ncrs} tab="closed" today={today} />)
    expect(screen.getAllByRole('link', { name: /^CAPA-2026-/ }).map((c) => c.textContent)).toEqual([expect.stringContaining('ปิดเมื่อ 9 พ.ย. 69')])
    cleanup()
    render(<CapaList capas={capas} ncrs={ncrs} tab="all" today={today} />)
    expect(screen.getAllByRole('link', { name: /^CAPA-2026-/ }).map((c) => c.getAttribute('href'))).toEqual([
      '#capa/CAPA-2026-0004',
      '#capa/CAPA-2026-0001',
      '#capa/CAPA-2026-0002',
      '#capa/CAPA-2026-0003',
    ])
    expect(screen.getByRole('link', { name: /^CAPA-2026-0004/ }).textContent).toContain('ยกเลิกแล้ว')
  })

  it('points recurring problems without a CAPA to their latest NCR', () => {
    render(<CapaList capas={capas} ncrs={ncrs} tab="active" today={today} />)
    const box = within(screen.getByRole('region', { name: 'เกิดซ้ำแต่ยังไม่มี CAPA' }))
    const link = box.getByRole('link')
    expect(link.getAttribute('href')).toBe(`#ncr/${rust[2].no}`)
    expect(link.textContent).toContain('สนิม · ชุดประกอบ B-45')
    expect(link.textContent).toContain('3 ครั้งใน 90 วัน')
    expect(link.textContent).toContain(`ล่าสุด ${rust[2].no}`)
  })

  it('says what to do when a tab is empty', () => {
    render(<CapaList capas={[]} ncrs={ncrs.slice(3)} tab="all" today={today} />)
    expect(screen.getByText('ยังไม่มี CAPA — เปิดจากหน้า NCR เมื่อของเสียร้ายแรงหรือเกิดซ้ำ')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'เกิดซ้ำแต่ยังไม่มี CAPA' })).toBeNull()
  })
})
