// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { addDays } from '../domain/dates'
import { cancelNcr, closeNcr, createNcr, decide, type ListTab, type NcrDraft } from '../domain/ncr'
import { NcrList } from './NcrList'

afterEach(cleanup)

const today = '2026-12-03'
const at = (minute: number) => new Date(2026, 11, 3, 9, minute)

const draft = (patch: Partial<NcrDraft>): NcrDraft => ({
  foundOn: today,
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
})

const fresh = createNcr(draft({ lot: 'A-01' }), 'NCR-2026-0001', [], at(1))
const late = createNcr(draft({ foundOn: addDays(today, -4), product: 'ตลับ C-9', lot: 'C9-77' }), 'NCR-2026-0002', ['p'], at(2))
const waiting = decide(createNcr(draft({ foundOn: addDays(today, -1) }), 'NCR-2026-0003', [], at(3)), {
  lines: [{ kind: 'rework', qty: 8 }, { kind: 'scrap', qty: 2 }],
  by: 'วิภา',
  approvedBy: null,
  note: '',
}, at(4))
const closed = closeNcr(waiting, { by: 'วิภา', note: 'ผ่าน' }, at(5))
const closedOld = { ...closed, id: 'c2', no: 'NCR-2026-0004', lot: 'C9-77', createdAt: at(4).toISOString() }
const cancelled = cancelNcr(createNcr(draft({}), 'NCR-2026-0005', [], at(6)), { by: 'วิภา', reason: 'ซ้ำ' }, at(7))
const all = [fresh, late, waiting, closedOld, cancelled]

function Harness({ tab }: { tab: ListTab }) {
  const [query, setQuery] = useState('')
  return <NcrList ncrs={all} tab={tab} today={today} query={query} onQuery={setQuery} backupReminder={false} />
}

const cards = () => screen.getAllByRole('listitem').map((li) => li.querySelector('.ncr-no')?.textContent)

describe('NcrList', () => {
  it('shows status tabs with counts and the awaiting-decision NCRs, overdue first', () => {
    render(<Harness tab="open" />)
    const tabs = within(screen.getByRole('navigation', { name: 'สถานะ' })).getAllByRole('link')
    expect(tabs.map((t) => t.textContent)).toEqual(['รอตัดสิน2', 'รอปิด1', 'ปิดแล้ว1', 'ทั้งหมด5'])
    expect(tabs[0].getAttribute('aria-current')).toBe('page')
    expect(cards()).toEqual(['NCR-2026-0002', 'NCR-2026-0001'])
    expect(screen.getByText('เกินกำหนด 1 ใบ')).toBeTruthy()
    const lateCard = screen.getAllByRole('listitem')[0]
    expect(lateCard.textContent).toContain('เกินกำหนดตัดสิน 2 วัน · ค้าง 4 วัน')
    expect(lateCard.textContent).toContain('รูป 1')
    expect(lateCard.querySelector('a')?.getAttribute('href')).toBe('#ncr/NCR-2026-0002')
  })

  it('shows the decision on cards awaiting closure', () => {
    render(<Harness tab="dispositioned" />)
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('แก้ไข/ทำใหม่ 8 ชิ้น, ทิ้ง 2 ชิ้น')
  })

  it('searches across every status and shows each status', async () => {
    const user = userEvent.setup()
    render(<Harness tab="open" />)
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหา NCR' }), 'c9-77')
    expect(screen.getByRole('heading', { name: 'ผลการค้นหา 2 รายการ' })).toBeTruthy()
    expect(cards()).toEqual(['NCR-2026-0004', 'NCR-2026-0002'])
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('ปิดแล้ว')

    await user.clear(screen.getByRole('searchbox', { name: 'ค้นหา NCR' }))
    await user.type(screen.getByRole('searchbox', { name: 'ค้นหา NCR' }), 'ไม่มีแน่นอน')
    expect(screen.getByText('ไม่พบ NCR ที่ตรงกับ "ไม่มีแน่นอน"')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'ล้างคำค้น' }))
    expect(screen.getByRole('navigation', { name: 'สถานะ' })).toBeTruthy()
  })

  it('keeps cancelled NCRs visible in the all tab', () => {
    render(<Harness tab="all" />)
    expect(cards()).toEqual(['NCR-2026-0005', 'NCR-2026-0004', 'NCR-2026-0003', 'NCR-2026-0002', 'NCR-2026-0001'])
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('ยกเลิก')
  })

  it('tells when a tab is empty', () => {
    render(<NcrList ncrs={[]} tab="open" today={today} query="" onQuery={() => {}} backupReminder />)
    expect(screen.getByText('ไม่มี NCR รอตัดสิน')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'สำรองข้อมูล' }).getAttribute('href')).toBe('#data')
  })
})
