import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import {
  addNcr,
  getLastBackup,
  getLists,
  getPhotos,
  openDb,
  readAll,
  replaceAll,
  resetDemo,
  saveNcr,
  seedDemoIfNeeded,
  setLastBackup,
} from './db'
import { demoData } from './domain/demo'
import { DEFAULT_LISTS } from './domain/lists'
import { closeNcr, decide, editNcr, isOverdue, type NcrDraft } from './domain/ncr'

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

describe('backup and demo', () => {
  it('replaces everything in one go but keeps the time of the last backup', async () => {
    const db = freshDb()
    await addNcr(draft, [{ id: 'p1', dataUrl: 'data:image/png;base64,AA' }], now, db)
    await setLastBackup(now.toISOString(), db)
    const before = await readAll(db)

    const other = freshDb()
    const imported = await addNcr({ ...draft, product: 'ตลับ C-9' }, [], now, other)
    await replaceAll({ ncrs: [imported], photos: [], lists: DEFAULT_LISTS }, db)

    const after = await readAll(db)
    expect(after.ncrs).toEqual([imported])
    expect(after.photos).toEqual([])
    expect(after.lists).toEqual(DEFAULT_LISTS)
    expect(await getLastBackup(db)).toBe(now.toISOString())
    expect(before.ncrs).toHaveLength(1)
  })

  it('seeds an empty demo database once, with open, overdue and closed NCRs', async () => {
    const db = freshDb()
    expect(await seedDemoIfNeeded(now, db)).toBe(true)
    expect(await seedDemoIfNeeded(now, db)).toBe(false)
    const { ncrs, photos } = await readAll(db)
    const demo = demoData(now)
    expect(ncrs).toHaveLength(demo.ncrs.length)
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
    await replaceAll({ ncrs: old, photos: [], lists: DEFAULT_LISTS }, db)
    expect(await seedDemoIfNeeded(now, db)).toBe(true)
    expect(await db.ncrs.count()).toBe(demoData(now).ncrs.length)
    expect(await seedDemoIfNeeded(now, db)).toBe(false)
  })
})
