import type { AnimalId, Stats } from './animals'
import type { Rng } from './rng'

export type Slot = 'hat' | 'top' | 'shoes'
/** ค่าพลังที่ชุดเพิ่มให้ได้ */
export type Perk = 'speed' | 'accel' | 'power' | 'control' | 'jump' | 'stamina'
/** ช่องละหนึ่งชิ้น เก็บเป็นค่าพลังที่ชิ้นนั้นเพิ่ม (แต่ละช่องมีครบทุกแบบ) */
export type Outfit = Readonly<Record<Slot, Perk | null>>

/** price 0 = มีให้ใส่ตั้งแต่แรก นอกนั้นคือราคาต่อชิ้นในร้านค้า */
export const PERKS: readonly { id: Perk; name: string; price: number }[] = [
  { id: 'speed', name: 'ความเร็ว', price: 0 }, { id: 'accel', name: 'อัตราเร่ง', price: 0 }, { id: 'power', name: 'แรงชน', price: 0 }, { id: 'control', name: 'ควบคุม', price: 0 },
  { id: 'jump', name: 'กระโดด', price: 300 }, { id: 'stamina', name: 'ความอึด', price: 300 },
]
const FREE = PERKS.filter((p) => !p.price)
export const SLOTS: readonly { id: Slot; name: string; gear: Readonly<Record<Perk, string>> }[] = [
  { id: 'hat', name: 'หมวก', gear: { speed: 'ผ้าคาดหัวสายฟ้า', accel: 'หมวกใบพัด', power: 'หมวกเหล็ก', control: 'หมวกแก๊ป', jump: 'หูกระต่าย', stamina: 'มงกุฎดอกไม้' } },
  { id: 'top', name: 'เสื้อ', gear: { speed: 'เสื้อกล้ามลู่ลม', accel: 'เป้จรวด', power: 'เกราะไหล่', control: 'ผ้าคลุมหางเสือ', jump: 'ปีกนางฟ้า', stamina: 'เป้กระติกน้ำ' } },
  { id: 'shoes', name: 'รองเท้า', gear: { speed: 'รองเท้าปีก', accel: 'รองเท้าล้อไฟ', power: 'บูทเหล็ก', control: 'รองเท้าปุ่ม', jump: 'รองเท้าสปริง', stamina: 'ถุงเท้าลายทาง' } },
]
export const BARE: Outfit = { hat: null, top: null, shoes: null }

/** ชุดแรกของแต่ละตัว เปลี่ยนได้ในห้องตัวละคร */
export const STARTER: Readonly<Record<AnimalId, Outfit>> = {
  cat: { hat: 'control', top: 'speed', shoes: 'speed' },
  dog: { hat: 'speed', top: 'control', shoes: 'accel' },
  sheep: { hat: 'accel', top: 'speed', shoes: 'control' },
  goat: { hat: 'power', top: 'power', shoes: 'speed' },
  elephant: { hat: 'accel', top: 'accel', shoes: 'power' },
  horse: { hat: 'speed', top: 'control', shoes: 'speed' },
  cow: { hat: 'power', top: 'accel', shoes: 'power' },
}

export function withGear(base: Stats, outfit: Outfit): Stats {
  const out = { ...base }
  for (const { id } of SLOTS) {
    const perk = outfit[id]
    if (perk) out[perk] += 1
  }
  return out
}

/** ชุดสุ่มของคู่แข่ง ใส่ pieces ชิ้น ไม่ใช้ของในร้าน */
export function randomOutfit(rng: Rng, pieces: number): Outfit {
  const slots = SLOTS.map((s) => s.id)
  const out: Record<Slot, Perk | null> = { ...BARE }
  for (let i = 0; i < pieces && slots.length; i++) {
    const [slot] = slots.splice(Math.floor(rng() * slots.length), 1)
    out[slot] = FREE[Math.floor(rng() * FREE.length)].id
  }
  return out
}
