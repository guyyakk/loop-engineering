import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { addDays, formatDate, formatDateTime, type DateKey } from '../domain/dates'
import { type Ncr } from '../domain/ncr'
import {
  PARETO_DIMENSIONS,
  addMonths,
  backlog,
  dispositionTotals,
  formatDay,
  formatDayMonth,
  formatDays,
  formatMonth,
  formatMonthShort,
  formatPercent,
  formatQtyByUnit,
  formatYearShort,
  foundIn,
  monthOf,
  monthRange,
  monthSummary,
  monthlyTrend,
  pareto,
  weeklyTrend,
  type Backlog,
  type MonthKey,
  type MonthSummary,
  type Pareto,
  type Timeliness,
  type TrendPoint,
} from '../domain/report'
import { detailHash, overviewHash } from '../routes'
import { AgeBadge } from './Badges'

interface OverviewProps {
  ncrs: Ncr[]
  /** เดือนที่ตรวจแล้วด้วย resolveMonth() */
  month: MonthKey
  today: DateKey
  demo: boolean
}

/** ตั้งชื่อหน้า (= ชื่อไฟล์ PDF ตั้งต้น) และเวลาที่พิมพ์ ตอนเปิดหน้าพิมพ์ ไม่ว่าจะกดปุ่มหรือกด Ctrl+P */
function usePrinting(title: string): Date {
  const [printedAt, setPrintedAt] = useState(() => new Date())
  useEffect(() => {
    let previous: string | null = null
    const before = () => {
      previous ??= document.title
      document.title = title
      flushSync(() => setPrintedAt(new Date()))
    }
    const after = () => {
      if (previous !== null) document.title = previous
      previous = null
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
      after()
    }
  }, [title])
  return printedAt
}

/** ภาพรวมคุณภาพของเดือน — หน้าจอเดียวกับรายงานประจำเดือนที่พิมพ์ได้ (ISO 9001 ข้อ 9.1.3) */
export function Overview({ ncrs, month, today, demo }: OverviewProps) {
  const printedAt = usePrinting(`รายงานคุณภาพ ${formatMonth(month)}`)

  if (!ncrs.length) {
    return (
      <section className="page overview" aria-labelledby="overview-title">
        <h1 id="overview-title">ภาพรวม</h1>
        <p className="empty">
          ยังไม่มี NCR ให้สรุป — เมื่อบันทึก NCR แล้ว หน้านี้จะสรุปให้เอง
          {!demo && (
            <>
              <br />
              <a href={`${window.location.pathname}?demo#overview`}>ลองดูด้วยข้อมูลตัวอย่าง</a>
            </>
          )}
        </p>
      </section>
    )
  }

  const range = monthRange(ncrs, today)
  const prev = addMonths(month, -1)
  const next = addMonths(month, 1)
  const summary = monthSummary(ncrs, month, today)
  const inMonth = foundIn(ncrs, month)
  const open = backlog(ncrs, today)

  return (
    <section className="page overview" aria-labelledby="overview-title">
      <header className="overview-head">
        <h1 id="overview-title">ภาพรวม</h1>
        <nav className="month-picker" aria-label="เลือกเดือน">
          <MonthLink month={prev} enabled={prev >= range.first} label="เดือนก่อน" text="‹" />
          <strong className="month-label">{formatMonth(month)}</strong>
          <MonthLink month={next} enabled={next <= range.last} label="เดือนถัดไป" text="›" />
          {month !== range.last && (
            <a className="button ghost" href={overviewHash()}>
              เดือนนี้
            </a>
          )}
        </nav>
        <button type="button" className="primary print-button" onClick={() => window.print()}>
          พิมพ์รายงาน
        </button>
      </header>

      <header className="print-head">
        <h1>รายงานคุณภาพประจำเดือน {formatMonth(month)}</h1>
        <p>
          {demo && <strong className="print-demo">ข้อมูลตัวอย่าง (ไม่ใช่ข้อมูลจริง) · </strong>}
          พิมพ์เมื่อ {formatDateTime(printedAt.toISOString())} · ข้อมูลจาก QMS ในเครื่องนี้
        </p>
      </header>

      <p className="basis">
        นับตามวันที่พบ ไม่รวมใบที่ยกเลิก
        {summary.cancelled > 0 && ` (เดือนนี้ยกเลิก ${summary.cancelled} ใบ)`}
      </p>

      <Kpis summary={summary} open={open} />

      <div className="overview-grid">
        <section className="panel wide" aria-labelledby="trend-title">
          <h2 id="trend-title">แนวโน้มจำนวน NCR</h2>
          <div className="trends">
            <TrendChart
              title="รายเดือน (12 เดือน)"
              points={monthlyTrend(ncrs, month, today)}
              label={(p, i) => [formatMonthShort(p.key), i === 0 || p.key.endsWith('-01') ? formatYearShort(p.key) : '']}
              full={(p) => formatMonth(p.key)}
            />
            <TrendChart
              title="รายสัปดาห์ (13 สัปดาห์ เริ่มวันจันทร์)"
              points={weeklyTrend(ncrs, month, today)}
              label={(p, i, all) => [formatDay(p.key), i === 0 || monthOf(p.key) !== monthOf(all[i - 1].key) ? formatMonthShort(monthOf(p.key)) : '']}
              full={(p) => `${formatDayMonth(p.key)} – ${formatDayMonth(addDays(p.key, 6))}`}
            />
          </div>
          <p className="chart-note">
            <span className="swatch" aria-hidden="true" /> ช่วงในเดือนที่เลือก · แถวล่างสุดคือจำนวน NCR (ใบ) · ช่วงที่ยังไม่จบนับถึงวันนี้
          </p>
        </section>

        {PARETO_DIMENSIONS.map((d) => (
          <ParetoPanel key={d.value} id={`pareto-${d.value}`} title={d.label} data={pareto(inMonth, d.pick)} empty={d.empty} />
        ))}

        <section className="panel" aria-labelledby="stage-title">
          <h2 id="stage-title">พบที่ไหน</h2>
          {summary.found ? (
            <BarTable
              caption="NCR แยกตามที่พบ"
              rows={summary.byStage.map((s) => ({ key: s.stage, label: s.label, count: s.count, share: s.count / summary.found, tone: 'series' }))}
            />
          ) : (
            <p className="muted">ไม่มี NCR ในเดือนนี้</p>
          )}
          <p className="chart-note">
            สถานะตอนนี้: รอตัดสิน {summary.status.open} · รอปิด {summary.status.dispositioned} · ปิดแล้ว {summary.status.closed}
          </p>
        </section>

        <section className="panel" aria-labelledby="due-title">
          <h2 id="due-title">ตัดสินและปิดตามกำหนด</h2>
          <table className="data-table">
            <caption className="sr-only">จำนวน NCR ที่ตัดสินและปิดทันกำหนด</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">กำหนด</span>
                </th>
                <th scope="col" className="num">
                  ทันกำหนด
                </th>
                <th scope="col" className="num">
                  เกินกำหนด
                </th>
                <th scope="col" className="num">
                  ยังไม่ถึงกำหนด
                </th>
              </tr>
            </thead>
            <tbody>
              <DueRow label={'ตัดสินภายใน 2\u00a0วัน'} value={summary.decision} />
              <DueRow label={'ปิดภายใน 14\u00a0วัน'} value={summary.closing} />
            </tbody>
          </table>
          <p className="chart-note">
            {summary.avgCloseDays === null ? 'ยังไม่มีใบที่ปิดในเดือนนี้' : `ใบที่ปิดแล้วใช้เวลาเฉลี่ย ${formatDays(summary.avgCloseDays)} วันนับจากวันที่พบ`} ·
            ตัดสินนับจากการตัดสินครั้งแรก
          </p>
        </section>

        <DispositionPanel ncrs={inMonth} undecided={summary.status.open} />

        <BacklogPanel data={open} today={today} />
      </div>
    </section>
  )
}

function MonthLink({ month, enabled, label, text }: { month: MonthKey; enabled: boolean; label: string; text: string }) {
  if (!enabled)
    return (
      <span className="button icon" aria-disabled="true" title={label}>
        {text}
      </span>
    )
  return (
    <a className="button icon" href={overviewHash(month)} aria-label={`${label}: ${formatMonth(month)}`} title={label}>
      {text}
    </a>
  )
}

function Kpis({ summary, open }: { summary: MonthSummary; open: Backlog }) {
  const active = open.open + open.dispositioned
  return (
    <dl className="kpis">
      <div className="kpi">
        <dt>NCR ที่พบ</dt>
        <dd className="kpi-value">
          {summary.found} <span className="kpi-unit">ใบ</span>
        </dd>
        <dd className="kpi-note">เดือนก่อน {summary.previous} ใบ</dd>
      </div>
      <div className="kpi">
        <dt>ลูกค้าแจ้ง</dt>
        <dd className="kpi-value">
          {summary.customer} <span className="kpi-unit">ใบ</span>
        </dd>
        <dd className="kpi-note">เดือนก่อน {summary.previousCustomer} ใบ</dd>
      </div>
      <div className="kpi">
        <dt>ปิดแล้ว</dt>
        <dd className="kpi-value">
          {summary.status.closed} <span className="kpi-unit">จาก {summary.found} ใบ</span>
        </dd>
        <dd className="kpi-note">{summary.avgCloseDays === null ? 'ยังไม่มีใบที่ปิด' : `ปิดเฉลี่ยใน ${formatDays(summary.avgCloseDays)} วัน`}</dd>
      </div>
      <div className="kpi">
        <dt>ค้างอยู่ตอนนี้ (ทุกเดือน)</dt>
        <dd className="kpi-value">
          {active} <span className="kpi-unit">ใบ</span>
        </dd>
        <dd className="kpi-note" data-tone={open.overdue.length ? 'danger' : undefined}>
          {open.overdue.length ? `เกินกำหนด ${open.overdue.length} ใบ` : 'ไม่มีใบเกินกำหนด'}
        </dd>
      </div>
    </dl>
  )
}

interface TrendChartProps {
  title: string
  points: TrendPoint[]
  /** ป้ายใต้แท่ง: บรรทัดหลักและบรรทัดรอง (เว้นว่างได้) */
  label: (point: TrendPoint, index: number, all: TrendPoint[]) => [string, string]
  /** ชื่อเต็มของช่วง ใช้ในตารางและ tooltip */
  full: (point: TrendPoint) => string
}

/** แท่งแนวตั้งเส้นฐานเดียว ใต้แกนเป็นชื่อช่วงแล้วตามด้วยแถวจำนวน (แบบตารางข้อมูลใต้กราฟของ Excel) อ่านได้โดยไม่ต้องชี้เมาส์ และพิมพ์ออกมาครบ */
function TrendChart({ title, points, label, full }: TrendChartProps) {
  const max = Math.max(1, ...points.map((p) => p.count))
  const name = (p: TrendPoint) => `${full(p)}${p.current ? ' (ถึงวันนี้)' : ''}`
  return (
    <figure className="trend">
      <figcaption className="trend-title">{title}</figcaption>
      <div className="trend-chart" aria-hidden="true" style={{ '--cols': points.length } as CSSProperties}>
        {points.map((p, i) => {
          const [main, sub] = label(p, i, points)
          return (
            <div key={p.key} className="trend-col" data-selected={p.selected || undefined} data-tip={`${p.count} ใบ · ${name(p)}`}>
              <span className="trend-plot">
                <span className="trend-bar" style={{ height: `${(p.count / max) * 100}%` }} />
              </span>
              <span className="trend-label">{main}</span>
              <span className="trend-sub">{sub}</span>
              <span className="trend-count">{p.count}</span>
            </div>
          )
        })}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">ช่วง</th>
            <th scope="col">NCR (ใบ)</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">
                {name(p)}
                {p.selected && ' — เดือนที่เลือก'}
              </th>
              <td>{p.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

interface BarRow {
  key: string
  label: string
  note?: string
  count: number
  share: number
  cumulative?: number
  tone: 'series' | 'muted'
}

/** ตารางแท่งแนวนอน: ชื่อและแท่งในช่องแรก ตัวเลขชิดขวา */
function BarTable({ caption, rows, cut }: { caption: string; rows: BarRow[]; cut?: { after: number; text: string } }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  const cumulative = rows.some((r) => r.cumulative !== undefined)
  return (
    <table className="bar-table">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <th scope="col">รายการ</th>
          <th scope="col" className="num">
            ใบ
          </th>
          <th scope="col" className="num">
            %
          </th>
          {cumulative && (
            <th scope="col" className="num">
              สะสม
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <Fragment key={r.key}>
            <tr data-tone={r.tone}>
              <th scope="row">
                <span className="bar-label">{r.label}</span>
                {r.note && <span className="bar-note">{r.note}</span>}
                <span className="bar" aria-hidden="true">
                  <span style={{ width: `${(r.count / max) * 100}%` }} />
                </span>
              </th>
              <td className="num">{r.count}</td>
              <td className="num">{formatPercent(r.share)}</td>
              {cumulative && <td className="num">{formatPercent(r.cumulative ?? 0)}</td>}
            </tr>
            {cut && cut.after === i && (
              <tr className="bar-cut">
                <td colSpan={cumulative ? 4 : 3}>{cut.text}</td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}

function ParetoPanel({ id, title, data, empty }: { id: string; title: string; data: Pareto; empty: string }) {
  const rows: BarRow[] = data.rows.map((r) => ({
    key: r.label,
    label: r.label,
    note: formatQtyByUnit(r.qty),
    count: r.count,
    share: r.share,
    cumulative: r.cumulative,
    tone: r.vital ? 'series' : 'muted',
  }))
  if (data.rest)
    rows.push({
      key: '__rest',
      label: `อื่นอีก ${data.rest.items} รายการ`,
      count: data.rest.count,
      share: data.rest.share,
      cumulative: 1,
      tone: data.rest.vital ? 'series' : 'muted',
    })
  // เส้นแบ่งหลังรายการสุดท้ายของกลุ่ม 80% (กลุ่มนี้อยู่บนสุดเสมอ) ถ้ารายการนั้นแสดงอยู่และยังมีแถวต่อจากมัน
  const lastVital = data.vitalItems - 1
  const showCut = lastVital >= 0 && lastVital < data.rows.length && lastVital < rows.length - 1
  const items = data.rows.length + (data.rest?.items ?? 0)
  const share = `${formatPercent(data.vitalShare)} ของ ${data.total} ใบ`
  const cutText =
    data.vitalItems === 1 ? `↑ รายการบนสุดเป็น ${share} — แก้รายการนี้ก่อน` : `↑ ${data.vitalItems} รายการแรกรวมกันเป็น ${share} — แก้กลุ่มนี้ก่อน`
  // ไม่มีเส้นแบ่ง: มีรายการเดียว (ตารางบอกเองแล้ว), ทุกรายการอยู่ในกลุ่ม หรือกลุ่มยาวเลยแถวที่แสดง
  const note =
    showCut || items === 1
      ? null
      : data.vitalItems === items
        ? 'ต้องนับทุกรายการถึงจะได้ 80% จึงยังชี้กลุ่มที่ควรแก้ก่อนไม่ได้'
        : `${data.vitalItems} รายการแรกรวมกันเป็น ${share}`
  return (
    <section className="panel" aria-labelledby={id}>
      <h2 id={id}>
        Pareto: {title}
        {data.total > 0 && <span className="muted"> · {data.total} ใบ</span>}
      </h2>
      {data.total ? (
        <>
          <BarTable caption={`Pareto ${title}`} rows={rows} cut={showCut ? { after: lastVital, text: cutText } : undefined} />
          {note && <p className="chart-note">{note}</p>}
        </>
      ) : (
        <p className="muted">{empty}</p>
      )}
    </section>
  )
}

function DueRow({ label, value }: { label: string; value: Timeliness }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="num">{value.onTime}</td>
      <td className="num" data-overdue={value.late > 0 || undefined}>
        {value.late}
      </td>
      <td className="num">{value.pending}</td>
    </tr>
  )
}

function DispositionPanel({ ncrs, undecided }: { ncrs: Ncr[]; undecided: number }) {
  const totals = dispositionTotals(ncrs)
  return (
    <section className="panel" aria-labelledby="disposition-title">
      <h2 id="disposition-title">การตัดสินของเสีย</h2>
      {totals.length ? (
        <table className="data-table">
          <caption className="sr-only">จำนวนของเสียตามแบบการตัดสิน</caption>
          <thead>
            <tr>
              <th scope="col">การตัดสิน</th>
              <th scope="col" className="num">
                จำนวนของเสีย
              </th>
            </tr>
          </thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.kind}>
                <th scope="row">{t.label}</th>
                <td className="num">{formatQtyByUnit(t.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">ยังไม่มีใบที่ตัดสินแล้วในเดือนนี้</p>
      )}
      <p className="chart-note">
        จากใบที่ตัดสินแล้ว (รอปิดและปิดแล้ว){undecided > 0 && ` · ยังไม่ตัดสิน ${undecided} ใบ`}
      </p>
    </section>
  )
}

function BacklogPanel({ data, today }: { data: Backlog; today: DateKey }) {
  const cell = (c: { count: number; overdue: number }) => (
    <td className="num" data-overdue={c.overdue > 0 || undefined}>
      {c.count}
      {c.overdue > 0 && <span className="sr-only"> (เกินกำหนด {c.overdue})</span>}
    </td>
  )
  return (
    <section className="panel" aria-labelledby="backlog-title">
      <h2 id="backlog-title">NCR ค้าง ณ วันนี้ ({formatDate(today)})</h2>
      <table className="data-table">
        <caption className="sr-only">NCR ที่ยังไม่ปิด แยกตามอายุนับจากวันที่พบ</caption>
        <thead>
          <tr>
            <th scope="col">อายุนับจากวันที่พบ</th>
            <th scope="col" className="num">
              รอตัดสิน
            </th>
            <th scope="col" className="num">
              รอปิด
            </th>
            <th scope="col" className="num">
              รวม
            </th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {cell(r.open)}
              {cell(r.dispositioned)}
              <td className="num">{r.open.count + r.dispositioned.count}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">รวม</th>
            <td className="num">{data.open}</td>
            <td className="num">{data.dispositioned}</td>
            <td className="num">{data.open + data.dispositioned}</td>
          </tr>
        </tfoot>
      </table>
      <p className="chart-note">
        <span className="overdue-dot" aria-hidden="true" />
        ตัวเลขสีแดงที่มีจุดนำหน้า = มีใบเกินกำหนด (รอตัดสินเกิน 2 วัน หรือยังไม่ปิดเกิน 14 วัน)
      </p>
      {data.overdue.length ? (
        <>
          <h3 className="overdue-line">เกินกำหนด {data.overdue.length} ใบ</h3>
          <ul className="overdue-list">
            {data.overdue.map((n) => (
              <li key={n.id}>
                <a href={detailHash(n.no)}>
                  <span className="ncr-no">{n.no}</span>
                  <span className="overdue-what">
                    {n.product} · {n.defectType}
                  </span>
                  <AgeBadge ncr={n} today={today} />
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="muted">ไม่มีใบเกินกำหนด</p>
      )}
    </section>
  )
}
