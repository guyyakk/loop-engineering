import { useState } from 'react'
import { parseBackup, type Backup, type BackupSummary } from '../domain/backup'
import { formatDateTime } from '../domain/dates'

interface DataPageProps {
  ncrCount: number
  lastBackupAt: string | null
  demo: boolean
  /** รูปทั้งหมดโหลดเสร็จแล้ว (ต้องพร้อมก่อนกดสำรอง) */
  photosReady: boolean
  onExportCsv: () => void
  onBackup: () => Promise<void>
  onImport: (backup: Backup) => Promise<void>
  onResetDemo: () => Promise<void>
}

type Pending = { backup: Backup; summary: BackupSummary; fileName: string }

/** ส่งออก CSV, สำรองและนำเข้าไฟล์, โหมดตัวอย่าง */
export function DataPage({ ncrCount, lastBackupAt, demo, photosReady, onExportCsv, onBackup, onImport, onResetDemo }: DataPageProps) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(task: () => Promise<void>, ok: string) {
    setBusy(true)
    setMessage(null)
    try {
      await task()
      setMessage({ tone: 'ok', text: ok })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'ทำไม่สำเร็จ' })
    } finally {
      setBusy(false)
    }
  }

  async function pickFile(file: File) {
    setMessage(null)
    setPending(null)
    const result = parseBackup(await file.text())
    if (!result.ok) return setMessage({ tone: 'error', text: result.error })
    setPending({ backup: result.backup, summary: result.summary, fileName: file.name })
  }

  return (
    <section className="page data-page" aria-label="ข้อมูล">
      <header className="page-head">
        <h1>ข้อมูล</h1>
      </header>
      <p className="muted">
        ข้อมูลทั้งหมดอยู่ในเครื่องนี้ (ใน browser) ไม่มี server — ถ้าล้างข้อมูล browser หรือเครื่องหาย ข้อมูลจะหายด้วย ให้สำรองเป็นไฟล์เก็บไว้ที่อื่นเสมอ
      </p>
      {message && (
        <p className="notice" data-tone={message.tone} role="status">
          {message.text}
        </p>
      )}

      <div className="data-grid">
        <section className="panel" aria-label="ส่งออกไป Excel">
          <h2>ส่งออกไป Excel</h2>
          <p className="muted">ไฟล์ CSV ของ NCR ทุกใบ เปิดด้วย Excel ได้ทันที ภาษาไทยไม่เพี้ยน</p>
          <button type="button" className="primary" disabled={!ncrCount} onClick={onExportCsv}>
            ดาวน์โหลด CSV ({ncrCount} ใบ)
          </button>
        </section>

        <section className="panel" aria-label="สำรองข้อมูล">
          <h2>สำรองข้อมูล</h2>
          <p className="muted">
            {lastBackupAt ? `สำรองล่าสุด ${formatDateTime(lastBackupAt)}` : 'ยังไม่เคยสำรองจากเครื่องนี้'} — ไฟล์มี NCR ประวัติ รูป และรายการปุ่มเลือก
          </p>
          <button
            type="button"
            className="primary"
            disabled={busy || !photosReady}
            onClick={() => void run(onBackup, 'ดาวน์โหลดไฟล์สำรองแล้ว เก็บไฟล์ไว้นอกเครื่องนี้')}
          >
            {photosReady ? 'ดาวน์โหลดไฟล์สำรอง' : 'กำลังเตรียมรูป…'}
          </button>
        </section>

        <section className="panel" aria-label="นำเข้าไฟล์สำรอง">
          <h2>นำเข้าไฟล์สำรอง</h2>
          <p className="muted">ใช้ย้ายข้อมูลมาเครื่องใหม่ หรือกู้ข้อมูลคืน ไฟล์จะถูกตรวจทั้งไฟล์ก่อน ข้อมูลเดิมไม่ถูกแตะจนกว่าจะกดยืนยัน</p>
          <label className="button">
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void pickFile(file)
              }}
            />
            เลือกไฟล์สำรอง
          </label>
          {pending && (
            <div className="confirm" role="group" aria-label="ยืนยันการนำเข้า">
              <p>
                <strong>{pending.fileName}</strong> — สำรองเมื่อ {formatDateTime(pending.summary.exportedAt)}: NCR {pending.summary.ncrs} ใบ (ค้าง{' '}
                {pending.summary.active}) รูป {pending.summary.photos} รูป
              </p>
              {ncrCount > 0 && <p className="danger-text">ข้อมูลในเครื่องนี้ (NCR {ncrCount} ใบ) จะถูกแทนที่ทั้งหมด</p>}
              <div className="form-actions">
                <button type="button" className="ghost" onClick={() => setPending(null)}>
                  ไม่นำเข้า
                </button>
                <button
                  type="button"
                  className={ncrCount > 0 ? 'danger' : 'primary'}
                  disabled={busy}
                  onClick={() => {
                    const { backup } = pending
                    setPending(null)
                    void run(() => onImport(backup), `นำเข้าแล้ว: NCR ${backup.ncrs.length} ใบ`)
                  }}
                >
                  {ncrCount > 0 ? 'แทนที่ข้อมูลในเครื่องนี้' : 'นำเข้า'}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="panel" aria-label="โหมดตัวอย่าง">
          <h2>โหมดตัวอย่าง</h2>
          {demo ? (
            <>
              <p className="muted">ตอนนี้ใช้ข้อมูลตัวอย่าง แยกจากข้อมูลจริงในเครื่องนี้ ลองกดอะไรก็ได้ ข้อมูลจริงไม่ถูกแตะ</p>
              <div className="form-actions">
                <button type="button" disabled={busy} onClick={() => void run(onResetDemo, 'สร้างข้อมูลตัวอย่างใหม่แล้ว')}>
                  เริ่มข้อมูลตัวอย่างใหม่
                </button>
                <a className="button" href={`${window.location.pathname}#`}>
                  กลับไปข้อมูลจริง
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="muted">ลองใช้กับ NCR ตัวอย่างย้อนหลังประมาณ 1 ปี (มีทั้งค้าง เกินกำหนด และปิดแล้ว) ในฐานข้อมูลแยก ข้อมูลจริงไม่ถูกแตะ</p>
              <a className="button" href="?demo#">
                เปิดโหมดตัวอย่าง
              </a>
            </>
          )}
        </section>
      </div>
    </section>
  )
}
