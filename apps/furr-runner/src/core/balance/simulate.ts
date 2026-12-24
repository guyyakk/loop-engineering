import { expect } from 'vitest'
import { ANIMALS, type AnimalId } from '../animals'
import { buildCourse, type CourseId } from '../course'
import { Race } from '../race'

const SEEDS = 60

/** ให้คอมพิวเตอร์เล่นครบ 7 ตัว 60 รอบ: ทุกตัวต้องเข้าเส้น และไม่มีตัวไหนชนะเกินครึ่ง (แยกไฟล์ละด่านเพื่อให้ vitest รันพร้อมกัน) */
export function checkBalance(id: CourseId): void {
  const course = buildCourse(id)
  const field = ANIMALS.map((a) => a.id)
  const wins = Object.fromEntries(field.map((a) => [a, 0])) as Record<AnimalId, number>
  for (let seed = 0; seed < SEEDS; seed++) {
    const race = new Race({ course, player: null, field: [...field.slice(seed % 7), ...field.slice(0, seed % 7)], difficulty: 'normal', seed: seed * 97 + 5 })
    race.finishAll()
    expect(race.done).toBe(true)
    const order = race.ranking()
    expect(order[6].finish).toBeLessThan(150)
    wins[order[0].animal.id] += 1
  }
  console.info(id, 'ชนะจาก', SEEDS, 'รอบ', JSON.stringify(wins))
  expect(Math.max(...Object.values(wins))).toBeLessThanOrEqual(SEEDS / 2)
  expect(Math.min(...Object.values(wins))).toBeGreaterThan(0)
}
