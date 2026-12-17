import Dexie, { type EntityTable, type Table } from 'dexie'
import type { BackupData, Photo } from './domain/backup'
import { capaOfNcr, nextCapaNo, openCapa, type Capa } from './domain/capa'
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
  capas: EntityTable<Capa, 'id'>
  settings: Table<ListsRow | LocalRow | DemoRow, string>
}

export const DEMO_DB = 'qms-demo'

export function openDb(name = 'qms'): QmsDB {
  const db = new Dexie(name) as QmsDB
  db.version(1).stores({ ncrs: 'id, &no, status, createdAt', photos: 'id, ncrId', settings: 'key' })
  // spec 3 เพิ่มตาราง CAPA — เครื่องที่มีข้อมูลรุ่น 1 อัปเกรดเองตอนเปิด NCR และรูปอยู่ครบ
  db.version(2).stores({ capas: 'id, &no, status, createdAt' })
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

// ---------- CAPA ----------

/** เปิด CAPA จาก NCR: เลขที่ออกในธุรกรรมเดียวกัน และตรวจอีกครั้งว่า NCR ใบนี้ยังไม่อยู่ใน CAPA อื่น */
export function addCapa(ncr: Ncr, owner: string, now: Date, target: QmsDB = db): Promise<Capa> {
  return target.transaction('rw', target.capas, target.settings, async () => {
    const all = await target.capas.toArray()
    const taken = capaOfNcr(all, ncr.id)
    if (taken) throw new Error(`${ncr.no} อยู่ใน ${taken.no} แล้ว`)
    const capa = openCapa(
      ncr,
      owner,
      nextCapaNo(
        all.map((c) => c.no),
        now.getFullYear(),
      ),
      now,
    )
    await target.capas.add(capa)
    await remember(target, { people: [owner] })
    return capa
  })
}

/**
 * บันทึก CAPA ที่เปลี่ยนแล้วและจำชื่อคนที่ใช้ — NCR หนึ่งใบอยู่ใน CAPA ที่ไม่ได้ยกเลิกได้ใบเดียว
 * (กันการผูกหรือเปิดกลับที่ชนกับ CAPA อื่น เช่น เปิดกลับ CAPA ที่ยกเลิกไปหลังจาก NCR ของมันมี CAPA ใหม่แล้ว)
 */
export function saveCapa(capa: Capa, people: string[], target: QmsDB = db): Promise<void> {
  return target.transaction('rw', target.capas, target.ncrs, target.settings, async () => {
    if (capa.status !== 'cancelled') {
      const others = (await target.capas.toArray()).filter((c) => c.id !== capa.id)
      for (const id of capa.ncrIds) {
        const taken = capaOfNcr(others, id)
        if (taken) throw new Error(`${(await target.ncrs.get(id))?.no ?? 'NCR'} อยู่ใน ${taken.no} แล้ว`)
      }
    }
    await target.capas.put(capa)
    await remember(target, { people })
  })
}

// ---------- สำรองและนำเข้า ----------

export async function getLastBackup(target: QmsDB = db): Promise<string | null> {
  const row = await target.settings.get('local')
  return row?.key === 'local' ? row.lastBackupAt : null
}

export async function setLastBackup(at: string, target: QmsDB = db): Promise<void> {
  await target.settings.put({ key: 'local', lastBackupAt: at })
}

export function readAll(target: QmsDB = db): Promise<BackupData> {
  return target.transaction('r', target.ncrs, target.photos, target.capas, target.settings, async () => ({
    ncrs: await target.ncrs.toArray(),
    photos: await target.photos.toArray(),
    capas: await target.capas.toArray(),
    lists: await getLists(target),
  }))
}

/** แทนที่ NCR รูป CAPA และรายการปุ่มเลือกทั้งหมดในธุรกรรมเดียว ถ้าพังกลางทางข้อมูลเดิมยังอยู่ครบ (เวลาสำรองล่าสุดของเครื่องไม่ถูกแตะ) */
export function replaceAll(data: BackupData, target: QmsDB = db): Promise<void> {
  return target.transaction('rw', target.ncrs, target.photos, target.capas, target.settings, async () => {
    await Promise.all([target.ncrs.clear(), target.photos.clear(), target.capas.clear(), target.settings.delete('lists')])
    await target.ncrs.bulkAdd(data.ncrs)
    await target.photos.bulkAdd(data.photos)
    await target.capas.bulkAdd(data.capas)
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
 * (เช่น ชุด 14 ใบของ spec 1 ที่ไม่มีประวัติย้อนหลังให้หน้าภาพรวม หรือชุดของ spec 2 ที่ยังไม่มี CAPA) — ใช้กับ ?demo เท่านั้น ข้อมูลจริงไม่เกี่ยว
 */
export async function seedDemoIfNeeded(now: Date, target: QmsDB = db): Promise<boolean> {
  const row = await target.settings.get('demo')
  const current = row?.key === 'demo' && row.version === DEMO_VERSION
  if (current && (await target.ncrs.count()) > 0) return false
  await resetDemo(now, target)
  return true
}

/** ข้อมูลในเครื่องนี้: เก็บถาวร / browser อาจลบเองเมื่อพื้นที่เหลือน้อย / browser ไม่บอก */
export type StorageStatus = 'persisted' | 'best-effort' | 'unknown'

/**
 * ขอให้ browser ไม่ลบข้อมูลทิ้งเองเมื่อพื้นที่เหลือน้อย แล้วบอกผล
 * เรียกตอนเปิดแอป และตอนเปิดหน้าข้อมูล (จึงได้ผลล่าสุดแม้คำขอตอนเปิดแอปยังไม่เสร็จ)
 */
export async function requestPersistentStorage(): Promise<StorageStatus> {
  try {
    const storage = navigator.storage
    if (!storage?.persist || !storage.persisted) return 'unknown'
    return (await storage.persisted()) || (await storage.persist()) ? 'persisted' : 'best-effort'
  } catch {
    return 'unknown'
  }
}
