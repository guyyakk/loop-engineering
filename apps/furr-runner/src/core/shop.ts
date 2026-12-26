import type { Difficulty } from './ai'
import { ANIMALS, type AnimalId } from './animals'
import { PERKS, SLOTS, type Outfit, type Perk, type Slot } from './gear'

/** สีขน ซื้อครั้งเดียวใช้ได้ทุกตัว */
export const DYES = [
  { id: 'peach', name: 'พีชหวาน', price: 200 }, { id: 'mint', name: 'มินต์เย็น', price: 200 }, { id: 'sky', name: 'ฟ้าใส', price: 200 },
  { id: 'grape', name: 'องุ่นม่วง', price: 260 }, { id: 'candy', name: 'สายไหม', price: 320 }, { id: 'night', name: 'ราตรี', price: 380 }, { id: 'gold', name: 'ทองอร่าม', price: 600 },
] as const
/** ของที่โปรยตามหลังตอนวิ่ง */
export const TRAILS = [
  { id: 'petal', name: 'กลีบซากุระ', price: 180 }, { id: 'bubble', name: 'ฟองสบู่', price: 180 }, { id: 'star', name: 'ดาวทอง', price: 260 },
  { id: 'heart', name: 'หัวใจ', price: 260 }, { id: 'note', name: 'โน้ตเพลง', price: 320 }, { id: 'rainbow', name: 'สายรุ้ง', price: 600 },
] as const
export type DyeId = (typeof DYES)[number]['id']
export type TrailId = (typeof TRAILS)[number]['id']
/** ทุกอย่างที่ตัวละครหนึ่งตัวใส่อยู่ */
export interface Style { outfit: Outfit; dye: DyeId | null; trail: TrailId | null }

export type Shelf = 'gear' | 'dye' | 'trail'
export type WareId = `gear-${Slot}-${Perk}` | `dye-${DyeId}` | `trail-${TrailId}`
interface Goods { id: WareId; name: string; price: number; note: string }
export type Ware = Goods & ({ shelf: 'gear'; slot: Slot; perk: Perk } | { shelf: 'dye'; dye: DyeId } | { shelf: 'trail'; trail: TrailId })

/** ของในร้านทั้งหมด ชุดที่มีให้ใส่ฟรีอยู่แล้วไม่ขาย */
export const WARES: readonly Ware[] = [
  ...PERKS.filter((p) => p.price).flatMap((p) => SLOTS.map((slot): Ware => ({ id: `gear-${slot.id}-${p.id}`, shelf: 'gear', slot: slot.id, perk: p.id, name: slot.gear[p.id], price: p.price, note: `${p.name} +1` }))),
  ...DYES.map((d): Ware => ({ id: `dye-${d.id}`, shelf: 'dye', dye: d.id, name: d.name, price: d.price, note: 'ใช้ได้ทุกตัว' })),
  ...TRAILS.map((t): Ware => ({ id: `trail-${t.id}`, shelf: 'trail', trail: t.id, name: t.name, price: t.price, note: 'โปรยตอนวิ่ง' })),
]

/** ใส่หนึ่งชิ้นทับของเดิมในช่องเดียวกัน หรือถอดออกเมื่อ on = false */
export function fitted(style: Style, ware: Ware, on = true): Style {
  if (ware.shelf === 'gear') return { ...style, outfit: { ...style.outfit, [ware.slot]: on ? ware.perk : null } }
  return ware.shelf === 'dye' ? { ...style, dye: on ? ware.dye : null } : { ...style, trail: on ? ware.trail : null }
}
export const wearing = (style: Style, ware: Ware): boolean =>
  ware.shelf === 'gear' ? style.outfit[ware.slot] === ware.perk : ware.shelf === 'dye' ? style.dye === ware.dye : style.trail === ware.trail

export interface Wallet { coins: number; owned: WareId[] }
export const owns = (w: Pick<Wallet, 'owned'>, id: WareId): boolean => w.owned.includes(id)
/** ชุดฟรีใส่ได้เสมอ ชุดในร้านต้องซื้อก่อน */
export const canWear = (w: Pick<Wallet, 'owned'>, slot: Slot, perk: Perk): boolean => !PERKS.find((p) => p.id === perk)?.price || owns(w, `gear-${slot}-${perk}`)

/** ซื้อหนึ่งชิ้น มีอยู่แล้วหรือเหรียญไม่พอคืน false และไม่หักอะไร */
export function buy(w: Wallet, id: WareId): boolean {
  const ware = WARES.find((x) => x.id === id)
  if (!ware || owns(w, id) || w.coins < ware.price) return false
  w.coins -= ware.price
  w.owned.push(id)
  return true
}

const PRIZES = [60, 45, 35, 28, 22, 18, 15]
const HARDER: Readonly<Record<Difficulty, number>> = { easy: 1, normal: 1.3, hard: 1.6 }
export const CUP: Readonly<Record<Difficulty, number>> = { easy: 60, normal: 90, hard: 120 }
const MISSION = 50
/** ของขวัญเปิดร้านสำหรับคนที่ยังไม่เคยมีเหรียญ */
export const WELCOME = 200
export const MOST = 999_999

export interface Pay { place: number; stars: number; missions: number; cup: number; total: number }
/** เหรียญของหนึ่งรอบ: อันดับ ดาวที่เก็บได้ ภารกิจที่เพิ่งสำเร็จ (ครบทั้งวันได้เพิ่มอีกหนึ่งข้อ) และถ้วยใบใหม่ */
export function wages(o: { place: number; stars: number; difficulty: Difficulty; missions: number; allDone: boolean; newCup: boolean }): Pay {
  const place = Math.round((PRIZES[o.place - 1] ?? 0) * HARDER[o.difficulty])
  const missions = (o.missions + (o.allDone ? 1 : 0)) * MISSION
  const cup = o.newCup ? CUP[o.difficulty] : 0
  return { place, stars: o.stars, missions, cup, total: place + o.stars + missions + cup }
}
export const earn = (w: Wallet, amount: number): void => {
  w.coins = Math.min(MOST, w.coins + amount)
}

export const parseDye = (raw: unknown): DyeId | null => DYES.find((d) => d.id === raw)?.id ?? null
export const parseTrail = (raw: unknown): TrailId | null => TRAILS.find((t) => t.id === raw)?.id ?? null
export const parseOwned = (raw: unknown): WareId[] => (Array.isArray(raw) ? WARES.map((w) => w.id).filter((id) => raw.includes(id)) : [])
export const NO_DYES = Object.fromEntries(ANIMALS.map((a) => [a.id, null])) as Record<AnimalId, DyeId | null>
