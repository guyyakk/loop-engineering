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
}

export interface Animal {
  id: AnimalId
  name: string
  species: string
  bib: number
  line: string
  stats: Stats
  /** ตัวหนักเบียดตัวเบากระเด็น */
  mass: number
  skill: { kind: SkillKind; name: string; text: string; seconds: number; boost: number }
}

export const ANIMALS: readonly Animal[] = [
  {
    id: 'cat', name: 'ส้มจี๊ด', species: 'แมว', bib: 9, line: 'กระโดดสูง ตัวเบา หลบเก่ง',
    stats: { speed: 3, accel: 4, jump: 5, stamina: 2 }, mass: 0.8,
    skill: { kind: 'ghost', name: 'ย่องไร้เงา', text: 'วิ่งทะลุสิ่งกีดขวางทุกอย่าง', seconds: 4.1, boost: 1.33 },
  },
  {
    id: 'dog', name: 'ถุงทอง', species: 'หมา', bib: 11, line: 'เก่งรอบด้าน เหมาะกับมือใหม่',
    stats: { speed: 3, accel: 4, jump: 3, stamina: 4 }, mass: 1,
    skill: { kind: 'freeDash', name: 'ตามกลิ่นกระดูก', text: 'แดชเต็มฝีเท้าโดยไม่เสียแรง', seconds: 3.8, boost: 1.36 },
  },
  {
    id: 'sheep', name: 'ปุยนุ่น', species: 'แกะ', bib: 22, line: 'แรงเยอะ แดชได้นานที่สุด',
    stats: { speed: 2, accel: 3, jump: 4, stamina: 5 }, mass: 0.9,
    skill: { kind: 'float', name: 'ขนฟูลอยฟ้า', text: 'ลอยข้ามหลุมและสิ่งกีดขวาง', seconds: 3.6, boost: 1.34 },
  },
  {
    id: 'goat', name: 'เคราแหลม', species: 'แพะ', bib: 7, line: 'ปีนป่ายคล่อง พุ่งชนไม่กลัวใคร',
    stats: { speed: 3, accel: 3, jump: 5, stamina: 3 }, mass: 1.1,
    skill: { kind: 'smash', name: 'ขวิดทะลุทุ่ง', text: 'พุ่งแรงและพังของที่ขวางทาง', seconds: 2.7, boost: 1.42 },
  },
  {
    id: 'elephant', name: 'ใบบัว', species: 'ช้าง', bib: 100, line: 'ตัวใหญ่ วิ่งเร็วเมื่อติดลม',
    stats: { speed: 5, accel: 1, jump: 2, stamina: 4 }, mass: 3,
    skill: { kind: 'quake', name: 'กระทืบสะท้านดิน', text: 'คู่แข่งใกล้ ๆ ที่เท้าติดพื้นล้มหมด', seconds: 2.4, boost: 1.27 },
  },
  {
    id: 'horse', name: 'สายลม', species: 'ม้า', bib: 1, line: 'เร็วที่สุดในทุ่ง แต่หมดแรงไว',
    stats: { speed: 5, accel: 3, jump: 3, stamina: 1 }, mass: 1.4,
    skill: { kind: 'gallop', name: 'ควบสุดฝีเท้า', text: 'เร่งความเร็วสูงสุดในเกม', seconds: 2.6, boost: 1.46 },
  },
  {
    id: 'cow', name: 'นมสด', species: 'วัว', bib: 45, line: 'หนักแน่น วิ่งสม่ำเสมอ',
    stats: { speed: 4, accel: 2, jump: 2, stamina: 5 }, mass: 2,
    skill: { kind: 'milk', name: 'นมเย็นชื่นใจ', text: 'แรงกลับมาเต็มและวิ่งเร็วขึ้น', seconds: 4.6, boost: 1.24 },
  },
]

export function animal(id: AnimalId): Animal {
  const found = ANIMALS.find((a) => a.id === id)
  if (!found) throw new Error(`ไม่มีสัตว์ชื่อ ${id}`)
  return found
}
