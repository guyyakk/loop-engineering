import { ANIMALS, type AnimalId } from './core/animals'
import type { Difficulty } from './core/ai'
import { COURSES, type CourseId } from './core/course'

export const DIFFICULTIES: readonly { id: Difficulty; name: string }[] = [
  { id: 'easy', name: 'สบาย ๆ' }, { id: 'normal', name: 'ปกติ' }, { id: 'hard', name: 'ดุเดือด' },
]
export interface Best { time: number; animal: AnimalId }
export interface Saved {
  animal: AnimalId
  course: CourseId
  difficulty: Difficulty
  sound: boolean
  best: Partial<Record<CourseId, Best>>
}
const KEY = 'furr-runner/v1'
const isAnimal = (v: unknown): v is AnimalId => ANIMALS.some((a) => a.id === v)

/** อ่านค่าที่บันทึกไว้โดยไม่เชื่อรูปแบบ ค่าที่เสียถูกแทนด้วยค่าเริ่มต้น */
export function parse(raw: unknown): Saved {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const out: Saved = {
    animal: isAnimal(o.animal) ? o.animal : 'cat',
    course: COURSES.find((c) => c.id === o.course)?.id ?? 'rice',
    difficulty: DIFFICULTIES.find((d) => d.id === o.difficulty)?.id ?? 'normal',
    sound: o.sound !== false,
    best: {},
  }
  const best = (typeof o.best === 'object' && o.best !== null ? o.best : {}) as Record<string, unknown>
  for (const { id } of COURSES) {
    const b = best[id] as Partial<Best> | null | undefined
    if (b && typeof b.time === 'number' && Number.isFinite(b.time) && b.time > 0 && isAnimal(b.animal)) out.best[id] = { time: b.time, animal: b.animal }
  }
  return out
}

/** localStorage อาจใช้ไม่ได้ (โหมดส่วนตัว, อยู่ใน iframe) เกมต้องเล่นได้ตามปกติ */
export function load(): Saved {
  try {
    return parse(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return parse(null)
  }
}
export function save(state: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // เก็บไม่ได้ก็แค่ไม่จำข้ามรอบ
  }
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds * 100))
  const m = Math.floor(total / 6000)
  const s = Math.floor((total % 6000) / 100)
  return `${m}:${String(s).padStart(2, '0')}.${String(total % 100).padStart(2, '0')}`
}
