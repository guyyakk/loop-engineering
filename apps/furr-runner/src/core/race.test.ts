import { describe, expect, it } from 'vitest'
import { ANIMALS, type AnimalId } from './animals'
import { buildCourse, COURSES, type Course, type Obstacle } from './course'
import { COUNTDOWN, idle, Race, STEP, type Input } from './race'

const flat = (over: Partial<Course> = {}): Course => ({
  info: COURSES[0], length: 1000, obstacles: [], zones: [], gaps: [], stars: [], ...over,
})
const solo = (course: Course, id: AnimalId = 'dog'): Race => {
  const race = new Race({ course, player: id, field: [id], difficulty: 'normal', seed: 1 })
  race.time = 0
  return race
}
const run = (race: Race, seconds: number, input: Partial<Input> = {}): void => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) race.step({ ...idle(), ...input })
}
const until = (race: Race, when: () => boolean, input: Partial<Input> = {}): void => {
  for (let i = 0; i < 6000 && !when(); i++) race.step({ ...idle(), ...input })
  expect(when()).toBe(true)
}
const box = (over: Partial<Obstacle> = {}): Obstacle => ({
  id: 0, kind: 'hurdle', s: 40, x: 0, w: 5, d: 0.15, h: 0.95, sway: 0, rate: 0, phase: 0, ...over,
})
const me = (race: Race) => race.runners[0]
const kinds = (race: Race) => race.events.map((e) => e.kind)

describe('ตัวละคร', () => {
  it('มีครบ 7 ตัว ค่าพลังและท่าไม้ตายไม่ซ้ำกัน', () => {
    expect(ANIMALS.map((a) => a.species)).toEqual(['แมว', 'หมา', 'แกะ', 'แพะ', 'ช้าง', 'ม้า', 'วัว'])
    expect(new Set(ANIMALS.map((a) => a.skill.kind)).size).toBe(7)
    expect(new Set(ANIMALS.map((a) => JSON.stringify(a.stats))).size).toBe(7)
  })
})

describe('การวิ่ง', () => {
  it('ไม่ขยับก่อนนับถอยหลังจบ แล้ววิ่งเอง', () => {
    const race = new Race({ course: flat(), player: 'dog', field: ['dog'], difficulty: 'normal', seed: 1 })
    run(race, COUNTDOWN - 0.1)
    expect(me(race).s).toBe(0)
    run(race, 1)
    expect(me(race).s).toBeGreaterThan(2)
    expect(kinds(race).filter((k) => k === 'count')).toHaveLength(3)
    expect(kinds(race).filter((k) => k === 'go')).toHaveLength(1)
  })
  it('กดแดชตรงสัญญาณได้ออกตัวพุ่ง กดค้างไว้ก่อนไม่ได้', () => {
    const start = (hold: boolean) => {
      const race = new Race({ course: flat(), player: 'dog', field: ['dog'], difficulty: 'normal', seed: 1 })
      run(race, COUNTDOWN - 0.1, { dash: hold })
      run(race, 1, { dash: true })
      return race
    }
    expect(kinds(start(false))).toContain('perfect')
    expect(kinds(start(true))).not.toContain('perfect')
  })
  it('เลี้ยวแล้วไม่หลุดถนน', () => {
    const race = solo(flat())
    run(race, 3, { steer: 1 })
    expect(me(race).x).toBeCloseTo(4.55)
  })
  it('แดชเร็วขึ้นและใช้แรงจนหมด แล้วต้องพักก่อน', () => {
    const walk = solo(flat())
    const dash = solo(flat())
    run(walk, 3)
    run(dash, 3, { dash: true })
    expect(me(dash).s).toBeGreaterThan(me(walk).s + 5)
    until(dash, () => me(dash).tired, { dash: true })
    run(dash, 0.2, { dash: true })
    expect(me(dash).dashing).toBe(false)
    run(dash, 3)
    expect(me(dash).stamina).toBeGreaterThan(20)
  })
})

describe('กระโดด', () => {
  it('กดค้างได้จังหวะเดียว กดใหม่กลางอากาศได้อีกครั้ง ครั้งที่สามไม่ได้', () => {
    const race = solo(flat())
    run(race, 0.2, { jump: true })
    expect(me(race).jumps).toBe(1)
    for (let i = 0; i < 2; i++) {
      race.step(idle())
      race.step({ ...idle(), jump: true })
    }
    expect(kinds(race).filter((k) => k.startsWith('jump'))).toEqual(['jump', 'jump2'])
    run(race, 2)
    expect(me(race).grounded).toBe(true)
  })
  it('ทุกตัวกระโดดข้ามรั้วได้ และชนถ้าไม่กระโดด', () => {
    for (const a of ANIMALS) {
      const over = solo(flat({ obstacles: [box()] }), a.id)
      until(over, () => me(over).s > 37.4)
      run(over, 1, { jump: true })
      expect(me(over).stumbles, a.id).toBe(0)
      const hit = solo(flat({ obstacles: [box()] }), a.id)
      until(hit, () => me(hit).mode === 'down')
      until(hit, () => me(hit).s > 50)
      expect(me(hit).stumbles).toBe(1)
    }
  })
  it('ตกหลุมแล้วกลับขึ้นมาหลังหลุม', () => {
    const race = solo(flat({ gaps: [{ s0: 40, s1: 46 }] }))
    until(race, () => me(race).mode === 'fall')
    until(race, () => me(race).mode === 'run')
    expect(me(race).s).toBeGreaterThan(46)
    expect(me(race).y).toBe(0)
  })
})

describe('ของในสนาม', () => {
  it('แผ่นเร่ง โคลน สปริง และดาวมีผล', () => {
    const at = (kind: 'boost' | 'mud' | 'spring') => {
      const race = solo(flat({ zones: [{ kind, s0: 40, s1: 44, x0: -5, x1: 5 }] }))
      until(race, () => me(race).s > 43)
      return race
    }
    const normal = solo(flat())
    until(normal, () => me(normal).s > 43)
    expect(me(at('boost')).speed).toBeGreaterThan(me(normal).speed)
    expect(me(at('mud')).speed).toBeLessThan(me(normal).speed)
    expect(me(at('spring')).y).toBeGreaterThan(0.5)
    const star = solo(flat({ stars: [{ id: 0, s: 30, x: 0, y: 0.9 }] }))
    until(star, () => me(star).s > 32)
    expect(kinds(star).filter((k) => k === 'star')).toHaveLength(1)
  })
})

describe('ท่าไม้ตาย', () => {
  const cast = (id: AnimalId, course: Course): Race => {
    const race = solo(course, id)
    until(race, () => me(race).s > 30)
    me(race).gauge = 100
    race.step({ ...idle(), skill: true })
    expect(kinds(race)).toContain('skill')
    expect(me(race).gauge).toBe(0)
    return race
  }
  it('ใช้ไม่ได้ถ้าเกจไม่เต็ม', () => {
    const race = solo(flat())
    run(race, 1, { skill: true })
    expect(kinds(race)).not.toContain('skill')
  })
  it('แมวทะลุ แกะลอย แพะพัง', () => {
    for (const id of ['cat', 'sheep', 'goat'] as const) {
      const race = cast(id, flat({ obstacles: [box({ s: 45, h: 2.15 })] }))
      until(race, () => me(race).s > 50)
      expect(me(race).stumbles, id).toBe(0)
      expect(race.broken.has(0)).toBe(id === 'goat')
    }
  })
  it('หมาแดชฟรี ม้าเร่ง วัวแรงเต็ม', () => {
    const base = solo(flat(), 'horse')
    until(base, () => me(base).s > 30)
    run(base, 1)
    const horse = cast('horse', flat())
    run(horse, 1)
    expect(me(horse).speed).toBeGreaterThan(me(base).speed * 1.3)
    const dog = cast('dog', flat())
    me(dog).stamina = 50
    run(dog, 1, { dash: true })
    expect(me(dog).stamina).toBeGreaterThan(50)
    const cow = solo(flat(), 'cow')
    me(cow).stamina = 5
    me(cow).gauge = 100
    cow.step({ ...idle(), skill: true })
    expect(me(cow).stamina).toBe(100)
  })
  it('ช้างทำให้ตัวใกล้ที่ติดพื้นล้ม ตัวที่กระโดดอยู่หรือไกลไม่ล้ม', () => {
    const race = new Race({ course: flat(), player: 'elephant', field: ['elephant', 'dog', 'cat', 'cow'], difficulty: 'normal', seed: 1 })
    race.time = 0
    race.runners.forEach((r) => (r.s = 100))
    race.runners[2].grounded = false
    race.runners[2].y = 1.5
    race.runners[3].s = 140
    race.runners[0].gauge = 100
    race.step({ ...idle(), skill: true })
    expect(race.runners.map((r) => r.mode)).toEqual(['run', 'down', 'run', 'run'])
  })
})

describe('แข่งทั้งสนาม', () => {
  const field = ANIMALS.map((a) => a.id)
  it('สรุปผลบนสำเนาไม่ขยับการแข่งที่กำลังแสดงอยู่', () => {
    const race = new Race({ course: buildCourse('rice'), player: 'cat', field, difficulty: 'normal', seed: 3 })
    run(race, 20)
    const before = race.runners.map((r) => [r.s, r.x, r.finish, r.stars.size])
    const copy = race.fork()
    copy.finishAll()
    expect(copy.done).toBe(true)
    expect(race.runners.map((r) => [r.s, r.x, r.finish, r.stars.size])).toEqual(before)
    // ปล่อยของจริงวิ่งต่อ ต้องเข้าเส้นตรงกับตารางที่สรุปไปก่อน
    race.finishAll()
    expect(race.runners.map((r) => r.finish)).toEqual(copy.runners.map((r) => r.finish))
  })
  it('seed เดิมได้ผลเดิม', () => {
    const go = () => {
      const race = new Race({ course: buildCourse('rice'), player: null, field, difficulty: 'hard', seed: 7 })
      race.finishAll()
      return race.ranking().map((r) => [r.animal.id, r.finish])
    }
    expect(go()).toEqual(go())
  })
})
