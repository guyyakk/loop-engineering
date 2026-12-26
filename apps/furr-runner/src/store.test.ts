import { describe, expect, it } from 'vitest'
import { COURSES } from './core/course'
import { STARTER } from './core/gear'
import { NO_DYES, WELCOME } from './core/shop'
import { KEYS } from './input'
import { cleanNick, clock, NICK, parse, records } from './store'

const NO_WINS = Object.fromEntries(COURSES.map((c) => [c.id, {}]))

describe('ค่าที่บันทึกไว้', () => {
  it('ข้อมูลเสียหรือว่างได้ค่าเริ่มต้น', () => {
    for (const bad of [null, 5, 'x', [], { animal: 'dragon', course: 1, difficulty: {}, best: 'no', outfits: 7 }]) {
      expect(parse(bad)).toEqual({ animal: 'cat', course: 'rice', difficulty: 'normal', sound: true, items: true, stomp: true, outfits: STARTER, best: { items: {}, plain: {} }, wins: NO_WINS, daily: { day: '', done: [], streak: 0, last: '' }, coins: WELCOME, owned: [], dyes: NO_DYES, trail: null, nick: '' })
    }
  })
  it('เก็บค่าที่ถูกและทิ้งสถิติที่ผิด', () => {
    const rice = { time: 55.2, animal: 'dog' }
    const got = parse({ animal: 'cow', course: 'mist', difficulty: 'hard', sound: false, items: false, stomp: false, best: { items: { mist: { time: 60, animal: 'x' }, moon: rice }, plain: { rice, fair: { time: -1, animal: 'dog' } } } })
    expect(got).toMatchObject({ animal: 'cow', course: 'mist', difficulty: 'hard', sound: false, items: false, stomp: false })
    expect(got.best).toEqual({ items: {}, plain: { rice } })
    expect(records(got)).toEqual({ rice })
    expect(records({ ...got, items: true })).toEqual({})
  })
  it('จำชุดของแต่ละตัว และชิ้นที่ไม่รู้จักกลายเป็นไม่ใส่', () => {
    const got = parse({ outfits: { cat: { hat: 'power', top: null, shoes: 'wings' }, dog: 'no' } })
    expect(got.outfits.cat).toEqual({ hat: 'power', top: null, shoes: null })
    expect(got.outfits.dog).toEqual(STARTER.dog)
    expect(parse(JSON.parse(JSON.stringify(got)))).toEqual(got)
  })
  it('จำอันดับที่ดีที่สุดและภารกิจ ค่าที่เป็นไปไม่ได้ถูกทิ้ง', () => {
    const got = parse({
      wins: { rice: { easy: 1, normal: 3, hard: 0, silly: 1 }, fair: { hard: 2.5, normal: 8 }, mist: 'no', moon: { easy: 1 } },
      daily: { day: '2026-12-26', done: ['stars-25', 7, 'win-1'], streak: 5, last: '2026-12-25' },
    })
    expect(got.wins).toEqual({ ...NO_WINS, rice: { easy: 1, normal: 3 } })
    expect(got.daily).toEqual({ day: '2026-12-26', done: ['stars-25', 'win-1'], streak: 5, last: '2026-12-25' })
    expect(parse({ daily: { streak: -2, done: 'x', day: 5 } }).daily).toEqual({ day: '', done: [], streak: 0, last: '' })
  })
  it('ข้อมูลรุ่นเก่ายังได้ตัวเลือกเดิม แต่เริ่มสถิติใหม่เพราะกติกาวิ่งเปลี่ยน', () => {
    const got = parse({ animal: 'dog', course: 'fair', difficulty: 'easy', sound: false, best: { rice: { time: 63.21, animal: 'dog' } } })
    expect(got).toMatchObject({ animal: 'dog', course: 'fair', difficulty: 'easy', sound: false, best: { items: {}, plain: {} } })
  })
})
describe('เหรียญและของจากร้าน', () => {
  it('ของที่ยังไม่ได้ซื้อหลุดออกตอนโหลด ของที่ซื้อแล้วยังใส่อยู่', () => {
    const raw = { outfits: { cat: { hat: 'jump', top: 'stamina', shoes: 'speed' } }, dyes: { cat: 'mint', dog: 'gold' }, trail: 'star', coins: 40 }
    const poor = parse({ ...raw, owned: ['gear-top-stamina', 'dye-gold', 'nope'] })
    expect(poor.outfits.cat).toEqual({ hat: null, top: 'stamina', shoes: 'speed' })
    expect(poor.dyes).toEqual({ ...NO_DYES, dog: 'gold' })
    expect(poor).toMatchObject({ trail: null, coins: 40, owned: ['gear-top-stamina', 'dye-gold'] })
    const rich = parse({ ...raw, owned: ['gear-hat-jump', 'dye-mint', 'trail-star'] })
    expect(rich.outfits.cat.hat).toBe('jump')
    expect(rich).toMatchObject({ dyes: { cat: 'mint', dog: null }, trail: 'star' })
    expect(parse(JSON.parse(JSON.stringify(rich)))).toEqual(rich)
  })
  it('คนที่เล่นมาก่อนมีร้านได้เหรียญของถ้วยเดิมครั้งเดียว ยอดที่เป็นไปไม่ได้ถูกแก้', () => {
    const wins = { rice: { easy: 1, normal: 2 }, mist: { hard: 1 } }
    expect(parse({ wins }).coins).toBe(WELCOME + 60 + 120)
    expect(parse({ wins, coins: 0 }).coins).toBe(0)
    expect(parse({ coins: 12.9 }).coins).toBe(12)
    for (const coins of [-5, NaN, '99', null]) expect(parse({ coins }).coins).toBe(WELCOME)
    expect(parse({ coins: 1e12 }).coins).toBeLessThan(1e6)
  })
  it('ชื่อเล่นถูกตัดให้สั้นและไม่มีตัวอักษรควบคุม', () => {
    expect(cleanNick('  น้อง\n\tแมว  ')).toBe('น้อง แมว')
    expect(cleanNick('ก\u200b\u202eข')).toBe('ก ข')
    expect([...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(cleanNick('กี่'.repeat(40)))]).toHaveLength(NICK)
    expect(cleanNick('ก' + '\u0e49'.repeat(500)).length).toBeLessThanOrEqual(4)
    for (const bad of [null, 5, {}, ['x']]) expect(cleanNick(bad)).toBe('')
  })
})
describe('เวลา', () => {
  it('ปัดเศษแล้วไม่เกิน 60 วินาที', () => {
    expect(clock(5.004)).toBe('0:05.00')
    expect(clock(59.999)).toBe('1:00.00')
    expect(clock(75.5)).toBe('1:15.50')
    expect(clock(-1)).toBe('0:00.00')
  })
})
describe('ปุ่ม', () => {
  it('ทุกคำสั่งมีปุ่มอย่างน้อยสองทาง', () => {
    for (const action of ['up', 'down', 'left', 'right', 'jump', 'dash', 'rage', 'item']) expect(Object.values(KEYS).filter((a) => a === action).length).toBeGreaterThanOrEqual(2)
  })
})
