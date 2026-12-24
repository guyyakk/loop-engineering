import {
  CAPA_TABS,
  RECUR_DAYS,
  capaNext,
  capaProblems,
  capaTabCounts,
  capaTabItems,
  recurringWithoutCapa,
  rootCauseOf,
  type Capa,
  type CapaTab,
  type RecurringProblem,
} from '../domain/capa'
import { formatDate, type DateKey } from '../domain/dates'
import type { Ncr } from '../domain/ncr'
import { CAPA_TAB_HASH, capaHash, detailHash } from '../routes'
import { CapaStatusChip } from './Badges'

const EMPTY: Record<CapaTab, string> = {
  active: 'ไม่มี CAPA ค้างอยู่',
  closed: 'ยังไม่มี CAPA ที่ปิดแล้ว',
  all: 'ยังไม่มี CAPA — เปิดจากหน้า NCR เมื่อของเสียร้ายแรงหรือเกิดซ้ำ',
}

interface CapaListProps {
  capas: Capa[]
  ncrs: Ncr[]
  tab: CapaTab
  today: DateKey
}

/** รายการ CAPA: กล่องปัญหาที่เกิดซ้ำแต่ยังไม่มีใครแก้ที่ต้นเหตุ แล้วแท็บ ค้างอยู่ / ปิดแล้ว / ทั้งหมด */
export function CapaList({ capas, ncrs, tab, today }: CapaListProps) {
  const items = capaTabItems(capas, ncrs, tab, today)
  const counts = capaTabCounts(capas)
  const recurring = recurringWithoutCapa(ncrs, capas, today)
  const urgent = tab === 'active' ? items.filter((c) => capaNext(c, ncrs, today).tone === 'danger').length : 0

  return (
    <section className="page capa-list" aria-label="รายการ CAPA">
      {recurring.length > 0 && <RecurringBox problems={recurring} />}

      <nav className="tabs" aria-label="สถานะ CAPA">
        {CAPA_TABS.map((t) => (
          <a key={t.value} href={CAPA_TAB_HASH[t.value]} className="tab" aria-current={t.value === tab ? 'page' : undefined}>
            {t.label}
            <span className="count">{counts[t.value]}</span>
          </a>
        ))}
      </nav>

      {urgent > 0 && <p className="overdue-line">เกินกำหนดหรือเกิดซ้ำ {urgent} ใบ</p>}

      {items.length ? (
        <ul className="cards">
          {items.map((capa) => (
            <li key={capa.id}>
              <CapaCard capa={capa} ncrs={ncrs} today={today} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{EMPTY[tab]}</p>
      )}
    </section>
  )
}

/** กดปัญหาแล้วไป NCR ใบล่าสุด ซึ่งมีปุ่มเปิด CAPA */
function RecurringBox({ problems }: { problems: RecurringProblem[] }) {
  return (
    <section className="recurring" aria-label="เกิดซ้ำแต่ยังไม่มี CAPA">
      <h2>เกิดซ้ำแต่ยังไม่มี CAPA</h2>
      <p className="muted">กดปัญหาเพื่อไปที่ NCR ใบล่าสุด แล้วเปิด CAPA จากที่นั่น</p>
      <ul>
        {problems.map((p) => {
          const latest = p.ncrs[p.ncrs.length - 1]
          return (
            <li key={p.key}>
              <a href={detailHash(latest.no)}>
                <span className="recurring-what">{p.text}</span>
                <span className="recurring-count">
                  {p.fixedBy
                    ? `กลับมา ${p.ncrs.length} ครั้งหลัง ${p.fixedBy.capa.no} แก้เสร็จ (${formatDate(p.fixedBy.fixed)})`
                    : `${p.ncrs.length} ครั้งใน ${RECUR_DAYS} วัน`}
                </span>
                <span className="muted">
                  ล่าสุด {latest.no} · {formatDate(latest.foundOn)}
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function CapaCard({ capa, ncrs, today }: { capa: Capa; ncrs: Ncr[]; today: DateKey }) {
  const next = capaNext(capa, ncrs, today)
  const cause = rootCauseOf(capa)
  return (
    <a className="ncr-card capa-card" href={capaHash(capa.no)} data-tone={next.tone ?? undefined} data-status={capa.status}>
      <span className="card-top">
        <span className="ncr-no">{capa.no}</span>
        <CapaStatusChip capa={capa} />
      </span>
      <span className="card-title">
        {capaProblems(capa, ncrs)
          .map((p) => p.text)
          .join(' | ')}
      </span>
      <span className="card-line card-cause">{cause ? `สาเหตุ: ${cause}` : <span className="muted">ยังไม่มีสาเหตุ</span>}</span>
      <span className="card-line muted">
        {capa.owner} · NCR {capa.ncrIds.length} ใบ
      </span>
      <span className="next" data-tone={next.tone ?? undefined}>
        {next.text}
      </span>
    </a>
  )
}
