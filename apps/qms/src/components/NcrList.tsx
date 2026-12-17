import type { DateKey } from '../domain/dates'
import {
  TABS,
  formatQty,
  isOverdue,
  linesText,
  searchNcrs,
  stageLabel,
  tabCounts,
  tabItems,
  type ListTab,
  type Ncr,
} from '../domain/ncr'
import { TAB_HASH, detailHash } from '../routes'
import { AgeBadge, StatusChip } from './Badges'

const EMPTY: Record<ListTab, string> = {
  open: 'ไม่มี NCR รอตัดสิน',
  dispositioned: 'ไม่มี NCR รอปิด',
  closed: 'ยังไม่มี NCR ที่ปิดแล้ว',
  all: 'ยังไม่มี NCR — กด "บันทึก NCR" เมื่อพบของเสีย',
}

interface NcrListProps {
  ncrs: Ncr[]
  tab: ListTab
  today: DateKey
  query: string
  onQuery: (query: string) => void
  backupReminder: boolean
}

export function NcrList({ ncrs, tab, today, query, onQuery, backupReminder }: NcrListProps) {
  const searching = query.trim() !== ''
  const items = searching ? searchNcrs(ncrs, query) : tabItems(ncrs, tab, today)
  const counts = tabCounts(ncrs)
  const overdue = searching || tab === 'closed' || tab === 'all' ? 0 : items.filter((n) => isOverdue(n, today)).length

  return (
    <section className="page ncr-list" aria-label="รายการ NCR">
      {backupReminder && (
        <p className="notice">
          ข้อมูลอยู่ในเครื่องนี้เท่านั้น และยังไม่ได้สำรองมากกว่า 7 วัน — <a href="#data">สำรองข้อมูล</a>
        </p>
      )}
      <div className="list-tools">
        <label className="search-label" htmlFor="ncr-search">
          ค้นหา NCR
        </label>
        <input
          id="ncr-search"
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
        {searching && (
          <button type="button" className="ghost" onClick={() => onQuery('')}>
            ล้างคำค้น
          </button>
        )}
      </div>

      {searching ? (
        <h1 className="list-heading">
          ผลการค้นหา {items.length} รายการ
        </h1>
      ) : (
        <nav className="tabs" aria-label="สถานะ">
          {TABS.map((t) => (
            <a key={t.value} href={TAB_HASH[t.value]} className="tab" aria-current={t.value === tab ? 'page' : undefined}>
              {t.label}
              <span className="count">{counts[t.value]}</span>
            </a>
          ))}
        </nav>
      )}

      {overdue > 0 && <p className="overdue-line">เกินกำหนด {overdue} ใบ</p>}

      {items.length ? (
        <ul className="cards">
          {items.map((ncr) => (
            <li key={ncr.id}>
              <NcrCard ncr={ncr} today={today} showStatus={searching || tab === 'all'} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{searching ? `ไม่พบ NCR ที่ตรงกับ "${query.trim()}"` : EMPTY[tab]}</p>
      )}
    </section>
  )
}

function NcrCard({ ncr, today, showStatus }: { ncr: Ncr; today: DateKey; showStatus: boolean }) {
  return (
    <a className="ncr-card" href={detailHash(ncr.no)} data-overdue={isOverdue(ncr, today) || undefined} data-status={ncr.status}>
      <span className="card-top">
        <span className="ncr-no">{ncr.no}</span>
        {showStatus && <StatusChip ncr={ncr} />}
        <AgeBadge ncr={ncr} today={today} />
      </span>
      <span className="card-title">
        {ncr.product}
        {ncr.lot && <span className="muted"> · ล็อต {ncr.lot}</span>}
      </span>
      <span className="card-line">
        {ncr.defectType} · <strong>{formatQty(ncr.qty)}</strong> {ncr.unit}
      </span>
      <span className="card-line muted">
        {stageLabel(ncr.stage)} · {ncr.origin}
        {ncr.photoIds.length > 0 && ` · รูป ${ncr.photoIds.length}`}
      </span>
      {ncr.disposition && ncr.status === 'dispositioned' && <span className="card-line">{linesText(ncr.disposition.lines, ncr.unit)}</span>}
    </a>
  )
}
