import { dateKeyOf, daysBetween, formatDate, isDateKey, type DateKey } from './dates'
import { newId } from './id'

// กติกาของ NCR (ใบรายงานของเสีย) ตาม ISO 9001:2015 ข้อ 8.7 — ฟังก์ชันล้วน ไม่แตะฐานข้อมูล
// สถานะ: รอตัดสิน → (ตัดสิน) → รอปิด → (ปิด) → ปิดแล้ว; ยกเลิกแทนการลบ; เปิดกลับได้พร้อมเหตุผล

// ---------- ค่าที่เลือกได้ ----------

export type Stage = 'incoming' | 'in-process' | 'final' | 'customer'

export interface StageInfo {
  value: Stage
  label: string
  /** ชื่อช่อง "มาจาก" ของที่นี้ */
  origin: string
}

export const STAGES: StageInfo[] = [
  { value: 'incoming', label: 'รับเข้า', origin: 'ผู้ขาย' },
  { value: 'in-process', label: 'ระหว่างผลิต', origin: 'ไลน์/กระบวนการ' },
  { value: 'final', label: 'ก่อนส่ง', origin: 'ไลน์/กระบวนการ' },
  { value: 'customer', label: 'ลูกค้าแจ้ง', origin: 'ลูกค้า' },
]

export const isStage = (value: unknown): value is Stage => STAGES.some((s) => s.value === value)
export const stageLabel = (stage: Stage): string => STAGES.find((s) => s.value === stage)?.label ?? stage
export const originLabel = (stage: Stage | ''): string => STAGES.find((s) => s.value === stage)?.origin ?? 'ไลน์/ผู้ขาย/ลูกค้า'

export type DispositionKind = 'rework' | 'scrap' | 'return' | 'use-as-is' | 'regrade'

export interface DispositionInfo {
  value: DispositionKind
  label: string
  /** ข้อความผลตรวจยืนยันที่กดใส่ได้ตอนปิด */
  done: string
}

export const DISPOSITIONS: DispositionInfo[] = [
  { value: 'rework', label: 'แก้ไข/ทำใหม่', done: 'แก้ไขแล้ว ตรวจซ้ำผ่าน' },
  { value: 'scrap', label: 'ทิ้ง', done: 'ทิ้งหรือทำลายครบแล้ว' },
  { value: 'return', label: 'คืนผู้ขาย', done: 'ส่งคืนผู้ขายแล้ว' },
  { value: 'use-as-is', label: 'ใช้ตามสภาพ', done: 'ส่งใช้ตามที่อนุมัติแล้ว' },
  { value: 'regrade', label: 'ลดเกรด', done: 'ลดเกรดและติดป้ายแล้ว' },
]

export const isDispositionKind = (value: unknown): value is DispositionKind => DISPOSITIONS.some((d) => d.value === value)
export const dispositionLabel = (kind: DispositionKind): string => DISPOSITIONS.find((d) => d.value === kind)?.label ?? kind

export type NcrStatus = 'open' | 'dispositioned' | 'closed' | 'cancelled'

export const STATUS_LABEL: Record<NcrStatus, string> = {
  open: 'รอตัดสิน',
  dispositioned: 'รอปิด',
  closed: 'ปิดแล้ว',
  cancelled: 'ยกเลิก',
}

/** รอตัดสินได้ไม่เกินกี่วัน นับจากวันที่พบ */
export const DISPOSITION_DUE_DAYS = 2
/** ต้องปิดภายในกี่วัน นับจากวันที่พบ */
export const CLOSE_DUE_DAYS = 14
export const MAX_PHOTOS = 3

// ---------- โครงข้อมูล ----------

/** สิ่งที่กรอกในฟอร์ม NCR (ผ่านการตรวจแล้ว) */
export interface NcrDraft {
  foundOn: DateKey
  stage: Stage
  /** ไลน์/กระบวนการ, ผู้ขาย หรือ ลูกค้า ตาม stage */
  origin: string
  product: string
  lot: string
  defectType: string
  qty: number
  unit: string
  description: string
  containment: string
  reportedBy: string
}

export interface DispositionLine {
  kind: DispositionKind
  qty: number
}

export interface Disposition {
  lines: DispositionLine[]
  /** ผู้มีอำนาจตัดสิน (ISO 9001 ข้อ 8.7.2 d) */
  by: string
  /** ผู้อนุมัติ "ใช้ตามสภาพ" (ข้อ 8.7.2 c) */
  approvedBy: string | null
  note: string
  at: string
}

export interface Closure {
  by: string
  /** ผลตรวจยืนยันว่าทำตามที่ตัดสินแล้ว */
  note: string
  at: string
}

export interface Cancellation {
  by: string
  reason: string
  at: string
}

export type HistoryAction = 'create' | 'edit' | 'decide' | 'close' | 'cancel' | 'reopen'

export interface HistoryEntry {
  at: string
  by: string
  action: HistoryAction
  text: string
}

export interface Ncr extends NcrDraft {
  id: string
  /** NCR-2026-0001 */
  no: string
  status: NcrStatus
  photoIds: string[]
  disposition: Disposition | null
  closure: Closure | null
  cancellation: Cancellation | null
  /** เพิ่มได้อย่างเดียว */
  history: HistoryEntry[]
  createdAt: string
  updatedAt: string
}

// ---------- ตัวเลข ----------

const round3 = (n: number) => Math.round(n * 1000) / 1000
const qtyFmt = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 3 })

export const formatQty = (n: number): string => qtyFmt.format(n)

/** "1,000" → 1000, "2.5" → 2.5; ไม่ใช่ตัวเลขบวก → null */
export function parseQty(text: string): number | null {
  const clean = text.replace(/[,\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(clean)) return null
  const n = round3(Number(clean))
  return n > 0 ? n : null
}

// ---------- เลขที่ ----------

export const ncrNoPrefix = (year: number) => `NCR-${year}-`

/** เลขถัดไปของปีนั้น ต่อจากเลขสูงสุดที่มี (เลขที่ยกเลิกแล้วก็นับ จึงไม่ถูกใช้ซ้ำ) */
export function nextNcrNo(existing: string[], year: number): string {
  const prefix = ncrNoPrefix(year)
  let max = 0
  for (const no of existing) {
    if (!no.startsWith(prefix)) continue
    const n = Number(no.slice(prefix.length))
    if (Number.isInteger(n) && n > max) max = n
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

// ---------- ฟอร์ม NCR ----------

export interface NcrFormValues {
  foundOn: string
  stage: Stage | ''
  origin: string
  product: string
  lot: string
  defectType: string
  qty: string
  unit: string
  description: string
  containment: string
  reportedBy: string
}

export type NcrFormErrors = Partial<Record<keyof NcrFormValues, string>>

export function emptyNcrForm(today: DateKey, defaults: { stage: Stage | null; reportedBy: string }): NcrFormValues {
  return {
    foundOn: today,
    stage: defaults.stage ?? '',
    origin: '',
    product: '',
    lot: '',
    defectType: '',
    qty: '',
    unit: 'ชิ้น',
    description: '',
    containment: '',
    reportedBy: defaults.reportedBy,
  }
}

export function formOf(ncr: NcrDraft): NcrFormValues {
  return {
    foundOn: ncr.foundOn,
    stage: ncr.stage,
    origin: ncr.origin,
    product: ncr.product,
    lot: ncr.lot,
    defectType: ncr.defectType,
    qty: String(ncr.qty),
    unit: ncr.unit,
    description: ncr.description,
    containment: ncr.containment,
    reportedBy: ncr.reportedBy,
  }
}

export type Parsed<T, E> = { ok: true; value: T } | { ok: false; errors: E }

export function parseNcrForm(v: NcrFormValues, today: DateKey): Parsed<NcrDraft, NcrFormErrors> {
  const errors: NcrFormErrors = {}
  if (!isDateKey(v.foundOn)) errors.foundOn = 'เลือกวันที่พบ'
  else if (v.foundOn > today) errors.foundOn = 'วันที่พบต้องไม่เกินวันนี้'
  if (!isStage(v.stage)) errors.stage = 'เลือกว่าพบที่ไหน'
  if (!v.origin.trim()) errors.origin = `ใส่${originLabel(v.stage)}`
  if (!v.product.trim()) errors.product = 'ใส่สินค้าหรือชิ้นส่วน'
  if (!v.defectType.trim()) errors.defectType = 'เลือกประเภทของเสีย'
  const qty = parseQty(v.qty)
  if (qty === null) errors.qty = 'ใส่จำนวนเป็นตัวเลขที่มากกว่า 0'
  if (!v.unit.trim()) errors.unit = 'เลือกหน่วย'
  if (!v.reportedBy.trim()) errors.reportedBy = 'ใส่ชื่อผู้พบ'
  if (Object.keys(errors).length || qty === null || !isStage(v.stage)) return { ok: false, errors }
  return {
    ok: true,
    value: {
      foundOn: v.foundOn,
      stage: v.stage,
      origin: v.origin.trim(),
      product: v.product.trim(),
      lot: v.lot.trim(),
      defectType: v.defectType.trim(),
      qty,
      unit: v.unit.trim(),
      description: v.description.trim(),
      containment: v.containment.trim(),
      reportedBy: v.reportedBy.trim(),
    },
  }
}

// ---------- การตัดสิน ปิด ยกเลิก ----------

export type DispositionQty = Partial<Record<DispositionKind, string>>

export interface DecisionFormValues {
  /** แบบที่เลือกมี key อยู่ ค่าเป็นจำนวนที่พิมพ์ */
  qty: DispositionQty
  by: string
  approvedBy: string
  note: string
}

export type DecisionErrors = Partial<Record<'lines' | 'by' | 'approvedBy', string>>

export interface DecisionInput {
  lines: DispositionLine[]
  by: string
  approvedBy: string | null
  note: string
}

/** ค่าเริ่มต้นของฟอร์มตัดสิน: การตัดสินเดิม (ถ้าแก้การตัดสิน) หรือว่าง */
export function decisionFormOf(ncr: Ncr, defaultBy: string): DecisionFormValues {
  const d = ncr.disposition
  if (!d) return { qty: {}, by: defaultBy, approvedBy: '', note: '' }
  return {
    qty: Object.fromEntries(d.lines.map((l) => [l.kind, String(l.qty)])),
    by: defaultBy || d.by,
    approvedBy: d.approvedBy ?? '',
    note: d.note,
  }
}

/** กดเลือก/เลิกเลือกแบบการตัดสิน แบบที่เพิ่งเลือกได้จำนวนที่ยังเหลือให้ทันที */
export function toggleDisposition(qty: DispositionQty, kind: DispositionKind, total: number): DispositionQty {
  if (kind in qty) {
    const { [kind]: _removed, ...rest } = qty
    return rest
  }
  const used = Object.values(qty).reduce((sum, text) => sum + (parseQty(text ?? '') ?? 0), 0)
  const remaining = round3(total - used)
  return { ...qty, [kind]: remaining > 0 ? String(remaining) : '' }
}

/** จำนวนรวมของแบบที่เลือก (ช่องที่ยังไม่ใช่ตัวเลขนับเป็น 0) */
export function dispositionSum(qty: DispositionQty): number {
  return round3(Object.values(qty).reduce((sum, text) => sum + (parseQty(text ?? '') ?? 0), 0))
}

export function parseDecision(ncr: Pick<NcrDraft, 'qty' | 'unit'>, v: DecisionFormValues): Parsed<DecisionInput, DecisionErrors> {
  const errors: DecisionErrors = {}
  const chosen = DISPOSITIONS.filter((d) => d.value in v.qty)
  const lines = chosen.map((d) => ({ kind: d.value, qty: parseQty(v.qty[d.value] ?? '') }))
  if (!lines.length) errors.lines = 'เลือกอย่างน้อย 1 แบบ'
  else if (lines.some((l) => l.qty === null)) errors.lines = 'ใส่จำนวนของทุกแบบที่เลือก'
  else {
    const sum = round3(lines.reduce((s, l) => s + (l.qty ?? 0), 0))
    if (sum !== ncr.qty) errors.lines = `จำนวนรวม ${formatQty(sum)} ต้องเท่ากับจำนวนของเสีย ${formatQty(ncr.qty)} ${ncr.unit}`
  }
  if (!v.by.trim()) errors.by = 'ใส่ชื่อผู้ตัดสิน'
  const asIs = chosen.some((d) => d.value === 'use-as-is')
  if (asIs && !v.approvedBy.trim()) errors.approvedBy = 'ใช้ตามสภาพต้องมีชื่อผู้อนุมัติ'
  if (Object.keys(errors).length) return { ok: false, errors }
  return {
    ok: true,
    value: {
      lines: lines.map((l) => ({ kind: l.kind, qty: l.qty ?? 0 })),
      by: v.by.trim(),
      approvedBy: asIs ? v.approvedBy.trim() : null,
      note: v.note.trim(),
    },
  }
}

export interface CloseFormValues {
  by: string
  note: string
}

export function parseClose(v: CloseFormValues): Parsed<CloseFormValues, Partial<Record<'by' | 'note', string>>> {
  const errors: Partial<Record<'by' | 'note', string>> = {}
  if (!v.by.trim()) errors.by = 'ใส่ชื่อผู้ปิด'
  if (!v.note.trim()) errors.note = 'บอกผลตรวจยืนยันว่าทำตามที่ตัดสินแล้ว'
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { by: v.by.trim(), note: v.note.trim() } }
}

export interface ReasonFormValues {
  by: string
  reason: string
}

export function parseReason(v: ReasonFormValues): Parsed<ReasonFormValues, Partial<Record<'by' | 'reason', string>>> {
  const errors: Partial<Record<'by' | 'reason', string>> = {}
  if (!v.by.trim()) errors.by = 'ใส่ชื่อ'
  if (!v.reason.trim()) errors.reason = 'ใส่เหตุผล'
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { by: v.by.trim(), reason: v.reason.trim() } }
}

// ---------- การเปลี่ยนสถานะ ----------

export type NcrAction = 'decide' | 'edit' | 'close' | 'cancel' | 'reopen'

const ALLOWED: Record<NcrStatus, NcrAction[]> = {
  open: ['decide', 'edit', 'cancel'],
  dispositioned: ['close', 'decide', 'edit', 'cancel'],
  closed: ['reopen'],
  cancelled: ['reopen'],
}

export const can = (ncr: Pick<Ncr, 'status'>, action: NcrAction): boolean => ALLOWED[ncr.status].includes(action)

function assertCan(ncr: Ncr, action: NcrAction): void {
  if (!can(ncr, action)) throw new Error(`${ncr.no}: ทำไม่ได้ในสถานะ "${STATUS_LABEL[ncr.status]}"`)
}

function withHistory(ncr: Ncr, now: Date, by: string, action: HistoryAction, text: string): Pick<Ncr, 'updatedAt' | 'history'> {
  const at = now.toISOString()
  return { updatedAt: at, history: [...ncr.history, { at, by, action, text }] }
}

/** "แก้ไข/ทำใหม่ 95 ชิ้น, ทิ้ง 5 ชิ้น" */
export function linesText(lines: DispositionLine[], unit: string): string {
  return lines.map((l) => `${dispositionLabel(l.kind)} ${formatQty(l.qty)} ${unit}`).join(', ')
}

export function createNcr(draft: NcrDraft, no: string, photoIds: string[], now: Date, id = newId()): Ncr {
  const at = now.toISOString()
  return {
    ...draft,
    id,
    no,
    status: 'open',
    photoIds,
    disposition: null,
    closure: null,
    cancellation: null,
    history: [{ at, by: draft.reportedBy, action: 'create', text: `บันทึก: ${draft.defectType} ${formatQty(draft.qty)} ${draft.unit}` }],
    createdAt: at,
    updatedAt: at,
  }
}

const FIELDS: { key: keyof NcrDraft; label: string }[] = [
  { key: 'foundOn', label: 'วันที่พบ' },
  { key: 'stage', label: 'พบที่' },
  { key: 'origin', label: 'ไลน์/ผู้ขาย/ลูกค้า' },
  { key: 'product', label: 'สินค้า/ชิ้นส่วน' },
  { key: 'lot', label: 'ล็อต' },
  { key: 'defectType', label: 'ประเภทของเสีย' },
  { key: 'qty', label: 'จำนวน' },
  { key: 'unit', label: 'หน่วย' },
  { key: 'description', label: 'รายละเอียด' },
  { key: 'containment', label: 'การกักกันเบื้องต้น' },
  { key: 'reportedBy', label: 'ผู้พบ' },
]

function show(key: keyof NcrDraft, value: NcrDraft[keyof NcrDraft]): string {
  if (value === '') return '(ว่าง)'
  if (key === 'stage') return stageLabel(value as Stage)
  if (key === 'foundOn') return formatDate(value as DateKey)
  if (key === 'qty') return formatQty(value as number)
  return String(value)
}

/** ช่องที่เปลี่ยน แบบ "จำนวน: 10 → 12" */
export function changesOf(before: NcrDraft, after: NcrDraft): string[] {
  return FIELDS.filter(({ key }) => before[key] !== after[key]).map(
    ({ key, label }) => `${label}: ${show(key, before[key])} → ${show(key, after[key])}`,
  )
}

/** ข้อความว่ารูปเปลี่ยนอย่างไร หรือ null ถ้าไม่เปลี่ยน */
export function photoChange(before: string[], after: string[]): string | null {
  const added = after.filter((id) => !before.includes(id)).length
  const removed = before.filter((id) => !after.includes(id)).length
  const parts = [added && `เพิ่ม ${added}`, removed && `ลบ ${removed}`].filter(Boolean)
  return parts.length ? `รูป: ${parts.join(' · ')}` : null
}

/** จะล้างการตัดสินไหม ถ้าบันทึกการแก้ไขนี้ */
export const editResetsDecision = (ncr: Ncr, draft: Pick<NcrDraft, 'qty' | 'unit'>): boolean =>
  ncr.status === 'dispositioned' && (ncr.qty !== draft.qty || ncr.unit !== draft.unit)

/** แก้ไขข้อมูล ถ้าไม่มีอะไรเปลี่ยนคืนตัวเดิม; เปลี่ยนจำนวน/หน่วยตอนรอปิด = ต้องตัดสินใหม่ */
export function editNcr(ncr: Ncr, draft: NcrDraft, photoIds: string[], by: string, now: Date): Ncr {
  assertCan(ncr, 'edit')
  const changes = changesOf(ncr, draft)
  const photos = photoChange(ncr.photoIds, photoIds)
  if (photos) changes.push(photos)
  if (!changes.length) return ncr
  const reset = editResetsDecision(ncr, draft)
  const text = `แก้ไข: ${changes.join(' · ')}${reset ? ' · ล้างการตัดสินเดิม ต้องตัดสินใหม่' : ''}`
  return {
    ...ncr,
    ...draft,
    photoIds,
    status: reset ? 'open' : ncr.status,
    disposition: reset ? null : ncr.disposition,
    ...withHistory(ncr, now, by, 'edit', text),
  }
}

export function decide(ncr: Ncr, d: DecisionInput, now: Date): Ncr {
  assertCan(ncr, 'decide')
  const parts = [linesText(d.lines, ncr.unit)]
  if (d.approvedBy) parts.push(`อนุมัติโดย ${d.approvedBy}`)
  if (d.note) parts.push(d.note)
  const verb = ncr.status === 'dispositioned' ? 'แก้การตัดสิน' : 'ตัดสิน'
  return {
    ...ncr,
    status: 'dispositioned',
    disposition: { ...d, at: now.toISOString() },
    ...withHistory(ncr, now, d.by, 'decide', `${verb}: ${parts.join(' · ')}`),
  }
}

export function closeNcr(ncr: Ncr, v: CloseFormValues, now: Date): Ncr {
  assertCan(ncr, 'close')
  return {
    ...ncr,
    status: 'closed',
    closure: { by: v.by, note: v.note, at: now.toISOString() },
    ...withHistory(ncr, now, v.by, 'close', `ปิด: ${v.note}`),
  }
}

export function cancelNcr(ncr: Ncr, v: ReasonFormValues, now: Date): Ncr {
  assertCan(ncr, 'cancel')
  return {
    ...ncr,
    status: 'cancelled',
    cancellation: { by: v.by, reason: v.reason, at: now.toISOString() },
    ...withHistory(ncr, now, v.by, 'cancel', `ยกเลิก: ${v.reason}`),
  }
}

/** เปิดกลับไปสถานะก่อนหน้า: มีการตัดสินแล้ว = รอปิด, ยังไม่มี = รอตัดสิน */
export function reopenNcr(ncr: Ncr, v: ReasonFormValues, now: Date): Ncr {
  assertCan(ncr, 'reopen')
  const status: NcrStatus = ncr.disposition ? 'dispositioned' : 'open'
  return {
    ...ncr,
    status,
    closure: null,
    cancellation: null,
    ...withHistory(ncr, now, v.by, 'reopen', `เปิดกลับเป็น "${STATUS_LABEL[status]}": ${v.reason}`),
  }
}

// ---------- อายุและกำหนด ----------

export const isActive = (ncr: Pick<Ncr, 'status'>) => ncr.status === 'open' || ncr.status === 'dispositioned'

/** จำนวนวันนับจากวันที่พบถึงวันนี้ */
export const ageDays = (ncr: Pick<Ncr, 'foundOn'>, today: DateKey): number => Math.max(0, daysBetween(ncr.foundOn, today))

/** ปิดภายในกี่วันนับจากวันที่พบ (เฉพาะที่ปิดแล้ว) */
export const closedInDays = (ncr: Ncr): number | null =>
  ncr.closure ? Math.max(0, daysBetween(ncr.foundOn, dateKeyOf(ncr.closure.at))) : null

/** เหตุที่เกินกำหนด หรือ null */
export function overdueReason(ncr: Ncr, today: DateKey): string | null {
  if (!isActive(ncr)) return null
  const age = ageDays(ncr, today)
  if (age > CLOSE_DUE_DAYS) return `เกินกำหนดปิด ${CLOSE_DUE_DAYS} วัน`
  if (ncr.status === 'open' && age > DISPOSITION_DUE_DAYS) return `เกินกำหนดตัดสิน ${DISPOSITION_DUE_DAYS} วัน`
  return null
}

export const isOverdue = (ncr: Ncr, today: DateKey): boolean => overdueReason(ncr, today) !== null

/** "วันนี้", "ค้าง 3 วัน", "ปิดใน 4 วัน" */
export function ageText(ncr: Ncr, today: DateKey): string {
  if (ncr.status === 'closed') {
    const days = closedInDays(ncr) ?? 0
    return days ? `ปิดใน ${days} วัน` : 'ปิดวันที่พบ'
  }
  if (ncr.status === 'cancelled') return 'ยกเลิกแล้ว'
  const age = ageDays(ncr, today)
  return age ? `ค้าง ${age} วัน` : 'พบวันนี้'
}

// ---------- รายการ ----------

export type ListTab = 'open' | 'dispositioned' | 'closed' | 'all'

export const TABS: { value: ListTab; label: string }[] = [
  { value: 'open', label: STATUS_LABEL.open },
  { value: 'dispositioned', label: STATUS_LABEL.dispositioned },
  { value: 'closed', label: STATUS_LABEL.closed },
  { value: 'all', label: 'ทั้งหมด' },
]

const newestFirst = (a: Ncr, b: Ncr) => b.createdAt.localeCompare(a.createdAt)

/** เกินกำหนดก่อน แล้วเก่าสุดก่อน */
function urgentFirst(today: DateKey) {
  return (a: Ncr, b: Ncr) =>
    Number(isOverdue(b, today)) - Number(isOverdue(a, today)) ||
    a.foundOn.localeCompare(b.foundOn) ||
    a.createdAt.localeCompare(b.createdAt)
}

export function tabItems(ncrs: Ncr[], tab: ListTab, today: DateKey): Ncr[] {
  if (tab === 'all') return [...ncrs].sort(newestFirst)
  const items = ncrs.filter((n) => n.status === tab)
  if (tab === 'closed') return items.sort((a, b) => (b.closure?.at ?? '').localeCompare(a.closure?.at ?? ''))
  return items.sort(urgentFirst(today))
}

export function tabCounts(ncrs: Ncr[]): Record<ListTab, number> {
  const count = (status: NcrStatus) => ncrs.filter((n) => n.status === status).length
  return { open: count('open'), dispositioned: count('dispositioned'), closed: count('closed'), all: ncrs.length }
}

const normalize = (text: string) => text.toLocaleLowerCase('th').replace(/\s+/g, ' ').trim()

/** ค้นหาข้ามทุกสถานะ ทุกคำต้องเจอ ใหม่สุดก่อน */
export function searchNcrs(ncrs: Ncr[], query: string): Ncr[] {
  const terms = normalize(query).split(' ').filter(Boolean)
  if (!terms.length) return []
  return ncrs
    .filter((n) => {
      const text = normalize([n.no, n.product, n.lot, n.origin, n.defectType, n.description].join(' '))
      return terms.every((t) => text.includes(t))
    })
    .sort(newestFirst)
}

/** ค่าที่เคยใช้ ไม่ซ้ำ ล่าสุดก่อน */
export function recentValues(ncrs: Ncr[], pick: (ncr: Ncr) => string, limit = 6): string[] {
  const seen = new Set<string>()
  for (const ncr of [...ncrs].sort(newestFirst)) {
    const value = pick(ncr).trim()
    if (value) seen.add(value)
    if (seen.size >= limit) break
  }
  return [...seen]
}
