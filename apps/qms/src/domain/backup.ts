import { isDateKey, toDateKey } from './dates'
import { DEFAULT_LISTS, type Lists } from './lists'
import {
  isDispositionKind,
  isStage,
  type Cancellation,
  type Closure,
  type Disposition,
  type HistoryAction,
  type HistoryEntry,
  type Ncr,
  type NcrStatus,
} from './ncr'

// ไฟล์สำรอง: JSON ที่มี NCR, รูป และรายการปุ่มเลือก ตรวจทั้งไฟล์ก่อนนำเข้า ผิดตรงไหนก็ไม่แตะข้อมูลเดิม

export const BACKUP_FORMAT = 1
/** iPad อ่านไฟล์ใหญ่กว่านี้แล้วหน่วยความจำอาจไม่พอ */
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024
/** สำรองล่าสุดเกินกี่วันถึงเตือน */
export const BACKUP_STALE_DAYS = 7

export interface Photo {
  id: string
  ncrId: string
  /** data:image/... ย่อขนาดแล้ว */
  dataUrl: string
  createdAt: string
}

export interface Backup {
  app: 'qms'
  format: number
  exportedAt: string
  ncrs: Ncr[]
  photos: Photo[]
  lists: Lists
}

export interface BackupSummary {
  exportedAt: string
  ncrs: number
  active: number
  photos: number
}

export type ParseResult = { ok: true; backup: Backup; summary: BackupSummary } | { ok: false; error: string }

export function makeBackup(ncrs: Ncr[], photos: Photo[], lists: Lists, now: Date): Backup {
  return { app: 'qms', format: BACKUP_FORMAT, exportedAt: now.toISOString(), ncrs, photos, lists }
}

export const backupFileName = (now: Date) => `qms-backup-${toDateKey(now)}.json`

export function summarize(backup: Backup): BackupSummary {
  return {
    exportedAt: backup.exportedAt,
    ncrs: backup.ncrs.length,
    active: backup.ncrs.filter((n) => n.status === 'open' || n.status === 'dispositioned').length,
    photos: backup.photos.length,
  }
}

/** ควรเตือนให้สำรองไหม: มี NCR แล้วแต่ไม่เคยสำรอง หรือสำรองล่าสุดนานเกินไป */
export function backupDue(lastBackupAt: string | null, ncrCount: number, now: Date): boolean {
  if (!ncrCount) return false
  if (!lastBackupAt) return true
  return now.getTime() - new Date(lastBackupAt).getTime() > BACKUP_STALE_DAYS * 86_400_000
}

// ---------- ตรวจ ----------

type Json = Record<string, unknown>

class BackupError extends Error {}

const STATUSES: NcrStatus[] = ['open', 'dispositioned', 'closed', 'cancelled']
const ACTIONS: HistoryAction[] = ['create', 'edit', 'decide', 'close', 'cancel', 'reopen']

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const isName = (v: unknown): v is string => isText(v) && v.trim() !== ''
const isTime = (v: unknown): v is string => isText(v) && !Number.isNaN(Date.parse(v))
const isQty = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
const toIso = (v: string) => new Date(v).toISOString()

function need(ok: boolean, what: string): asserts ok {
  if (!ok) throw new BackupError(what)
}

function parseDisposition(raw: unknown, ncrQty: number): Disposition | null {
  if (raw === null) return null
  need(isObject(raw) && Array.isArray(raw.lines) && raw.lines.length > 0, 'การตัดสิน')
  const lines = raw.lines.map((line: unknown) => {
    need(isObject(line) && isDispositionKind(line.kind) && isQty(line.qty), 'แบบการตัดสิน')
    return { kind: line.kind, qty: line.qty }
  })
  const sum = Math.round(lines.reduce((s, l) => s + l.qty, 0) * 1000) / 1000
  need(sum === ncrQty, 'จำนวนรวมของการตัดสินไม่เท่ากับจำนวนของเสีย')
  need(isName(raw.by) && isTime(raw.at), 'ผู้ตัดสิน')
  const approvedBy = isName(raw.approvedBy) ? raw.approvedBy : null
  need(!lines.some((l) => l.kind === 'use-as-is') || approvedBy !== null, 'ใช้ตามสภาพแต่ไม่มีผู้อนุมัติ')
  return { lines, by: raw.by, approvedBy, note: isText(raw.note) ? raw.note : '', at: toIso(raw.at) }
}

function parseClosure(raw: unknown): Closure | null {
  if (raw === null) return null
  need(isObject(raw) && isName(raw.by) && isName(raw.note) && isTime(raw.at), 'การปิด')
  return { by: raw.by, note: raw.note, at: toIso(raw.at) }
}

function parseCancellation(raw: unknown): Cancellation | null {
  if (raw === null) return null
  need(isObject(raw) && isName(raw.by) && isName(raw.reason) && isTime(raw.at), 'การยกเลิก')
  return { by: raw.by, reason: raw.reason, at: toIso(raw.at) }
}

function parseHistory(raw: unknown): HistoryEntry {
  need(isObject(raw) && isTime(raw.at) && isText(raw.by) && ACTIONS.includes(raw.action as HistoryAction) && isText(raw.text), 'ประวัติ')
  return { at: toIso(raw.at), by: raw.by, action: raw.action as HistoryAction, text: raw.text }
}

function parseNcr(raw: unknown): Ncr {
  need(isObject(raw), 'ไม่ใช่ข้อมูล NCR')
  const r = raw
  need(isName(r.id) && isName(r.no), 'ไม่มีเลขที่')
  try {
    need(STATUSES.includes(r.status as NcrStatus), 'สถานะ')
    need(isDateKey(r.foundOn), 'วันที่พบ')
    need(isStage(r.stage), 'พบที่')
    need(isName(r.origin) && isName(r.product) && isName(r.defectType) && isName(r.unit) && isName(r.reportedBy), 'ช่องบังคับ')
    need(isQty(r.qty), 'จำนวน')
    need(isTime(r.createdAt) && isTime(r.updatedAt), 'เวลา')
    need(Array.isArray(r.photoIds) && r.photoIds.every(isName), 'รูป')
    need(Array.isArray(r.history) && r.history.length > 0, 'ประวัติ')
    const ncr: Ncr = {
      id: r.id,
      no: r.no,
      status: r.status as NcrStatus,
      foundOn: r.foundOn,
      stage: r.stage,
      origin: r.origin,
      product: r.product,
      lot: isText(r.lot) ? r.lot : '',
      defectType: r.defectType,
      qty: r.qty,
      unit: r.unit,
      description: isText(r.description) ? r.description : '',
      containment: isText(r.containment) ? r.containment : '',
      reportedBy: r.reportedBy,
      photoIds: r.photoIds,
      disposition: parseDisposition(r.disposition ?? null, r.qty),
      closure: parseClosure(r.closure ?? null),
      cancellation: parseCancellation(r.cancellation ?? null),
      history: r.history.map(parseHistory),
      createdAt: toIso(r.createdAt),
      updatedAt: toIso(r.updatedAt),
    }
    // สถานะต้องตรงกับข้อมูล ไม่เช่นนั้นหน้าจอจะแสดงผิด
    need(ncr.status === 'open' || ncr.status === 'cancelled' || ncr.disposition !== null, 'รอปิดหรือปิดแล้วแต่ไม่มีการตัดสิน')
    need(ncr.status !== 'closed' || ncr.closure !== null, 'ปิดแล้วแต่ไม่มีข้อมูลการปิด')
    need(ncr.status !== 'cancelled' || ncr.cancellation !== null, 'ยกเลิกแต่ไม่มีเหตุผล')
    return ncr
  } catch (e) {
    if (e instanceof BackupError) throw new BackupError(`${r.no}: ${e.message}`)
    throw e
  }
}

function parsePhoto(raw: unknown): Photo {
  need(isObject(raw) && isName(raw.id) && isName(raw.ncrId) && isTime(raw.createdAt), 'รูป')
  need(isText(raw.dataUrl) && raw.dataUrl.startsWith('data:image/'), 'รูปไม่ใช่ไฟล์ภาพ')
  return { id: raw.id, ncrId: raw.ncrId, dataUrl: raw.dataUrl, createdAt: toIso(raw.createdAt) }
}

function parseLists(raw: unknown): Lists {
  if (!isObject(raw)) return DEFAULT_LISTS
  const names = (v: unknown) => (Array.isArray(v) ? v.filter(isName) : null)
  return {
    defectTypes: names(raw.defectTypes) ?? DEFAULT_LISTS.defectTypes,
    people: names(raw.people) ?? [],
    lastStage: isStage(raw.lastStage) ? raw.lastStage : null,
  }
}

const unique = (values: string[]) => new Set(values).size === values.length

export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'ไฟล์ใหญ่เกินไป (เกิน 100 MB)' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'ไม่ใช่ไฟล์ JSON — เลือกไฟล์ที่ได้จาก "สำรองข้อมูล" ของแอปนี้' }
  }
  if (!isObject(raw) || raw.app !== 'qms') return { ok: false, error: 'ไม่ใช่ไฟล์สำรองของ QMS' }
  if (typeof raw.format !== 'number' || raw.format > BACKUP_FORMAT) {
    return { ok: false, error: 'ไฟล์มาจากแอปรุ่นใหม่กว่า — อัปเดตแอปก่อนนำเข้า' }
  }
  try {
    need(isTime(raw.exportedAt), 'เวลาที่สำรอง')
    need(Array.isArray(raw.ncrs) && Array.isArray(raw.photos), 'ไม่มีรายการ NCR หรือรูป')
    const ncrs = raw.ncrs.map(parseNcr)
    const photos = raw.photos.map(parsePhoto)
    need(unique(ncrs.map((n) => n.id)) && unique(ncrs.map((n) => n.no)), 'มี NCR ซ้ำกัน')
    need(unique(photos.map((p) => p.id)), 'มีรูปซ้ำกัน')
    const photoOwner = new Map(photos.map((p) => [p.id, p.ncrId]))
    for (const ncr of ncrs) {
      need(ncr.photoIds.every((id) => photoOwner.get(id) === ncr.id), `${ncr.no}: รูปในไฟล์ไม่ครบ`)
    }
    const ids = new Set(ncrs.map((n) => n.id))
    need(photos.every((p) => ids.has(p.ncrId)), 'มีรูปที่ไม่มี NCR เจ้าของ')
    const backup: Backup = { app: 'qms', format: BACKUP_FORMAT, exportedAt: toIso(raw.exportedAt), ncrs, photos, lists: parseLists(raw.lists) }
    return { ok: true, backup, summary: summarize(backup) }
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, error: `ไฟล์ไม่สมบูรณ์: ${e.message}` }
    throw e
  }
}
