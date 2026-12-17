import { useState, type FormEvent } from 'react'
import {
  DISPOSITIONS,
  decisionFormOf,
  dispositionSum,
  formatQty,
  parseClose,
  parseDecision,
  parseReason,
  toggleDisposition,
  type CloseFormValues,
  type DecisionErrors,
  type DecisionInput,
  type Ncr,
  type ReasonFormValues,
} from '../domain/ncr'
import { Field } from './Field'
import { SuggestInput } from './SuggestInput'

// ฟอร์มของการเปลี่ยนสถานะ NCR: ตัดสิน, ปิด, ยกเลิก, เปิดกลับ

/** ส่งค่าแล้วรอ ถ้าพังให้บอกในฟอร์มแทนที่จะเงียบ */
function useSubmit() {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<string>()
  async function run(task: () => Promise<void>) {
    setSaving(true)
    setFailed(undefined)
    try {
      await task()
    } catch (e) {
      setFailed(e instanceof Error ? `บันทึกไม่สำเร็จ: ${e.message}` : 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }
  return { saving, failed, run }
}

interface DecisionFormProps {
  ncr: Ncr
  people: string[]
  onSubmit: (decision: DecisionInput) => Promise<void>
  /** มีเมื่อแก้การตัดสิน (ปิดฟอร์มกลับไปหน้าปิด NCR) */
  onCancel?: () => void
}

export function DecisionForm({ ncr, people, onSubmit, onCancel }: DecisionFormProps) {
  const [values, setValues] = useState(() => decisionFormOf(ncr, people[0] ?? ''))
  const [errors, setErrors] = useState<DecisionErrors>({})
  const { saving, failed, run } = useSubmit()
  const chosen = DISPOSITIONS.filter((d) => d.value in values.qty)
  const sum = dispositionSum(values.qty)
  const asIs = 'use-as-is' in values.qty
  const redo = ncr.disposition !== null

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseDecision(ncr, values)
    if (!parsed.ok) return setErrors(parsed.errors)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel" noValidate onSubmit={submit} aria-label={redo ? 'แก้การตัดสิน' : 'ตัดสินของเสีย'}>
      <h2>{redo ? 'แก้การตัดสิน' : 'ตัดสินของเสีย'}</h2>
      <p className="muted">
        ทำอะไรกับของเสีย {formatQty(ncr.qty)} {ncr.unit} — เลือกได้หลายแบบ แล้วแบ่งจำนวน
      </p>
      <Field label="การตัดสิน" error={errors.lines}>
        <div className="chips" role="group" aria-label="การตัดสิน">
          {DISPOSITIONS.map((d) => (
            <button
              key={d.value}
              type="button"
              className="chip"
              aria-pressed={d.value in values.qty}
              onClick={() => {
                setValues((v) => ({ ...v, qty: toggleDisposition(v.qty, d.value, ncr.qty) }))
                setErrors((x) => ({ ...x, lines: undefined }))
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
        {chosen.length > 0 && (
          <div className="lines">
            {chosen.map((d) => (
              <div className="line" key={d.value}>
                <span>{d.label}</span>
                <input
                  inputMode="decimal"
                  aria-label={`จำนวน ${d.label}`}
                  value={values.qty[d.value] ?? ''}
                  onChange={(e) => {
                    setValues((v) => ({ ...v, qty: { ...v.qty, [d.value]: e.target.value } }))
                    setErrors((x) => ({ ...x, lines: undefined }))
                  }}
                  autoComplete="off"
                />
                <span className="muted">{ncr.unit}</span>
              </div>
            ))}
            <p className="sum" data-ok={sum === ncr.qty}>
              รวม {formatQty(sum)} / {formatQty(ncr.qty)} {ncr.unit}
            </p>
          </div>
        )}
      </Field>
      <SuggestInput
        id="decide-by"
        label="ผู้ตัดสิน"
        value={values.by}
        onChange={(by) => {
          setValues((v) => ({ ...v, by }))
          setErrors((x) => ({ ...x, by: undefined }))
        }}
        suggestions={people}
        error={errors.by}
      />
      {asIs && (
        <SuggestInput
          id="decide-approver"
          label="ผู้อนุมัติใช้ตามสภาพ"
          value={values.approvedBy}
          onChange={(approvedBy) => {
            setValues((v) => ({ ...v, approvedBy }))
            setErrors((x) => ({ ...x, approvedBy: undefined }))
          }}
          suggestions={people}
          error={errors.approvedBy}
        />
      )}
      <Field label="หมายเหตุ" htmlFor="decide-note" optional>
        <textarea id="decide-note" rows={2} value={values.note} onChange={(e) => setValues((v) => ({ ...v, note: e.target.value }))} />
      </Field>
      {failed && <p className="form-error">{failed}</p>}
      <div className="form-actions">
        {onCancel && (
          <button type="button" className="ghost" onClick={onCancel}>
            ไม่แก้
          </button>
        )}
        <button type="submit" className="primary big" disabled={saving}>
          {saving ? 'กำลังบันทึก…' : 'บันทึกการตัดสิน'}
        </button>
      </div>
    </form>
  )
}

interface CloseFormProps {
  ncr: Ncr
  people: string[]
  onSubmit: (values: CloseFormValues) => Promise<void>
}

export function CloseForm({ ncr, people, onSubmit }: CloseFormProps) {
  const [values, setValues] = useState<CloseFormValues>({ by: people[0] ?? '', note: '' })
  const [errors, setErrors] = useState<Partial<Record<'by' | 'note', string>>>({})
  const { saving, failed, run } = useSubmit()
  const kinds = new Set(ncr.disposition?.lines.map((l) => l.kind))
  const quick = DISPOSITIONS.filter((d) => kinds.has(d.value)).map((d) => d.done)

  function addQuick(text: string) {
    setValues((v) => ({ ...v, note: v.note.includes(text) ? v.note : v.note.trim() ? `${v.note.trim()} ${text}` : text }))
    setErrors((x) => ({ ...x, note: undefined }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseClose(values)
    if (!parsed.ok) return setErrors(parsed.errors)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel" noValidate onSubmit={submit} aria-label="ปิด NCR">
      <h2>ปิด NCR</h2>
      <p className="muted">เมื่อตรวจแล้วว่าทำตามที่ตัดสินครบ</p>
      <Field label="ผลตรวจยืนยัน" htmlFor="close-note" error={errors.note}>
        {quick.length > 0 && (
          <div className="chips" role="group" aria-label="ข้อความสำเร็จรูป">
            {quick.map((text) => (
              <button key={text} type="button" className="chip" onClick={() => addQuick(text)}>
                {text}
              </button>
            ))}
          </div>
        )}
        <textarea
          id="close-note"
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
        id="close-by"
        label="ผู้ปิด"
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
          {saving ? 'กำลังบันทึก…' : 'ปิด NCR'}
        </button>
      </div>
    </form>
  )
}

interface ReasonFormProps {
  kind: 'cancel' | 'reopen'
  people: string[]
  onSubmit: (values: ReasonFormValues) => Promise<void>
  onCancel: () => void
}

const REASON_TEXT = {
  cancel: {
    title: 'ยกเลิก NCR',
    note: 'ใช้เมื่อบันทึกผิดหรือซ้ำ — NCR ไม่ถูกลบ ยังดูได้ในแท็บ ทั้งหมด และเลขที่นี้จะไม่ถูกใช้ซ้ำ',
    by: 'ผู้ยกเลิก',
    submit: 'ยกเลิก NCR',
  },
  reopen: {
    title: 'เปิดกลับ',
    note: 'NCR จะกลับไปสถานะก่อนหน้า เพื่อตัดสินหรือปิดใหม่',
    by: 'ผู้เปิดกลับ',
    submit: 'เปิดกลับ',
  },
}

export function ReasonForm({ kind, people, onSubmit, onCancel }: ReasonFormProps) {
  const text = REASON_TEXT[kind]
  const [values, setValues] = useState<ReasonFormValues>({ by: people[0] ?? '', reason: '' })
  const [errors, setErrors] = useState<Partial<Record<'by' | 'reason', string>>>({})
  const { saving, failed, run } = useSubmit()

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseReason(values)
    if (!parsed.ok) return setErrors(parsed.errors)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel" data-tone={kind === 'cancel' ? 'danger' : undefined} noValidate onSubmit={submit} aria-label={text.title}>
      <h2>{text.title}</h2>
      <p className="muted">{text.note}</p>
      <Field label="เหตุผล" htmlFor={`${kind}-reason`} error={errors.reason}>
        <textarea
          id={`${kind}-reason`}
          rows={2}
          value={values.reason}
          onChange={(e) => {
            setValues((v) => ({ ...v, reason: e.target.value }))
            setErrors((x) => ({ ...x, reason: undefined }))
          }}
          aria-invalid={errors.reason ? true : undefined}
        />
      </Field>
      <SuggestInput
        id={`${kind}-by`}
        label={text.by}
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
        <button type="button" className="ghost" onClick={onCancel}>
          ไม่ทำ
        </button>
        <button type="submit" className={kind === 'cancel' ? 'danger big' : 'primary big'} disabled={saving}>
          {saving ? 'กำลังบันทึก…' : text.submit}
        </button>
      </div>
    </form>
  )
}
