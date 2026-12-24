import { useState, type FormEvent } from 'react'
import { CAUSE_DUE_DAYS, RECUR_DAYS, capaNext, parseOwner, problemText, type Capa, type NcrCapaInfo } from '../domain/capa'
import type { DateKey } from '../domain/dates'
import type { Ncr } from '../domain/ncr'
import { capaHash } from '../routes'
import { CapaStatusChip } from './Badges'
import { NcrLinks } from './CapaDetail'
import { SuggestInput } from './SuggestInput'
import { useSubmit } from './useSubmit'

// ส่วน CAPA บนหน้า NCR: เกิดซ้ำกี่ครั้ง, CAPA ที่ใบนี้อยู่หรือที่กำลังแก้ปัญหาเดียวกัน, และคำแนะนำให้เปิด CAPA

interface CapaBoxProps {
  info: NcrCapaInfo
  ncrs: Ncr[]
  today: DateKey
  /** ไม่มี = ซ่อนปุ่มเปิด CAPA (เช่น ฟอร์มเปิดอยู่แล้ว) */
  onOpen?: () => void
  onLink?: (capa: Capa) => Promise<void>
}

export function CapaBox({ info, ncrs, today, onOpen, onLink }: CapaBoxProps) {
  const { capa, recent, active, afterFix, reasons } = info
  const { saving, failed, run } = useSubmit()
  const earlier = recent.slice(0, -1)
  if (!capa && !active && !reasons.length && recent.length < 2) return null
  const shown = capa ?? active

  return (
    <section className="capa-box" aria-label="CAPA และการเกิดซ้ำ" data-tone={reasons.length ? (afterFix ? 'danger' : 'warn') : undefined}>
      {shown && (
        <>
          <h2>{capa ? 'แก้ที่ต้นเหตุใน CAPA' : 'ปัญหาเดียวกันกำลังแก้ใน CAPA'}</h2>
          <a className="link-row" href={capaHash(shown.no)}>
            <span className="ncr-no">{shown.no}</span>
            <CapaStatusChip capa={shown} />
            <span className="muted">{capaNext(shown, ncrs, today).text}</span>
          </a>
          {active && onLink && (
            <div className="more-actions">
              <button type="button" disabled={saving} onClick={() => void run(() => onLink(active))}>
                ผูก NCR นี้กับ {active.no}
              </button>
            </div>
          )}
          {failed && <p className="form-error">{failed}</p>}
        </>
      )}
      {reasons.length > 0 && (
        <>
          <h2>ควรเปิด CAPA</h2>
          <ul className="reasons">
            {reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {onOpen && (
            <div className="more-actions">
              <button type="button" className="primary" onClick={onOpen}>
                เปิด CAPA
              </button>
            </div>
          )}
        </>
      )}
      {recent.length >= 2 && (
        <>
          <p className="recur-line">
            <strong>
              พบซ้ำ ครั้งที่ {recent.length} ใน {RECUR_DAYS} วัน
            </strong>{' '}
            <span className="muted">— ใบก่อนหน้า:</span>
          </p>
          <NcrLinks ncrs={earlier} />
        </>
      )}
    </section>
  )
}

interface OpenCapaFormProps {
  ncr: Ncr
  people: string[]
  onSubmit: (owner: string) => Promise<void>
  onCancel: () => void
}

export function OpenCapaForm({ ncr, people, onSubmit, onCancel }: OpenCapaFormProps) {
  const [owner, setOwner] = useState(people[0] ?? '')
  const [error, setError] = useState<string>()
  const { saving, failed, run } = useSubmit()

  function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseOwner(owner)
    if (!parsed.ok) return setError(parsed.errors.owner)
    void run(() => onSubmit(parsed.value))
  }

  return (
    <form className="panel" noValidate onSubmit={submit} aria-label="เปิด CAPA">
      <h2>เปิด CAPA</h2>
      <p className="muted">
        แก้ที่ต้นเหตุไม่ให้ "{problemText(ncr)}" เกิดซ้ำ: หาสาเหตุภายใน {CAUSE_DUE_DAYS} วัน แล้วจดงานแก้ไขและตรวจผล — NCR ใบนี้ปิดได้โดยไม่ต้องรอ CAPA
      </p>
      <SuggestInput
        id="capa-owner"
        label="ผู้รับผิดชอบ CAPA"
        value={owner}
        onChange={(v) => {
          setOwner(v)
          setError(undefined)
        }}
        suggestions={people}
        error={error}
      />
      {failed && <p className="form-error">{failed}</p>}
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>
          ไม่เปิด
        </button>
        <button type="submit" className="primary big" disabled={saving}>
          {saving ? 'กำลังเปิด…' : 'เปิด CAPA'}
        </button>
      </div>
    </form>
  )
}
