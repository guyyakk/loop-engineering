export type AnimalId = 'cat' | 'dog' | 'sheep' | 'goat' | 'elephant' | 'horse' | 'cow'
export type SkillKind = 'ghost' | 'freeDash' | 'float' | 'smash' | 'quake' | 'gallop' | 'milk'

export interface Stats {
  /** ความเร็วสูงสุด */
  speed: number
  /** ออกตัวและกลับมาเร็วหลังสะดุด */
  accel: number
  /** กระโดดสูง */
  jump: number
  /** แรงสำหรับแดช */
  stamina: number
  /** ชนคนอื่นแรง และยืนมั่นเมื่อถูกชน */
  power: number
  /** เลี้ยวไวและหยุดได้ทันใจ */
  control: number
}

export interface Animal {
  id: AnimalId
  name: string
  species: string
  bib: number
  line: string
  stats: Stats
  /** พลังพิเศษที่ได้ตอนแปลงร่างเกรี้ยวกราด */
  skill: { kind: SkillKind; name: string; text: string; seconds: number; boost: number }
}

export const ANIMALS: readonly Animal[] = [
  {
    id: 'cat', name: 'ส้มจี๊ด', species: 'แมว', bib: 9, line: 'กระโดดสูง ตัวเบา หลบเก่ง',
    stats: { speed: 3, accel: 4, jump: 5, stamina: 2, power: 1, control: 5 },
    skill: { kind: 'ghost', name: 'ย่องไร้เงา', text: 'วิ่งทะลุสิ่งกีดขวางทุกอย่าง', seconds: 4.8, boost: 1.36 },
  },
  {
    id: 'dog', name: 'ถุงทอง', species: 'หมา', bib: 11, line: 'เก่งรอบด้าน เหมาะกับมือใหม่',
    stats: { speed: 3, accel: 4, jump: 3, stamina: 4, power: 3, control: 3 },
    skill: { kind: 'freeDash', name: 'ตามกลิ่นกระดูก', text: 'แดชเต็มฝีเท้าโดยไม่เสียแรง', seconds: 3.5, boost: 1.33 },
  },
  {
    id: 'sheep', name: 'ปุยนุ่น', species: 'แกะ', bib: 22, line: 'แรงเยอะ แดชได้นานที่สุด',
    stats: { speed: 2, accel: 3, jump: 4, stamina: 5, power: 2, control: 3 },
    skill: { kind: 'float', name: 'ขนฟูลอยฟ้า', text: 'ลอยข้ามหลุมและสิ่งกีดขวาง', seconds: 4.5, boost: 1.37 },
  },
  {
    id: 'goat', name: 'เคราแหลม', species: 'แพะ', bib: 7, line: 'ปีนป่ายคล่อง พุ่งชนไม่กลัวใคร',
    stats: { speed: 3, accel: 3, jump: 5, stamina: 3, power: 4, control: 3 },
    skill: { kind: 'smash', name: 'ขวิดทะลุทุ่ง', text: 'พุ่งแรงและพังของที่ขวางทาง', seconds: 3.3, boost: 1.42 },
  },
  {
    id: 'elephant', name: 'ใบบัว', species: 'ช้าง', bib: 100, line: 'ตัวใหญ่ วิ่งเร็วเมื่อติดลม',
    stats: { speed: 4, accel: 2, jump: 2, stamina: 4, power: 5, control: 1 },
    skill: { kind: 'quake', name: 'กระทืบสะท้านดิน', text: 'คู่แข่งใกล้ ๆ ที่เท้าติดพื้นล้มหมด', seconds: 3.4, boost: 1.22 },
  },
  {
    id: 'horse', name: 'สายลม', species: 'ม้า', bib: 1, line: 'เร็วที่สุดในทุ่ง แต่หมดแรงไว',
    stats: { speed: 5, accel: 3, jump: 3, stamina: 1, power: 3, control: 2 },
    skill: { kind: 'gallop', name: 'ควบสุดฝีเท้า', text: 'เร่งความเร็วสูงสุดในเกม', seconds: 2.7, boost: 1.46 },
  },
  {
    id: 'cow', name: 'นมสด', species: 'วัว', bib: 45, line: 'หนักแน่น วิ่งสม่ำเสมอ',
    stats: { speed: 4, accel: 2, jump: 2, stamina: 5, power: 4, control: 2 },
    skill: { kind: 'milk', name: 'นมเย็นชื่นใจ', text: 'แรงกลับมาเต็ม แดชต่อได้ทันที', seconds: 4.2, boost: 1.18 },
  },
]

export function animal(id: AnimalId): Animal {
  const found = ANIMALS.find((a) => a.id === id)
  if (!found) throw new Error(`ไม่มีสัตว์ชื่อ ${id}`)
  return found
}
