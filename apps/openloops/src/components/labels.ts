import type { DayLoad } from '../domain/capacity'
import { withDay, type DateKey } from '../domain/dates'
import type { Loop } from '../domain/loop'
import { formatClock } from '../domain/nudges'

// ข้อความบนหน้าจอที่หลาย component ใช้ร่วมกัน แยกออกจากไฟล์ component เพื่อให้ fast refresh ของ Vite ทำงาน

export function syncedText(iso: string): string {
  const d = new Date(iso)
  const time = formatClock(d.getHours() * 60 + d.getMinutes())
  const sameDay = new Date().toDateString() === d.toDateString()
  return sameDay ? `วันนี้ ${time}` : `${d.getDate()}/${d.getMonth() + 1} ${time}`
}

/** "ยกมาจากเมื่อวาน" สำหรับการยกครั้งแรกของวันนี้ ไม่เช่นนั้นบอกจำนวนครั้งที่เลื่อน */
export function rolloverLabel(loop: Loop, today: DateKey): string | null {
  if (loop.rolloverCount === 0) return null
  if (loop.rolloverCount === 1 && loop.carriedOn === today) {
    return loop.carriedFrom ? withDay('ยกมาจาก', loop.carriedFrom, today) : 'ยกมาจากวันก่อน'
  }
  return `เลื่อนมา ${loop.rolloverCount} ครั้ง`
}

/** ป้ายของปุ่มธุระที่กดเอง: ถ้าวันนั้นมีข้อมูลปฏิทิน ปุ่มนี้คือธุระที่ไม่อยู่ในปฏิทิน จะได้ไม่นับซ้ำ */
export function meetingLabel(load: DayLoad): string {
  return load.calendarMinutes !== null ? 'ธุระอื่นนอกปฏิทิน' : 'ประชุมหรือธุระ'
}
