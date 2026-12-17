import { useState } from 'react'
import type { Capa, NcrCapaInfo } from '../domain/capa'
import { formatDate, formatDateTime, type DateKey } from '../domain/dates'
import {
  can,
  dispositionLabel,
  formatQty,
  originLabel,
  stageLabel,
  type CloseFormValues,
  type DecisionInput,
  type Ncr,
  type ReasonFormValues,
} from '../domain/ncr'
import { CloseForm, DecisionForm, ReasonForm } from './Actions'
import { AgeBadge, StatusChip } from './Badges'
import { CapaBox, OpenCapaForm } from './NcrCapa'
import { PhotoGallery, type PhotoItem } from './Photos'

interface NcrDetailProps {
  ncr: Ncr
  photos: PhotoItem[]
  people: string[]
  today: DateKey
  /** NCR ทั้งหมด (ใช้บอกขั้นถัดไปของ CAPA) */
  ncrs: Ncr[]
  capaInfo: NcrCapaInfo
  onDecide: (decision: DecisionInput) => Promise<void>
  onClose: (values: CloseFormValues) => Promise<void>
  onCancelNcr: (values: ReasonFormValues) => Promise<void>
  onReopen: (values: ReasonFormValues) => Promise<void>
  onOpenCapa: (owner: string) => Promise<void>
  onLinkCapa: (capa: Capa) => Promise<void>
}

type Panel = 'redecide' | 'cancel' | 'reopen' | 'capa' | null

/** หน้า NCR หนึ่งใบ: ซ้าย = ข้อมูลที่บันทึก, กลาง = ปัญหา ขั้นถัดไป และประวัติ */
export function NcrDetail({ ncr, photos, people, today, ncrs, capaInfo, onDecide, onClose, onCancelNcr, onReopen, onOpenCapa, onLinkCapa }: NcrDetailProps) {
  const [panel, setPanel] = useState<Panel>(null)
  // ฟอร์มเริ่มใหม่ทุกครั้งที่ NCR เปลี่ยน
  const version = ncr.updatedAt
  const done = <T,>(task: (v: T) => Promise<void>) => async (v: T) => {
    await task(v)
    setPanel(null)
  }

  // ใบที่ยกเลิกไม่นับเป็นการเกิดซ้ำ ไม่แนะนำและไม่ผูก CAPA — เห็นแค่ CAPA ที่เคยอยู่
  const cancelled = ncr.status === 'cancelled'
  const info = cancelled ? { ...capaInfo, recent: [], active: null, reasons: [] } : capaInfo
  const canOpenCapa = !cancelled && !info.capa

  let action = null
  if (panel === 'capa') {
    action = <OpenCapaForm key={`capa-${version}`} ncr={ncr} people={people} onSubmit={done(onOpenCapa)} onCancel={() => setPanel(null)} />
  } else if (panel === 'cancel' || panel === 'reopen') {
    action = (
      <ReasonForm
        key={`${panel}-${version}`}
        kind={panel}
        people={people}
        onSubmit={done(panel === 'cancel' ? onCancelNcr : onReopen)}
        onCancel={() => setPanel(null)}
      />
    )
  } else if (ncr.status === 'open' || panel === 'redecide') {
    action = (
      <DecisionForm
        key={`decide-${version}`}
        ncr={ncr}
        people={people}
        onSubmit={done(onDecide)}
        onCancel={panel === 'redecide' ? () => setPanel(null) : undefined}
      />
    )
  } else if (ncr.status === 'dispositioned') {
    action = <CloseForm key={`close-${version}`} ncr={ncr} people={people} onSubmit={done(onClose)} />
  }

  return (
    <article className="page ncr-detail" aria-label={ncr.no}>
      <header className="page-head">
        <a className="back" href="#">
          ← รายการ NCR
        </a>
        <div className="title-row">
          <h1 className="ncr-no">{ncr.no}</h1>
          <StatusChip ncr={ncr} />
          <AgeBadge ncr={ncr} today={today} />
        </div>
      </header>

      <div className="two-col">
        <section className="col col-context" aria-label="ข้อมูลที่บันทึก">
          <dl className="facts">
            <dt>วันที่พบ</dt>
            <dd>{formatDate(ncr.foundOn)}</dd>
            <dt>พบที่</dt>
            <dd>{stageLabel(ncr.stage)}</dd>
            <dt>{originLabel(ncr.stage)}</dt>
            <dd>{ncr.origin}</dd>
            <dt>สินค้า/ชิ้นส่วน</dt>
            <dd>{ncr.product}</dd>
            <dt>ล็อต</dt>
            <dd>{ncr.lot || '—'}</dd>
            <dt>ผู้พบ</dt>
            <dd>{ncr.reportedBy}</dd>
            <dt>บันทึกเมื่อ</dt>
            <dd>{formatDateTime(ncr.createdAt)}</dd>
          </dl>
          <PhotoGallery photos={photos} />
          {can(ncr, 'edit') && (
            <a className="button" href={`#ncr/${ncr.no}/edit`}>
              แก้ไขข้อมูล
            </a>
          )}
        </section>

        <section className="col col-main" aria-label="ปัญหาและการจัดการ">
          <div className="problem">
            <p className="problem-type">{ncr.defectType}</p>
            <p className="problem-qty">
              {formatQty(ncr.qty)} <span>{ncr.unit}</span>
            </p>
            {ncr.description && <p className="pre">{ncr.description}</p>}
            {ncr.containment && (
              <p className="pre">
                <span className="muted">กักกันเบื้องต้น: </span>
                {ncr.containment}
              </p>
            )}
          </div>

          {ncr.disposition && (
            <section className="summary" aria-label="การตัดสิน">
              <h2>การตัดสิน</h2>
              <ul className="summary-lines">
                {ncr.disposition.lines.map((l) => (
                  <li key={l.kind}>
                    {dispositionLabel(l.kind)} <strong>{formatQty(l.qty)}</strong> {ncr.unit}
                  </li>
                ))}
              </ul>
              {ncr.disposition.note && <p className="pre">{ncr.disposition.note}</p>}
              <p className="muted">
                โดย {ncr.disposition.by}
                {ncr.disposition.approvedBy && ` · อนุมัติใช้ตามสภาพโดย ${ncr.disposition.approvedBy}`} · {formatDateTime(ncr.disposition.at)}
              </p>
            </section>
          )}
          {ncr.closure && (
            <section className="summary" data-tone="ok" aria-label="การปิด">
              <h2>ปิดแล้ว</h2>
              <p className="pre">{ncr.closure.note}</p>
              <p className="muted">
                โดย {ncr.closure.by} · {formatDateTime(ncr.closure.at)}
              </p>
            </section>
          )}
          {ncr.cancellation && (
            <section className="summary" data-tone="muted" aria-label="การยกเลิก">
              <h2>ยกเลิกแล้ว</h2>
              <p className="pre">{ncr.cancellation.reason}</p>
              <p className="muted">
                โดย {ncr.cancellation.by} · {formatDateTime(ncr.cancellation.at)}
              </p>
            </section>
          )}

          <CapaBox info={info} ncrs={ncrs} today={today} onOpen={panel === null ? () => setPanel('capa') : undefined} onLink={onLinkCapa} />

          {action}

          {panel === null && (
            <div className="more-actions">
              {canOpenCapa && info.reasons.length === 0 && (
                <button type="button" onClick={() => setPanel('capa')}>
                  เปิด CAPA
                </button>
              )}
              {ncr.status === 'dispositioned' && (
                <button type="button" onClick={() => setPanel('redecide')}>
                  แก้การตัดสิน
                </button>
              )}
              {can(ncr, 'cancel') && (
                <button type="button" className="ghost danger-text" onClick={() => setPanel('cancel')}>
                  ยกเลิก NCR
                </button>
              )}
              {can(ncr, 'reopen') && (
                <button type="button" onClick={() => setPanel('reopen')}>
                  เปิดกลับ
                </button>
              )}
            </div>
          )}

          <section className="history" aria-label="ประวัติ">
            <h2>ประวัติ</h2>
            <ol>
              {[...ncr.history].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`}>
                  <p className="muted">
                    {formatDateTime(h.at)} · {h.by}
                  </p>
                  <p className="pre">{h.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </section>
      </div>
    </article>
  )
}
