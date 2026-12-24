// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { linkNcr, ncrCapaInfo, nextCapaNo, openCapa, type Capa } from '../domain/capa'
import { cancelNcr, closeNcr, createNcr, decide, reopenNcr, type Ncr, type NcrDraft } from '../domain/ncr'
import { NcrDetail } from './NcrDetail'

afterEach(cleanup)

const today = '2026-12-03'
let minute = 0
const tick = () => new Date(2026, 11, 3, 9, ++minute)

const draft: NcrDraft = {
  foundOn: today,
  stage: 'in-process',
  origin: 'ไลน์ปั๊ม 2',
  product: 'ฝาครอบ A-120',
  lot: 'A120-01',
  defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
  qty: 100,
  unit: 'ชิ้น',
  description: 'รอยยาว 2 ซม.',
  containment: 'กักแยกใส่ลังแดง',
  reportedBy: 'อนันต์',
}

/** ห่อ NcrDetail ด้วย state จริงแทนฐานข้อมูล — `others` = NCR ใบอื่นในเครื่อง */
function Harness({ initial, others = [], capas: startCapas = [] }: { initial: Ncr; others?: Ncr[]; capas?: Capa[] }) {
  const [ncr, setNcr] = useState(initial)
  const [capas, setCapas] = useState(startCapas)
  const ncrs = [...others, ncr]
  return (
    <NcrDetail
      ncr={ncr}
      photos={[]}
      people={['วิภา', 'สมชาย']}
      today={today}
      ncrs={ncrs}
      capaInfo={ncrCapaInfo(ncr, ncrs, capas)}
      onDecide={async (d) => setNcr((n) => decide(n, d, tick()))}
      onClose={async (v) => setNcr((n) => closeNcr(n, v, tick()))}
      onCancelNcr={async (v) => setNcr((n) => cancelNcr(n, v, tick()))}
      onReopen={async (v) => setNcr((n) => reopenNcr(n, v, tick()))}
      onOpenCapa={async (owner) => setCapas((cs) => [...cs, openCapa(ncr, owner, nextCapaNo(cs.map((c) => c.no), 2026), tick())])}
      onLinkCapa={async (capa) => setCapas((cs) => cs.map((c) => (c.id === capa.id ? linkNcr(c, ncr, tick()) : c)))}
    />
  )
}

/** NCR ปัญหาเดียวกัน (รอยขีดข่วน · ฝาครอบ A-120) ที่พบก่อนหน้า */
const earlier = (foundOn: string, no: string) => createNcr({ ...draft, foundOn }, no, [], tick())
const capaBox = () => within(screen.getByRole('region', { name: 'CAPA และการเกิดซ้ำ' }))

const open = () => createNcr(draft, 'NCR-2026-0001', [], tick())
const history = () => within(screen.getByRole('region', { name: 'ประวัติ' }))

describe('NcrDetail', () => {
  it('shows what was recorded, and the next step is to decide', () => {
    render(<Harness initial={open()} />)
    const context = screen.getByRole('region', { name: 'ข้อมูลที่บันทึก' })
    expect(within(context).getByText('ไลน์ปั๊ม 2')).toBeTruthy()
    expect(within(context).getByText('A120-01')).toBeTruthy()
    expect(screen.getByText('รอตัดสิน')).toBeTruthy()
    expect(screen.getByRole('form', { name: 'ตัดสินของเสีย' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'แก้ไขข้อมูล' }).getAttribute('href')).toBe('#ncr/NCR-2026-0001/edit')
  })

  it('splits the quantity between dispositions and checks the total', async () => {
    const user = userEvent.setup()
    render(<Harness initial={open()} />)
    const form = within(screen.getByRole('form', { name: 'ตัดสินของเสีย' }))
    await user.click(form.getByRole('button', { name: 'แก้ไข/ทำใหม่' }))
    const rework = form.getByLabelText('จำนวน แก้ไข/ทำใหม่') as HTMLInputElement
    expect(rework.value).toBe('100')
    await user.click(form.getByRole('button', { name: 'ทิ้ง' }))
    const scrap = form.getByLabelText('จำนวน ทิ้ง') as HTMLInputElement
    await user.clear(rework)
    await user.type(rework, '90')
    await user.type(scrap, '5')
    expect(form.getByText('รวม 95 / 100 ชิ้น')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'บันทึกการตัดสิน' }))
    expect(form.getByText('จำนวนรวม 95 ต้องเท่ากับจำนวนของเสีย 100 ชิ้น')).toBeTruthy()

    await user.clear(scrap)
    await user.type(scrap, '10')
    await user.click(form.getByRole('button', { name: 'บันทึกการตัดสิน' }))
    expect(await screen.findByText('รอปิด')).toBeTruthy()
    expect(screen.getByRole('form', { name: 'ปิด NCR' })).toBeTruthy()
    expect(history().getByText('ตัดสิน: แก้ไข/ทำใหม่ 90 ชิ้น, ทิ้ง 10 ชิ้น')).toBeTruthy()
    expect(history().getAllByText(/วิภา$/).length).toBeGreaterThan(0)
  })

  it('asks who approved a use-as-is decision', async () => {
    const user = userEvent.setup()
    render(<Harness initial={open()} />)
    const form = within(screen.getByRole('form', { name: 'ตัดสินของเสีย' }))
    await user.click(form.getByRole('button', { name: 'ใช้ตามสภาพ' }))
    await user.click(form.getByRole('button', { name: 'บันทึกการตัดสิน' }))
    expect(form.getByText('ใช้ตามสภาพต้องมีชื่อผู้อนุมัติ')).toBeTruthy()
    await user.type(form.getByLabelText('ผู้อนุมัติใช้ตามสภาพ'), 'ประเสริฐ')
    await user.click(form.getByRole('button', { name: 'บันทึกการตัดสิน' }))
    expect(await screen.findByText(/อนุมัติใช้ตามสภาพโดย ประเสริฐ/)).toBeTruthy()
  })

  it('closes with the verification result, then reopens with a reason', async () => {
    const user = userEvent.setup()
    const decided = decide(open(), { lines: [{ kind: 'rework', qty: 95 }, { kind: 'scrap', qty: 5 }], by: 'วิภา', approvedBy: null, note: '' }, tick())
    render(<Harness initial={decided} />)
    const form = within(screen.getByRole('form', { name: 'ปิด NCR' }))
    await user.click(form.getByRole('button', { name: 'ปิด NCR' }))
    expect(form.getByText('บอกผลตรวจยืนยันว่าทำตามที่ตัดสินแล้ว')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'แก้ไขแล้ว ตรวจซ้ำผ่าน' }))
    await user.click(form.getByRole('button', { name: 'ทิ้งหรือทำลายครบแล้ว' }))
    expect((form.getByLabelText('ผลตรวจยืนยัน') as HTMLTextAreaElement).value).toBe('แก้ไขแล้ว ตรวจซ้ำผ่าน ทิ้งหรือทำลายครบแล้ว')
    await user.click(form.getByRole('button', { name: 'ปิด NCR' }))

    expect(await screen.findByText('ปิดแล้ว', { selector: '.status' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'แก้ไขข้อมูล' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'เปิดกลับ' }))
    const reopen = within(screen.getByRole('form', { name: 'เปิดกลับ' }))
    await user.type(reopen.getByLabelText('เหตุผล'), 'ลูกค้าพบซ้ำ')
    await user.click(reopen.getByRole('button', { name: 'เปิดกลับ' }))
    expect(await screen.findByText('รอปิด', { selector: '.status' })).toBeTruthy()
    expect(history().getByText('เปิดกลับเป็น "รอปิด": ลูกค้าพบซ้ำ')).toBeTruthy()
  })

  it('cancels with a reason instead of deleting', async () => {
    const user = userEvent.setup()
    render(<Harness initial={open()} />)
    await user.click(screen.getByRole('button', { name: 'ยกเลิก NCR' }))
    const form = within(screen.getByRole('form', { name: 'ยกเลิก NCR' }))
    await user.click(form.getByRole('button', { name: 'ยกเลิก NCR' }))
    expect(form.getByText('ใส่เหตุผล')).toBeTruthy()
    await user.type(form.getByLabelText('เหตุผล'), 'บันทึกซ้ำ')
    await user.click(form.getByRole('button', { name: 'ยกเลิก NCR' }))

    expect(await screen.findByText('ยกเลิก', { selector: '.status' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'การยกเลิก' }).textContent).toContain('บันทึกซ้ำ')
    expect(screen.getByRole('button', { name: 'เปิดกลับ' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /ลบ/ })).toBeNull()
  })

  it('warns that the same problem came back and suggests a CAPA from the third time', async () => {
    const user = userEvent.setup()
    render(<Harness initial={open()} others={[earlier('2026-09-20', 'NCR-2026-0101'), earlier('2026-11-25', 'NCR-2026-0102')]} />)
    expect(capaBox().getByText('พบซ้ำ ครั้งที่ 3 ใน 90 วัน')).toBeTruthy()
    expect(capaBox().getByRole('link', { name: /NCR-2026-0101/ }).getAttribute('href')).toBe('#ncr/NCR-2026-0101')
    expect(capaBox().getByRole('link', { name: /NCR-2026-0102/ })).toBeTruthy()
    expect(capaBox().getByText('พบครั้งที่ 3 ใน 90 วัน')).toBeTruthy()

    await user.click(capaBox().getByRole('button', { name: 'เปิด CAPA' }))
    const form = within(screen.getByRole('form', { name: 'เปิด CAPA' }))
    expect((form.getByLabelText('ผู้รับผิดชอบ CAPA') as HTMLInputElement).value).toBe('วิภา')
    await user.clear(form.getByLabelText('ผู้รับผิดชอบ CAPA'))
    await user.click(form.getByRole('button', { name: 'เปิด CAPA' }))
    expect(form.getByText('ใส่ชื่อผู้รับผิดชอบ')).toBeTruthy()
    await user.click(form.getByRole('button', { name: 'สมชาย' }))
    await user.click(form.getByRole('button', { name: 'เปิด CAPA' }))

    expect(await screen.findByText('แก้ที่ต้นเหตุใน CAPA')).toBeTruthy()
    expect(capaBox().getByRole('link', { name: /CAPA-2026-0001/ }).getAttribute('href')).toBe('#capa/CAPA-2026-0001')
    expect(capaBox().queryByText('ควรเปิด CAPA')).toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิด CAPA' })).toBeNull()
    // ปิด NCR ได้โดยไม่ต้องรอ CAPA
    expect(screen.getByRole('form', { name: 'ตัดสินของเสีย' })).toBeTruthy()
  })

  it('links the NCR to the CAPA already fixing the same problem, and can still open its own', async () => {
    const user = userEvent.setup()
    const first = earlier('2026-11-25', 'NCR-2026-0101')
    render(<Harness initial={open()} others={[first]} capas={[openCapa(first, 'สมชาย', 'CAPA-2026-0001', tick())]} />)
    expect(capaBox().getByText('ปัญหาเดียวกันกำลังแก้ใน CAPA')).toBeTruthy()
    expect(capaBox().getByText('พบซ้ำ ครั้งที่ 2 ใน 90 วัน')).toBeTruthy()
    expect(capaBox().queryByText('ควรเปิด CAPA')).toBeNull()
    expect(screen.getByRole('button', { name: 'เปิด CAPA' })).toBeTruthy()

    await user.click(capaBox().getByRole('button', { name: 'ผูก NCR นี้กับ CAPA-2026-0001' }))
    expect(await screen.findByText('แก้ที่ต้นเหตุใน CAPA')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /ผูก NCR/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'เปิด CAPA' })).toBeNull()
  })

  it('suggests a CAPA when a customer complained, but never for a cancelled NCR', async () => {
    render(<Harness initial={createNcr({ ...draft, stage: 'customer', origin: 'บริษัท ก' }, 'NCR-2026-0001', [], tick())} />)
    expect(capaBox().getByText('ลูกค้าแจ้ง')).toBeTruthy()
    cleanup()

    const first = earlier('2026-11-25', 'NCR-2026-0101')
    const cancelled = cancelNcr(open(), { by: 'วิภา', reason: 'บันทึกซ้ำ' }, tick())
    render(<Harness initial={cancelled} others={[first, earlier('2026-11-28', 'NCR-2026-0102')]} capas={[openCapa(first, 'สมชาย', 'CAPA-2026-0001', tick())]} />)
    expect(screen.queryByRole('region', { name: 'CAPA และการเกิดซ้ำ' })).toBeNull()
    expect(screen.queryByRole('button', { name: /CAPA/ })).toBeNull()
  })
})
