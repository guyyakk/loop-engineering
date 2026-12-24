import { describe, expect, it } from 'vitest'
import { KEYS } from './input'
import { clock, parse } from './store'

describe('ค่าที่บันทึกไว้', () => {
  it('ข้อมูลเสียหรือว่างได้ค่าเริ่มต้น', () => {
    for (const bad of [null, 5, 'x', [], { animal: 'dragon', course: 1, difficulty: {}, best: 'no' }]) {
      expect(parse(bad)).toEqual({ animal: 'cat', course: 'rice', difficulty: 'normal', sound: true, best: {} })
    }
  })
  it('เก็บค่าที่ถูกและทิ้งสถิติที่ผิด', () => {
    const got = parse({ animal: 'cow', course: 'mist', difficulty: 'hard', sound: false, best: { rice: { time: 55.2, animal: 'dog' }, fair: { time: -1, animal: 'dog' }, mist: { time: 60, animal: 'x' }, moon: { time: 1, animal: 'dog' } } })
    expect(got).toEqual({ animal: 'cow', course: 'mist', difficulty: 'hard', sound: false, best: { rice: { time: 55.2, animal: 'dog' } } })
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
    for (const action of ['left', 'right', 'jump', 'dash', 'skill']) expect(Object.values(KEYS).filter((a) => a === action).length).toBeGreaterThanOrEqual(2)
  })
})
