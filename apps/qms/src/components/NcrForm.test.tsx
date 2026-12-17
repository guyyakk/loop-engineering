// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LISTS } from '../domain/lists'
import { createNcr, decide, emptyNcrForm, formOf, type NcrDraft } from '../domain/ncr'
import { NcrForm } from './NcrForm'
import type { PhotoItem } from './Photos'

afterEach(cleanup)

const today = '2026-12-03'
const now = new Date(2026, 11, 3, 9)
const lists = { ...DEFAULT_LISTS, people: ['อนันต์', 'วิภา'] }

function setup(props: Partial<ComponentProps<typeof NcrForm>> = {}) {
  const onSave = vi.fn(async (draft: NcrDraft, photos: PhotoItem[], editor: string) => void [draft, photos, editor])
  render(
    <NcrForm
      mode="create"
      title="บันทึก NCR ใหม่"
      initial={emptyNcrForm(today, { stage: null, reportedBy: 'อนันต์' })}
      lists={lists}
      products={['ฝาครอบ A-120']}
      originsByStage={{ 'in-process': ['ไลน์ปั๊ม 2'], incoming: ['บจก. สยามสตีล'] }}
      units={['ชิ้น', 'กก.']}
      today={today}
      cancelHref="#"
      onSave={onSave}
      readPhoto={async (file) => `data:image/png;base64,${file.name}`}
      {...props}
    />,
  )
  return { onSave, user: userEvent.setup() }
}

const image = (name: string) => new File(['x'], name, { type: 'image/png' })

describe('NcrForm', () => {
  it('lays out context on the left and the problem in the middle', () => {
    setup()
    const context = screen.getByRole('region', { name: 'บริบท' })
    const problem = screen.getByRole('region', { name: 'ปัญหา' })
    expect(within(context).getByLabelText('วันที่พบ')).toBeTruthy()
    expect(within(context).getByRole('radiogroup', { name: 'พบที่' })).toBeTruthy()
    expect(within(problem).getByRole('radiogroup', { name: 'ประเภทของเสีย' })).toBeTruthy()
    expect(within(problem).getByLabelText('จำนวนที่เสีย')).toBeTruthy()
    // ช่องว่างไม่มีข้อความตัวอย่าง
    expect(document.querySelectorAll('[placeholder]')).toHaveLength(0)
  })

  it('names the missing fields instead of saving', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: 'บันทึก NCR' }))
    expect(onSave).not.toHaveBeenCalled()
    for (const text of ['เลือกว่าพบที่ไหน', 'ใส่ไลน์/ผู้ขาย/ลูกค้า', 'ใส่สินค้าหรือชิ้นส่วน', 'เลือกประเภทของเสีย', 'ใส่จำนวนเป็นตัวเลขที่มากกว่า 0']) {
      expect(screen.getByText(text)).toBeTruthy()
    }
    expect(screen.getByText('ยังกรอกไม่ครบ 5 ช่อง')).toBeTruthy()
    // เลือกแล้วข้อความเตือนของช่องนั้นหายทันที
    await user.click(screen.getByRole('radio', { name: 'ระหว่างผลิต' }))
    expect(screen.queryByText('เลือกว่าพบที่ไหน')).toBeNull()
  })

  it('fills an NCR mostly by tapping and saves the parsed draft', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('radio', { name: 'รับเข้า' }))
    // ช่อง "มาจาก" เปลี่ยนชื่อและปุ่มตามที่พบ
    await user.click(within(screen.getByRole('group', { name: 'ผู้ขายที่เคยใช้' })).getByRole('button', { name: 'บจก. สยามสตีล' }))
    await user.click(screen.getByRole('button', { name: 'ฝาครอบ A-120' }))
    await user.type(screen.getByLabelText(/^ล็อต/), 'L-01')
    await user.click(screen.getByRole('radio', { name: 'บุบ แตก ร้าว' }))
    await user.type(screen.getByLabelText('จำนวนที่เสีย'), '1,200')
    await user.click(screen.getByRole('button', { name: 'กก.' }))
    await user.click(screen.getByRole('button', { name: 'บันทึก NCR' }))

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0]).toEqual({
      foundOn: today,
      stage: 'incoming',
      origin: 'บจก. สยามสตีล',
      product: 'ฝาครอบ A-120',
      lot: 'L-01',
      defectType: 'บุบ แตก ร้าว',
      qty: 1200,
      unit: 'กก.',
      description: '',
      containment: '',
      reportedBy: 'อนันต์',
    })
  })

  it('adds a new defect type by typing it', async () => {
    const { onSave, user } = setup({ initial: { ...formOf(draftOf()), defectType: '' } })
    await user.click(screen.getByRole('radio', { name: '+ ประเภทใหม่' }))
    await user.type(screen.getByLabelText('ชื่อประเภทของเสียใหม่'), 'สนิม')
    await user.click(screen.getByRole('button', { name: 'บันทึก NCR' }))
    expect(onSave.mock.calls[0][0].defectType).toBe('สนิม')
  })

  it('moves to the next field on Enter instead of saving', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText(/^ล็อต/), 'L1{Enter}')
    expect(onSave).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByLabelText('ผู้พบ'))
  })

  it('attaches up to 3 photos and removes them', async () => {
    const { onSave, user } = setup({ initial: formOf(draftOf()) })
    await user.upload(screen.getByLabelText('ถ่ายรูป / เลือกรูป'), [image('a.png'), image('b.png')])
    expect(await screen.findAllByRole('button', { name: /^ดูรูปที่/ })).toHaveLength(2)
    await user.upload(screen.getByLabelText('ถ่ายรูป / เลือกรูป'), [image('c.png'), image('d.png')])
    expect(await screen.findAllByRole('button', { name: /^ดูรูปที่/ })).toHaveLength(3)
    expect(screen.queryByLabelText('ถ่ายรูป / เลือกรูป')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'เอารูปที่ 1 ออก' }))
    expect(screen.getAllByRole('button', { name: /^ดูรูปที่/ })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'บันทึก NCR' }))
    expect(onSave.mock.calls[0][1].map((p) => p.dataUrl)).toEqual(['data:image/png;base64,b.png', 'data:image/png;base64,c.png'])
  })

  it('warns that changing the quantity after deciding clears the decision, and needs the editor', async () => {
    const ncr = decide(createNcr(draftOf(), 'NCR-2026-0001', [], now), { lines: [{ kind: 'rework', qty: 100 }], by: 'วิภา', approvedBy: null, note: '' }, now)
    const { onSave, user } = setup({ mode: 'edit', title: 'แก้ไข NCR-2026-0001', initial: formOf(ncr), editing: ncr })
    const qty = screen.getByLabelText('จำนวนที่เสีย')
    await user.clear(qty)
    await user.type(qty, '110')
    expect(screen.getByText('เปลี่ยนจำนวนหรือหน่วยแล้ว การตัดสินเดิมจะถูกล้าง ต้องตัดสินใหม่')).toBeTruthy()

    await user.clear(screen.getByLabelText('ผู้แก้ไข'))
    await user.click(screen.getByRole('button', { name: 'บันทึกการแก้ไข' }))
    expect(screen.getByText('ใส่ชื่อผู้แก้ไข')).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()

    await user.click(within(screen.getByRole('group', { name: 'ผู้แก้ไขที่เคยใช้' })).getByRole('button', { name: 'วิภา' }))
    await user.click(screen.getByRole('button', { name: 'บันทึกการแก้ไข' }))
    expect(onSave.mock.calls[0][0].qty).toBe(110)
    expect(onSave.mock.calls[0][2]).toBe('วิภา')
  })
})

function draftOf(): NcrDraft {
  return {
    foundOn: today,
    stage: 'in-process',
    origin: 'ไลน์ปั๊ม 2',
    product: 'ฝาครอบ A-120',
    lot: '',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
    qty: 100,
    unit: 'ชิ้น',
    description: '',
    containment: '',
    reportedBy: 'อนันต์',
  }
}
