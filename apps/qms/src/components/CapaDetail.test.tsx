// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { addAction, openCapa, saveCause, tickAction, type Capa } from '../domain/capa'
import { createNcr, type Ncr, type NcrDraft } from '../domain/ncr'
import { CapaDetail } from './CapaDetail'

afterEach(cleanup)

const today = '2026-12-09'
let minute = 0
/** เวลาที่กดบันทึก — วันนี้ทั้งหมด */
const tick = () => new Date(2026, 11, 9, 9, ++minute)
const at = (day: string) => new Date(`${day}T08:00:00`)

const draft: NcrDraft = {
  foundOn: '2026-11-20',
  stage: 'in-process',
  origin: 'ไลน์ปั๊ม 2',
  product: 'ฝาครอบ A-120',
  lot: '',
  defectType: 'รอยขีดข่วน',
  qty: 40,
  unit: 'ชิ้น',
  description: '',
  containment: '',
  reportedBy: 'อนันต์',
}
const source = createNcr(draft, 'NCR-2026-0010', [], at('2026-11-20'))

/** ห่อ CapaDetail ด้วย state จริงแทนฐานข้อมูล */
function Harness({ initial, ncrs = [source] }: { initial: Capa; ncrs?: Ncr[] }) {
  const [capa, setCapa] = useState(initial)
  return <CapaDetail capa={capa} ncrs={ncrs} people={['วิภา', 'สมชาย']} today={today} onSave={async (change) => setCapa(change(capa, tick()))} />
}

const opened = () => openCapa(source, 'วิภา', 'CAPA-2026-0001', at('2026-12-08'))
const analysed = () => saveCause(opened(), { whys: ['ใบมีดสึก', 'ไม่มีรอบเปลี่ยนใบมีด'], by: 'วิภา' }, at('2026-12-08'))
const step = (name: string) => within(screen.getByRole('region', { name }))
const history = () => within(screen.getByRole('region', { name: 'ประวัติ' }))
const statusChip = () => screen.getByText(/^(หาสาเหตุ|กำลังแก้ไข|รอตรวจผล|ปิดแล้ว|ยกเลิก)$/, { selector: '.status' }).textContent

describe('CapaDetail', () => {
  it('shows the problem and its NCRs on the left and starts with finding the cause', () => {
    render(<Harness initial={opened()} />)
    const context = within(screen.getByRole('region', { name: 'ปัญหาและ NCR' }))
    expect(context.getByText('รอยขีดข่วน · ฝาครอบ A-120')).toBeTruthy()
    expect(context.getByRole('link', { name: /NCR-2026-0010/ }).getAttribute('href')).toBe('#ncr/NCR-2026-0010')
    expect(context.getByText('15 ธ.ค. 69')).toBeTruthy()
    expect(statusChip()).toBe('หาสาเหตุ')
    expect(screen.getByText('หาสาเหตุภายใน 15 ธ.ค. 69')).toBeTruthy()
    expect(step('การแก้ไข').getByText(/บันทึกสาเหตุก่อน/)).toBeTruthy()
  })

  it('records up to 5 whys; the last answer is the root cause and an edit keeps the old one in history', async () => {
    const user = userEvent.setup()
    render(<Harness initial={opened()} />)
    const form = within(screen.getByRole('form', { name: 'หาสาเหตุ' }))
    expect((form.getByLabelText('ผู้วิเคราะห์') as HTMLInputElement).value).toBe('วิภา')
    await user.click(form.getByRole('button', { name: 'บันทึกสาเหตุ' }))
    expect(form.getByText('ตอบ "ทำไม" อย่างน้อย 1 ข้อ')).toBeTruthy()

    await user.type(form.getByLabelText(/^ทำไม 1/), 'ใบมีดสึก')
    await user.type(form.getByLabelText(/^ทำไม 2/), 'ไม่มีรอบเปลี่ยนใบมีด')
    await user.click(form.getByRole('button', { name: '+ ถามทำไมต่อ (ข้อ 4)' }))
    await user.click(form.getByRole('button', { name: '+ ถามทำไมต่อ (ข้อ 5)' }))
    expect(form.queryByRole('button', { name: /ถามทำไมต่อ/ })).toBeNull()
    await user.type(form.getByLabelText(/^ทำไม 5/), 'ไม่มีใครดูแลแผนบำรุงรักษา')
    await user.click(form.getByRole('button', { name: 'บันทึกสาเหตุ' }))

    // ช่องว่างถูกข้าม: คำตอบข้อ 5 กลายเป็นข้อ 3 และเป็นสาเหตุที่แท้จริง
    expect(statusChip()).toBe('กำลังแก้ไข')
    expect(step('หาสาเหตุ (5 Why)').getByText('ทำไม 3 · สาเหตุที่แท้จริง')).toBeTruthy()
    expect(history().getByText('บันทึกสาเหตุ: 1) ใบมีดสึก → 2) ไม่มีรอบเปลี่ยนใบมีด → 3) ไม่มีใครดูแลแผนบำรุงรักษา')).toBeTruthy()

    await user.click(step('หาสาเหตุ (5 Why)').getByRole('button', { name: 'แก้สาเหตุ' }))
    const edit = within(screen.getByRole('form', { name: 'แก้สาเหตุ' }))
    await user.clear(edit.getByLabelText(/^ทำไม 3/))
    await user.click(edit.getByRole('button', { name: 'บันทึกสาเหตุ' }))
    expect(step('หาสาเหตุ (5 Why)').getByText('ทำไม 2 · สาเหตุที่แท้จริง')).toBeTruthy()
    expect(history().getByText('แก้สาเหตุ: 1) ใบมีดสึก → 2) ไม่มีรอบเปลี่ยนใบมีด')).toBeTruthy()
    expect(history().getByText(/^บันทึกสาเหตุ:/)).toBeTruthy()
  })

  it('jots corrective actions and ticks them off in one tap, then waits for the effectiveness check', async () => {
    const user = userEvent.setup()
    render(<Harness initial={analysed()} />)
    const add = () => within(screen.getByRole('form', { name: 'เพิ่มงานแก้ไข' }))
    await user.click(add().getByRole('button', { name: 'เพิ่มงาน' }))
    expect(add().getByText('บอกว่าจะทำอะไร')).toBeTruthy()
    expect(add().getByText('ใส่ชื่อคนทำ')).toBeTruthy()

    await user.type(add().getByLabelText('ทำอะไร'), 'เปลี่ยนใบมีด')
    await user.click(add().getByRole('button', { name: 'สมชาย' }))
    expect(add().getByRole('radio', { name: '1 สัปดาห์' }).getAttribute('aria-checked')).toBe('true')
    await user.click(add().getByRole('radio', { name: '2 สัปดาห์' }))
    expect((add().getByLabelText('เสร็จภายใน') as HTMLInputElement).value).toBe('2026-12-23')
    await user.click(add().getByRole('button', { name: 'เพิ่มงาน' }))

    // ฟอร์มยังเปิดอยู่ให้จดงานถัดไปได้เลย
    await user.type(add().getByLabelText('ทำอะไร'), 'ทำรอบเปลี่ยนใบมีดทุก 5,000 ชิ้น')
    await user.type(add().getByLabelText('ใครทำ'), 'มาลี')
    await user.click(add().getByRole('button', { name: 'เพิ่มงาน' }))
    expect(history().getByText('เพิ่มงาน: เปลี่ยนใบมีด — สมชาย เสร็จภายใน 23 ธ.ค. 69')).toBeTruthy()

    const first = screen.getByRole('checkbox', { name: 'เปลี่ยนใบมีด' })
    await user.click(first)
    expect(first.getAttribute('aria-checked')).toBe('true')
    expect(first.closest('li')?.getAttribute('data-done')).toBe('true')
    expect(first.closest('li')?.textContent).toContain('สมชาย · เสร็จ 9 ธ.ค. 69')
    expect(statusChip()).toBe('กำลังแก้ไข')
    expect(screen.getByText('เสร็จ 1/2 งาน — ติ๊กครบทุกงานแล้วไปขั้นตรวจผลเอง')).toBeTruthy()

    await user.click(screen.getByRole('checkbox', { name: 'ทำรอบเปลี่ยนใบมีดทุก 5,000 ชิ้น' }))
    expect(statusChip()).toBe('รอตรวจผล')
    expect(history().getByText('เสร็จ: ทำรอบเปลี่ยนใบมีดทุก 5,000 ชิ้น · แก้ไขครบทุกงาน รอตรวจผล')).toBeTruthy()
    expect(screen.queryByRole('form', { name: 'เพิ่มงานแก้ไข' })).toBeNull()

    // กดอีกครั้ง = ยกเลิกการติ๊ก กลับไปกำลังแก้ไข
    await user.click(screen.getByRole('checkbox', { name: 'ทำรอบเปลี่ยนใบมีดทุก 5,000 ชิ้น' }))
    expect(statusChip()).toBe('กำลังแก้ไข')
    expect(history().getByText('ยกเลิกการติ๊ก: ทำรอบเปลี่ยนใบมีดทุก 5,000 ชิ้น · กลับไปกำลังแก้ไข')).toBeTruthy()
    expect(history().getAllByText(/มาลี$/).length).toBeGreaterThan(0)
  })

  it('edits and cancels actions without deleting them, and marks late ones', async () => {
    const user = userEvent.setup()
    const late = addAction(analysed(), { text: 'แจ้งผู้ขาย', owner: 'สมชาย', due: '2026-12-05' }, at('2026-12-01'), 'a1')
    const initial = tickAction(addAction(late, { text: 'อบรมพนักงาน', owner: 'มาลี', due: '2026-12-20' }, at('2026-12-01'), 'a2'), 'a2', at('2026-12-02'))
    render(<Harness initial={initial} />)
    expect(screen.getByRole('checkbox', { name: 'แจ้งผู้ขาย' }).closest('li')?.textContent).toContain('เลยกำหนด 4 วัน')
    expect(screen.getByText('งานเลยกำหนด 1 งาน · เสร็จ 1/2')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'แก้งาน แจ้งผู้ขาย' }))
    const edit = within(screen.getByRole('form', { name: 'แก้งาน' }))
    // งานที่เลยกำหนดแก้ข้อความได้โดยไม่ต้องเลื่อนกำหนด
    await user.type(edit.getByLabelText('ทำอะไร'), 'และขอใบรับรองวัสดุ')
    await user.click(edit.getByRole('button', { name: 'บันทึกงาน' }))
    expect(history().getByText('แก้งาน "แจ้งผู้ขาย": ทำอะไร: แจ้งผู้ขาย → แจ้งผู้ขายและขอใบรับรองวัสดุ')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'แก้งาน แจ้งผู้ขายและขอใบรับรองวัสดุ' }))
    await user.click(within(screen.getByRole('form', { name: 'แก้งาน' })).getByRole('button', { name: 'ยกเลิกงานนี้' }))
    const dropped = screen.getByRole('checkbox', { name: 'แจ้งผู้ขายและขอใบรับรองวัสดุ' })
    expect((dropped as HTMLButtonElement).disabled).toBe(true)
    expect(dropped.closest('li')?.getAttribute('data-cancelled')).toBe('true')
    // งานที่เหลือเสร็จครบแล้ว จึงไปรอตรวจผลเอง
    expect(statusChip()).toBe('รอตรวจผล')
    expect(history().getByText('ยกเลิกงาน: แจ้งผู้ขายและขอใบรับรองวัสดุ · แก้ไขครบทุกงาน รอตรวจผล')).toBeTruthy()
  })

  it('checks effectiveness against the NCRs found after the fix', async () => {
    const user = userEvent.setup()
    const fixed = tickAction(addAction(analysed(), { text: 'เปลี่ยนใบมีด', owner: 'สมชาย', due: '2026-12-05' }, at('2026-12-01'), 'a1'), 'a1', at('2026-12-01'))
    const again = createNcr({ ...draft, foundOn: '2026-12-05' }, 'NCR-2026-0020', [], at('2026-12-05'))
    render(<Harness initial={fixed} ncrs={[source, again]} />)
    const form = () => within(screen.getByRole('form', { name: 'บันทึกผลตรวจ' }))
    expect(form().getByText('พบของเสียแบบเดิม 1 ครั้งหลังแก้เสร็จ')).toBeTruthy()
    expect(form().getByRole('link', { name: /NCR-2026-0020/ }).getAttribute('href')).toBe('#ncr/NCR-2026-0020')
    expect(form().getByText(/ยังไม่ครบ 30 วันหลังแก้เสร็จ \(ครบ 31 ธ.ค. 69\)/)).toBeTruthy()
    expect(screen.getByText('เกิดซ้ำหลังแก้ 1 ครั้ง')).toBeTruthy()

    await user.click(form().getByRole('button', { name: 'บันทึกผลตรวจ' }))
    expect(form().getByText('เลือกผลตรวจ')).toBeTruthy()
    await user.click(form().getByRole('radio', { name: 'ได้ผล — ปิด CAPA' }))
    await user.click(form().getByRole('button', { name: 'บันทึกผลตรวจ' }))
    expect(form().getByText('มีของเสียซ้ำหลังแก้ — บอกเหตุผลที่ยังถือว่าได้ผล')).toBeTruthy()

    await user.click(form().getByRole('radio', { name: 'ไม่ได้ผล — แก้ไขเพิ่ม' }))
    await user.click(form().getByRole('button', { name: 'บันทึกผลตรวจ' }))
    expect(form().getByText('บอกว่าทำไมยังไม่ได้ผล')).toBeTruthy()
    await user.type(form().getByLabelText(/^หมายเหตุ/), 'ใบมีดใหม่ยังเป็นรุ่นเดิม')
    await user.click(form().getByRole('button', { name: 'บันทึกผลตรวจ' }))

    expect(statusChip()).toBe('กำลังแก้ไข')
    expect(screen.getByText('ไม่ได้ผล — ต้องเพิ่มงานแก้ไข')).toBeTruthy()
    const result = within(screen.getByRole('list', { name: 'ผลตรวจ' }))
    expect(result.getByText('ไม่ได้ผล')).toBeTruthy()
    expect(result.getByText('พบซ้ำ 1 ครั้งหลังแก้เสร็จ (1 ธ.ค. 69): NCR-2026-0020')).toBeTruthy()

    // แก้เพิ่มแล้วตรวจอีกครั้ง: ของเสียที่พบก่อนวันแก้เสร็จใหม่ไม่นับ
    const add = within(screen.getByRole('form', { name: 'เพิ่มงานแก้ไข' }))
    await user.type(add.getByLabelText('ทำอะไร'), 'เปลี่ยนเป็นใบมีดคาร์ไบด์')
    await user.click(add.getByRole('button', { name: 'สมชาย' }))
    await user.click(add.getByRole('button', { name: 'เพิ่มงาน' }))
    await user.click(screen.getByRole('checkbox', { name: 'เปลี่ยนเป็นใบมีดคาร์ไบด์' }))
    expect(statusChip()).toBe('รอตรวจผล')
    expect(form().getByText('ยังไม่พบของเสียแบบเดิมหลังแก้เสร็จ')).toBeTruthy()
    await user.click(form().getByRole('radio', { name: 'ได้ผล — ปิด CAPA' }))
    await user.click(form().getByRole('button', { name: 'บันทึกผลตรวจ' }))

    expect(statusChip()).toBe('ปิดแล้ว')
    expect(history().getByText('ตรวจผล: ได้ผล ปิด CAPA — ไม่พบซ้ำใน 0 วันหลังแก้เสร็จ (9 ธ.ค. 69)')).toBeTruthy()
    expect(screen.queryByRole('form')).toBeNull()
    expect((screen.getByRole('checkbox', { name: 'เปลี่ยนใบมีด' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'เปิดกลับ' })).toBeTruthy()
  })

  it('cancels with a reason instead of deleting, and reopens to where it was', async () => {
    const user = userEvent.setup()
    render(<Harness initial={opened()} />)
    await user.click(screen.getByRole('button', { name: 'ยกเลิก CAPA' }))
    const form = within(screen.getByRole('form', { name: 'ยกเลิก CAPA' }))
    await user.click(form.getByRole('button', { name: 'ยกเลิก CAPA' }))
    expect(form.getByText('ใส่เหตุผล')).toBeTruthy()
    await user.type(form.getByLabelText('เหตุผล'), 'เปิดซ้ำกับใบอื่น')
    await user.click(form.getByRole('button', { name: 'ยกเลิก CAPA' }))

    expect(statusChip()).toBe('ยกเลิก')
    expect(screen.getByRole('region', { name: 'การยกเลิก' }).textContent).toContain('เปิดซ้ำกับใบอื่น')
    expect(screen.queryByRole('form', { name: 'หาสาเหตุ' })).toBeNull()
    expect(screen.queryByRole('button', { name: /ลบ/ })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'เปิดกลับ' }))
    const reopen = within(screen.getByRole('form', { name: 'เปิดกลับ' }))
    await user.type(reopen.getByLabelText('เหตุผล'), 'ยกเลิกผิดใบ')
    await user.click(reopen.getByRole('button', { name: 'เปิดกลับ' }))
    expect(statusChip()).toBe('หาสาเหตุ')
    expect(history().getByText('เปิดกลับเป็น "หาสาเหตุ": ยกเลิกผิดใบ')).toBeTruthy()
  })
})
