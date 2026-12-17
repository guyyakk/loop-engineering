import { describe, expect, it } from 'vitest'
import { backupDue, backupFileName, makeBackup, parseBackup, type Photo } from './backup'
import { addAction, openCapa, saveCause, tickAction, type Capa } from './capa'
import { demoData } from './demo'
import { DEFAULT_LISTS } from './lists'
import { closeNcr, createNcr, decide, type Ncr, type NcrDraft } from './ncr'

const now = new Date(2026, 11, 3, 9)

const draft: NcrDraft = {
  foundOn: '2026-12-01',
  stage: 'in-process',
  origin: 'ไลน์ปั๊ม 2',
  product: 'ฝาครอบ A-120',
  lot: '',
  defectType: 'รอยขีดข่วนหรือผิวไม่สวย',
  qty: 10,
  unit: 'ชิ้น',
  description: '',
  containment: '',
  reportedBy: 'อนันต์',
}

const photo: Photo = { id: 'p1', ncrId: 'n1', dataUrl: 'data:image/jpeg;base64,AAAA', createdAt: now.toISOString() }
const open = createNcr(draft, 'NCR-2026-0001', ['p1'], now, 'n1')
const closed = closeNcr(
  decide(createNcr(draft, 'NCR-2026-0002', [], now, 'n2'), { lines: [{ kind: 'rework', qty: 10 }], by: 'วิภา', approvedBy: null, note: '' }, now),
  { by: 'วิภา', note: 'ผ่าน' },
  now,
)
const lists = { ...DEFAULT_LISTS, people: ['วิภา'] }
// CAPA ที่รอตรวจผล: มีสาเหตุและงานที่เสร็จแล้ว
const capa: Capa = tickAction(
  addAction(saveCause(openCapa(closed, 'วิภา', 'CAPA-2026-0001', now, 'c1'), { whys: ['ก', 'ข'], by: 'วิภา' }, now), { text: 'แก้', owner: 'สมชาย', due: '2026-12-05' }, now, 'a1'),
  'a1',
  now,
)

const fileOf = (patch: Record<string, unknown> = {}) =>
  JSON.stringify({ ...makeBackup({ ncrs: [open, closed], photos: [photo], capas: [capa], lists }, now), ...patch })
const withNcr = (change: (ncr: Record<string, unknown>) => void) => {
  const raw = JSON.parse(fileOf())
  change(raw.ncrs[1])
  return JSON.stringify(raw)
}
const withCapa = (change: (capa: Record<string, unknown> & Capa) => void) => {
  const raw = JSON.parse(fileOf())
  change(raw.capas[0])
  return JSON.stringify(raw)
}
const errorOf = (text: string) => {
  const result = parseBackup(text)
  return result.ok ? null : result.error
}

describe('backup file', () => {
  it('round-trips NCRs, photos, CAPAs and lists', () => {
    const result = parseBackup(fileOf())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.backup.format).toBe(2)
    expect(result.backup.ncrs).toEqual([open, closed])
    expect(result.backup.photos).toEqual([photo])
    expect(result.backup.capas).toEqual([capa])
    expect(result.backup.lists).toEqual(lists)
    expect(result.summary).toEqual({ exportedAt: now.toISOString(), ncrs: 2, active: 1, photos: 1, capas: 1 })
    expect(backupFileName(now)).toBe('qms-backup-2026-12-03.json')
  })

  it('accepts the demo data, which is built by the same rules as the app', () => {
    const demo = demoData(now)
    const result = parseBackup(JSON.stringify(makeBackup(demo, now)))
    expect(result.ok && [result.summary.ncrs, result.summary.capas]).toEqual([demo.ncrs.length, demo.capas.length])
  })

  it('still imports files from before CAPA (format 1)', () => {
    const result = parseBackup(fileOf({ format: 1, capas: undefined }))
    expect(result.ok && result.backup.capas).toEqual([])
    expect(errorOf(fileOf({ capas: undefined }))).toBe('ไฟล์ไม่สมบูรณ์: ไม่มีรายการ CAPA')
  })

  it('rejects CAPAs that break the rules of the app', () => {
    expect(errorOf(withCapa((c) => (c.ncrIds = ['nobody'])))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: ผูก NCR ที่ไม่มีในไฟล์')
    expect(errorOf(withCapa((c) => (c.actions[0].doneOn = null)))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: งานแก้ไขยังไม่เสร็จครบ')
    expect(errorOf(withCapa((c) => (c.status = 'closed')))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: ปิดแล้วแต่ไม่มีผลตรวจที่ได้ผล')
    expect(errorOf(withCapa((c) => (c.status = 'analysis')))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: ยังหาสาเหตุแต่มีสาเหตุหรืองานแก้ไขแล้ว')
    expect(errorOf(withCapa((c) => (c.status = 'cancelled')))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: ยกเลิกแต่ไม่มีเหตุผล')
    expect(errorOf(withCapa((c) => (c.rootCause = { whys: [], by: 'วิภา', at: now.toISOString() })))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: สาเหตุ')
    expect(errorOf(withCapa((c) => ((c.history[0] as { action: string }).action = 'delete')))).toBe('ไฟล์ไม่สมบูรณ์: CAPA-2026-0001: ประวัติ')
    expect(errorOf(fileOf({ capas: [capa, capa] }))).toBe('ไฟล์ไม่สมบูรณ์: มี CAPA ซ้ำกัน')
    expect(errorOf(fileOf({ capas: [capa, { ...capa, id: 'c2', no: 'CAPA-2026-0002' }] }))).toBe(
      'ไฟล์ไม่สมบูรณ์: NCR-2026-0002 อยู่ในหลาย CAPA (CAPA-2026-0001, CAPA-2026-0002)',
    )
  })

  it('rejects files that are not QMS backups', () => {
    expect(errorOf('ไม่ใช่ json')).toBe('ไม่ใช่ไฟล์ JSON — เลือกไฟล์ที่ได้จาก "สำรองข้อมูล" ของแอปนี้')
    expect(errorOf(JSON.stringify({ app: 'openloops', format: 2 }))).toBe('ไม่ใช่ไฟล์สำรองของ QMS')
    expect(errorOf(fileOf({ format: 99 }))).toBe('ไฟล์มาจากแอปรุ่นใหม่กว่า — อัปเดตแอปก่อนนำเข้า')
  })

  it('rejects files whose photos do not match their NCRs', () => {
    expect(errorOf(fileOf({ photos: [] }))).toBe('ไฟล์ไม่สมบูรณ์: NCR-2026-0001: รูปในไฟล์ไม่ครบ')
    expect(errorOf(fileOf({ photos: [photo, { ...photo, id: 'p2', ncrId: 'nobody' }] }))).toBe('ไฟล์ไม่สมบูรณ์: มีรูปที่ไม่มี NCR เจ้าของ')
    expect(errorOf(fileOf({ photos: [{ ...photo, dataUrl: 'javascript:alert(1)' }] }))).toBe('ไฟล์ไม่สมบูรณ์: รูปไม่ใช่ไฟล์ภาพ')
  })

  it('rejects NCRs that break the rules of the app', () => {
    expect(errorOf(fileOf({ ncrs: [open, { ...closed, id: 'n1' }] }))).toBe('ไฟล์ไม่สมบูรณ์: มี NCR ซ้ำกัน')
    expect(errorOf(withNcr((n) => (n.closure = null)))).toBe('ไฟล์ไม่สมบูรณ์: NCR-2026-0002: ปิดแล้วแต่ไม่มีข้อมูลการปิด')
    expect(errorOf(withNcr((n) => (n.status = 'done')))).toBe('ไฟล์ไม่สมบูรณ์: NCR-2026-0002: สถานะ')
    expect(errorOf(withNcr((n) => ((n.disposition as Ncr['disposition'])!.lines[0].qty = 9)))).toBe(
      'ไฟล์ไม่สมบูรณ์: NCR-2026-0002: จำนวนรวมของการตัดสินไม่เท่ากับจำนวนของเสีย',
    )
    expect(errorOf(withNcr((n) => ((n.disposition as Ncr['disposition'])!.lines[0].kind = 'use-as-is')))).toBe(
      'ไฟล์ไม่สมบูรณ์: NCR-2026-0002: ใช้ตามสภาพแต่ไม่มีผู้อนุมัติ',
    )
    expect(errorOf(withNcr((n) => (n.history = [])))).toBe('ไฟล์ไม่สมบูรณ์: NCR-2026-0002: ประวัติ')
  })

  it('fills missing lists with defaults', () => {
    const result = parseBackup(fileOf({ lists: undefined }))
    expect(result.ok && result.backup.lists).toEqual(DEFAULT_LISTS)
  })
})

describe('backupDue', () => {
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

  it('reminds when there are NCRs that were never or not recently backed up', () => {
    expect(backupDue(null, 0, now)).toBe(false)
    expect(backupDue(null, 1, now)).toBe(true)
    expect(backupDue(daysAgo(8), 5, now)).toBe(true)
    expect(backupDue(daysAgo(2), 5, now)).toBe(false)
  })
})
