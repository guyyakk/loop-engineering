import { ANIMALS, type AnimalId } from '../core/animals'
import type { Difficulty } from '../core/ai'
import { randomOutfit } from '../core/gear'
import type { Rng } from '../core/rng'
import type { Grid, Guest, Seat, Table } from './wire'

/** ข้อตกลงของห้องที่ไม่มีเครื่องกลาง: ทุกเครื่องคิดจากข้อมูลชุดเดียวกัน จึงได้คำตอบตรงกันเอง */

/** คู่แข่งคอมพิวเตอร์ใส่ชุดกี่ชิ้นในแต่ละระดับ */
export const PIECES: Readonly<Record<Difficulty, number>> = { easy: 1, normal: 2, hard: 3 }
/** ช่องออกตัวที่แจกให้คนก่อนหลัง เริ่มจากกลางถนน ใช้เป็นลำดับคนที่คุมคอมพิวเตอร์ด้วย */
export const ORDER = [3, 2, 4, 1, 5, 0, 6] as const

/** เรียงตามใครเข้าห้องก่อน */
export const byArrival = (a: Pick<Guest, 'since' | 'peer'>, b: Pick<Guest, 'since' | 'peer'>): number => a.since - b.since || (a.peer < b.peer ? -1 : 1)

/** เจ้าของห้องคือคนแรกที่นั่งรออยู่ ถ้าไปแต่งตัวหรือลงแข่ง คนถัดไปดูแลแทน คนอื่นจะได้ไม่ต้องรอ */
export function hostOf(guests: readonly Guest[]): Guest | undefined {
  const line = [...guests].sort(byArrival)
  return line.find((g) => g.doing === 'sit') ?? line.find((g) => g.doing !== 'away') ?? line[0]
}

/** ใครได้เป็นตัวไหน: มาก่อนได้ตัวที่อยากเป็น มาทีหลังแล้วซ้ำได้ตัวถัดไปที่ว่าง คนที่เกินจำนวนตัวละครไม่ได้ตัว */
export function casting(guests: readonly Guest[]): Map<string, AnimalId> {
  const out = new Map<string, AnimalId>()
  const taken = new Set<AnimalId>()
  for (const g of [...guests].sort(byArrival).slice(0, ANIMALS.length)) {
    const from = ANIMALS.findIndex((a) => a.id === g.want)
    const free = ANIMALS.map((_, i) => ANIMALS[(from + i) % ANIMALS.length].id).find((id) => !taken.has(id))
    if (!free) break
    taken.add(free)
    out.set(g.peer, free)
  }
  return out
}

/** จัดแถวออกตัว: คนที่นั่งรออยู่ลงแข่ง ช่องที่เหลือเป็นคอมพิวเตอร์ */
export function lineUp(guests: readonly Guest[], table: Table, id: string, rng: Rng): Grid {
  const cast = casting(guests)
  const people = [...guests].sort(byArrival).filter((g) => g.doing === 'sit' && cast.has(g.peer))
  const rest = ANIMALS.map((a) => a.id).filter((a) => !people.some((g) => cast.get(g.peer) === a))
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }
  const seats: Seat[] = []
  ORDER.forEach((slot, i) => {
    const g = people[i] as Guest | undefined
    seats[slot] = g
      ? { animal: cast.get(g.peer) ?? g.want, style: g.style, peer: g.peer, nick: g.nick }
      : { animal: rest[i - people.length], style: { outfit: randomOutfit(rng, PIECES[table.difficulty]), dye: null, trail: null }, peer: null, nick: '' }
  })
  return { id, seed: Math.floor(rng() * 2 ** 31), table, seats }
}
