import { addDays, dateKeyOf, daysBetween, formatDate, isDateKey, toDateKey, type DateKey } from './dates'
import { newId } from './id'
import type { Cancellation, Ncr, Parsed, ReasonFormValues } from './ncr'

// CAPA (แก้ไขที่ต้นเหตุ) ตาม ISO 9001:2015 ข้อ 10.2 — ฟังก์ชันล้วน ไม่แตะฐานข้อมูล
// ลูป: เปิดจาก NCR → หาสาเหตุ (5 Why) → จดงานแก้ไขแล้วติ๊ก → รอตรวจผล → ตรวจประสิทธิผล → ปิด (ไม่ได้ผลกลับไปแก้ไขเพิ่ม)
// สถานะเก็บในข้อมูลและเปลี่ยนผ่านฟังก์ชันในไฟล์นี้เท่านั้น ยกเลิกแทนการลบ เปิดกลับได้พร้อมเหตุผล

// ---------- ค่าตั้งต้น (Human decision needed ข้อ 1 ของ spec 3) ----------

/** หาสาเหตุภายในกี่วันนับจากวันที่เปิด */
export const CAUSE_DUE_DAYS = 7
/** กำหนดเสร็จตั้งต้นของงานแก้ไข */
export const ACTION_DUE_DAYS = 7
/** ควรเฝ้าดูกี่วันหลังแก้เสร็จก่อนตรวจผล */
export const VERIFY_AFTER_DAYS = 30
/** ช่วงวันที่นับการเกิดซ้ำ */
export const RECUR_DAYS = 90
/** พบครั้งที่เท่านี้ในช่วงข้างบนแล้วแนะนำให้เปิด CAPA */
export const RECUR_SUGGEST = 3
export const MAX_WHYS = 5
/** ช่อง "ทำไม" ที่เปิดไว้ตอนเริ่ม */
export const START_WHYS = 3

export const DUE_CHOICES: { label: string; days: number }[] = [
  { label: '1 สัปดาห์', days: 7 },
  { label: '2 สัปดาห์', days: 14 },
  { label: '1 เดือน', days: 30 },
]

// ---------- โครงข้อมูล ----------

export type CapaStatus = 'analysis' | 'action' | 'verify' | 'closed' | 'cancelled'

export const CAPA_STATUS_LABEL: Record<CapaStatus, string> = {
  analysis: 'หาสาเหตุ',
  action: 'กำลังแก้ไข',
  verify: 'รอตรวจผล',
  closed: 'ปิดแล้ว',
  cancelled: 'ยกเลิก',
}

export const CAPA_STATUSES = Object.keys(CAPA_STATUS_LABEL) as CapaStatus[]

export interface RootCause {
  /** คำตอบของ "ทำไม" ทีละข้อ ข้อสุดท้ายคือสาเหตุที่แท้จริง */
  whys: string[]
  by: string
  at: string
}

export interface CapaAction {
  id: string
  text: string
  owner: string
  due: DateKey
  doneOn: DateKey | null
  cancelled: boolean
}

export interface EffectivenessCheck {
  effective: boolean
  /** สิ่งที่แอปนับให้ตอนตรวจ เช่น "ไม่พบซ้ำใน 31 วันหลังแก้เสร็จ (9 พ.ย. 69)" */
  finding: string
  note: string
  by: string
  at: string
}

export type CapaHistoryAction = 'open' | 'link' | 'cause' | 'add' | 'edit' | 'done' | 'undo' | 'drop' | 'check' | 'cancel' | 'reopen'

export const CAPA_HISTORY_ACTIONS: CapaHistoryAction[] = ['open', 'link', 'cause', 'add', 'edit', 'done', 'undo', 'drop', 'check', 'cancel', 'reopen']

export interface CapaHistoryEntry {
  at: string
  by: string
  action: CapaHistoryAction
  text: string
}

export interface Capa {
  id: string
  /** CAPA-2026-0001 */
  no: string
  status: CapaStatus
  /** ผู้รับผิดชอบ CAPA */
  owner: string
  /** NCR ที่ผูกไว้ ใบแรกคือใบที่เปิด CAPA */
  ncrIds: string[]
  rootCause: RootCause | null
  actions: CapaAction[]
  /** ผลตรวจประสิทธิผลทุกครั้ง — ปิดแล้ว = ครั้งล่าสุดได้ผล */
  checks: EffectivenessCheck[]
  cancellation: Cancellation | null
  /** เพิ่มได้อย่างเดียว */
  history: CapaHistoryEntry[]
  createdAt: string
  updatedAt: string
}

// ---------- ปัญหาเดียวกัน ----------

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

/** ประเภทของเสีย + สินค้า/ชิ้นส่วน ไม่สนตัวพิมพ์เล็กใหญ่และช่องว่าง */
export const problemKey = (ncr: Pick<Ncr, 'defectType' | 'product'>): string =>
  `${tidy(ncr.defectType).toLocaleLowerCase('th')}\n${tidy(ncr.product).toLocaleLowerCase('th')}`

/** "รอยขีดข่วนหรือผิวไม่สวย · ฝาครอบ A-120" */
export const problemText = (ncr: Pick<Ncr, 'defectType' | 'product'>): string => `${tidy(ncr.defectType)} · ${tidy(ncr.product)}`

const byFound = (a: Ncr, b: Ncr) => a.foundOn.localeCompare(b.foundOn) || a.createdAt.localeCompare(b.createdAt)

export const isCapaActive = (capa: Pick<Capa, 'status'>): boolean => capa.status === 'analysis' || capa.status === 'action' || capa.status === 'verify'

/** NCR ที่ผูกไว้ ตามลำดับที่ผูก */
export function linkedNcrs(capa: Pick<Capa, 'ncrIds'>, ncrs: Ncr[]): Ncr[] {
  const byId = new Map(ncrs.map((n) => [n.id, n]))
  return capa.ncrIds.map((id) => byId.get(id)).filter((n): n is Ncr => n !== undefined)
}

export interface Problem {
  key: string
  text: string
}

/** ปัญหาที่ CAPA ดูแล: ของ NCR ทุกใบที่ผูกไว้ ไม่ซ้ำ ตามลำดับที่ผูก */
export function capaProblems(capa: Pick<Capa, 'ncrIds'>, ncrs: Ncr[]): Problem[] {
  const seen = new Map<string, string>()
  for (const n of linkedNcrs(capa, ncrs)) {
    const key = problemKey(n)
    if (!seen.has(key)) seen.set(key, problemText(n))
  }
  return [...seen].map(([key, text]) => ({ key, text }))
}

/** CAPA ที่ NCR ใบนี้อยู่ (ไม่นับที่ยกเลิก) */
export const capaOfNcr = (capas: Capa[], ncrId: string): Capa | undefined =>
  capas.find((c) => c.status !== 'cancelled' && c.ncrIds.includes(ncrId))

// ---------- งานแก้ไขเสร็จครบ ----------

const liveActions = (capa: Pick<Capa, 'actions'>) => capa.actions.filter((a) => !a.cancelled)

/** วันที่ติ๊กงานล่าสุด เมื่อทุกงานที่ไม่ยกเลิกเสร็จแล้ว (อย่างน้อย 1 งาน) */
function allDoneOn(capa: Pick<Capa, 'actions'>): DateKey | null {
  const live = liveActions(capa)
  if (!live.length || live.some((a) => a.doneOn === null)) return null
  return live.map((a) => a.doneOn as DateKey).sort().at(-1) ?? null
}

/** งานเสร็จครบ = รอตรวจผล — ถ้าตรวจแล้วไม่ได้ผล ต้องมีงานที่เสร็จตั้งแต่วันนั้นก่อน (แก้ข้อความงานเดิมเฉย ๆ ไม่นับ) */
function workStatus(capa: Pick<Capa, 'actions' | 'checks'>): 'action' | 'verify' {
  const done = allDoneOn(capa)
  if (!done) return 'action'
  const failed = capa.checks.filter((c) => !c.effective).at(-1)
  return failed && done < dateKeyOf(failed.at) ? 'action' : 'verify'
}

/** วันแก้เสร็จ = วันที่ติ๊กงานสุดท้าย (มีเมื่อรอตรวจผลหรือปิดแล้ว) */
export const fixedOn = (capa: Capa): DateKey | null => (capa.status === 'verify' || capa.status === 'closed' ? allDoneOn(capa) : null)

/** วันที่ครบเวลาเฝ้าดูหลังแก้เสร็จ ควรตรวจผลตั้งแต่วันนี้ */
export function verifyFrom(capa: Capa): DateKey | null {
  const fixed = fixedOn(capa)
  return fixed ? addDays(fixed, VERIFY_AFTER_DAYS) : null
}

/** วันที่ปิด (ผลตรวจที่ได้ผลครั้งล่าสุด) */
export function closedOn(capa: Capa): DateKey | null {
  const last = capa.checks.at(-1)
  return capa.status === 'closed' && last ? dateKeyOf(last.at) : null
}

export const causeDue = (capa: Pick<Capa, 'createdAt'>): DateKey => addDays(dateKeyOf(capa.createdAt), CAUSE_DUE_DAYS)

export const rootCauseOf = (capa: Pick<Capa, 'rootCause'>): string | null => capa.rootCause?.whys.at(-1) ?? null

export const isLate = (a: CapaAction, today: DateKey): boolean => !a.cancelled && a.doneOn === null && a.due < today

// ---------- การเปลี่ยนสถานะ ----------

export type CapaStep = 'link' | 'cause' | 'add' | 'edit' | 'tick' | 'drop' | 'check' | 'cancel' | 'reopen'

const ALLOWED: Record<CapaStatus, CapaStep[]> = {
  analysis: ['link', 'cause', 'cancel'],
  action: ['link', 'cause', 'add', 'edit', 'tick', 'drop', 'cancel'],
  verify: ['link', 'cause', 'add', 'edit', 'tick', 'drop', 'check', 'cancel'],
  closed: ['reopen'],
  cancelled: ['reopen'],
}

export const canCapa = (capa: Pick<Capa, 'status'>, step: CapaStep): boolean => ALLOWED[capa.status].includes(step)

function assertCan(capa: Capa, step: CapaStep): void {
  if (!canCapa(capa, step)) throw new Error(`${capa.no}: ทำไม่ได้ในสถานะ "${CAPA_STATUS_LABEL[capa.status]}"`)
}

function withHistory(capa: Capa, now: Date, by: string, action: CapaHistoryAction, text: string): Pick<Capa, 'updatedAt' | 'history'> {
  const at = now.toISOString()
  return { updatedAt: at, history: [...capa.history, { at, by, action, text }] }
}

// ---------- เลขที่และการเปิด ----------

export const capaNoPrefix = (year: number) => `CAPA-${year}-`

/** เลขถัดไปของปีนั้น ต่อจากเลขสูงสุดที่มี (ที่ยกเลิกแล้วก็นับ จึงไม่ถูกใช้ซ้ำ) */
export function nextCapaNo(existing: string[], year: number): string {
  const prefix = capaNoPrefix(year)
  let max = 0
  for (const no of existing) {
    if (!no.startsWith(prefix)) continue
    const n = Number(no.slice(prefix.length))
    if (Number.isInteger(n) && n > max) max = n
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`
}

export function parseOwner(owner: string): Parsed<string, { owner?: string }> {
  return owner.trim() ? { ok: true, value: owner.trim() } : { ok: false, errors: { owner: 'ใส่ชื่อผู้รับผิดชอบ' } }
}

export function openCapa(ncr: Ncr, owner: string, no: string, now: Date, id = newId()): Capa {
  const at = now.toISOString()
  return {
    id,
    no,
    status: 'analysis',
    owner,
    ncrIds: [ncr.id],
    rootCause: null,
    actions: [],
    checks: [],
    cancellation: null,
    history: [{ at, by: owner, action: 'open', text: `เปิดจาก ${ncr.no}: ${problemText(ncr)}` }],
    createdAt: at,
    updatedAt: at,
  }
}

/** ผูก NCR เพิ่ม — ต้องตรวจก่อนว่าใบนั้นไม่ได้อยู่ใน CAPA อื่น (ฐานข้อมูลตรวจซ้ำตอนบันทึก) */
export function linkNcr(capa: Capa, ncr: Ncr, now: Date): Capa {
  assertCan(capa, 'link')
  if (capa.ncrIds.includes(ncr.id)) return capa
  return { ...capa, ncrIds: [...capa.ncrIds, ncr.id], ...withHistory(capa, now, capa.owner, 'link', `ผูก ${ncr.no}: ${problemText(ncr)}`) }
}

// ---------- หาสาเหตุ (5 Why) ----------

export interface CauseFormValues {
  whys: string[]
  by: string
}

export type CauseErrors = Partial<Record<'whys' | 'by', string>>

export function causeFormOf(capa: Pick<Capa, 'rootCause'>, defaultBy: string): CauseFormValues {
  const whys = capa.rootCause?.whys ?? []
  return { whys: [...whys, ...Array<string>(Math.max(0, START_WHYS - whys.length)).fill('')], by: defaultBy }
}

/** ช่องว่างถูกข้าม คำตอบที่เหลือเลื่อนขึ้นมาตามลำดับ */
export function parseCause(v: CauseFormValues): Parsed<{ whys: string[]; by: string }, CauseErrors> {
  const errors: CauseErrors = {}
  const whys = v.whys.map((w) => w.trim()).filter(Boolean)
  if (!whys.length) errors.whys = 'ตอบ "ทำไม" อย่างน้อย 1 ข้อ'
  else if (whys.length > MAX_WHYS) errors.whys = `ตอบได้ไม่เกิน ${MAX_WHYS} ข้อ`
  if (!v.by.trim()) errors.by = 'ใส่ชื่อผู้วิเคราะห์'
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { whys, by: v.by.trim() } }
}

/** "1) … → 2) … → 3) …" */
export const whysText = (whys: string[]): string => whys.map((w, i) => `${i + 1}) ${w}`).join(' → ')

/** บันทึกหรือแก้สาเหตุ ถ้าไม่มีอะไรเปลี่ยนคืนตัวเดิม; บันทึกครั้งแรกแล้วไปขั้นกำลังแก้ไข */
export function saveCause(capa: Capa, v: { whys: string[]; by: string }, now: Date): Capa {
  assertCan(capa, 'cause')
  const before = capa.rootCause
  if (before && before.whys.length === v.whys.length && before.whys.every((w, i) => w === v.whys[i])) return capa
  return {
    ...capa,
    status: capa.status === 'analysis' ? 'action' : capa.status,
    rootCause: { whys: v.whys, by: v.by, at: now.toISOString() },
    ...withHistory(capa, now, v.by, 'cause', `${before ? 'แก้สาเหตุ' : 'บันทึกสาเหตุ'}: ${whysText(v.whys)}`),
  }
}

// ---------- งานแก้ไข (จดแล้วติ๊ก) ----------

export interface ActionFormValues {
  text: string
  owner: string
  due: string
}

export type ActionErrors = Partial<Record<keyof ActionFormValues, string>>

export interface ActionInput {
  text: string
  owner: string
  due: DateKey
}

export const emptyActionForm = (today: DateKey): ActionFormValues => ({ text: '', owner: '', due: addDays(today, ACTION_DUE_DAYS) })

export const actionFormOf = (a: CapaAction): ActionFormValues => ({ text: a.text, owner: a.owner, due: a.due })

/** `keepDue` = กำหนดเดิมของงานที่แก้ (งานที่เลยกำหนดแล้วแก้ข้อความได้โดยไม่ต้องเลื่อนกำหนด) */
export function parseAction(v: ActionFormValues, today: DateKey, keepDue?: DateKey): Parsed<ActionInput, ActionErrors> {
  const errors: ActionErrors = {}
  if (!v.text.trim()) errors.text = 'บอกว่าจะทำอะไร'
  if (!v.owner.trim()) errors.owner = 'ใส่ชื่อคนทำ'
  if (!isDateKey(v.due)) errors.due = 'เลือกวันกำหนดเสร็จ'
  else if (v.due < today && v.due !== keepDue) errors.due = 'กำหนดเสร็จต้องไม่ก่อนวันนี้'
  if (Object.keys(errors).length) return { ok: false, errors }
  return { ok: true, value: { text: v.text.trim(), owner: v.owner.trim(), due: v.due } }
}

/** คำนวณสถานะใหม่หลังงานเปลี่ยน แล้วบอกในประวัติถ้าสถานะเปลี่ยน */
function afterWork(capa: Capa, next: Capa, now: Date, by: string, action: CapaHistoryAction, text: string): Capa {
  const status = workStatus(next)
  const note = status === capa.status ? '' : status === 'verify' ? ' · แก้ไขครบทุกงาน รอตรวจผล' : ' · กลับไปกำลังแก้ไข'
  return { ...next, status, ...withHistory(capa, now, by, action, text + note) }
}

function findAction(capa: Capa, id: string): CapaAction {
  const action = capa.actions.find((a) => a.id === id)
  if (!action || action.cancelled) throw new Error(`${capa.no}: ไม่พบงานนี้หรืองานถูกยกเลิกแล้ว`)
  return action
}

const replaceAction = (capa: Capa, action: CapaAction): CapaAction[] => capa.actions.map((a) => (a.id === action.id ? action : a))

export function addAction(capa: Capa, v: ActionInput, now: Date, id = newId()): Capa {
  assertCan(capa, 'add')
  const action: CapaAction = { id, text: v.text, owner: v.owner, due: v.due, doneOn: null, cancelled: false }
  return afterWork(capa, { ...capa, actions: [...capa.actions, action] }, now, capa.owner, 'add', `เพิ่มงาน: ${v.text} — ${v.owner} เสร็จภายใน ${formatDate(v.due)}`)
}

/** แก้ข้อความ คนทำ หรือกำหนด ถ้าไม่มีอะไรเปลี่ยนคืนตัวเดิม */
export function editAction(capa: Capa, id: string, v: ActionInput, now: Date): Capa {
  assertCan(capa, 'edit')
  const before = findAction(capa, id)
  const changes = [
    before.text !== v.text && `ทำอะไร: ${before.text} → ${v.text}`,
    before.owner !== v.owner && `ใครทำ: ${before.owner} → ${v.owner}`,
    before.due !== v.due && `เสร็จภายใน: ${formatDate(before.due)} → ${formatDate(v.due)}`,
  ].filter((c): c is string => typeof c === 'string')
  if (!changes.length) return capa
  const next = { ...capa, actions: replaceAction(capa, { ...before, ...v }) }
  return afterWork(capa, next, now, capa.owner, 'edit', `แก้งาน "${before.text}": ${changes.join(' · ')}`)
}

/** ติ๊ก = เสร็จวันนี้ ติ๊กซ้ำ = ยกเลิกการติ๊ก — ชื่อในประวัติเป็นคนทำงานนั้น */
export function tickAction(capa: Capa, id: string, now: Date): Capa {
  assertCan(capa, 'tick')
  const action = findAction(capa, id)
  const doneOn = action.doneOn ? null : toDateKey(now)
  const next = { ...capa, actions: replaceAction(capa, { ...action, doneOn }) }
  return afterWork(capa, next, now, action.owner, doneOn ? 'done' : 'undo', `${doneOn ? 'เสร็จ' : 'ยกเลิกการติ๊ก'}: ${action.text}`)
}

/** ยกเลิกงาน: ยังอยู่ในรายการแบบขีดฆ่า */
export function dropAction(capa: Capa, id: string, now: Date): Capa {
  assertCan(capa, 'drop')
  const action = findAction(capa, id)
  const next = { ...capa, actions: replaceAction(capa, { ...action, cancelled: true }) }
  return afterWork(capa, next, now, capa.owner, 'drop', `ยกเลิกงาน: ${action.text}`)
}

// ---------- ตรวจประสิทธิผล ----------

/** NCR ปัญหาเดียวกับ CAPA ที่พบหลังวันแก้เสร็จจนถึง `today` (ไม่นับใบที่ยกเลิก) เก่าสุดก่อน */
export function recurrencesAfterFix(capa: Capa, ncrs: Ncr[], today: DateKey): Ncr[] {
  const fixed = fixedOn(capa)
  if (!fixed) return []
  const keys = new Set(capaProblems(capa, ncrs).map((p) => p.key))
  return ncrs.filter((n) => n.status !== 'cancelled' && n.foundOn > fixed && n.foundOn <= today && keys.has(problemKey(n))).sort(byFound)
}

/** ข้อความที่แอปนับให้ตอนตรวจผล และเก็บไว้กับผลตรวจ */
export function findingText(capa: Capa, ncrs: Ncr[], today: DateKey): string {
  const fixed = fixedOn(capa)
  if (!fixed) return ''
  const again = recurrencesAfterFix(capa, ncrs, today)
  const since = `หลังแก้เสร็จ (${formatDate(fixed)})`
  return again.length
    ? `พบซ้ำ ${again.length} ครั้ง${since}: ${again.map((n) => n.no).join(', ')}`
    : `ไม่พบซ้ำใน ${daysBetween(fixed, today)} วัน${since}`
}

export interface CheckFormValues {
  effective: boolean | null
  note: string
  by: string
}

export type CheckErrors = Partial<Record<'effective' | 'note' | 'by', string>>

/** `recurred` = มี NCR ปัญหาเดียวกันหลังแก้เสร็จ */
export function parseCheck(v: CheckFormValues, recurred: boolean): Parsed<{ effective: boolean; note: string; by: string }, CheckErrors> {
  const errors: CheckErrors = {}
  if (v.effective === null) errors.effective = 'เลือกผลตรวจ'
  else if (!v.note.trim()) {
    if (!v.effective) errors.note = 'บอกว่าทำไมยังไม่ได้ผล'
    else if (recurred) errors.note = 'มีของเสียซ้ำหลังแก้ — บอกเหตุผลที่ยังถือว่าได้ผล'
  }
  if (!v.by.trim()) errors.by = 'ใส่ชื่อผู้ตรวจผล'
  if (Object.keys(errors).length || v.effective === null) return { ok: false, errors }
  return { ok: true, value: { effective: v.effective, note: v.note.trim(), by: v.by.trim() } }
}

/** ได้ผล = ปิด; ไม่ได้ผล = กลับไปกำลังแก้ไข (ต้องมีงานใหม่ที่เสร็จก่อนจึงรอตรวจผลอีกครั้ง) */
export function checkCapa(capa: Capa, v: { effective: boolean; note: string; by: string }, finding: string, now: Date): Capa {
  assertCan(capa, 'check')
  const check: EffectivenessCheck = { effective: v.effective, finding, note: v.note, by: v.by, at: now.toISOString() }
  const detail = [finding, v.note].filter(Boolean).join(' · ')
  return {
    ...capa,
    status: v.effective ? 'closed' : 'action',
    checks: [...capa.checks, check],
    ...withHistory(capa, now, v.by, 'check', `ตรวจผล: ${v.effective ? 'ได้ผล ปิด CAPA' : 'ไม่ได้ผล กลับไปแก้ไขเพิ่ม'}${detail ? ` — ${detail}` : ''}`),
  }
}

// ---------- ยกเลิกและเปิดกลับ ----------

export function cancelCapa(capa: Capa, v: ReasonFormValues, now: Date): Capa {
  assertCan(capa, 'cancel')
  return {
    ...capa,
    status: 'cancelled',
    cancellation: { by: v.by, reason: v.reason, at: now.toISOString() },
    ...withHistory(capa, now, v.by, 'cancel', `ยกเลิก: ${v.reason}`),
  }
}

/** กลับไปขั้นที่ข้อมูลบอก: ยังไม่มีสาเหตุ = หาสาเหตุ, งานเสร็จครบ = รอตรวจผล, นอกนั้น = กำลังแก้ไข */
export function reopenCapa(capa: Capa, v: ReasonFormValues, now: Date): Capa {
  assertCan(capa, 'reopen')
  const status: CapaStatus = capa.rootCause ? workStatus(capa) : 'analysis'
  return {
    ...capa,
    status,
    cancellation: null,
    ...withHistory(capa, now, v.by, 'reopen', `เปิดกลับเป็น "${CAPA_STATUS_LABEL[status]}": ${v.reason}`),
  }
}

// ---------- ขั้นถัดไปและรายการ ----------

export type Tone = 'danger' | 'warn' | null

export interface CapaNext {
  text: string
  /** danger = เกินกำหนดหรือเกิดซ้ำ, warn = ถึงเวลาต้องทำ */
  tone: Tone
  /** วันที่ต้องทำถัดไป ใช้เรียงรายการ */
  date: DateKey | null
}

export function capaNext(capa: Capa, ncrs: Ncr[], today: DateKey): CapaNext {
  if (capa.status === 'analysis') {
    const due = causeDue(capa)
    return today > due
      ? { text: `เกินกำหนดหาสาเหตุ ${CAUSE_DUE_DAYS} วัน`, tone: 'danger', date: due }
      : { text: `หาสาเหตุภายใน ${formatDate(due)}`, tone: null, date: due }
  }
  if (capa.status === 'action') {
    const live = liveActions(capa)
    const open = live.filter((a) => a.doneOn === null)
    if (!open.length) {
      return capa.checks.length ? { text: 'ไม่ได้ผล — ต้องเพิ่มงานแก้ไข', tone: 'warn', date: null } : { text: 'ต้องจดงานแก้ไข', tone: null, date: null }
    }
    const next = open.map((a) => a.due).sort()[0]
    const late = open.filter((a) => a.due < today).length
    const progress = `เสร็จ ${live.length - open.length}/${live.length}`
    return late
      ? { text: `งานเลยกำหนด ${late} งาน · ${progress}`, tone: 'danger', date: next }
      : { text: `งาน${progress} · ถัดไป ${formatDate(next)}`, tone: null, date: next }
  }
  if (capa.status === 'verify') {
    const from = verifyFrom(capa) as DateKey
    const again = recurrencesAfterFix(capa, ncrs, today).length
    if (again) return { text: `เกิดซ้ำหลังแก้ ${again} ครั้ง`, tone: 'danger', date: from }
    if (today >= from) return { text: 'ถึงเวลาตรวจผล', tone: 'warn', date: from }
    return { text: `ตรวจผลได้ ${formatDate(from)}`, tone: null, date: from }
  }
  if (capa.status === 'closed') return { text: `ปิดเมื่อ ${formatDate(closedOn(capa) ?? dateKeyOf(capa.updatedAt))}`, tone: null, date: null }
  return { text: 'ยกเลิกแล้ว', tone: null, date: null }
}

export type CapaTab = 'active' | 'closed' | 'all'

export const CAPA_TABS: { value: CapaTab; label: string }[] = [
  { value: 'active', label: 'ค้างอยู่' },
  { value: 'closed', label: 'ปิดแล้ว' },
  { value: 'all', label: 'ทั้งหมด' },
]

const TONE_RANK: Record<'danger' | 'warn' | 'none', number> = { danger: 0, warn: 1, none: 2 }

/** ค้างอยู่: ต้องดูแลก่อน (เกินกำหนด/เกิดซ้ำ แล้วถึงเวลาต้องทำ) แล้ววันที่ต้องทำถัดไป; ปิดแล้ว: ปิดล่าสุดก่อน; ทั้งหมด: เปิดล่าสุดก่อน */
export function capaTabItems(capas: Capa[], ncrs: Ncr[], tab: CapaTab, today: DateKey): Capa[] {
  if (tab === 'all') return [...capas].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  if (tab === 'closed') return capas.filter((c) => c.status === 'closed').sort((a, b) => (closedOn(b) ?? '').localeCompare(closedOn(a) ?? '') || b.no.localeCompare(a.no))
  return capas
    .filter(isCapaActive)
    .map((capa) => ({ capa, next: capaNext(capa, ncrs, today) }))
    .sort(
      (a, b) =>
        TONE_RANK[a.next.tone ?? 'none'] - TONE_RANK[b.next.tone ?? 'none'] ||
        (a.next.date ?? '9999').localeCompare(b.next.date ?? '9999') ||
        a.capa.createdAt.localeCompare(b.capa.createdAt),
    )
    .map((x) => x.capa)
}

export function capaTabCounts(capas: Capa[]): Record<CapaTab, number> {
  return { active: capas.filter(isCapaActive).length, closed: capas.filter((c) => c.status === 'closed').length, all: capas.length }
}

// ---------- เตือนเกิดซ้ำ ----------

/** NCR ปัญหาเดียวกันที่พบใน 90 วันจนถึงใบนี้ รวมใบนี้ (ไม่นับใบที่ยกเลิก) เก่าสุดก่อน — ใบนี้เป็นครั้งที่ length */
export function recentSameProblem(ncr: Ncr, ncrs: Ncr[]): Ncr[] {
  const key = problemKey(ncr)
  const from = addDays(ncr.foundOn, -(RECUR_DAYS - 1))
  return ncrs.filter((n) => n.status !== 'cancelled' && n.foundOn >= from && byFound(n, ncr) <= 0 && problemKey(n) === key).sort(byFound)
}

export interface Fix {
  capa: Capa
  fixed: DateKey
}

/** CAPA ที่ไม่ได้ยกเลิกซึ่งดูแลปัญหานี้ */
const coveringCapas = (capas: Capa[], ncrs: Ncr[], key: string): Capa[] =>
  capas.filter((c) => c.status !== 'cancelled' && capaProblems(c, ncrs).some((p) => p.key === key))

/** การแก้เสร็จล่าสุดของปัญหานี้ (ก่อนวัน `before` ถ้าระบุ) */
function latestFix(capas: Capa[], before?: DateKey): Fix | null {
  let latest: Fix | null = null
  for (const capa of capas) {
    const fixed = fixedOn(capa)
    if (fixed && (!before || fixed < before) && (!latest || fixed > latest.fixed)) latest = { capa, fixed }
  }
  return latest
}

export interface NcrCapaInfo {
  /** CAPA ที่ใบนี้อยู่ */
  capa: Capa | null
  /** ปัญหาเดียวกันใน 90 วันจนถึงใบนี้ รวมใบนี้ */
  recent: Ncr[]
  /** CAPA ที่ยังทำอยู่ของปัญหาเดียวกัน (เมื่อใบนี้ยังไม่อยู่ใน CAPA) */
  active: Capa | null
  /** ใบนี้พบหลังวันแก้เสร็จของ CAPA ของปัญหาเดียวกัน */
  afterFix: Fix | null
  /** เหตุที่ควรเปิด CAPA — ว่าง = ไม่แนะนำ */
  reasons: string[]
}

export function ncrCapaInfo(ncr: Ncr, ncrs: Ncr[], capas: Capa[]): NcrCapaInfo {
  const capa = capaOfNcr(capas, ncr.id) ?? null
  const recent = recentSameProblem(ncr, ncrs)
  const covering = coveringCapas(capas, ncrs, problemKey(ncr))
  const afterFix = latestFix(covering, ncr.foundOn)
  const active = capa ? null : (covering.find(isCapaActive) ?? null)
  const reasons: string[] = []
  if (!capa && !active && ncr.status !== 'cancelled') {
    if (afterFix) reasons.push(`เกิดซ้ำหลังแก้ไขใน ${afterFix.capa.no} (แก้เสร็จ ${formatDate(afterFix.fixed)})`)
    if (recent.length >= RECUR_SUGGEST) reasons.push(`พบครั้งที่ ${recent.length} ใน ${RECUR_DAYS} วัน`)
    if (ncr.stage === 'customer') reasons.push('ลูกค้าแจ้ง')
  }
  return { capa, recent, active, afterFix, reasons }
}

export interface RecurringProblem {
  key: string
  text: string
  /** NCR ที่นับ เก่าสุดก่อน */
  ncrs: Ncr[]
  /** เคยแก้เสร็จใน CAPA นี้ — นับเฉพาะใบที่พบหลังวันแก้เสร็จ */
  fixedBy: Fix | null
}

/** ปัญหาที่ไม่มี CAPA ที่ยังทำอยู่ และพบใน 90 วันล่าสุดตั้งแต่ 3 ครั้ง (เคยแก้เสร็จแล้ว: นับหลังวันแก้เสร็จ เตือนตั้งแต่ครั้งแรก) */
export function recurringWithoutCapa(ncrs: Ncr[], capas: Capa[], today: DateKey): RecurringProblem[] {
  const from = addDays(today, -(RECUR_DAYS - 1))
  const groups = new Map<string, Ncr[]>()
  for (const n of ncrs) {
    if (n.status === 'cancelled' || n.foundOn < from || n.foundOn > today) continue
    const key = problemKey(n)
    groups.set(key, [...(groups.get(key) ?? []), n])
  }
  const found: RecurringProblem[] = []
  for (const [key, group] of groups) {
    const covering = coveringCapas(capas, ncrs, key)
    if (covering.some(isCapaActive)) continue
    const fixedBy = latestFix(covering)
    const counted = group.filter((n) => !fixedBy || n.foundOn > fixedBy.fixed).sort(byFound)
    const latest = counted.at(-1)
    if (latest && counted.length >= (fixedBy ? 1 : RECUR_SUGGEST)) found.push({ key, text: problemText(latest), ncrs: counted, fixedBy })
  }
  return found.sort((a, b) => b.ncrs.length - a.ncrs.length || byFound(b.ncrs[b.ncrs.length - 1], a.ncrs[a.ncrs.length - 1]))
}
