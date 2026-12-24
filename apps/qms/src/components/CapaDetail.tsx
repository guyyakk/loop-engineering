import { useState, type FormEvent, type ReactNode } from 'react'
import {
  CAUSE_DUE_DAYS,
  DUE_CHOICES,
  MAX_WHYS,
  VERIFY_AFTER_DAYS,
  actionFormOf,
  addAction,
  canCapa,
  cancelCapa,
  capaNext,
  capaProblems,
  causeDue,
  causeFormOf,
  checkCapa,
  closedOn,
  dropAction,
  editAction,
  emptyActionForm,
  findingText,
  fixedOn,
  isLate,
  linkedNcrs,
  parseAction,
  parseCause,
  parseCheck,
  recurrencesAfterFix,
  reopenCapa,
  saveCause,
  tickAction,
  verifyFrom,
  type ActionErrors,
  type ActionFormValues,
  type ActionInput,
  type Capa,
  type CapaAction,
  type CauseErrors,
  type CheckErrors,
  type CheckFormValues,
} from '../domain/capa'
import { addDays, daysBetween, formatDate, formatDateTime, toDateKey, type DateKey } from '../domain/dates'
import { STATUS_LABEL, formatQty, type Ncr, type ReasonFormValues } from '../domain/ncr'
import { detailHash } from '../routes'
import { ReasonForm, type ReasonText } from './Actions'
import { CapaStatusChip } from './Badges'
import { Chips } from './Chips'
import { Field } from './Field'
import { SuggestInput } from './SuggestInput'
import { useSubmit } from './useSubmit'

/** การเปลี่ยน CAPA ด้วยฟังก์ชันของ domain — App ใส่เวลาจริงแล้วบันทึก (ใน test ใส่เวลาที่กำหนดเอง) */
export type CapaChange = (capa: Capa, now: Date) => Capa

/** `message` = ข้อความแจ้งหลังบันทึก, `people` = ชื่อที่ใช้ (จำไว้เป็นปุ่มเลือก) */
export type SaveCapa = (change: CapaChange, people: string[], message: string) => Promise<void>

interface CapaDetailProps {
  capa: Capa
  ncrs: Ncr[]
  people: string[]
  today: DateKey
  onSave: SaveCapa
}

type Panel = 'cause' | 'cancel' | 'reopen' | null

const REASON_TEXT: Record<'cancel' | 'reopen', ReasonText> = {
  cancel: {
    title: 'ยกเลิก CAPA',
    note: 'ใช้เมื่อเปิดผิดหรือซ้ำ — CAPA ไม่ถูกลบ ยังดูได้ในแท็บ ทั้งหมด และ NCR ที่ผูกไว้เปิด CAPA ใหม่ได้',
    by: 'ผู้ยกเลิก',
    submit: 'ยกเลิก CAPA',
  },
  reopen: {
    title: 'เปิดกลับ',
    note: 'CAPA จะกลับไปขั้นที่ข้อมูลบอก: หาสาเหตุ กำลังแก้ไข หรือรอตรวจผล',
    by: 'ผู้เปิดกลับ',
    submit: 'เปิดกลับ',
  },
}

/** หน้า CAPA หนึ่งใบ: ซ้าย = ปัญหาและ NCR ที่ผูก, กลาง = 1 หาสาเหตุ → 2 การแก้ไข → 3 ตรวจประสิทธิผล และประวัติ */
export function CapaDetail({ capa, ncrs, people, today, onSave }: CapaDetailProps) {
  const [panel, setPanel] = useState<Panel>(null)
  // ฟอร์มเริ่มใหม่ทุกครั้งที่ CAPA เปลี่ยน
  const version = capa.updatedAt
  const next = capaNext(capa, ncrs, today)
  const linked = linkedNcrs(capa, ncrs)
  const fixed = fixedOn(capa)
  const from = verifyFrom(capa)
  const closed = closedOn(capa)
  const done =
    <T,>(task: (v: T) => Promise<void>) =>
    async (v: T) => {
      await task(v)
      setPanel(null)
    }

  const saveReason = (kind: 'cancel' | 'reopen') =>
    done((v: ReasonFormValues) =>
      onSave((c, now) => (kind === 'cancel' ? cancelCapa(c, v, now) : reopenCapa(c, v, now)), [v.by], `${kind === 'cancel' ? 'ยกเลิก' : 'เปิดกลับ'} ${capa.no} แล้ว`),
    )

  return (
    <article className="page capa-detail" aria-label={capa.no}>
      <header className="page-head">
        <a className="back" href="#capa">
          ← รายการ CAPA
        </a>
        <div className="title-row">
          <h1 className="ncr-no">{capa.no}</h1>
          <CapaStatusChip capa={capa} />
          <span className="age" data-overdue={next.tone === 'danger' || undefined}>
            {next.text}
          </span>
        </div>
      </header>

      <div className="two-col">
        <section className="col col-context" aria-label="ปัญหาและ NCR">
          <div className="problem">
            {capaProblems(capa, ncrs).map((p) => (
              <p className="problem-type" key={p.key}>
                {p.text}
              </p>
            ))}
          </div>
          <dl className="facts">
            <dt>ผู้รับผิดชอบ</dt>
            <dd>{capa.owner}</dd>
            <dt>เปิดเมื่อ</dt>
            <dd>{formatDateTime(capa.createdAt)}</dd>
            {capa.status === 'analysis' && (
              <>
                <dt>หาสาเหตุภายใน</dt>
                <dd>{formatDate(causeDue(capa))}</dd>
              </>
            )}
            {fixed && (
              <>
                <dt>แก้เสร็จ</dt>
                <dd>{formatDate(fixed)}</dd>
              </>
            )}
            {from && capa.status === 'verify' && (
              <>
                <dt>ตรวจผลได้</dt>
                <dd>{formatDate(from)}</dd>
              </>
            )}
            {closed && (
              <>
                <dt>ปิดเมื่อ</dt>
                <dd>{formatDate(closed)}</dd>
              </>
            )}
          </dl>
          <section className="linked" aria-label="NCR ที่ผูกไว้">
            <h2>
              NCR ที่ผูกไว้ <span className="muted">{linked.length} ใบ</span>
            </h2>
            <NcrLinks ncrs={linked} />
            {canCapa(capa, 'link') && <p className="muted small">NCR ปัญหาเดียวกันผูกเพิ่มได้จากหน้า NCR ใบนั้น</p>}
          </section>
        </section>

        <section className="col col-main" aria-label="หาสาเหตุ แก้ไข และตรวจผล">
          {capa.cancellation && (
            <section className="summary" data-tone="muted" aria-label="การยกเลิก">
              <h2>ยกเลิกแล้ว</h2>
              <p className="pre">{capa.cancellation.reason}</p>
              <p className="muted">
                โดย {capa.cancellation.by} · {formatDateTime(capa.cancellation.at)}
              </p>
            </section>
          )}

          <Step no={1} title="หาสาเหตุ (5 Why)" state={capa.rootCause ? 'done' : capa.status === 'analysis' ? 'current' : 'todo'}>
            {capa.rootCause && panel !== 'cause' ? (
              <CauseView capa={capa} onEdit={canCapa(capa, 'cause') && panel === null ? () => setPanel('cause') : undefined} />
            ) : canCapa(capa, 'cause') ? (
              <CauseForm
                key={`cause-${version}`}
                capa={capa}
                people={people}
                onSubmit={done((v) => onSave((c, now) => saveCause(c, v, now), [v.by], `${capa.rootCause ? 'แก้สาเหตุ' : 'บันทึกสาเหตุ'} ${capa.no} แล้ว`))}
                onCancel={capa.rootCause ? () => setPanel(null) : undefined}
              />
            ) : (
              <p className="muted">ยังไม่ได้หาสาเหตุ</p>
            )}
          </Step>

          <Step no={2} title="การแก้ไข" state={!capa.rootCause ? 'todo' : capa.status === 'action' ? 'current' : 'done'}>
            {capa.rootCause ? (
              <ActionStep key={capa.id} capa={capa} people={people} today={today} onSave={onSave} />
            ) : (
              <p className="muted">บันทึกสาเหตุก่อน แล้วจดงานแก้ไขพร้อมคนทำและกำหนดเสร็จที่นี่ (หาสาเหตุภายใน {CAUSE_DUE_DAYS} วันนับจากวันที่เปิด)</p>
            )}
          </Step>

          <Step no={3} title="ตรวจประสิทธิผล" state={capa.status === 'closed' ? 'done' : capa.status === 'verify' ? 'current' : 'todo'}>
            <CheckList capa={capa} />
            {canCapa(capa, 'check') ? (
              <CheckForm key={`check-${version}`} capa={capa} ncrs={ncrs} people={people} today={today} onSave={onSave} />
            ) : (
              capa.status !== 'closed' && (
                <p className="muted">
                  ตรวจได้เมื่อติ๊กงานแก้ไขครบทุกงาน แล้วควรเฝ้าดูอีก {VERIFY_AFTER_DAYS} วันว่าของเสียแบบเดิมไม่กลับมา — แอปนับ NCR ที่เกิดซ้ำให้เอง
                </p>
              )
            )}
          </Step>

          {panel === 'cancel' || panel === 'reopen' ? (
            <ReasonForm
              key={`${panel}-${version}`}
              kind={panel}
              text={REASON_TEXT[panel]}
              people={people}
              onSubmit={saveReason(panel)}
              onCancel={() => setPanel(null)}
            />
          ) : (
            panel === null &&
            (canCapa(capa, 'cancel') || canCapa(capa, 'reopen')) && (
              <div className="more-actions">
                {canCapa(capa, 'cancel') && (
                  <button type="button" className="ghost danger-text" onClick={() => setPanel('cancel')}>
                    ยกเลิก CAPA
                  </button>
                )}
                {canCapa(capa, 'reopen') && (
                  <button type="button" onClick={() => setPanel('reopen')}>
                    เปิดกลับ
                  </button>
                )}
              </div>
            )
          )}

          <section className="history" aria-label="ประวัติ">
            <h2>ประวัติ</h2>
            <ol>
              {[...capa.history].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <p className="muted">
                    {formatDateTime(h.at)} · {h.by}
                  </p>
                  <p className="pre">{h.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </section>
      </div>
    </article>
  )
}

function Step({ no, title, state, children }: { no: number; title: string; state: 'done' | 'current' | 'todo'; children: ReactNode }) {
  return (
    <section className="step" data-state={state} aria-label={title}>
      <h2 className="step-head">
        <span className="step-no" aria-hidden="true">
          {state === 'done' ? '✓' : no}
        </span>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** ลิงก์ไป NCR แต่ละใบ (สูงพอให้กดด้วยนิ้ว) */
export function NcrLinks({ ncrs }: { ncrs: Ncr[] }) {
  return (
    <ul className="link-list">
      {ncrs.map((n) => (
        <li key={n.id}>
          <a href={detailHash(n.no)}>
            <span className="ncr-no">{n.no}</span>
            <span className="muted">
              {formatDate(n.foundOn)} · {formatQty(n.qty)} {n.unit} · {STATUS_LABEL[n.status]}
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}

// ---------- 1 หาสาเหตุ ----------

function CauseView({ capa, onEdit }: { capa: Capa; onEdit?: () => void }) {
  const cause = capa.rootCause
  if (!cause) return null
  return (
    <>
      <ol className="whys">
        {cause.whys.map((w, i) => (
          <li key={i} data-root={i === cause.whys.length - 1 || undefined}>
            <span className="why-label">
              ทำไม {i + 1}
              {i === cause.whys.length - 1 && ' · สาเหตุที่แท้จริง'}
            </span>
            <p className="pre">{w}</p>
          </li>
        ))}
      </ol>
      <p className="muted small">
        วิเคราะห์โดย {cause.by} · {formatDateTime(cause.at)}
      </p>
      {onEdit && (
        <div className="more-actions">
          <button type="button" onClick={onEdit}>
            แก้สาเหตุ
          </button>
        </div>
      )}
    </>
  )
}

interface CauseFormProps {
  capa: Capa
  people: string[]
  onSubmit: (v: { whys: string[]; by: string }) => Promise<void>
  onCancel?: () => void
}

function CauseForm({ capa, people, onSubmit, onCancel }: CauseFormProps) {
  // ผู้รับผิดชอบมักเป็นคนนำวิเคราะห์ จึงใส่ชื่อไว้ก่อน แก้ได้
  const [values, setValues] = useState(() => causeFormOf(capa, capa.owner))
  const [errors, setErrors] = useState<CauseErrors>({})
  const { saving, failed, run } = useSubmit()

  function setWhy(i: number, text: string) {
    setValues((v) => ({ ...v, whys: v.whys.map((w, j) => (j === i ? text : w)) }))
    setErrors((x) => ({ ...x, whys: undefined }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseCause(values)
    if (!parsed.ok) return setErrors(parsed.errors)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel" noValidate onSubmit={submit} aria-label={capa.rootCause ? 'แก้สาเหตุ' : 'หาสาเหตุ'}>
      <p className="muted">ถาม "ทำไม" ต่อจากคำตอบก่อนหน้า จนถึงต้นเหตุที่ถ้าแก้แล้วจะไม่เกิดซ้ำ — ข้อสุดท้ายที่ตอบคือสาเหตุที่แท้จริง</p>
      {values.whys.map((w, i) => (
        <Field
          key={i}
          label={i === 0 ? 'ทำไม 1 · ทำไมจึงเกิดของเสียนี้' : `ทำไม ${i + 1} · ทำไมจึงเป็นแบบข้อ ${i}`}
          htmlFor={`why-${i}`}
          optional={i > 0}
          error={i === 0 ? errors.whys : undefined}
        >
          <textarea id={`why-${i}`} rows={2} value={w} onChange={(e) => setWhy(i, e.target.value)} aria-invalid={i === 0 && errors.whys ? true : undefined} />
        </Field>
      ))}
      {values.whys.length < MAX_WHYS && (
        <button type="button" className="add-why" onClick={() => setValues((v) => ({ ...v, whys: [...v.whys, ''] }))}>
          + ถามทำไมต่อ (ข้อ {values.whys.length + 1})
        </button>
      )}
      <SuggestInput
        id="cause-by"
        label="ผู้วิเคราะห์"
        value={values.by}
        onChange={(by) => {
          setValues((v) => ({ ...v, by }))
          setErrors((x) => ({ ...x, by: undefined }))
        }}
        suggestions={people}
        error={errors.by}
      />
      {failed && <p className="form-error">{failed}</p>}
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            ไม่แก้
          </button>
        )}
        <button type="submit" className="primary big" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : 'บันทึกสาเหตุ'}
        </button>
      </div>
    </form>
  )
}

// ---------- 2 การแก้ไข (จดแล้วติ๊ก) ----------

function ActionStep({ capa, people, today, onSave }: { capa: Capa; people: string[]; today: DateKey; onSave: SaveCapa }) {
  const [editing, setEditing] = useState<string | null>(null)
  // ขั้นกำลังแก้ไขเปิดฟอร์มเพิ่มงานไว้ให้ ขั้นอื่นกดปุ่มก่อน
  const [adding, setAdding] = useState<boolean | null>(null)
  const { saving, failed, run } = useSubmit()
  const canAdd = canCapa(capa, 'add')
  const live = capa.actions.filter((a) => !a.cancelled)
  const showAdd = canAdd && editing === null && (adding ?? capa.status === 'action')

  function toggle(a: CapaAction) {
    void run(() => onSave((c, now) => tickAction(c, a.id, now), [], `${a.doneOn ? 'ยกเลิกการติ๊กงานใน' : 'ติ๊กงานเสร็จใน'} ${capa.no} แล้ว`))
  }

  return (
    <>
      {capa.actions.length > 0 && (
        <ul className="action-list" aria-label="งานแก้ไข">
          {capa.actions.map((a) =>
            editing === a.id ? (
              <li key={a.id} className="action-editing">
                <ActionForm
                  id={`edit-${a.id}`}
                  title="แก้งาน"
                  submitLabel="บันทึกงาน"
                  initial={actionFormOf(a)}
                  keepDue={a.due}
                  people={people}
                  today={today}
                  onSubmit={async (v) => {
                    await onSave((c, now) => editAction(c, a.id, v, now), [v.owner], `แก้งานใน ${capa.no} แล้ว`)
                    setEditing(null)
                  }}
                  onCancel={() => setEditing(null)}
                  onDrop={async () => {
                    await onSave((c, now) => dropAction(c, a.id, now), [], `ยกเลิกงานใน ${capa.no} แล้ว`)
                    setEditing(null)
                  }}
                />
              </li>
            ) : (
              <ActionRow
                key={a.id}
                action={a}
                today={today}
                canTick={canCapa(capa, 'tick') && !saving}
                onTick={() => toggle(a)}
                onEdit={canCapa(capa, 'edit') && editing === null ? () => setEditing(a.id) : undefined}
              />
            ),
          )}
        </ul>
      )}
      {failed && <p className="form-error">{failed}</p>}
      {live.length > 0 && (
        <p className="muted small">
          เสร็จ {live.filter((a) => a.doneOn).length}/{live.length} งาน — ติ๊กครบทุกงานแล้วไปขั้นตรวจผลเอง
        </p>
      )}
      {showAdd ? (
        <ActionForm
          key={`add-${capa.updatedAt}`}
          id="add-action"
          title="เพิ่มงานแก้ไข"
          submitLabel="เพิ่มงาน"
          initial={emptyActionForm(today)}
          people={people}
          today={today}
          onSubmit={(v) => onSave((c, now) => addAction(c, v, now), [v.owner], `เพิ่มงานใน ${capa.no} แล้ว`)}
          onCancel={live.length > 0 ? () => setAdding(false) : undefined}
        />
      ) : (
        canAdd &&
        editing === null && (
          <div className="more-actions">
            <button type="button" onClick={() => setAdding(true)}>
              + เพิ่มงาน
            </button>
          </div>
        )
      )}
    </>
  )
}

interface ActionRowProps {
  action: CapaAction
  today: DateKey
  canTick: boolean
  onTick: () => void
  onEdit?: () => void
}

/** ช่องติ๊กใหญ่ 44px — กดครั้งเดียว = เสร็จวันนี้ กดอีกครั้ง = ยกเลิกการติ๊ก; งานที่เสร็จจางลงแต่ยังอยู่ งานที่ยกเลิกขีดฆ่า */
function ActionRow({ action: a, today, canTick, onTick, onEdit }: ActionRowProps) {
  const late = isLate(a, today)
  return (
    <li className="action" data-done={a.doneOn ? 'true' : undefined} data-cancelled={a.cancelled || undefined} data-late={late || undefined}>
      <button type="button" role="checkbox" className="tick" aria-checked={a.doneOn !== null} aria-label={a.text} disabled={a.cancelled || !canTick} onClick={onTick}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </button>
      <div className="action-body">
        <p className="action-text pre">{a.text}</p>
        <p className="action-meta">
          {a.owner} · {a.cancelled ? 'ยกเลิกแล้ว' : a.doneOn ? `เสร็จ ${formatDate(a.doneOn)}` : `ภายใน ${formatDate(a.due)}`}
          {late && <span className="late"> · เลยกำหนด {daysBetween(a.due, today)} วัน</span>}
        </p>
      </div>
      {onEdit && !a.cancelled && (
        <button type="button" className="ghost" aria-label={`แก้งาน ${a.text}`} onClick={onEdit}>
          แก้
        </button>
      )}
    </li>
  )
}

interface ActionFormProps {
  id: string
  title: string
  submitLabel: string
  initial: ActionFormValues
  /** กำหนดเดิมของงานที่แก้ (คงไว้ได้แม้เลยมาแล้ว) */
  keepDue?: DateKey
  people: string[]
  today: DateKey
  onSubmit: (v: ActionInput) => Promise<void>
  onCancel?: () => void
  onDrop?: () => Promise<void>
}

function ActionForm({ id, title, submitLabel, initial, keepDue, people, today, onSubmit, onCancel, onDrop }: ActionFormProps) {
  const [values, setValues] = useState<ActionFormValues>(initial)
  const [errors, setErrors] = useState<ActionErrors>({})
  const { saving, failed, run } = useSubmit()
  const choice = DUE_CHOICES.find((c) => addDays(today, c.days) === values.due)

  function set(patch: Partial<ActionFormValues>) {
    setValues((v) => ({ ...v, ...patch }))
    setErrors((x) => {
      const next = { ...x }
      for (const key of Object.keys(patch) as (keyof ActionFormValues)[]) delete next[key]
      return next
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAction(values, today, keepDue)
    if (!parsed.ok) return setErrors(parsed.errors)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel action-form" noValidate onSubmit={submit} aria-label={title}>
      <h3>{title}</h3>
      <Field label="ทำอะไร" htmlFor={`${id}-text`} error={errors.text}>
        <textarea id={`${id}-text`} rows={2} value={values.text} onChange={(e) => set({ text: e.target.value })} aria-invalid={errors.text ? true : undefined} />
      </Field>
      <SuggestInput id={`${id}-owner`} label="ใครทำ" value={values.owner} onChange={(owner) => set({ owner })} suggestions={people} error={errors.owner} />
      <Field label="เสร็จภายใน" htmlFor={`${id}-due`} error={errors.due}>
        <Chips
          label="กำหนดเสร็จแบบเร็ว"
          options={DUE_CHOICES.map((c) => ({ value: String(c.days), label: c.label }))}
          value={choice ? String(choice.days) : ''}
          onChange={(days) => set({ due: addDays(today, Number(days)) })}
        />
        <input
          id={`${id}-due`}
          type="date"
          value={values.due}
          min={keepDue && keepDue < today ? keepDue : today}
          onChange={(e) => set({ due: e.target.value })}
          aria-invalid={errors.due ? true : undefined}
        />
      </Field>
      {failed && <p className="form-error">{failed}</p>}
      <div className="form-actions">
        {onDrop && (
          <button type="button" className="ghost danger-text" disabled={saving} onClick={() => void run(onDrop)}>
            ยกเลิกงานนี้
          </button>
        )}
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            {onDrop ? 'ไม่แก้' : 'ไม่เพิ่ม'}
          </button>
        )}
        <button type="submit" className="primary big" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

// ---------- 3 ตรวจประสิทธิผล ----------

function CheckList({ capa }: { capa: Capa }) {
  if (!capa.checks.length) return null
  return (
    <ul className="check-list" aria-label="ผลตรวจ">
      {capa.checks.map((c) => (
        <li key={c.at} className="summary" data-tone={c.effective ? 'ok' : undefined}>
          <h3>{c.effective ? 'ได้ผล' : 'ไม่ได้ผล'}</h3>
          <p>{c.finding}</p>
          {c.note && <p className="pre">{c.note}</p>}
          <p className="muted small">
            ตรวจโดย {c.by} · {formatDateTime(c.at)}
          </p>
        </li>
      ))}
    </ul>
  )
}

const RESULT_OPTIONS = [
  { value: 'yes', label: 'ได้ผล — ปิด CAPA' },
  { value: 'no', label: 'ไม่ได้ผล — แก้ไขเพิ่ม' },
] as const

interface CheckFormProps {
  capa: Capa
  ncrs: Ncr[]
  people: string[]
  today: DateKey
  onSave: SaveCapa
}

function CheckForm({ capa, ncrs, people, today, onSave }: CheckFormProps) {
  const [values, setValues] = useState<CheckFormValues>({ effective: null, note: '', by: people[0] ?? '' })
  const [errors, setErrors] = useState<CheckErrors>({})
  const { saving, failed, run } = useSubmit()
  const fixed = fixedOn(capa)
  const from = verifyFrom(capa)
  if (!fixed || !from) return null
  const again = recurrencesAfterFix(capa, ncrs, today)

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseCheck(values, again.length > 0)
    if (!parsed.ok) return setErrors(parsed.errors)
    const v = parsed.value
    void run(() => onSave((c, now) => checkCapa(c, v, findingText(c, ncrs, toDateKey(now)), now), [v.by], `บันทึกผลตรวจ ${capa.no} แล้ว`))
  }

  return (
    <form className="panel" noValidate onSubmit={submit} aria-label="บันทึกผลตรวจ">
      <div className="finding" data-tone={again.length ? 'danger' : 'ok'}>
        <p className="muted small">
          แก้เสร็จ {formatDate(fixed)} · ผ่านมา {daysBetween(fixed, today)} วัน
        </p>
        {again.length ? (
          <>
            <p>
              <strong>พบของเสียแบบเดิม {again.length} ครั้งหลังแก้เสร็จ</strong>
            </p>
            <NcrLinks ncrs={again} />
          </>
        ) : (
          <p>
            <strong>ยังไม่พบของเสียแบบเดิมหลังแก้เสร็จ</strong>
          </p>
        )}
      </div>
      {today < from && (
        <p className="notice">
          ยังไม่ครบ {VERIFY_AFTER_DAYS} วันหลังแก้เสร็จ (ครบ {formatDate(from)}) — หลักฐานอาจยังไม่พอ ตรวจตอนนี้ได้ถ้ามั่นใจ
        </p>
      )}
      <Field label="ผลตรวจ" error={errors.effective}>
        <Chips
          label="ผลตรวจ"
          options={[...RESULT_OPTIONS]}
          value={values.effective === null ? '' : values.effective ? 'yes' : 'no'}
          onChange={(r) => {
            setValues((v) => ({ ...v, effective: r === 'yes' }))
            setErrors((x) => ({ ...x, effective: undefined, note: undefined }))
          }}
          invalid={!!errors.effective}
        />
      </Field>
      <Field label="หมายเหตุ" htmlFor="check-note" optional={values.effective !== false && !again.length} error={errors.note}>
        <textarea
          id="check-note"
          rows={2}
          value={values.note}
          onChange={(e) => {
            setValues((v) => ({ ...v, note: e.target.value }))
            setErrors((x) => ({ ...x, note: undefined }))
          }}
          aria-invalid={errors.note ? true : undefined}
        />
      </Field>
      <SuggestInput
        id="check-by"
        label="ผู้ตรวจผล"
        value={values.by}
        onChange={(by) => {
          setValues((v) => ({ ...v, by }))
          setErrors((x) => ({ ...x, by: undefined }))
        }}
        suggestions={people}
        error={errors.by}
      />
      {failed && <p className="form-error">{failed}</p>}
      <div className="form-actions">
        <button type="submit" className="primary big" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : 'บันทึกผลตรวจ'}
        </button>
      </div>
    </form>
  )
}
