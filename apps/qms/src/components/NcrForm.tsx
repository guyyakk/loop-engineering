import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { DateKey } from '../domain/dates'
import { newId } from '../domain/id'
import type { Lists } from '../domain/lists'
import {
  MAX_PHOTOS,
  STAGES,
  editResetsDecision,
  originLabel,
  parseNcrForm,
  parseQty,
  type Ncr,
  type NcrDraft,
  type NcrFormErrors,
  type NcrFormValues,
  type Stage,
} from '../domain/ncr'
import { photoToDataUrl } from '../photo'
import { Chips } from './Chips'
import { Field } from './Field'
import { PhotoPicker, type PhotoItem } from './Photos'
import { SuggestInput } from './SuggestInput'

interface NcrFormProps {
  mode: 'create' | 'edit'
  title: string
  initial: NcrFormValues
  initialPhotos?: PhotoItem[]
  lists: Lists
  products: string[]
  originsByStage: Partial<Record<Stage, string[]>>
  units: string[]
  today: DateKey
  /** NCR ที่กำลังแก้ (ใช้เตือนว่าเปลี่ยนจำนวนแล้วต้องตัดสินใหม่) */
  editing?: Ncr
  cancelHref: string
  onSave: (draft: NcrDraft, photos: PhotoItem[], editor: string) => Promise<void>
  /** ย่อรูป — test ใส่ตัวแทนได้ เพราะ jsdom ไม่มี canvas */
  readPhoto?: (file: File) => Promise<string>
}

/** ฟอร์มบันทึก/แก้ไข NCR: ซ้าย = บริบทที่กรอกครั้งเดียว, กลาง = ตัวปัญหา */
export function NcrForm(props: NcrFormProps) {
  const { mode, title, initial, lists, products, originsByStage, units, today, editing, cancelHref, onSave } = props
  const readPhoto = props.readPhoto ?? photoToDataUrl
  const [values, setValues] = useState(initial)
  const [photos, setPhotos] = useState<PhotoItem[]>(props.initialPhotos ?? [])
  const [editor, setEditor] = useState(lists.people[0] ?? '')
  const [errors, setErrors] = useState<NcrFormErrors & { editor?: string }>({})
  const [addingType, setAddingType] = useState(false)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const form = useRef<HTMLFormElement>(null)

  const set = <K extends keyof NcrFormValues>(key: K, value: NcrFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  // หลังกดบันทึกแล้วมีช่องผิด เลื่อนไปช่องแรกที่ผิด (บน iPad ช่องนั้นอาจอยู่อีกคอลัมน์หรือนอกจอ)
  useEffect(() => {
    if (!attempt) return
    const field = form.current?.querySelector<HTMLElement>('[data-invalid="true"]')
    field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    field?.querySelector<HTMLElement>('input, textarea, button')?.focus({ preventScroll: true })
  }, [attempt])

  const qty = parseQty(values.qty)
  const resetsDecision = editing && qty !== null && editResetsDecision(editing, { qty, unit: values.unit.trim() })
  const typeOptions =
    addingType || !values.defectType || lists.defectTypes.includes(values.defectType)
      ? lists.defectTypes
      : [...lists.defectTypes, values.defectType]
  const errorCount = Object.values(errors).filter(Boolean).length

  async function addPhotos(files: File[]) {
    setPhotoBusy(true)
    setPhotoError(undefined)
    try {
      const added: PhotoItem[] = []
      for (const file of files) added.push({ id: newId(), dataUrl: await readPhoto(file) })
      setPhotos((ps) => [...ps, ...added].slice(0, MAX_PHOTOS))
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'แนบรูปไม่ได้')
    } finally {
      setPhotoBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const parsed = parseNcrForm(values, today)
    const next: NcrFormErrors & { editor?: string } = parsed.ok ? {} : { ...parsed.errors }
    if (mode === 'edit' && !editor.trim()) next.editor = 'ใส่ชื่อผู้แก้ไข'
    setErrors(next)
    if (!parsed.ok || next.editor) {
      setAttempt((n) => n + 1)
      return
    }
    setSaving(true)
    setSaveError(undefined)
    try {
      await onSave(parsed.value, photos, editor.trim())
    } catch (err) {
      setSaveError(err instanceof Error ? `บันทึกไม่สำเร็จ: ${err.message}` : 'บันทึกไม่สำเร็จ')
      setSaving(false)
    }
  }

  // Enter ในช่องพิมพ์ = ไปช่องถัดไป ไม่ใช่บันทึกทันที (กันกดพลาดบนแป้นของ iPad)
  function nextOnEnter(e: KeyboardEvent<HTMLFormElement>) {
    const target = e.target as HTMLElement
    if (e.key !== 'Enter' || target.tagName !== 'INPUT') return
    e.preventDefault()
    const fields = [...(form.current?.querySelectorAll<HTMLElement>('input:not([type=file]), textarea') ?? [])]
    fields[fields.indexOf(target) + 1]?.focus()
  }

  return (
    <form ref={form} className="page ncr-form" noValidate onSubmit={submit} onKeyDown={nextOnEnter} aria-label={title}>
      <header className="page-head">
        <h1>{title}</h1>
        <a className="button ghost" href={cancelHref}>
          ยกเลิก
        </a>
      </header>

      <div className="two-col">
        <section className="col col-context" aria-label="บริบท">
          <Field label="วันที่พบ" htmlFor="ncr-found" error={errors.foundOn}>
            <input
              id="ncr-found"
              type="date"
              max={today}
              value={values.foundOn}
              onChange={(e) => set('foundOn', e.target.value)}
              aria-invalid={errors.foundOn ? true : undefined}
            />
          </Field>
          <Field label="พบที่" error={errors.stage}>
            <Chips
              label="พบที่"
              options={STAGES}
              value={values.stage}
              onChange={(stage) => set('stage', stage)}
              invalid={!!errors.stage}
            />
          </Field>
          <SuggestInput
            id="ncr-origin"
            label={originLabel(values.stage)}
            value={values.origin}
            onChange={(v) => set('origin', v)}
            suggestions={(values.stage && originsByStage[values.stage]) || []}
            error={errors.origin}
          />
          <SuggestInput
            id="ncr-product"
            label="สินค้า/ชิ้นส่วน"
            value={values.product}
            onChange={(v) => set('product', v)}
            suggestions={products}
            error={errors.product}
          />
          <Field label="ล็อต" htmlFor="ncr-lot" optional>
            <input id="ncr-lot" value={values.lot} onChange={(e) => set('lot', e.target.value)} autoComplete="off" enterKeyHint="next" />
          </Field>
          <SuggestInput
            id="ncr-reporter"
            label="ผู้พบ"
            value={values.reportedBy}
            onChange={(v) => set('reportedBy', v)}
            suggestions={lists.people}
            error={errors.reportedBy}
          />
        </section>

        <section className="col col-main" aria-label="ปัญหา">
          <Field label="ประเภทของเสีย" error={errors.defectType}>
            <Chips
              label="ประเภทของเสีย"
              options={typeOptions.map((t) => ({ value: t, label: t }))}
              value={addingType ? '' : values.defectType}
              onChange={(t) => {
                setAddingType(false)
                set('defectType', t)
              }}
              invalid={!!errors.defectType}
            >
              <button
                type="button"
                role="radio"
                aria-checked={addingType}
                className="chip chip-add"
                onClick={() => {
                  setAddingType(true)
                  set('defectType', '')
                }}
              >
                + ประเภทใหม่
              </button>
            </Chips>
            {addingType && (
              <input
                aria-label="ชื่อประเภทของเสียใหม่"
                value={values.defectType}
                onChange={(e) => set('defectType', e.target.value)}
                autoFocus
                autoComplete="off"
              />
            )}
          </Field>

          <div className="qty-row">
            <Field
              label="จำนวนที่เสีย"
              htmlFor="ncr-qty"
              error={errors.qty}
              hint={resetsDecision ? 'เปลี่ยนจำนวนหรือหน่วยแล้ว การตัดสินเดิมจะถูกล้าง ต้องตัดสินใหม่' : undefined}
            >
              <input
                id="ncr-qty"
                inputMode="decimal"
                value={values.qty}
                onChange={(e) => set('qty', e.target.value)}
                aria-invalid={errors.qty ? true : undefined}
                autoComplete="off"
                enterKeyHint="next"
              />
            </Field>
            <SuggestInput id="ncr-unit" label="หน่วย" value={values.unit} onChange={(v) => set('unit', v)} suggestions={units} error={errors.unit} />
          </div>

          <Field label="รายละเอียด" htmlFor="ncr-desc" optional>
            <textarea id="ncr-desc" rows={3} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label="การกักกันเบื้องต้น" htmlFor="ncr-containment" optional>
            <textarea id="ncr-containment" rows={2} value={values.containment} onChange={(e) => set('containment', e.target.value)} />
          </Field>
          <PhotoPicker
            photos={photos}
            busy={photoBusy}
            error={photoError}
            onAdd={(files) => void addPhotos(files)}
            onRemove={(id) => setPhotos((ps) => ps.filter((p) => p.id !== id))}
          />
          {mode === 'edit' && (
            <SuggestInput
              id="ncr-editor"
              label="ผู้แก้ไข"
              value={editor}
              onChange={(v) => {
                setEditor(v)
                setErrors((e) => ({ ...e, editor: undefined }))
              }}
              suggestions={lists.people}
              error={errors.editor}
            />
          )}

          <div className="form-actions">
            {errorCount > 0 && <p className="form-error">ยังกรอกไม่ครบ {errorCount} ช่อง</p>}
            {saveError && <p className="form-error">{saveError}</p>}
            <button type="submit" className="primary big" disabled={saving || photoBusy}>
              {saving ? 'กำลังบันทึก…' : mode === 'create' ? 'บันทึก NCR' : 'บันทึกการแก้ไข'}
            </button>
          </div>
        </section>
      </div>
    </form>
  )
}
