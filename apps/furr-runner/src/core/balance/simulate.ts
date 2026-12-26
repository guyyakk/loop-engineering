import { expect, it } from 'vitest'
import { ANIMALS, type AnimalId } from '../animals'
import { buildCourse, type CourseId } from '../course'
import { BARE, randomOutfit, type Outfit } from '../gear'
import { Race } from '../race'
import { makeRng } from '../rng'
import { idle } from '../runner'

/** 60 รอบ อันดับเฉลี่ยแกว่งได้ ±0.5 จนผ่านหรือไม่ผ่านขึ้นกับดวง 150 รอบเหลือราว ±0.3 */
const SEEDS = 150
/** เหตุการณ์ที่โดนคนอื่นแกล้ง */
const TROUBLE = new Set(['bump', 'stomp', 'ram', 'slip', 'ink', 'weight'])

/** ให้คอมพิวเตอร์เล่นครบ 7 ตัวหลายรอบต่อโหมด (แยกไฟล์ละด่านเพื่อให้ vitest รันพร้อมกัน) */
export function checkBalance(id: CourseId): void {
  const course = buildCourse(id)
  const ids = ANIMALS.map((a) => a.id)
  it.each([
    ['ปิดไอเทมและเหยียบหัว ไม่ใส่ชุด', false],
    ['เปิดไอเทมและเหยียบหัว ใส่ชุดสุ่ม', true],
  ] as const)('%s: ทุกตัวเข้าเส้น ไม่มีตัวไหนชนะเกินครึ่งหรือรั้งท้ายตลอด', (_, wild) => {
    const wins = Object.fromEntries(ids.map((a) => [a, 0])) as Record<AnimalId, number>
    const place = { ...wins }
    let trouble = 0
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed + 1)
      const outfits = Object.fromEntries(ids.map((a) => [a, wild ? randomOutfit(rng, 2) : BARE])) as Record<AnimalId, Outfit>
      const race = new Race({
        course, player: null, field: [...ids.slice(seed % 7), ...ids.slice(0, seed % 7)], difficulty: 'normal', seed: seed * 97 + 5,
        outfits, rules: { items: wild, stomp: wild },
      })
      for (let i = 0; i < 60 * 150 && !race.done; i++) {
        race.step(idle())
        trouble += race.events.filter((e) => TROUBLE.has(e.kind)).length
        race.events = []
      }
      expect(race.done).toBe(true)
      race.ranking().forEach((r, i) => (place[r.animal.id] += (i + 1) / SEEDS))
      wins[race.ranking()[0].animal.id] += 1
    }
    const each = trouble / SEEDS / ids.length
    console.info(id, wild ? 'เปิดหมด' : 'ปิดหมด', 'ชนะจาก', SEEDS, 'รอบ', JSON.stringify(wins), 'โดนแกล้งตัวละ', each.toFixed(1), 'ครั้งต่อรอบ')
    expect(Math.max(...Object.values(wins))).toBeLessThanOrEqual(SEEDS / 2)
    // อันดับเฉลี่ยบอกตัวที่อ่อนเกินได้แม่นกว่านับว่าเคยชนะไหม ซึ่งขึ้นกับดวง (สมดุลพอดีคือ 4)
    expect(Math.max(...Object.values(place))).toBeLessThan(5)
    // สนุกแต่ไม่วุ่นจนวิ่งไม่ได้: โดนขัดจังหวะเฉลี่ยไม่เกิน 6 ครั้งต่อรอบ
    expect(each).toBeLessThan(6)
  }, 120_000)
}
