import { CAPA_STATUS_LABEL, type Capa } from '../domain/capa'
import type { DateKey } from '../domain/dates'
import { STATUS_LABEL, ageText, overdueReason, type Ncr } from '../domain/ncr'

export function StatusChip({ ncr }: { ncr: Pick<Ncr, 'status'> }) {
  return (
    <span className="status" data-status={ncr.status}>
      {STATUS_LABEL[ncr.status]}
    </span>
  )
}

/** "ค้าง 3 วัน" หรือ "เกินกำหนดตัดสิน 2 วัน · ค้าง 5 วัน" */
export function AgeBadge({ ncr, today }: { ncr: Ncr; today: DateKey }) {
  const overdue = overdueReason(ncr, today)
  return (
    <span className="age" data-overdue={overdue ? 'true' : undefined}>
      {overdue ? `${overdue} · ${ageText(ncr, today)}` : ageText(ncr, today)}
    </span>
  )
}

export function CapaStatusChip({ capa }: { capa: Pick<Capa, 'status'> }) {
  return (
    <span className="status" data-status={capa.status}>
      {CAPA_STATUS_LABEL[capa.status]}
    </span>
  )
}
