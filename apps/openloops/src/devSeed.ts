import { replaceAll, type Snapshot } from './db'
import { DEFAULT_SETTINGS } from './domain/capacity'
import { addDays, toDateKey } from './domain/dates'
import { createLoop, emptyDraft, newStep, scheduleOn, setStatus, toggleStep, type Loop, type LoopDraft } from './domain/loop'

// ชุดข้อมูลตัวอย่างสำหรับทดสอบบนเครื่องนักพัฒนา: เปิด /?seed=demo ตอน npm run dev
// แทนที่ข้อมูลทั้งหมดของ origin นั้น (localhost:5173 แยกจากแอปจริงอยู่แล้ว) ไม่ติดไปกับ build

/** ข้อมูลตัวอย่างอิงจากวันที่ส่งเข้ามา ครอบคลุมทุกสถานการณ์ที่หน้าจอต้องแสดง */
export function demoSnapshot(now: Date): Snapshot {
  const at = (offset: number, hour: number, minute = 0) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute)
  const today = toDateKey(now)
  let order = 0
  const make = (title: string, offset: number, patch: Partial<LoopDraft> = {}) =>
    createLoop({ ...emptyDraft('today'), title, ...patch }, at(offset, 8, order++))
  const done = (loop: Loop, offset: number, hour: number) => setStatus(loop, 'done', at(offset, hour))

  const steps = make('เตรียมสไลด์ประชุมทีม', 0, {
    estimateMinutes: 120,
    steps: [newStep('รวบรวมตัวเลข'), newStep('ทำกราฟ'), newStep('ซ้อมนำเสนอ')],
  })

  const loops: Loop[] = [
    // งานค้างจากวันก่อน และประวัติของวันก่อน
    { ...make('อ่านสัญญาเช่าออฟฟิศใหม่', -3, { estimateMinutes: 60 }) },
    done(make('ตอบอีเมลลูกค้า', -2, { estimateMinutes: 30 }), -2, 9),
    done(make('ส่งรายงานประจำเดือน', -2, { estimateMinutes: 120 }), -2, 15),
    make('ตามใบแจ้งหนี้ค้าง', -1),
    done(make('จองห้องประชุมบ่ายวันศุกร์', -1), -1, 11),
    // วันนี้
    make('โทรหาลูกค้า XYZ เรื่องใบเสนอราคา', 0, { estimateMinutes: 30 }),
    done(make('สรุปยอดขายไตรมาส 3', 0, { estimateMinutes: 60 }), 0, 10),
    toggleStep(steps, steps.steps[0].id, at(0, 9)),
    done(make('เช็กสต็อกกระดาษ', 0), 0, 9),
    setStatus(make('ใบเสนอราคาลูกค้า ABC', 0), 'waiting', at(0, 9), {
      waitingOn: 'พี่นก ฝ่ายบัญชี',
      followUpDate: addDays(today, 2),
    }),
    // วันหน้า และงานที่ยังไม่ลงวัน
    scheduleOn(make('ประชุมทีมฝ่ายขาย', 0, { horizon: 'week' }), addDays(today, 2), at(0, 9)),
    make('จัดตู้เอกสาร', -1, { horizon: 'later' }),
    make('สั่งหมึกพิมพ์', -1, { horizon: 'week' }),
    make('ทำคู่มือพนักงานใหม่', -1, { horizon: 'month', dueDate: addDays(today, 10), estimateMinutes: 240 }),
    // ลบแล้ว ต้องไม่แสดงในโหมดง่าย
    setStatus(make('งานที่ลบไปแล้ว', -1), 'dropped', at(-1, 12)),
  ]
  return { loops, days: [], settings: { ...DEFAULT_SETTINGS, lastBackupAt: now.toISOString() } }
}

/** ถ้า URL มี ?seed=demo: แทนที่ข้อมูลแล้วเอาออกจาก URL รีโหลดจะได้ไม่ทับงานที่ลองจดไว้ */
export async function applySeedFromUrl(): Promise<void> {
  const url = new URL(window.location.href)
  if (url.searchParams.get('seed') !== 'demo') return
  await replaceAll(demoSnapshot(new Date()))
  url.searchParams.delete('seed')
  window.history.replaceState(null, '', url)
}
