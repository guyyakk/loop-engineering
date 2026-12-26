import { describe, expect, it } from 'vitest'
import { PERKS, randomOutfit, SLOTS } from './gear'
import { makeRng } from './rng'
import { buy, canWear, DYES, earn, MOST, parseOwned, TRAILS, wages, WARES, type Wallet } from './shop'

describe('ร้านค้า', () => {
  it('ขายเฉพาะของใหม่ รหัสไม่ซ้ำ และชุดฟรีไม่ถูกเอามาขาย', () => {
    expect(new Set(WARES.map((w) => w.id)).size).toBe(WARES.length)
    expect(WARES).toHaveLength(6 + DYES.length + TRAILS.length)
    for (const w of WARES) expect([w.id, w.price > 0, w.name.length > 0]).toEqual([w.id, true, true])
    for (const slot of SLOTS) for (const perk of ['speed', 'accel', 'power', 'control'] as const) expect(canWear({ owned: [] }, slot.id, perk)).toBe(true)
    expect(canWear({ owned: [] }, 'hat', 'jump')).toBe(false)
    expect(canWear({ owned: ['gear-hat-jump'] }, 'hat', 'jump')).toBe(true)
    expect(canWear({ owned: ['gear-hat-jump'] }, 'shoes', 'jump')).toBe(false)
  })
  it('ซื้อแล้วหักเหรียญครั้งเดียว กดซ้ำไม่หักอีก เหรียญไม่พอซื้อไม่ได้', () => {
    const w: Wallet = { coins: 500, owned: [] }
    expect(buy(w, 'dye-mint')).toBe(true)
    expect(w).toEqual({ coins: 300, owned: ['dye-mint'] })
    expect(buy(w, 'dye-mint')).toBe(false)
    expect(w).toEqual({ coins: 300, owned: ['dye-mint'] })
    expect(buy(w, 'dye-gold')).toBe(false)
    expect(buy(w, 'dye-nothing' as 'dye-mint')).toBe(false)
    expect(w).toEqual({ coins: 300, owned: ['dye-mint'] })
    expect(buy(w, 'gear-top-stamina')).toBe(true)
    expect(w.coins).toBe(0)
  })
  it('อันดับดีกว่า คู่แข่งเก่งกว่า ได้เหรียญมากกว่า และทุกอันดับได้เหรียญ', () => {
    const pay = (place: number, difficulty: 'easy' | 'normal' | 'hard' = 'normal'): number => wages({ place, stars: 0, difficulty, missions: 0, allDone: false, newCup: false }).total
    for (let place = 1; place < 7; place++) expect(pay(place)).toBeGreaterThan(pay(place + 1))
    expect(pay(7)).toBeGreaterThan(0)
    expect(pay(1, 'hard')).toBeGreaterThan(pay(1, 'normal'))
    expect(pay(1, 'normal')).toBeGreaterThan(pay(1, 'easy'))
  })
  it('รายการย่อยรวมกันเท่ากับยอดที่ได้ และเหรียญไม่เกินเพดาน', () => {
    const pay = wages({ place: 1, stars: 31, difficulty: 'hard', missions: 2, allDone: true, newCup: true })
    expect(pay).toEqual({ place: 96, stars: 31, missions: 150, cup: 120, total: 397 })
    const w: Wallet = { coins: MOST - 5, owned: [] }
    earn(w, pay.total)
    expect(w.coins).toBe(MOST)
  })
  it('รายการของที่มีอ่านแบบไม่เชื่อรูปแบบ', () => {
    expect(parseOwned(['trail-star', 'dye-mint', 'dye-mint', 'hack', 4, null])).toEqual(['dye-mint', 'trail-star'])
    for (const bad of [null, 'dye-mint', { 0: 'dye-mint' }, 7]) expect(parseOwned(bad)).toEqual([])
  })
  it('คู่แข่งไม่ใส่ของในร้าน', () => {
    const sold = PERKS.filter((p) => p.price).map((p) => p.id)
    const rng = makeRng(4)
    for (let i = 0; i < 200; i++) for (const perk of Object.values(randomOutfit(rng, 3))) expect(sold).not.toContain(perk)
  })
})
