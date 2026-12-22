// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { moveTo, rename, tick } from '../domain/daypage'
import { createLoop, emptyDraft, setStatus, type Loop } from '../domain/loop'
import { DayPage } from './DayPage'

const today = '2026-11-04' // พุธ
const now = new Date(2026, 10, 4, 10)

let seq = 0
const mk = (title: string) => createLoop({ ...emptyDraft('today'), title }, new Date(now.getTime() + seq * 1000), `id-${++seq}`)

/** ห่อ DayPage ด้วย state จริง แทนฐานข้อมูล */
function Harness({ initial = [], compact, onAfterEnter }: { initial?: Loop[]; compact?: boolean; onAfterEnter?: () => void }) {
  const [loops, setLoops] = useState(initial)
  const replace = (next: Loop) => setLoops((ls) => ls.map((l) => (l.id === next.id ? next : l)))
  return (
    <DayPage
      loops={loops}
      today={today}
      compact={compact}
      onAfterEnter={onAfterEnter}
      onPut={(loop) => setLoops((ls) => [...ls, loop])}
      onTick={(loop, page) => replace(tick(loop, page, today, now))}
      onRename={(loop, title) => replace(rename(loop, title, now))}
      onMove={(loop, target) => replace(moveTo(loop, target, today, now))}
      onDelete={(loop) => replace(setStatus(loop, 'dropped', now))}
    />
  )
}

const line = () => screen.getByLabelText('จดงาน') as HTMLInputElement
const nextLine = () => screen.getByLabelText('จดงานถัดไป') as HTMLInputElement
const rowTexts = () => [...document.querySelectorAll('.dp-text')].map((el) => el.textContent)
const tally = () => document.querySelector('.dp-tally')?.textContent
const day = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  window.scrollTo = vi.fn() as typeof window.scrollTo
  // ล็อกเฉพาะนาฬิกา ตัวจับเวลายังเดินจริงให้ user-event ใช้
  vi.useFakeTimers({ toFake: ['Date'], now })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  cleanup()
})

describe('DayPage', () => {
  it('opens on today with the tally, the rows, an empty line and the week', () => {
    render(<Harness initial={[mk('โทรหาลูกค้า'), setStatus(mk('ตอบอีเมล'), 'done', now)]} />)

    expect(screen.getByRole('heading', { name: 'วันนี้' })).toBeTruthy()
    expect(tally()).toBe('1 เหลือ1 ทำแล้ว')
    expect(rowTexts()).toEqual(['โทรหาลูกค้า', 'ตอบอีเมล'])
    expect(line().placeholder).toBe('')
    expect(line().closest('form')!.hidden).toBe(false)
    expect(nextLine().closest('form')!.hidden).toBe(true)
    expect(within(document.querySelector('.dp-days')!).getAllByRole('button')).toHaveLength(7)
    // พุธมีงานสองงาน จุดกลวงหนึ่งจุด จุดทึบหนึ่งจุด
    const wed = day(/^วันพุธ.*วันนี้ เหลือ 1 ทำแล้ว 1$/)
    expect(wed.getAttribute('aria-pressed')).toBe('true')
    expect(wed.querySelectorAll('.dp-dots i.o')).toHaveLength(1)
    expect(wed.querySelectorAll('.dp-dots i.d')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'ไว้ก่อน' })).toBeTruthy()
  })

  it('Enter saves the line and puts the cursor on the next one', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.type(line(), 'โทรหาลูกค้า{Enter}')
    expect(rowTexts()).toEqual(['โทรหาลูกค้า'])
    expect(line().value).toBe('')
    expect(document.activeElement).toBe(line())
    expect(nextLine().closest('form')!.hidden).toBe(true)

    await user.keyboard('ส่งรายงาน{Enter}')
    expect(rowTexts()).toEqual(['โทรหาลูกค้า', 'ส่งรายงาน'])
    expect(document.activeElement).toBe(line())
  })

  it('ignores an empty line, and Esc clears without saving', async () => {
    const after = vi.fn()
    const user = userEvent.setup()
    render(<Harness onAfterEnter={after} />)

    await user.type(line(), '   {Enter}')
    expect(rowTexts()).toEqual([])
    expect(after).not.toHaveBeenCalled()

    await user.clear(line())
    await user.type(line(), 'ร่าง{Escape}')
    expect(line().value).toBe('')
    expect(rowTexts()).toEqual([])
    expect(nextLine().closest('form')!.hidden).toBe(true)
  })

  it('shows a new row right away, before the database answers, and only once after it does', async () => {
    const user = userEvent.setup()
    const saved: Loop[] = []
    const page = (loops: Loop[]) => <DayPage loops={loops} today={today} onPut={(loop) => saved.push(loop)} onTick={() => {}} />
    const { rerender } = render(page([]))

    await user.type(line(), 'จดแล้วขึ้นเลย{Enter}')
    expect(rowTexts()).toEqual(['จดแล้วขึ้นเลย'])
    expect(saved.map((l) => l.title)).toEqual(['จดแล้วขึ้นเลย'])

    rerender(page([...saved]))
    expect(rowTexts()).toEqual(['จดแล้วขึ้นเลย'])

    // ข้อมูลถูกล้างจากที่อื่น (เช่น นำเข้าไฟล์แทนที่) งานต้องไม่ค้างบนจอ
    rerender(page([]))
    expect(rowTexts()).toEqual([])
  })

  it('leaving the line saves it after a short wait, for writing with a pencil', () => {
    vi.useFakeTimers({ now })
    render(<Harness />)

    fireEvent.input(line(), { target: { value: 'เขียนด้วยปากกา' } })
    fireEvent.blur(line())
    expect(rowTexts()).toEqual([])

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(rowTexts()).toEqual(['เขียนด้วยปากกา'])
    expect(line().value).toBe('')
  })

  it('the next line shows while writing, and coming back to a line cancels the wait', () => {
    vi.useFakeTimers({ now })
    render(<Harness />)

    const first = line()
    fireEvent.input(first, { target: { value: 'เขียนต่อ' } })
    expect(nextLine().closest('form')!.hidden).toBe(false)

    fireEvent.blur(first)
    fireEvent.focus(first)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(rowTexts()).toEqual([])
    expect(first.value).toBe('เขียนต่อ')
  })

  it('writing the next line keeps the order, without moving the line being written', () => {
    vi.useFakeTimers({ now })
    render(<Harness />)

    const first = line()
    fireEvent.input(first, { target: { value: 'บรรทัดแรก' } })
    const second = nextLine()
    fireEvent.blur(first)
    fireEvent.focus(second)
    fireEvent.input(second, { target: { value: 'บรรทัดสอง' } })

    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(rowTexts()).toEqual(['บรรทัดแรก'])
    // บรรทัดที่กำลังเขียนกลายเป็นบรรทัดแรก ตัวหนังสือยังอยู่ครบ
    expect(line()).toBe(second)
    expect(second.value).toBe('บรรทัดสอง')

    // กด Enter ก่อนบรรทัดก่อนหน้าถึงเวลา: บรรทัดก่อนหน้าไปก่อน
    const third = nextLine()
    fireEvent.input(third, { target: { value: 'บรรทัดสาม' } })
    fireEvent.blur(third)
    fireEvent.submit(second.closest('form')!)
    expect(rowTexts()).toEqual(['บรรทัดแรก', 'บรรทัดสาม', 'บรรทัดสอง'])
  })

  it('saves what is being written when the app goes to the background', () => {
    render(<Harness />)
    fireEvent.input(line(), { target: { value: 'จดค้างไว้' } })

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    expect(rowTexts()).toEqual(['จดค้างไว้'])
  })

  it('tapping anywhere on a row ticks it in place, and tapping again brings it back', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[mk('งานแรก'), mk('งานสอง'), mk('งานสาม')]} />)

    await user.click(screen.getByText('งานสอง'))
    const row = screen.getByText('งานสอง').closest('li')!
    expect(row.className).toContain('is-done')
    expect(rowTexts()).toEqual(['งานแรก', 'งานสอง', 'งานสาม'])
    expect(tally()).toBe('2 เหลือ1 ทำแล้ว')
    expect(row.querySelector('.dp-note')?.textContent).toBe('10:00')

    await user.click(screen.getByText('งานสอง'))
    expect(screen.getByText('งานสอง').closest('li')!.className).not.toContain('is-done')
    expect(tally()).toBe('3 เหลือ')
  })

  it('says it is finished when nothing is left', async () => {
    const user = userEvent.setup()
    render(<Harness initial={[mk('งานเดียว')]} />)
    await user.click(screen.getByText('งานเดียว'))
    expect(tally()).toBe('ครบแล้ว1 ทำแล้ว')
  })

  it('a past day records what was done on that day', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(day(/^วันจันทร์/))
    expect(screen.getByRole('heading', { name: 'วันจันทร์' })).toBeTruthy()
    expect(screen.getByText('จดเพิ่มได้ว่าวันนั้นทำอะไรไป')).toBeTruthy()
    expect(document.querySelector('.dp-lines')!.className).toContain('is-past')

    await user.type(line(), 'ประชุมเมื่อวันจันทร์{Enter}')
    expect(rowTexts()).toEqual(['ประชุมเมื่อวันจันทร์'])
    expect(tally()).toBe('ครบแล้ว1 ทำแล้ว')
    // บันทึกย้อนหลังไม่มีเวลาจริงให้แสดง
    expect(document.querySelector('.dp-note')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'กลับวันนี้' }))
    expect(screen.getByRole('heading', { name: 'วันนี้' })).toBeTruthy()
    expect(rowTexts()).toEqual([])
    expect(screen.queryByRole('button', { name: 'กลับวันนี้' })).toBeNull()
  })

  it('a later day holds what is planned for it, and can be ticked early', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(day(/^วันศุกร์/))
    expect(screen.getByText('งานที่จดตรงนี้จะขึ้นมาในรายการของวันนั้น')).toBeTruthy()
    await user.type(line(), 'ประชุมวันศุกร์{Enter}')
    expect(tally()).toBe('1 วางไว้')

    await user.click(screen.getByText('ประชุมวันศุกร์'))
    expect(screen.getByText('ประชุมวันศุกร์').closest('li')!.className).toContain('is-done')
    expect(document.querySelector('.dp-note')?.textContent).toBe('เสร็จ พ. 4')

    await user.click(screen.getByRole('button', { name: 'กลับวันนี้' }))
    expect(rowTexts()).toEqual(['ประชุมวันศุกร์'])
    expect(tally()).toBe('ครบแล้ว1 ทำแล้ว')
  })

  it('switching page saves what is being written to the page it was written on', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.type(line(), 'จดค้างไว้')
    await user.click(day(/^วันศุกร์/))
    expect(rowTexts()).toEqual([])
    expect(line().value).toBe('')

    await user.click(screen.getByRole('button', { name: 'กลับวันนี้' }))
    expect(rowTexts()).toEqual(['จดค้างไว้'])
  })

  it('later holds work with no day yet', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'ไว้ก่อน' }))
    expect(screen.getByRole('heading', { name: 'ไว้ก่อน' })).toBeTruthy()
    expect(screen.getByText('งานที่ยังไม่รู้ว่าจะทำวันไหน จดไว้ตรงนี้ก่อนได้')).toBeTruthy()
    await user.type(line(), 'จัดตู้เอกสาร{Enter}')
    expect(tally()).toBe('1 รอทำ')
    expect(screen.getByRole('button', { name: /^ไว้ก่อน/ }).textContent).toBe('ไว้ก่อน1')
  })

  it('moves between weeks without leaving the page being read', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await user.click(screen.getByRole('button', { name: 'สัปดาห์หน้า' }))
    expect(screen.getByRole('heading', { name: 'วันนี้' })).toBeTruthy()
    await user.click(day(/^วันจันทร์/))
    expect(screen.getByRole('heading', { name: 'วันจันทร์' })).toBeTruthy()
    expect(document.querySelector('.dp-date')?.textContent).toBe('9 พฤศจิกายน')
  })

  describe('row menu', () => {
    const openMenu = (user: ReturnType<typeof userEvent.setup>, title: string) =>
      user.click(screen.getByRole('button', { name: `ตัวเลือกของ ${title}` }))

    it('renames with Enter and keeps the old name with Esc', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('ชื่อเดิม')]} />)

      await openMenu(user, 'ชื่อเดิม')
      await user.click(screen.getByRole('button', { name: 'แก้ไข' }))
      const input = screen.getByLabelText('แก้ชื่องาน') as HTMLInputElement
      expect(document.activeElement).toBe(input)
      await user.clear(input)
      await user.type(input, 'ชื่อใหม่{Enter}')
      expect(rowTexts()).toEqual(['ชื่อใหม่'])

      await openMenu(user, 'ชื่อใหม่')
      await user.click(screen.getByRole('button', { name: 'แก้ไข' }))
      await user.type(screen.getByLabelText('แก้ชื่องาน'), 'เพิ่มคำ{Escape}')
      expect(rowTexts()).toEqual(['ชื่อใหม่'])
    })

    it('leaving the edit saves it, and an empty name is ignored', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('ชื่อเดิม')]} />)

      await openMenu(user, 'ชื่อเดิม')
      await user.click(screen.getByRole('button', { name: 'แก้ไข' }))
      await user.clear(screen.getByLabelText('แก้ชื่องาน'))
      await user.click(document.body)
      expect(rowTexts()).toEqual(['ชื่อเดิม'])

      await openMenu(user, 'ชื่อเดิม')
      await user.click(screen.getByRole('button', { name: 'แก้ไข' }))
      await user.type(screen.getByLabelText('แก้ชื่องาน'), 'เพิ่ม')
      await user.click(document.body)
      expect(rowTexts()).toEqual(['ชื่อเดิมเพิ่ม'])
    })

    it('moves a row to another page', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('เลื่อนไป')]} />)

      await openMenu(user, 'เลื่อนไป')
      await user.click(screen.getByRole('button', { name: 'พรุ่งนี้' }))
      expect(rowTexts()).toEqual([])
      expect(document.querySelector('.dp-panel')).toBeNull()

      await user.click(day(/^วันพฤหัส/))
      expect(rowTexts()).toEqual(['เลื่อนไป'])

      await openMenu(user, 'เลื่อนไป')
      await user.click(within(document.querySelector<HTMLElement>('.dp-panel')!).getByRole('button', { name: 'ไว้ก่อน' }))
      expect(rowTexts()).toEqual([])
    })

    it('picks another day from the date field, and refuses a past one', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('เลือกวัน')]} />)

      await openMenu(user, 'เลือกวัน')
      const date = screen.getByLabelText('วันอื่น') as HTMLInputElement
      expect(date.min).toBe(today)
      fireEvent.change(date, { target: { value: '2026-11-01' } })
      expect(rowTexts()).toEqual(['เลือกวัน'])

      fireEvent.change(date, { target: { value: '2026-11-20' } })
      expect(rowTexts()).toEqual([])
    })

    it('deletes a row', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('ลบทิ้ง')]} />)

      await openMenu(user, 'ลบทิ้ง')
      await user.click(screen.getByRole('button', { name: 'ลบ' }))
      expect(rowTexts()).toEqual([])
    })

    it('a done row offers no move, and clicking elsewhere closes the menu', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[setStatus(mk('เสร็จแล้ว'), 'done', now)]} />)

      await openMenu(user, 'เสร็จแล้ว')
      const panel = within(document.querySelector<HTMLElement>('.dp-panel')!)
      expect(panel.getAllByRole('button').map((b) => b.textContent)).toEqual(['แก้ไข', 'ลบ'])
      expect(panel.queryByLabelText('วันอื่น')).toBeNull()

      await user.click(document.body)
      expect(document.querySelector('.dp-panel')).toBeNull()
    })
  })

  describe('keyboard', () => {
    it('typing anywhere goes to the empty line', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('งานแรก')]} />)

      await user.keyboard('ก')
      expect(document.activeElement).toBe(line())
      expect(line().value).toBe('ก')
    })

    it('a shortcut or an open dialog leaves the keys alone', async () => {
      const user = userEvent.setup()
      render(<Harness />)

      await user.keyboard('{Control>}a{/Control}')
      expect(document.activeElement).toBe(document.body)

      const dialog = document.body.appendChild(document.createElement('dialog'))
      dialog.setAttribute('open', '')
      await user.keyboard('ก')
      expect(document.activeElement).toBe(document.body)
      dialog.remove()
    })

    it('arrow keys walk the rows and the line, and space ticks', async () => {
      const user = userEvent.setup()
      render(<Harness initial={[mk('งานแรก'), mk('งานสอง')]} />)

      line().focus()
      await user.keyboard('{ArrowUp}')
      expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'งานสอง' }))
      await user.keyboard('{ArrowUp}')
      expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'งานแรก' }))

      await user.keyboard(' ')
      expect(screen.getByText('งานแรก').closest('li')!.className).toContain('is-done')
      expect(line().value).toBe('')

      await user.keyboard('{ArrowDown}{ArrowDown}')
      expect(document.activeElement).toBe(line())
    })
  })

  describe('compact', () => {
    it('shows today only, without the week or the row menu', () => {
      render(<Harness compact initial={[mk('งานแรก')]} />)
      expect(screen.getByRole('heading', { name: 'วันนี้' })).toBeTruthy()
      expect(document.querySelector('.dp-side')).toBeNull()
      expect(document.querySelector('.dp-more')).toBeNull()
    })

    it('calls back only when Enter saved something', async () => {
      const after = vi.fn()
      const user = userEvent.setup()
      render(<Harness compact onAfterEnter={after} />)

      await user.type(line(), '{Enter}')
      expect(after).not.toHaveBeenCalled()
      await user.type(line(), 'จดด่วน{Enter}')
      expect(after).toHaveBeenCalledTimes(1)
      expect(rowTexts()).toEqual(['จดด่วน'])
    })
  })
})
