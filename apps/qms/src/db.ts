import Dexie, { type EntityTable, type Table } from 'dexie'
import type { Backup, Photo } from './domain/backup'
import { DEMO_VERSION, demoData } from './domain/demo'
import { newId } from './domain/id'
import { DEFAULT_LISTS, rememberUse, type Lists } from './domain/lists'
import { createNcr, ncrNoPrefix, nextNcrNo, type Ncr, type NcrDraft } from './domain/ncr'

// ข้อมูลทั้งหมดอยู่ใน IndexedDB ของเครื่องนี้ ไม่มี server

interface ListsRow extends Lists {
  key: 'lists'
}

/** ค่าที่อยู่เฉพาะเครื่องนี้ ไม่อยู่ในไฟล์สำรอง */
interface LocalRow {
  key: 'local'
  lastBackupAt: string | null
}

/** มีเฉพาะในฐานข้อมูลตัวอย่าง: ข้อมูลตัวอย่างชุดไหน */
interface DemoRow {
  key: 'demo'
  version: number
}

export type QmsDB = Dexie & {
  ncrs: EntityTable<Ncr, 'id'>
  photos: EntityTable<Photo, 'id'>
  settings: Table<ListsRow | LocalRow | DemoRow, string>
}

export const DEMO_DB = 'qms-demo'

export function openDb(name = 'qms'): QmsDB {
  const db = new Dexie(name) as QmsDB
  db.version(1).stores({ ncrs: 'id, &no, status, createdAt', photos: 'id, ncrId', settings: 'key' })
  return db
}

/** เปิดด้วย ?demo = ฐานข้อมูลตัวอย่างแยกต่างหาก ข้อมูลจริงไม่ถูกแตะ */
export const isDemo = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo')

export const db = openDb(isDemo ? DEMO_DB : 'qms')

// ---------- รายการปุ่มเลือก ----------

export async function getLists(target: QmsDB = db): Promise<Lists> {
  const row = await target.settings.get('lists')
  if (!row || row.key !== 'lists') return DEFAULT_LISTS
  const { key: _key, ...lists } = row
  return { ...DEFAULT_LISTS, ...lists }
}

async function remember(target: QmsDB, use: Parameters<typeof rememberUse>[1]): Promise<void> {
  await target.settings.put({ key: 'lists', ...rememberUse(await getLists(target), use) })
}

// ---------- NCR ----------

export interface NewPhoto {
  id: string
  dataUrl: string
}

/** บันทึก NCR ใหม่พร้อมรูป เลขที่ออกในธุรกรรมเดียวกัน จึงไม่ซ้ำแม้กดบันทึกพร้อมกันหลายหน้าต่าง */
export function addNcr(draft: NcrDraft, photos: NewPhoto[], now: Date, target: QmsDB = db): Promise<Ncr> {
  return target.transaction('rw', target.ncrs, target.photos, target.settings, async () => {
    const year = now.getFullYear()
    const taken = (await target.ncrs.where('no').startsWith(ncrNoPrefix(year)).keys()) as string[]
    const ncr = createNcr(
      draft,
      nextNcrNo(taken, year),
      photos.map((p) => p.id),
      now,
    )
    await target.photos.bulkAdd(photos.map((p) => ({ id: p.id, ncrId: ncr.id, dataUrl: p.dataUrl, createdAt: ncr.createdAt })))
    await target.ncrs.add(ncr)
    await remember(target, { people: [draft.reportedBy], defectType: draft.defectType, stage: draft.stage })
    return ncr
  })
}

/**
 * บันทึก NCR ที่เปลี่ยนแล้ว (ตัดสิน ปิด ยกเลิก เปิดกลับ แก้ไข) พร้อมรูปที่เพิ่ม/ลบ และจำชื่อคนที่ใช้
 * `people` เรียงจากคนที่ใช้ล่าสุด
 */
export function saveNcr(
  ncr: Ncr,
  change: { people: string[]; addPhotos?: NewPhoto[]; removePhotoIds?: string[]; defectType?: string },
  now: Date,
  target: QmsDB = db,
): Promise<void> {
  return target.transaction('rw', target.ncrs, target.photos, target.settings, async () => {
    await target.photos.bulkAdd((change.addPhotos ?? []).map((p) => ({ id: p.id, ncrId: ncr.id, dataUrl: p.dataUrl, createdAt: now.toISOString() })))
    await target.photos.bulkDelete(change.removePhotoIds ?? [])
    await target.ncrs.put(ncr)
    await remember(target, { people: change.people, defectType: change.defectType })
  })
}

export async function getPhotos(ids: string[], target: QmsDB = db): Promise<Photo[]> {
  const rows = await target.photos.bulkGet(ids)
  return rows.filter((p): p is Photo => p !== undefined)
}

export const newPhotoId = newId

// ---------- สำรองและนำเข้า ----------

export async function getLastBackup(target: QmsDB = db): Promise<string | null> {
  const row = await target.settings.get('local')
  return row?.key === 'local' ? row.lastBackupAt : null
}

export async function setLastBackup(at: string, target: QmsDB = db): Promise<void> {
  await target.settings.put({ key: 'local', lastBackupAt: at })
}

export function readAll(target: QmsDB = db): Promise<Pick<Backup, 'ncrs' | 'photos' | 'lists'>> {
  return target.transaction('r', target.ncrs, target.photos, target.settings, async () => ({
    ncrs: await target.ncrs.toArray(),
    photos: await target.photos.toArray(),
    lists: await getLists(target),
  }))
}

/** แทนที่ NCR รูป และรายการปุ่มเลือกทั้งหมดในธุรกรรมเดียว ถ้าพังกลางทางข้อมูลเดิมยังอยู่ครบ (เวลาสำรองล่าสุดของเครื่องไม่ถูกแตะ) */
export function replaceAll(data: Pick<Backup, 'ncrs' | 'photos' | 'lists'>, target: QmsDB = db): Promise<void> {
  return target.transaction('rw', target.ncrs, target.photos, target.settings, async () => {
    await Promise.all([target.ncrs.clear(), target.photos.clear(), target.settings.delete('lists')])
    await target.ncrs.bulkAdd(data.ncrs)
    await target.photos.bulkAdd(data.photos)
    await target.settings.put({ key: 'lists', ...data.lists })
  })
}

/** ล้างแล้วใส่ข้อมูลตัวอย่างใหม่ตามวันนี้ */
export async function resetDemo(now: Date, target: QmsDB = db): Promise<void> {
  await replaceAll(demoData(now), target)
  await target.settings.put({ key: 'demo', version: DEMO_VERSION })
}

/**
 * ฐานข้อมูลตัวอย่างที่ยังว่าง หรือยังเป็นข้อมูลตัวอย่างชุดเก่ากว่าแอปรุ่นนี้ ได้ชุดใหม่อัตโนมัติ
 * (เช่น ชุด 14 ใบของ spec 1 ที่ไม่มีประวัติย้อนหลังให้หน้าภาพรวม) — ใช้กับ ?demo เท่านั้น ข้อมูลจริงไม่เกี่ยว
 */
export async function seedDemoIfNeeded(now: Date, target: QmsDB = db): Promise<boolean> {
  const row = await target.settings.get('demo')
  const current = row?.key === 'demo' && row.version === DEMO_VERSION
  if (current && (await target.ncrs.count()) > 0) return false
  await resetDemo(now, target)
  return true
}

/** ขอให้ browser ไม่ลบข้อมูลทิ้งเองเมื่อพื้นที่เหลือน้อย */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return false
  }
}
