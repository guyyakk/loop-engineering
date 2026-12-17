import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { DataPage } from './components/DataPage'
import { NcrDetail } from './components/NcrDetail'
import { NcrForm } from './components/NcrForm'
import { NcrList } from './components/NcrList'
import { Overview } from './components/Overview'
import type { PhotoItem } from './components/Photos'
import { addNcr, db, getLastBackup, getLists, getPhotos, isDemo, replaceAll, resetDemo, saveNcr, seedDemoIfNeeded, setLastBackup } from './db'
import { backupDue, backupFileName, makeBackup } from './domain/backup'
import { csvFileName, ncrCsv } from './domain/csv'
import { toDateKey, type DateKey } from './domain/dates'
import { UNITS } from './domain/lists'
import { resolveMonth } from './domain/report'
import {
  STAGES,
  STATUS_LABEL,
  can,
  cancelNcr,
  closeNcr,
  decide,
  editNcr,
  emptyNcrForm,
  formOf,
  recentValues,
  reopenNcr,
  type Ncr,
  type NcrDraft,
} from './domain/ncr'
import { downloadText } from './download'
import { detailHash, parseRoute, type Route } from './routes'

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute(window.location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return route
}

/** วันนี้ อัปเดตเองเมื่อข้ามเที่ยงคืน (เครื่องที่จุด QC อาจเปิดแอปค้างไว้ทั้งคืน) */
function useToday(): DateKey {
  const [today, setToday] = useState(() => toDateKey(new Date()))
  useEffect(() => {
    const tick = () => setToday(toDateKey(new Date()))
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

const go = (hash: string) => {
  window.location.hash = hash
}

export function App() {
  const route = useRoute()
  const today = useToday()
  const [query, setQuery] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const ncrs = useLiveQuery(() => db.ncrs.toArray(), [])
  const lists = useLiveQuery(() => getLists(), [])
  const lastBackupAt = useLiveQuery(() => getLastBackup(), [])
  // NCR ที่เพิ่งบันทึก ใช้แสดงระหว่างรอ live query อ่านรอบใหม่ ไม่อย่างนั้นจะเห็น "ไม่พบ" แวบหนึ่งหลังกดบันทึก
  const [justCreated, setJustCreated] = useState<Ncr | null>(null)
  if (justCreated && ncrs?.some((n) => n.id === justCreated.id)) setJustCreated(null)

  const current =
    route.page === 'detail' || route.page === 'edit'
      ? (ncrs?.find((n) => n.no === route.no) ?? (justCreated?.no === route.no ? justCreated : undefined))
      : undefined
  // รูปของ NCR ที่เปิดอยู่ ผูกกับชุด id ที่โหลด เพื่อไม่ให้ฟอร์มแก้ไขเริ่มด้วยรูปของชุดเก่าหรือยังโหลดไม่เสร็จ
  const photoKey = current ? current.photoIds.join(',') : ''
  const loaded = useLiveQuery(async () => ({ key: photoKey, photos: photoKey ? await getPhotos(photoKey.split(',')) : [] }), [photoKey])
  const photos = loaded?.key === photoKey ? loaded.photos : undefined
  // หน้าข้อมูลโหลดรูปทั้งหมดไว้ก่อน เพื่อให้กดสำรองแล้วดาวน์โหลดได้ทันทีในการกดครั้งเดียว (Safari บน iPad ต้องการแบบนี้)
  const allPhotos = useLiveQuery(async () => (route.page === 'data' ? await db.photos.toArray() : null), [route.page])

  useEffect(() => {
    if (isDemo) void seedDemoIfNeeded(new Date())
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const header = (
    <>
      <header className="app-header">
        <a className="brand" href="#">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={28} height={28} />
          QMS
        </a>
        <nav className="app-nav" aria-label="เมนู">
          <a href="#" aria-current={route.page === 'list' ? 'page' : undefined}>
            NCR
          </a>
          <a href="#overview" aria-current={route.page === 'overview' ? 'page' : undefined}>
            ภาพรวม
          </a>
          <a href="#data" aria-current={route.page === 'data' ? 'page' : undefined}>
            ข้อมูล
          </a>
        </nav>
        <a className="button primary new-ncr" href="#new">
          + บันทึก NCR
        </a>
      </header>
      {isDemo && (
        <p className="demo-bar">
          โหมดตัวอย่าง — ข้อมูลแยกจากข้อมูลจริง <a href={`${window.location.pathname}#`}>ออกจากโหมดตัวอย่าง</a>
        </p>
      )}
    </>
  )

  if (!ncrs || !lists) {
    return (
      <div className="app">
        {header}
        <p className="empty">กำลังโหลด…</p>
      </div>
    )
  }

  const people = lists.people
  const products = recentValues(ncrs, (n) => n.product)
  const originsByStage = Object.fromEntries(STAGES.map((s) => [s.value, recentValues(ncrs.filter((n) => n.stage === s.value), (n) => n.origin)]))
  const units = [...UNITS, ...recentValues(ncrs, (n) => n.unit).filter((u) => !UNITS.includes(u))].slice(0, UNITS.length + 3)

  async function update(ncr: Ncr, next: Ncr, names: string[], message: string) {
    await saveNcr(next, { people: names }, new Date())
    setToast(`${message} ${ncr.no} แล้ว`)
  }

  async function create(draft: NcrDraft, newPhotos: PhotoItem[]) {
    const ncr = await addNcr(draft, newPhotos, new Date())
    setJustCreated(ncr)
    setToast(`บันทึก ${ncr.no} แล้ว`)
    go(detailHash(ncr.no))
  }

  async function saveEdit(ncr: Ncr, draft: NcrDraft, kept: PhotoItem[], editor: string) {
    const now = new Date()
    const photoIds = kept.map((p) => p.id)
    const next = editNcr(ncr, draft, photoIds, editor, now)
    if (next !== ncr) {
      await saveNcr(
        next,
        {
          people: [editor, draft.reportedBy],
          defectType: draft.defectType,
          addPhotos: kept.filter((p) => !ncr.photoIds.includes(p.id)),
          removePhotoIds: ncr.photoIds.filter((id) => !photoIds.includes(id)),
        },
        now,
      )
    }
    setToast(next === ncr ? 'ไม่มีอะไรเปลี่ยน' : `แก้ไข ${ncr.no} แล้ว`)
    go(detailHash(ncr.no))
  }

  let page
  if (route.page === 'list') {
    page = (
      <NcrList
        ncrs={ncrs}
        tab={route.tab}
        today={today}
        query={query}
        onQuery={setQuery}
        backupReminder={!isDemo && lastBackupAt !== undefined && backupDue(lastBackupAt, ncrs.length, new Date())}
      />
    )
  } else if (route.page === 'new') {
    page = (
      <NcrForm
        mode="create"
        title="บันทึก NCR ใหม่"
        initial={emptyNcrForm(today, { stage: lists.lastStage, reportedBy: people[0] ?? '' })}
        lists={lists}
        products={products}
        originsByStage={originsByStage}
        units={units}
        today={today}
        cancelHref="#"
        onSave={(draft, newPhotos) => create(draft, newPhotos)}
      />
    )
  } else if (route.page === 'overview') {
    page = <Overview ncrs={ncrs} month={resolveMonth(route.month, today)} today={today} demo={isDemo} />
  } else if (route.page === 'data') {
    page = (
      <DataPage
        ncrCount={ncrs.length}
        lastBackupAt={lastBackupAt ?? null}
        demo={isDemo}
        photosReady={allPhotos !== undefined && allPhotos !== null}
        onExportCsv={() => downloadText(csvFileName(new Date()), ncrCsv(ncrs, today), 'text/csv;charset=utf-8')}
        onBackup={async () => {
          const now = new Date()
          // ดาวน์โหลดก่อน await ใด ๆ เพื่อให้ยังนับเป็นการกดของผู้ใช้
          downloadText(backupFileName(now), JSON.stringify(makeBackup(ncrs, allPhotos ?? [], lists, now)), 'application/json')
          await setLastBackup(now.toISOString())
        }}
        onImport={(backup) => replaceAll(backup)}
        onResetDemo={() => resetDemo(new Date())}
      />
    )
  } else if (!current) {
    page = (
      <section className="page">
        <p className="empty">
          ไม่พบ {route.no} — <a href="#">กลับไปรายการ NCR</a>
        </p>
      </section>
    )
  } else if (!photos) {
    page = <p className="empty">กำลังโหลด…</p>
  } else if (route.page === 'edit') {
    page = can(current, 'edit') ? (
      <NcrForm
        key={`${current.id}-${current.updatedAt}`}
        mode="edit"
        title={`แก้ไข ${current.no}`}
        initial={formOf(current)}
        initialPhotos={photos}
        lists={lists}
        products={products}
        originsByStage={originsByStage}
        units={units}
        today={today}
        editing={current}
        cancelHref={detailHash(current.no)}
        onSave={(draft, kept, editor) => saveEdit(current, draft, kept, editor)}
      />
    ) : (
      <section className="page">
        <p className="empty">
          แก้ไข {current.no} ไม่ได้ในสถานะ "{STATUS_LABEL[current.status]}" — <a href={detailHash(current.no)}>เปิดกลับก่อน</a>
        </p>
      </section>
    )
  } else {
    const ncr = current
    page = (
      <NcrDetail
        ncr={ncr}
        photos={photos}
        people={people}
        today={today}
        onDecide={(d) => update(ncr, decide(ncr, d, new Date()), [d.by, ...(d.approvedBy ? [d.approvedBy] : [])], ncr.disposition ? 'แก้การตัดสิน' : 'ตัดสิน')}
        onClose={(v) => update(ncr, closeNcr(ncr, v, new Date()), [v.by], 'ปิด')}
        onCancelNcr={(v) => update(ncr, cancelNcr(ncr, v, new Date()), [v.by], 'ยกเลิก')}
        onReopen={(v) => update(ncr, reopenNcr(ncr, v, new Date()), [v.by], 'เปิดกลับ')}
      />
    )
  }

  return (
    <div className="app">
      {header}
      <main>{page}</main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
