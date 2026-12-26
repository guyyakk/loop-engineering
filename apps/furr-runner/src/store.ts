import { ANIMALS, type AnimalId } from './core/animals'
import type { Difficulty } from './core/ai'
import { COURSES, type CourseId } from './core/course'
import { PERKS, STARTER, type Outfit } from './core/gear'
import { canWear, CUP, MOST, parseDye, parseOwned, parseTrail, WELCOME, type DyeId, type TrailId, type Wallet } from './core/shop'
import { parseDaily, type Daily } from './daily'

export const DIFFICULTIES: readonly { id: Difficulty; name: string }[] = [
  { id: 'easy', name: 'สบาย ๆ' }, { id: 'normal', name: 'ปกติ' }, { id: 'hard', name: 'ดุเดือด' },
]
export interface Best { time: number; animal: AnimalId }
type Records = Partial<Record<CourseId, Best>>
/** อันดับที่ดีที่สุดของแต่ละด่านในแต่ละระดับคู่แข่ง */
type Wins = Record<CourseId, Partial<Record<Difficulty, number>>>
export interface Saved extends Wallet {
  animal: AnimalId
  course: CourseId
  difficulty: Difficulty
  sound: boolean
  /** กติกาห้อง: เปิดกล่องไอเทม และเหยียบหัวกันได้ */
  items: boolean
  stomp: boolean
  outfits: Record<AnimalId, Outfit>
  /** มีไอเทมกับไม่มีเวลาต่างกันมาก จึงแยกสถิติ */
  best: { items: Records; plain: Records }
  wins: Wins
  daily: Daily
  /** สีขนของแต่ละตัว และของที่โปรยตามหลัง */
  dyes: Record<AnimalId, DyeId | null>
  trail: TrailId | null
  /** ชื่อที่เพื่อนเห็นในห้องเล่นด้วยกัน ว่าง = ใช้ชื่อตัวละคร */
  nick: string
}
/** ชื่อเล่นยาวได้เท่านี้ */
export const NICK = 12
/** กติกาวิ่งเปลี่ยนตั้งแต่ v2 เวลาที่เคยทำใน v1 เทียบกันไม่ได้ จึงเอามาเฉพาะตัวเลือก */
const KEY = 'furr-runner/v2'
const OLD_KEY = 'furr-runner/v1'

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
const isAnimal = (v: unknown): v is AnimalId => ANIMALS.some((a) => a.id === v)

/** ชิ้นที่ไม่รู้จัก หรือเป็นของในร้านที่ยังไม่ได้ซื้อ กลายเป็นไม่ใส่ */
function parseOutfit(raw: unknown, fallback: Outfit, owned: Wallet['owned']): Outfit {
  if (typeof raw !== 'object' || raw === null) return fallback
  const o = record(raw)
  const pick = (slot: keyof Outfit): Outfit[keyof Outfit] => PERKS.find((p) => p.id === o[slot] && canWear({ owned }, slot, p.id))?.id ?? null
  return { hat: pick('hat'), top: pick('top'), shoes: pick('shoes') }
}
function parseRecords(raw: unknown): Records {
  const o = record(raw)
  const out: Records = {}
  for (const { id } of COURSES) {
    const b = o[id] as Partial<Best> | null | undefined
    if (b && typeof b.time === 'number' && Number.isFinite(b.time) && b.time > 0 && isAnimal(b.animal)) out[id] = { time: b.time, animal: b.animal }
  }
  return out
}

function parseWins(raw: unknown): Wins {
  const o = record(raw)
  return Object.fromEntries(COURSES.map(({ id }) => {
    const places = record(o[id])
    return [id, Object.fromEntries(DIFFICULTIES.map((d) => [d.id, places[d.id]]).filter(([, n]) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= ANIMALS.length))]
  })) as Wins
}

/** เปิดร้านครั้งแรก: ของขวัญต้อนรับ บวกเหรียญของถ้วยที่เคยชนะไว้ก่อนมีร้าน */
const opening = (wins: Wins): number => WELCOME + Object.values(wins).reduce((sum, places) => sum + DIFFICULTIES.reduce((n, d) => n + (places[d.id] === 1 ? CUP[d.id] : 0), 0), 0)
/** ตัดช่องว่างเกินและตัวควบคุมออก เหลือไม่เกิน NICK ตัว (นับสระและวรรณยุกต์ไทยรวมกับพยัญชนะ) */
export function cleanNick(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const plain = raw.slice(0, 200).normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()
  return [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(plain)].slice(0, NICK).map((s) => s.segment.slice(0, 4)).join('').replace(/\p{Cs}/gu, '').trim()
}

/** อ่านค่าที่บันทึกไว้โดยไม่เชื่อรูปแบบ ค่าที่เสียถูกแทนด้วยค่าเริ่มต้น */
export function parse(raw: unknown): Saved {
  const o = record(raw)
  const outfits = record(o.outfits)
  const best = record(o.best)
  const dyes = record(o.dyes)
  const owned = parseOwned(o.owned)
  const wins = parseWins(o.wins)
  const trail = parseTrail(o.trail)
  return {
    animal: isAnimal(o.animal) ? o.animal : 'cat',
    course: COURSES.find((c) => c.id === o.course)?.id ?? 'rice',
    difficulty: DIFFICULTIES.find((d) => d.id === o.difficulty)?.id ?? 'normal',
    sound: o.sound !== false,
    items: o.items !== false,
    stomp: o.stomp !== false,
    outfits: Object.fromEntries(ANIMALS.map(({ id }) => [id, parseOutfit(outfits[id], STARTER[id], owned)])) as Record<AnimalId, Outfit>,
    best: { items: parseRecords(best.items), plain: parseRecords(best.plain) },
    wins,
    daily: parseDaily(o.daily),
    coins: typeof o.coins === 'number' && o.coins >= 0 ? Math.min(MOST, Math.floor(o.coins)) : opening(wins),
    owned,
    dyes: Object.fromEntries(ANIMALS.map(({ id }) => {
      const found = parseDye(dyes[id])
      return [id, found && owned.includes(`dye-${found}`) ? found : null]
    })) as Record<AnimalId, DyeId | null>,
    trail: trail && owned.includes(`trail-${trail}`) ? trail : null,
    nick: cleanNick(o.nick),
  }
}
/** สถิติของกติกาที่เลือกอยู่ หรือของสนามที่เปิดหรือปิดไอเทม */
export const records = (s: Saved, items = s.items): Records => (items ? s.best.items : s.best.plain)

/** localStorage อาจใช้ไม่ได้ (โหมดส่วนตัว, อยู่ใน iframe) เกมต้องเล่นได้ตามปกติ */
export function load(): Saved {
  try {
    return parse(JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? 'null'))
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
