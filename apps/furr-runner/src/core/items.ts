import { strike } from './contact'
import { gapAt, obstacleX } from './course'
import type { Race } from './race'
import { STEP, type Runner } from './runner'

export type ItemKind = 'chili' | 'spring' | 'bubble' | 'ink' | 'weight' | 'banana' | 'melon'
export interface ItemInfo {
  id: ItemKind
  name: string
  text: string
  /** โอกาสได้ตอนนำและตอนรั้งท้าย (น้ำหนักสัมพัทธ์) */
  lead: number
  chase: number
}
export const ITEMS: readonly ItemInfo[] = [
  { id: 'chili', name: 'พริกขี้หนู', text: 'วิ่งเร็วขึ้นพักหนึ่ง', lead: 2, chase: 5 },
  { id: 'spring', name: 'สปริง', text: 'เด้งทุกก้าวและเติมเกจ', lead: 2, chase: 3 },
  { id: 'bubble', name: 'ฟองสบู่', text: 'กันคนอื่นแกล้งได้หนึ่งครั้ง', lead: 4, chase: 1 },
  { id: 'ink', name: 'เมฆหมึก', text: 'บังตาคนข้างหน้า', lead: 1, chase: 3 },
  { id: 'weight', name: 'ลูกตุ้ม', text: 'คนข้างหน้ากระโดดไม่ได้', lead: 1, chase: 3 },
  { id: 'banana', name: 'เปลือกกล้วย', text: 'วางไว้ข้างหลัง ใครเหยียบก็ล้ม', lead: 5, chase: 1 },
  { id: 'melon', name: 'แตงโมกลิ้ง', text: 'กลิ้งไปชนคนข้างหน้าให้ล้ม', lead: 1, chase: 4 },
]
export const itemInfo = (id: ItemKind): ItemInfo => ITEMS[ITEMS.findIndex((i) => i.id === id)]

/** ของที่วางหรือกลิ้งอยู่บนถนน */
export interface Trap {
  id: number
  kind: 'banana' | 'melon'
  s: number
  x: number
  speed: number
  owner: number
  life: number
  /** เพิ่งปล่อย ยังไม่ทำให้เจ้าของล้ม */
  fresh: number
}

/** ผลอยู่กี่วินาที */
export const LASTS = { chili: 2.3, spring: 5, bubble: 9, ink: 4.2, weight: 3.8 } as const
const RANGE = 45
/** ของบนถนนตอนเพิ่งปล่อย: ความเร็ว อยู่ได้นานแค่ไหน และเจ้าของปลอดภัยกี่วินาทีแรก */
export const FRESH_TRAP: Readonly<Record<Trap['kind'], Pick<Trap, 'speed' | 'life' | 'fresh'>>> = {
  banana: { speed: 0, life: 24, fresh: 0.8 },
  melon: { speed: 25, life: 2.6, fresh: 0.6 },
}

/** สุ่มของตามอันดับ: ตัวท้ายได้ของไล่ตาม ตัวนำได้ของป้องกัน */
export function pickItem(race: Race, r: Runner): ItemKind {
  const behind = race.ranking().indexOf(r) / Math.max(1, race.runners.length - 1)
  const weights = ITEMS.map((i) => i.lead + (i.chase - i.lead) * behind)
  let roll = r.brain.rng() * weights.reduce((a, b) => a + b, 0)
  const found = ITEMS.find((_, i) => (roll -= weights[i]) < 0)
  return (found ?? ITEMS[0]).id
}

/** ตัวใกล้ที่สุดที่อยู่ข้างหน้า ถ้านำอยู่แล้วให้เล็งข้างหลังแทน ของจะได้ไม่เสียเปล่า */
export function targets(race: Race, r: Runner, count: number): Runner[] {
  const near = race.runners.filter((o) => o !== r && o.finish === null && Math.abs(o.s - r.s) < RANGE)
  const ahead = near.filter((o) => o.s >= r.s)
  return (ahead.length ? ahead : near).sort((a, b) => Math.abs(a.s - r.s) - Math.abs(b.s - r.s)).slice(0, count)
}

export function useItem(race: Race, r: Runner): void {
  const kind = r.item
  if (!kind) return
  // ไม่มีใครอยู่ใกล้พอให้โดน: ยังไม่ใช้ เก็บไว้ก่อน
  const prey = kind === 'ink' ? targets(race, r, 3) : kind === 'weight' ? targets(race, r, 1) : null
  if (prey?.length === 0) return race.emit('far', r.index)
  r.item = null
  race.emit('use', r.index, ITEMS.findIndex((i) => i.id === kind))
  switch (kind) {
    case 'chili':
      r.boostTime = r.hot = LASTS.chili
      return
    case 'spring':
      r.springy = LASTS.spring
      r.heavy = 0
      if (r.grounded) race.bounce(r, 'item')
      return
    case 'bubble':
      r.shield = LASTS.bubble
      return
    case 'ink':
    case 'weight':
      for (const t of prey ?? []) strike(race, kind, r, t)
      return
    case 'banana': {
      // เพิ่งข้ามหลุมมา: วางที่ขอบหลุมฝั่งโน้นแทน ไม่ลอยอยู่กลางน้ำ
      const hole = gapAt(race.course, r.s - 1.5)
      return race.drop({ kind, ...FRESH_TRAP[kind], s: hole ? hole.s0 - 0.5 : r.s - 1.5, x: r.x, owner: r.index })
    }
    case 'melon':
      return race.drop({ kind, ...FRESH_TRAP[kind], s: r.s + 1.5, x: r.x, owner: r.index })
  }
}

export function moveTraps(race: Race): void {
  for (const t of race.traps) {
    t.life -= STEP
    t.fresh = Math.max(0, t.fresh - STEP)
    if (t.speed) {
      t.s += t.speed * STEP
      // เลี้ยวหาตัวข้างหน้าได้นิดหน่อย ไม่งั้นแทบไม่โดนใคร
      const prey = race.runners.filter((o) => o.index !== t.owner && o.finish === null && o.s > t.s && o.s < t.s + 13).sort((a, b) => a.s - b.s)[0]
      if (prey) t.x += Math.max(-2.4 * STEP, Math.min(2.4 * STEP, prey.x - t.x))
      const wall = race.course.obstacles.some((o) => o.kind !== 'hurdle' && !race.broken.has(o.id) && Math.abs(o.s - t.s) < o.d + 0.4 && Math.abs(obstacleX(o, race.time) - t.x) < o.w + 0.3)
      if (wall || gapAt(race.course, t.s)) t.life = 0
    }
    for (const r of race.runners) {
      if (t.life <= 0) break
      if (!r.own || r.finish !== null || r.mode !== 'run' || r.safe > 0 || (r.index === t.owner && t.fresh > 0)) continue
      if (Math.abs(r.s - t.s) > 0.8 || Math.abs(r.x - t.x) > 0.8 || r.y > 0.7) continue
      t.life = 0
      const fell = !race.guard(r)
      if (fell) race.slip(r, t.owner)
      race.relay?.tell({ kind: 'gone', trap: t.id, runner: r.index, fell })
    }
  }
  race.traps = race.traps.filter((t) => t.life > 0)
}
