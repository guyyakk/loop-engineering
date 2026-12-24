import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addCapa,
  addNcr,
  getLastBackup,
  getLists,
  getPhotos,
  openDb,
  readAll,
  replaceAll,
  requestPersistentStorage,
  resetDemo,
  saveCapa,
  saveNcr,
  seedDemoIfNeeded,
  setLastBackup,
} from './db'
import { cancelCapa, linkNcr, reopenCapa } from './domain/capa'
import { DEMO_VERSION, demoData } from './domain/demo'
import { DEFAULT_LISTS } from './domain/lists'
import { closeNcr, createNcr, decide, editNcr, isOverdue, type NcrDraft } from './domain/ncr'

let dbCount = 0
const freshDb = () => openDb(`qms-test-${++dbCount}`)
const now = new Date(2026, 11, 3, 9)

const draft: NcrDraft = {
  foundOn: '2026-12-03',
  stage: 'final',
  origin: 'ไลน์ประกอบ 1',
  product: 'ชุดประกอบ B-45',
  lot: 'B45-01',
  defectType: 'สนิม',
  qty: 60,
  unit: 'ชิ้น',
  description: '',
  containment: '',
  reportedBy: 'มาลี',
}

describe('addNcr', () => {
  it('numbers NCRs in order within a year and restarts in a new year', async () => {
    const db = freshDb()
    const a = await addNcr(draft, [], now, db)
    const b = await addNcr(draft, [], now, db)
    const c = await addNcr(draft, [], new Date(2027, 0, 2), db)
    expect([a.no, b.no, c.no]).toEqual(['NCR-2026-0001', 'NCR-2026-0002', 'NCR-2027-0001'])
  })

  it('never gives two NCRs the same number, even when saved at the same moment', async () => {
    const db = freshDb()
    const saved = await Promise.all(Array.from({ length: 5 }, () => addNcr(draft, [], now, db)))
    expect(new Set(saved.map((n) => n.no)).size).toBe(5)
  })

  it('stores photos separately and remembers the reporter, defect type and stage', async () => {
    const db = freshDb()
    const ncr = await addNcr(draft, [{ id: 'p1', dataUrl: 'data:image/jpeg;base64,AAAA' }], now, db)
    expect(ncr.photoIds).toEqual(['p1'])
    expect(await getPhotos(['p1'], db)).toEqual([{ id: 'p1', ncrId: ncr.id, dataUrl: 'data:image/jpeg;base64,AAAA', createdAt: now.toISOString() }])
    const lists = await getLists(db)
    expect(lists.people).toEqual(['มาลี'])
    expect(lists.defectTypes.at(-1)).toBe('สนิม')
    expect(lists.lastStage).toBe('final')
  })
})

describe('saveNcr', () => {
  it('saves the changed NCR, adds and removes photos and remembers names', async () => {
    const db = freshDb()
    const ncr = await addNcr(draft, [{ id: 'p1', dataUrl: 'data:image/png;base64,AA' }], now, db)
    const edited = editNcr(ncr, draft, ['p2'], 'วิภา', now)
    await saveNcr(edited, { people: ['วิภา'], addPhotos: [{ id: 'p2', dataUrl: 'data:image/png;base64,BB' }], removePhotoIds: ['p1'] }, now, db)
    expect((await getPhotos(['p1', 'p2'], db)).map((p) => p.id)).toEqual(['p2'])

    const decided = decide(edited, { lines: [{ kind: 'use-as-is', qty: 60 }], by: 'สมชาย', approvedBy: 'ประเสริฐ', note: '' }, now)
    await saveNcr(decided, { people: ['สมชาย', 'ประเสริฐ'] }, now, db)
    expect((await db.ncrs.get(ncr.id))?.status).toBe('dispositioned')
    expect((await getLists(db)).people).toEqual(['สมชาย', 'ประเสริฐ', 'วิภา', 'มาลี'])
  })
})

describe('CAPA', () => {
  it('numbers CAPAs within a year, remembers the owner and refuses a second CAPA for the same NCR', async () => {
    const db = freshDb()
    const a = await addNcr(draft, [], now, db)
    const b = await addNcr({ ...draft, product: 'ตลับ C-9' }, [], now, db)
    const first = await addCapa(a, 'วิภา', now, db)
    expect(first.no).toBe('CAPA-2026-0001')
    await expect(addCapa(a, 'สมชาย', now, db)).rejects.toThrow('NCR-2026-0001 อยู่ใน CAPA-2026-0001 แล้ว')
    expect((await addCapa(b, 'สมชาย', new Date(2027, 0, 2), db)).no).toBe('CAPA-2027-0001')
    expect(await db.capas.count()).toBe(2)
    expect((await getLists(db)).people).toEqual(['สมชาย', 'วิภา', 'มาลี'])
  })

  it('never gives two CAPAs the same number, even when opened at the same moment', async () => {
    const db = freshDb()
    const ncrs = await Promise.all(Array.from({ length: 4 }, (_, i) => addNcr({ ...draft, lot: `L${i}` }, [], now, db)))
    const capas = await Promise.all(ncrs.map((n) => addCapa(n, 'วิภา', now, db)))
    expect(new Set(capas.map((c) => c.no)).size).toBe(4)
  })

  it('keeps an NCR in one CAPA when linking or reopening', async () => {
    const db = freshDb()
    const a = await addNcr(draft, [], now, db)
    const b = await addNcr(draft, [], now, db)
    const first = await addCapa(a, 'วิภา', now, db)
    const cancelled = cancelCapa(first, { by: 'วิภา', reason: 'เปิดผิดใบ' }, now)
    await saveCapa(cancelled, ['วิภา'], db)

    // NCR ของ CAPA ที่ยกเลิกแล้วเปิด CAPA ใหม่ได้ แต่เปิดกลับใบเก่าไม่ได้อีก
    const second = await addCapa(a, 'สมชาย', now, db)
    await expect(saveCapa(reopenCapa(cancelled, { by: 'วิภา', reason: 'ยกเลิกผิด' }, now), ['วิภา'], db)).rejects.toThrow(
      'NCR-2026-0001 อยู่ใน CAPA-2026-0002 แล้ว',
    )
    expect((await db.capas.get(first.id))?.status).toBe('cancelled')

    const third = await addCapa(b, 'มาลี', now, db)
    await expect(saveCapa(linkNcr(third, a, now), ['มาลี'], db)).rejects.toThrow('NCR-2026-0001 อยู่ใน CAPA-2026-0002 แล้ว')
    await expect(saveCapa(linkNcr(second, b, now), ['สมชาย'], db)).rejects.toThrow('NCR-2026-0002 อยู่ใน CAPA-2026-0003 แล้ว')
    expect((await db.capas.get(second.id))?.ncrIds).toEqual([a.id])
  })

  it('upgrades a database from before CAPA without touching NCRs or photos', async () => {
    const name = `qms-test-${++dbCount}`
    // ฐานข้อมูลรุ่น 1 แบบที่ spec 1–2 สร้างไว้ในเครื่องผู้ใช้
    const old = new Dexie(name)
    old.version(1).stores({ ncrs: 'id, &no, status, createdAt', photos: 'id, ncrId', settings: 'key' })
    const ncr = createNcr(draft, 'NCR-2026-0001', ['p1'], now)
    const photo = { id: 'p1', ncrId: ncr.id, dataUrl: 'data:image/png;base64,AA', createdAt: now.toISOString() }
    await old.table('ncrs').add(ncr)
    await old.table('photos').add(photo)
    old.close()

    const db = openDb(name)
    expect(await db.ncrs.toArray()).toEqual([ncr])
    expect(await db.photos.toArray()).toEqual([photo])
    expect(await db.capas.count()).toBe(0)
    expect((await addCapa(ncr, 'วิภา', now, db)).ncrIds).toEqual([ncr.id])
    expect(db.verno).toBe(2)
  })
})

describe('backup and demo', () => {
  it('replaces everything in one go but keeps the time of the last backup', async () => {
    const db = freshDb()
    const mine = await addNcr(draft, [{ id: 'p1', dataUrl: 'data:image/png;base64,AA' }], now, db)
    await addCapa(mine, 'วิภา', now, db)
    await setLastBackup(now.toISOString(), db)
    const before = await readAll(db)

    const other = freshDb()
    const imported = await addNcr({ ...draft, product: 'ตลับ C-9' }, [], now, other)
    const importedCapa = await addCapa(imported, 'สมชาย', now, other)
    await replaceAll({ ncrs: [imported], photos: [], capas: [importedCapa], lists: DEFAULT_LISTS }, db)

    const after = await readAll(db)
    expect(after.ncrs).toEqual([imported])
    expect(after.photos).toEqual([])
    expect(after.capas).toEqual([importedCapa])
    expect(after.lists).toEqual(DEFAULT_LISTS)
    expect(await getLastBackup(db)).toBe(now.toISOString())
    expect([before.ncrs.length, before.capas.length]).toEqual([1, 1])
  })

  it('seeds an empty demo database once, with open, overdue and closed NCRs', async () => {
    const db = freshDb()
    expect(await seedDemoIfNeeded(now, db)).toBe(true)
    expect(await seedDemoIfNeeded(now, db)).toBe(false)
    const { ncrs, photos, capas } = await readAll(db)
    const demo = demoData(now)
    expect(ncrs).toHaveLength(demo.ncrs.length)
    // ฐานข้อมูลคืนตามลำดับ id จึงเรียงตามเลขที่ก่อนเทียบ
    expect(capas.sort((a, b) => a.no.localeCompare(b.no)).map((c) => c.status)).toEqual(demo.capas.map((c) => c.status))
    expect(new Set(ncrs.map((n) => n.status))).toEqual(new Set(['open', 'dispositioned', 'closed', 'cancelled']))
    expect(ncrs.some((n) => isOverdue(n, '2026-12-03'))).toBe(true)
    expect(photos).toHaveLength(2)

    const first = ncrs.find((n) => n.status === 'dispositioned')!
    await saveNcr(closeNcr(first, { by: 'วิภา', note: 'ผ่าน' }, now), { people: ['วิภา'] }, now, db)
    await resetDemo(now, db)
    expect((await readAll(db)).ncrs.filter((n) => n.status === 'closed')).toHaveLength(demo.ncrs.filter((n) => n.status === 'closed').length)
  })

  it('replaces an older demo set once, so the overview has history to show', async () => {
    const db = freshDb()
    // ฐานข้อมูลตัวอย่างจากแอปรุ่นก่อน: มี NCR แต่ไม่มีเลขรุ่นของข้อมูลตัวอย่าง
    const old = demoData(now).ncrs.slice(-14)
    await replaceAll({ ncrs: old, photos: [], capas: [], lists: DEFAULT_LISTS }, db)
    expect(await seedDemoIfNeeded(now, db)).toBe(true)
    expect(await db.ncrs.count()).toBe(demoData(now).ncrs.length)
    expect(await seedDemoIfNeeded(now, db)).toBe(false)
  })

  it('replaces the demo set from before CAPA, so the CAPA page has stories to show', async () => {
    const db = freshDb()
    const demo = demoData(now)
    await replaceAll({ ...demo, capas: [] }, db)
    await db.settings.put({ key: 'demo', version: DEMO_VERSION - 1 })
    expect(await seedDemoIfNeeded(now, db)).toBe(true)
    expect(await db.capas.count()).toBe(demo.capas.length)
  })
})

describe('persistent storage', () => {
  afterEach(() => vi.unstubAllGlobals())

  const stubStorage = (storage: Partial<StorageManager> | undefined) => vi.stubGlobal('navigator', { storage })

  it('keeps what the browser already made persistent without asking again', async () => {
    const persist = vi.fn(async () => true)
    stubStorage({ persisted: async () => true, persist })
    expect(await requestPersistentStorage()).toBe('persisted')
    expect(persist).not.toHaveBeenCalled()
  })

  it('asks for persistence and reports when the browser may still clear the data', async () => {
    const persist = vi.fn(async () => false)
    stubStorage({ persisted: async () => false, persist })
    expect(await requestPersistentStorage()).toBe('best-effort')
    expect(persist).toHaveBeenCalledOnce()
    stubStorage({ persisted: async () => false, persist: async () => true })
    expect(await requestPersistentStorage()).toBe('persisted')
  })

  it('does not know when the browser cannot say', async () => {
    stubStorage(undefined)
    expect(await requestPersistentStorage()).toBe('unknown')
    stubStorage({ persisted: async () => false })
    expect(await requestPersistentStorage()).toBe('unknown')
    stubStorage({
      persisted: async () => {
        throw new Error('SecurityError')
      },
      persist: async () => true,
    })
    expect(await requestPersistentStorage()).toBe('unknown')
  })
})
