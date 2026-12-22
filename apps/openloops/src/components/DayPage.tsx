import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import {
  WEEKDAY_SHORT,
  addDays,
  formatLongDay,
  formatWeekRange,
  fromDateKey,
  startOfWeek,
  weekdayOf,
  type DateKey,
} from '../domain/dates'
import {
  LATER,
  isDoneOn,
  laterCount,
  moveOptions,
  pageRows,
  pageTitle,
  putOn,
  rowNote,
  tallyOf,
  weekSummary,
  type DaySummary,
  type Page,
} from '../domain/daypage'
import { TITLE_MAX, isClosed, type Loop } from '../domain/loop'
import { Icon } from './Icon'

interface Props {
  loops: Loop[]
  today: DateKey
  /** บันทึกงานที่จดใหม่ */
  onPut: (loop: Loop) => void
  onTick: (loop: Loop, page: Page) => void
  onRename?: (loop: Loop, title: string) => void
  onMove?: (loop: Loop, target: Page) => void
  onDelete?: (loop: Loop) => void
  /** หน้าต่างจดงานด่วน: เฉพาะวันนี้ ไม่มีแถบวันและเมนูของแถว */
  compact?: boolean
  /** เรียกหลังกด Enter บันทึกงาน */
  onAfterEnter?: () => void
  /** ข้อความเสริมใต้รายการ */
  children?: ReactNode
}

/** อุปกรณ์หลักเป็นเมาส์: เคอร์เซอร์รอในบรรทัดว่างได้เลย บน iPad ไม่เปิดคีย์บอร์ดเองเพราะจะบังรายการ */
function typesFreely(): boolean {
  return window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? false
}

const firstLine = () => document.querySelector<HTMLInputElement>('.dp-lines form:not([hidden]) input')

const MAX_DOTS = 14

/** หน้าเดียวของแต่ละวัน: จดแล้วติ๊ก สีเข้มคืองานที่เหลือ สีจางคืองานที่ทำแล้ว */
export function DayPage({ loops: saved, today, onPut, onTick, onRename, onMove, onDelete, compact = false, onAfterEnter, children }: Props) {
  const ids = useId()
  // null = วันนี้ ตามวันที่จริงเสมอ แอปเปิดค้างข้ามเที่ยงคืนแล้วขึ้นวันใหม่เอง
  const [selected, setSelected] = useState<Page | null>(null)
  const [weekStart, setWeekStart] = useState<DateKey | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const lines = useRef<PutLinesHandle>(null)
  const lastPut = useRef(0)
  // งานที่เพิ่งจดและฐานข้อมูลยังไม่ตอบกลับ: แสดงทันที บรรทัดถัดไปจะได้ไม่กระตุกระหว่างเขียน
  const [justPut, setJustPut] = useState<Loop[]>([])
  const waiting = useMemo(() => justPut.filter((a) => !saved.some((l) => l.id === a.id)), [justPut, saved])
  if (waiting.length !== justPut.length) setJustPut(waiting)
  const loops = useMemo(() => (waiting.length ? [...saved, ...waiting] : saved), [saved, waiting])

  const page = selected ?? today
  const shownWeek = weekStart ?? startOfWeek(page === LATER ? today : page)
  const rows = useMemo(() => pageRows(loops, page, today), [loops, page, today])
  const week = useMemo(() => weekSummary(loops, shownWeek, today), [loops, shownWeek, today])
  const tally = tallyOf(rows, page, today)
  const [title, sub] = pageTitle(page, today)
  const past = page !== LATER && page < today
  const planning = page === LATER || page > today
  const finished = !planning && tally.left === 0 && tally.done > 0

  function put(title: string, onPage: Page) {
    // สองบรรทัดอาจบันทึกในมิลลิวินาทีเดียวกัน ให้เวลาไม่ซ้ำ ลำดับจะได้ตรงกับที่จด
    lastPut.current = Math.max(Date.now(), lastPut.current + 1)
    const loop = putOn(title, onPage, today, new Date(lastPut.current))
    setJustPut((list) => [...list, loop])
    onPut(loop)
  }

  function goTo(next: Page) {
    lines.current?.flush()
    setSelected(next === today ? null : next)
    setWeekStart(null)
    setMenuId(null)
    setEditingId(null)
    window.scrollTo(0, 0)
  }

  // คลิกนอกแถวปิดเมนู
  useEffect(() => {
    if (!menuId) return
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.dp-row.is-menu')) setMenuId(null)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [menuId])

  // คอม: เริ่มพิมพ์ได้เลยจากตรงไหนก็ได้ ลูกศรขึ้นลงไล่แถว เว้นวรรคเพื่อติ๊ก
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.querySelector('dialog[open]')) return
      const target = e.target as HTMLElement
      const typing = target.matches?.('input[type="text"], input[type="date"], textarea') ?? false
      const onLine = target.closest?.('.dp-line') != null
      if (!typing && e.key.length === 1 && e.key !== ' ') {
        firstLine()?.focus()
        return
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (!typing || onLine)) {
        const line = firstLine()
        const stops: HTMLElement[] = [...document.querySelectorAll<HTMLElement>('.dp-cb')]
        if (line) stops.push(line)
        const at = stops.indexOf(onLine && line ? line : target)
        const next = stops[at === -1 ? stops.length - 1 : at + (e.key === 'ArrowDown' ? 1 : -1)]
        if (next) {
          e.preventDefault()
          next.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const hint =
    page === LATER
      ? 'งานที่ยังไม่รู้ว่าจะทำวันไหน จดไว้ตรงนี้ก่อนได้'
      : page > today
        ? 'งานที่จดตรงนี้จะขึ้นมาในรายการของวันนั้น'
        : past
          ? 'จดเพิ่มได้ว่าวันนั้นทำอะไรไป'
          : 'จดแล้วกด Enter หรือแตะที่อื่น เสร็จแล้วแตะที่งาน'

  return (
    <div className={compact ? 'dp dp-compact' : 'dp'}>
      {!compact && (
        <aside className="dp-side" aria-label="เลือกวัน">
          <div className="dp-week-nav">
            <button type="button" className="dp-nav" aria-label="สัปดาห์ก่อน" onClick={() => setWeekStart(addDays(shownWeek, -7))}>
              <Icon name="chevron" size={18} />
            </button>
            <span>{formatWeekRange(shownWeek)}</span>
            <button type="button" className="dp-nav dp-nav-next" aria-label="สัปดาห์หน้า" onClick={() => setWeekStart(addDays(shownWeek, 7))}>
              <Icon name="chevron" size={18} />
            </button>
          </div>
          <ol className="dp-days">
            {week.map((day) => (
              <li key={day.date}>
                <DayButton day={day} today={today} pressed={day.date === page} onClick={() => goTo(day.date)} />
              </li>
            ))}
          </ol>
          <div className="dp-later">
            <button type="button" className="dp-day" aria-pressed={page === LATER} onClick={() => goTo(LATER)}>
              <span>ไว้ก่อน</span>
              <span className="dp-later-count">{laterCount(loops) || ''}</span>
            </button>
          </div>
        </aside>
      )}

      <section className="dp-page" aria-labelledby={`${ids}-title`}>
        <header className="dp-head">
          <div className="dp-title-row">
            <h1 id={`${ids}-title`}>{title}</h1>
            <span className="dp-date">{sub}</span>
            {page !== today && (
              <button type="button" className="dp-link" onClick={() => goTo(today)}>
                กลับวันนี้
              </button>
            )}
          </div>
          {rows.length > 0 && (
            <div className="dp-tally">
              <span className="dp-t-left">
                {finished ? (
                  <b>ครบแล้ว</b>
                ) : (
                  <>
                    <b>{tally.left}</b> {page === LATER ? 'รอทำ' : planning ? 'วางไว้' : 'เหลือ'}
                  </>
                )}
              </span>
              {tally.done > 0 && (
                <span className="dp-t-done">
                  <b>{tally.done}</b> ทำแล้ว
                </span>
              )}
            </div>
          )}
        </header>

        <ul className="dp-list">
          {rows.map((loop) => (
            <Row
              key={loop.id}
              loop={loop}
              page={page}
              today={today}
              compact={compact}
              menuOpen={menuId === loop.id}
              editing={editingId === loop.id}
              onTick={onTick}
              onToggleMenu={() => setMenuId(menuId === loop.id ? null : loop.id)}
              onEdit={() => {
                setMenuId(null)
                setEditingId(loop.id)
              }}
              onEditDone={(text) => {
                setEditingId(null)
                if (text !== null && text.trim() && text.trim() !== loop.title) onRename?.(loop, text)
              }}
              onMove={(target) => {
                setMenuId(null)
                onMove?.(loop, target)
              }}
              onDelete={() => {
                setMenuId(null)
                onDelete?.(loop)
              }}
            />
          ))}
        </ul>

        <PutLines ref={lines} page={page} past={past} onPut={put} onAfterEnter={onAfterEnter} />

        {rows.length === 0 && <p className="dp-hint">{hint}</p>}
        {children}
      </section>
    </div>
  )
}

function DayButton({ day, today, pressed, onClick }: { day: DaySummary; today: DateKey; pressed: boolean; onClick: () => void }) {
  const left = Math.min(day.left, MAX_DOTS)
  const done = Math.min(day.done, MAX_DOTS - left)
  const extra = day.left + day.done - left - done
  return (
    <button
      type="button"
      className={day.date === today ? 'dp-day is-today' : 'dp-day'}
      aria-pressed={pressed}
      aria-label={`${formatLongDay(day.date)}${day.date === today ? ' วันนี้' : ''} เหลือ ${day.left} ทำแล้ว ${day.done}`}
      onClick={onClick}
    >
      <span className="dp-day-name">
        <span>{WEEKDAY_SHORT[weekdayOf(day.date)]}</span>
        <span>{fromDateKey(day.date).getDate()}</span>
      </span>
      {/* จุดละงาน: จุดกลวงเข้มคืองานที่เหลือ จุดทึบจางคืองานที่ทำแล้ว */}
      <span className="dp-dots" aria-hidden="true">
        {Array.from({ length: left }, (_, i) => (
          <i key={`o${i}`} className="o" />
        ))}
        {Array.from({ length: done }, (_, i) => (
          <i key={`d${i}`} className="d" />
        ))}
        {extra > 0 && <em>+{extra}</em>}
      </span>
    </button>
  )
}

interface RowProps {
  loop: Loop
  page: Page
  today: DateKey
  compact: boolean
  menuOpen: boolean
  editing: boolean
  onTick: (loop: Loop, page: Page) => void
  onToggleMenu: () => void
  onEdit: () => void
  /** null = ยกเลิก */
  onEditDone: (text: string | null) => void
  onMove: (target: Page) => void
  onDelete: () => void
}

function Row({ loop, page, today, compact, menuOpen, editing, onTick, onToggleMenu, onEdit, onEditDone, onMove, onDelete }: RowProps) {
  const done = isDoneOn(loop, page, today)
  const note = rowNote(loop, page, today)
  const cls = ['dp-row', done && 'is-done', menuOpen && 'is-menu'].filter(Boolean).join(' ')
  return (
    <li className={cls}>
      <div className="dp-row-main">
        {editing ? (
          <EditInput title={loop.title} onDone={onEditDone} />
        ) : (
          <>
            {/* แตะตรงไหนของแถวก็ติ๊กได้ */}
            <label className="dp-tap">
              <input type="checkbox" className="dp-cb" checked={done} onChange={() => onTick(loop, page)} />
              <span className="dp-mark" aria-hidden="true">
                <Icon name="check" size={18} />
              </span>
              <span className="dp-text">{loop.title}</span>
              {note.text && (
                <span className="dp-note" data-tone={note.tone}>
                  {note.text}
                </span>
              )}
            </label>
            {!compact && (
              <button type="button" className="dp-more" aria-label={`ตัวเลือกของ ${loop.title}`} aria-expanded={menuOpen} onClick={onToggleMenu}>
                <Icon name="more" size={20} />
              </button>
            )}
          </>
        )}
      </div>
      {menuOpen && (
        <div className="dp-panel">
          <button type="button" onClick={onEdit}>
            แก้ไข
          </button>
          {moveOptions(loop, today).map((option) => (
            <button key={option.label} type="button" onClick={() => onMove(option.target)}>
              {option.label}
            </button>
          ))}
          {!isClosed(loop) && (
            <label className="dp-date-chip">
              วันอื่น
              <input
                type="date"
                min={today}
                onChange={(e) => {
                  if (e.target.value && e.target.value >= today) onMove(e.target.value)
                }}
              />
            </label>
          )}
          <button type="button" className="dp-danger" onClick={onDelete}>
            ลบ
          </button>
        </div>
      )}
    </li>
  )
}

function EditInput({ title, onDone }: { title: string; onDone: (text: string | null) => void }) {
  const finished = useRef(false)
  const finish = (text: string | null) => {
    if (finished.current) return
    finished.current = true
    onDone(text)
  }
  return (
    <input
      className="dp-edit"
      type="text"
      defaultValue={title}
      maxLength={TITLE_MAX}
      aria-label="แก้ชื่องาน"
      autoFocus
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          finish(e.currentTarget.value)
        }
        if (e.key === 'Escape') finish(null)
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  )
}

type LineId = 'a' | 'b'

interface PutLinesHandle {
  /** บันทึกสิ่งที่พิมพ์ค้างไว้ทันที ก่อนเปลี่ยนหน้า */
  flush: () => void
}

interface PutLinesProps {
  ref: Ref<PutLinesHandle>
  page: Page
  past: boolean
  onPut: (title: string, page: Page) => void
  onAfterEnter?: () => void
}

/**
 * บรรทัดว่างถัดไป เหมือนบรรทัดบนกระดาษ: พอมีตัวหนังสือ บรรทัดถัดไปก็โผล่มารอ
 * เขียนด้วย Pencil ไม่มีปุ่ม Enter จึงนับว่าแตะที่อื่นหรือเขียนบรรทัดถัดไปคือบันทึก
 * บรรทัดที่บันทึกแล้วถูกแทนด้วยแถวงานความสูงเท่ากัน บรรทัดถัดไปจึงไม่ขยับ ปากกาที่เขียนอยู่ไม่สะดุด
 * ใช้ input แบบไม่ควบคุมค่า เพื่อไม่รบกวนการแปลงลายมือระหว่างเขียน
 */
function PutLines({ ref, page, past, onPut, onAfterEnter }: PutLinesProps) {
  const [order, setOrder] = useState<LineId[]>(['a', 'b'])
  const [showNext, setShowNext] = useState(false)
  const inputs = useRef<Record<LineId, HTMLInputElement | null>>({ a: null, b: null })
  const timers = useRef<Record<LineId, number>>({ a: 0, b: 0 })

  function syncNext() {
    setShowNext(Boolean(inputs.current.a?.value.trim() || inputs.current.b?.value.trim()))
  }

  /** คืน true ถ้ามีงานถูกบันทึก */
  function commit(id: LineId, onPage: Page): boolean {
    window.clearTimeout(timers.current[id])
    timers.current[id] = 0
    const input = inputs.current[id]
    if (!input) return false
    const text = input.value.trim()
    input.value = ''
    if (text) {
      onPut(text, onPage)
      setOrder((o) => (o[0] === id ? [o[1], o[0]] : o))
    }
    syncNext()
    return Boolean(text)
  }

  function flush() {
    commit('a', page)
    commit('b', page)
  }

  useImperativeHandle(ref, () => ({ flush }))

  // เข้าหน้าใหม่บนคอม: เคอร์เซอร์รอในบรรทัดว่าง
  useEffect(() => {
    if (typesFreely()) firstLine()?.focus({ preventScroll: true })
  }, [page])

  // ปิดแอปหรือสลับไปแอปอื่นระหว่างจด: บันทึกไว้ก่อน ไม่ให้หาย
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      for (const id of ['a', 'b'] as const) {
        if (inputs.current[id]?.value.trim()) commit(id, page)
      }
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  })

  function submit(e: FormEvent, id: LineId) {
    e.preventDefault()
    const other: LineId = id === 'a' ? 'b' : 'a'
    // บรรทัดก่อนหน้าที่รอบันทึกอยู่ไปก่อน ลำดับงานจะได้ตรงกับที่จด
    if (timers.current[other]) commit(other, page)
    const saved = commit(id, page)
    if (!saved) return
    inputs.current[other]?.focus()
    inputs.current[other]?.closest('form')?.scrollIntoView?.({ block: 'nearest' })
    onAfterEnter?.()
  }

  return (
    <div className={past ? 'dp-lines is-past' : 'dp-lines'}>
      {order.map((id, index) => (
        <form key={id} className="dp-line" autoComplete="off" noValidate hidden={index === 1 && !showNext} onSubmit={(e) => submit(e, id)}>
          <span className="dp-mark" aria-hidden="true">
            <Icon name="check" size={18} />
          </span>
          <input
            ref={(el) => {
              inputs.current[id] = el
            }}
            type="text"
            maxLength={TITLE_MAX}
            enterKeyHint="next"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={index === 0 ? 'จดงาน' : 'จดงานถัดไป'}
            {...(index === 0 ? { 'data-autofocus': true } : {})}
            onInput={syncNext}
            onFocus={() => {
              window.clearTimeout(timers.current[id])
              timers.current[id] = 0
            }}
            onBlur={(e) => {
              if (!e.currentTarget.value.trim()) return
              // รอสักนิดเผื่อระบบแปลงลายมือส่งตัวอักษรชุดสุดท้ายตามมา
              const onPage = page
              timers.current[id] = window.setTimeout(() => commit(id, onPage), 300)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.currentTarget.value = ''
                syncNext()
              }
            }}
          />
        </form>
      ))}
    </div>
  )
}
