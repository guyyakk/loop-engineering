import type { Stage } from './ncr'

// รายการที่ใช้เป็นปุ่มเลือกในฟอร์ม เก็บในเครื่องและอยู่ในไฟล์สำรอง

export interface Lists {
  defectTypes: string[]
  /** ชื่อคนที่เคยใช้ ล่าสุดก่อน */
  people: string[]
  /** พบที่ล่าสุด เลือกไว้ให้ในฟอร์มถัดไป */
  lastStage: Stage | null
}

export const DEFAULT_DEFECT_TYPES = [
  'ขนาดไม่ได้ตามสเปก',
  'รอยขีดข่วนหรือผิวไม่สวย',
  'บุบ แตก ร้าว',
  'สีผิดหรือไม่สม่ำเสมอ',
  'ประกอบผิดหรือชิ้นส่วนขาด',
  'ปนเปื้อนหรือสิ่งแปลกปลอม',
  'ฉลากหรือบรรจุภัณฑ์ผิด',
  'ทดสอบการทำงานไม่ผ่าน',
  'อื่น ๆ',
]

export const UNITS = ['ชิ้น', 'กก.', 'ม.', 'ม้วน', 'กล่อง']

export const DEFAULT_LISTS: Lists = { defectTypes: DEFAULT_DEFECT_TYPES, people: [], lastStage: null }

export const MAX_PEOPLE = 12

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('th') === b.trim().toLocaleLowerCase('th')

/** ย้ายชื่อขึ้นหน้าสุด (เพิ่มถ้ายังไม่มี) */
export function rememberPerson(people: string[], name: string): string[] {
  const clean = name.trim()
  if (!clean) return people
  return [clean, ...people.filter((p) => !same(p, clean))].slice(0, MAX_PEOPLE)
}

/** เพิ่มประเภทของเสียต่อท้าย ถ้ายังไม่มี (ไม่สนตัวพิมพ์และช่องว่างหัวท้าย) */
export function addDefectType(types: string[], name: string): string[] {
  const clean = name.trim()
  if (!clean || types.some((t) => same(t, clean))) return types
  return [...types, clean]
}

/** จำชื่อคน ประเภทของเสีย และพบที่ล่าสุดหลังบันทึก */
export function rememberUse(lists: Lists, use: { people?: string[]; defectType?: string; stage?: Stage }): Lists {
  let people = lists.people
  // คนแรกในรายการต้องเป็นคนที่ใช้ล่าสุด จึงจำจากท้ายมาหน้า
  for (const name of [...(use.people ?? [])].reverse()) people = rememberPerson(people, name)
  return {
    defectTypes: use.defectType ? addDefectType(lists.defectTypes, use.defectType) : lists.defectTypes,
    people,
    lastStage: use.stage ?? lists.lastStage,
  }
}
