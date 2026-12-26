import { describe, expect, it } from 'vitest'
import { ANIMALS, type AnimalId } from './animals'
import { contacts } from './contact'
import { BACK_FENCE, buildCourse, COURSES, HALF_WIDTH, surf, type Course, type Obstacle, type Zone } from './course'
import { withGear } from './gear'
import { ITEMS, useItem, type ItemKind } from './items'
import { COUNTDOWN, Race, type RaceOptions, type Rules } from './race'
import { idle, STEP, type Input } from './runner'

const flat = (over: Partial<Course> = {}): Course => ({
  info: COURSES[0], length: 1000, obstacles: [], zones: [], gaps: [], stars: [], boxes: [], ...over,
})
const solo = (course: Course, id: AnimalId = 'dog'): Race => {
  const race = new Race({ course, player: id, field: [id], difficulty: 'normal', seed: 1 })
  race.time = 0
  return race
}
const run = (race: Race, seconds: number, input: Partial<Input> = {}): void => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) race.step({ ...idle(), move: 1, ...input })
}
const until = (race: Race, when: () => boolean, input: Partial<Input> = {}): void => {
  for (let i = 0; i < 6000 && !when(); i++) race.step({ ...idle(), move: 1, ...input })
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
  it('ไม่ขยับก่อนนับถอยหลังจบ แล้ววิ่งตามที่กด', () => {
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
  it('กระโดดตอนแดชหรือแดชตามติด ๆ ได้กระโดดพุ่ง ไปไกลกว่า ใช้แรง และได้ครั้งเดียวต่อการกระโดด', () => {
    const leap = (dash: (step: number) => boolean) => {
      const race = solo(flat())
      run(race, 2)
      // แรงไม่เต็ม จะได้เห็นส่วนที่ฟื้นด้วย
      me(race).stamina = 60
      const { s, stamina } = me(race)
      for (let i = 0; i < 70; i++) race.step({ ...idle(), move: 1, jump: i === 2, dash: dash(i) })
      return { kinds: kinds(race), far: me(race).s - s, used: stamina - me(race).stamina }
    }
    const plain = leap(() => false)
    const held = leap((i) => i < 20)
    const after = leap((i) => i >= 8 && i < 20)
    const late = leap((i) => i >= 20 && i < 32)
    expect(plain.kinds).not.toContain('flash')
    expect(late.kinds).not.toContain('flash')
    for (const got of [held, after]) {
      expect(got.kinds.filter((k) => k === 'flash')).toHaveLength(1)
      expect(got.far).toBeGreaterThan(late.far + 1)
      expect(got.used).toBeGreaterThan(plain.used + 12)
    }
    const heavy = solo(flat())
    run(heavy, 2, { dash: true })
    me(heavy).stamina = 5
    heavy.step({ ...idle(), move: 1, dash: true, jump: true })
    expect(kinds(heavy)).toContain('jump')
    expect(kinds(heavy)).not.toContain('flash')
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
  const zone = (over: Partial<Zone>): Course => flat({ zones: [{ kind: 'ice', s0: 40, s1: 400, x0: -5, x1: 5, ...over }] })
  it('น้ำแข็ง: วิ่งเร็วกว่าพื้นปกติ แต่เลี้ยวช้าและหยุดไกล', () => {
    const [ice, dry] = [solo(zone({})), solo(flat())]
    for (const race of [ice, dry]) until(race, () => me(race).s > 60)
    expect(me(ice).speed).toBeGreaterThan(me(dry).speed * 1.05)
    for (const race of [ice, dry]) run(race, 0.25, { steer: 1 })
    expect(me(ice).x).toBeLessThan(me(dry).x * 0.5)
    const brake = [ice, dry].map((race) => {
      const from = me(race).s
      run(race, 3, { move: 0 })
      expect(me(race).speed).toBe(0)
      return me(race).s - from
    })
    expect(brake[0]).toBeGreaterThan(brake[1] * 2)
  })
  it('ทางเลื่อน: พาไปแม้ยืนเฉย ไหลย้อนได้ และกระโดดอยู่ไม่มีผล', () => {
    const drift = (push: number, y = 0) => {
      const race = solo(zone({ kind: 'belt', push }))
      Object.assign(me(race), { s: 100, y, grounded: y === 0, vy: 0, jumps: 2 })
      run(race, 0.5, { move: 0 })
      return me(race).s - 100
    }
    expect(drift(5)).toBeCloseTo(2.5, 1)
    expect(drift(-5)).toBeCloseTo(-2.5, 1)
    expect(drift(5, 40)).toBe(0)
  })
  it('คลื่น: ซัดไปขวาแล้วไหลกลับ เว้นช่วงให้ผ่าน โดนเฉพาะส่วนที่น้ำท่วมถึง และกระโดดหลบได้', () => {
    const wet = zone({ kind: 'wave', push: 6, rate: 0.25, phase: 0 })
    const [z] = wet.zones
    expect(surf(z, 0.75)).toMatchObject({ push: expect.closeTo(6), reach: expect.closeTo(0.5) })
    expect(surf(z, 2.25)).toMatchObject({ push: expect.closeTo(-6), reach: expect.closeTo(0.5) })
    expect(surf(z, 3.5)).toEqual({ push: 0, reach: 0 })
    const pushed = (time: number, x: number, y = 0) => {
      const race = solo(wet)
      race.time = time
      Object.assign(me(race), { s: 100, x, y, grounded: y === 0, vy: 0, jumps: 2 })
      run(race, 0.2, { move: 0 })
      return me(race).x - x
    }
    expect(pushed(0.75, -2)).toBeGreaterThan(0.8)
    expect(pushed(2.1, -2)).toBeLessThan(-0.8)
    expect(pushed(0.6, 4)).toBe(0)
    expect(pushed(0.75, -2, 30)).toBe(0)
  })
  it('ทุกด่าน: ของอยู่ในถนน ไม่วางทับหลุม และมีลูกเล่นของตัวเองที่ด่านอื่นไม่มี', () => {
    const special = { beach: 'wave', snow: 'ice', city: 'belt' } as Partial<Record<string, string>>
    for (const { id } of COURSES) {
      const c = buildCourse(id)
      const over = (s0: number, s1: number) => c.gaps.some((g) => s1 > g.s0 && s0 < g.s1)
      for (const o of c.obstacles) expect([id, o.s, Math.abs(o.x) + o.w <= HALF_WIDTH + 0.01 && !over(o.s - o.d, o.s + o.d)]).toEqual([id, o.s, true])
      for (const z of c.zones) expect([id, z.kind, z.s0, z.s1 > z.s0 && z.x0 >= -HALF_WIDTH && z.x1 <= HALF_WIDTH && !over(z.s0, z.s1)]).toEqual([id, z.kind, z.s0, true])
      for (const b of c.boxes) expect([id, b.s, over(b.s - 1, b.s + 1) || c.obstacles.some((o) => Math.abs(o.s - b.s) < 2)]).toEqual([id, b.s, false])
      expect(c.stars.length).toBeGreaterThan(40)
      for (const kind of ['wave', 'ice', 'belt']) expect([id, kind, c.zones.some((z) => z.kind === kind)]).toEqual([id, kind, special[id] === kind])
    }
  })
})

describe('ท่าไม้ตาย', () => {
  const cast = (id: AnimalId, course: Course): Race => {
    const race = solo(course, id)
    until(race, () => me(race).s > 30)
    me(race).gauge = 100
    race.step({ ...idle(), rage: true })
    expect(kinds(race)).toContain('rage')
    expect(me(race).gauge).toBe(0)
    return race
  }
  it('ใช้ไม่ได้ถ้าเกจไม่เต็ม', () => {
    const race = solo(flat())
    run(race, 1, { rage: true })
    expect(kinds(race)).not.toContain('rage')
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
    cow.step({ ...idle(), rage: true })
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
    race.step({ ...idle(), rage: true })
    expect(race.runners.map((r) => r.mode)).toEqual(['run', 'down', 'run', 'run'])
  })
})

describe('วิ่งทุกทิศ', () => {
  it('ปล่อยแล้วหยุด ถอยหลังและเฉียงได้ ถอยสุดที่รั้ว', () => {
    const race = solo(flat())
    run(race, 2)
    run(race, 1.5, { move: 0 })
    expect(me(race).speed).toBe(0)
    const rest = me(race).s
    run(race, 1, { move: -1, steer: -1 })
    expect(me(race).s).toBeLessThan(rest - 3)
    expect(me(race).x).toBeLessThan(-2)
    run(race, 10, { move: -1 })
    expect(me(race).s).toBe(BACK_FENCE)
  })
  it('เดินชนของแค่หยุด วิ่งย้อนมาชนก็ล้ม', () => {
    const slow = solo(flat({ obstacles: [box({ s: 5 })] }))
    run(slow, 4, { move: 0.3 })
    expect(me(slow).stumbles).toBe(0)
    expect(me(slow).s).toBeLessThan(5)
    const back = solo(flat({ obstacles: [box({ s: 5 })] }))
    me(back).s = 30
    until(back, () => me(back).mode === 'down', { move: -1 })
    expect(me(back).s).toBeGreaterThan(5)
  })
})

/** สองตัวยืนชิดกัน ตัวแรกอยู่ข้างหลังและเป็นผู้เล่น */
const duel = (first: AnimalId, second: AnimalId, rules: Partial<Rules> = {}): Race => {
  const race = new Race({ course: flat(), player: first, field: [first, second], difficulty: 'normal', seed: 1, rules })
  race.time = 1
  race.runners.forEach((r, i) => Object.assign(r, { s: 100 + i * 0.9, x: 0 }))
  return race
}

describe('ตัวต่อตัว', () => {
  it('ชนแรงทำให้หยุดและไม่โดนซ้ำหลังลุก ชนเบาแค่เบียด', () => {
    const race = duel('cow', 'cat')
    const [a, b] = race.runners
    a.speed = 14
    b.speed = 8
    contacts(race)
    expect([a.mode, b.mode, a.score.bump]).toEqual(['run', 'stun', 1])
    until(race, () => b.mode === 'run')
    Object.assign(a, { s: b.s - 0.9, x: b.x, speed: 14 })
    contacts(race)
    expect(b.mode).toBe('run')
    const soft = duel('cow', 'cat')
    Object.assign(soft.runners[0], { speed: 9 })
    Object.assign(soft.runners[1], { speed: 8, x: 0.3 })
    contacts(soft)
    expect(soft.runners[1].mode).toBe('run')
    expect(soft.runners[1].x).toBeGreaterThan(0.3)
  })
  it.each([true, false])('เหยียบหัวได้เฉพาะเมื่อเปิดโหมด (%s)', (stomp) => {
    const race = duel('cat', 'horse', { stomp })
    const [a, b] = race.runners
    Object.assign(a, { s: 100.5, y: 1.3, vy: -5, grounded: false })
    contacts(race)
    expect([b.mode, a.gauge > 0, a.vy > 0]).toEqual(stomp ? ['flat', true, true] : ['run', false, false])
  })
  it('เหยียบคนที่มีฟอง: ฟองแตก คนล่างไม่แบนและไม่นับว่าโดนเหยียบ', () => {
    const race = duel('cat', 'horse', { stomp: true })
    const [a, b] = race.runners
    Object.assign(a, { s: 100.5, y: 1.3, vy: -5, grounded: false })
    b.shield = 5
    contacts(race)
    expect([b.mode, b.shield, a.vy > 0, a.score.stomp]).toEqual(['run', 0, true, 0])
    expect(kinds(race)).toEqual(['block', 'spring'])
  })
  it('ร่างเกรี้ยวกราดชนตัวที่แรงกว่าก็กระเด็น', () => {
    const race = duel('cat', 'elephant')
    race.runners[0].rage = 2
    contacts(race)
    expect(race.runners.map((r) => r.mode)).toEqual(['run', 'down'])
    expect(race.runners[1].vy).toBeGreaterThan(0)
  })
})

describe('ไอเทม', () => {
  const use = (item: ItemKind): Race => {
    const race = duel('dog', 'cow', { items: true })
    race.runners[1].s = 110
    race.runners[0].item = item
    useItem(race, race.runners[0])
    expect(race.runners[0].item).toBe(null)
    return race
  }
  it('มี 7 ชนิด และได้จากกล่องเฉพาะโหมดเปิดไอเทม', () => {
    expect(ITEMS).toHaveLength(7)
    for (const items of [true, false]) {
      const race = new Race({ course: flat({ boxes: [{ id: 0, s: 20, x: 0 }] }), player: 'dog', field: ['dog'], difficulty: 'normal', seed: 1, rules: { items } })
      race.time = 0
      until(race, () => me(race).s > 25)
      expect(me(race).item !== null).toBe(items)
    }
  })
  it('พริกเร่ง สปริงเด้งได้เกจ ฟองกันได้ครั้งเดียว', () => {
    expect(me(use('chili')).boostTime).toBeGreaterThan(2)
    const spring = me(use('spring'))
    expect([spring.grounded, spring.gauge > 0]).toEqual([false, true])
    const race = use('bubble')
    expect([race.guard(me(race)), race.guard(me(race))]).toEqual([true, false])
  })
  it('หมึกบังตาคนข้างหน้า ลูกตุ้มทำให้กระโดดไม่ได้', () => {
    expect(use('ink').runners[1].inked).toBeGreaterThan(4)
    expect(use('weight').runners[1].heavy).toBeGreaterThan(3)
    const race = solo(flat())
    me(race).heavy = 3
    run(race, 0.2, { jump: true })
    expect(me(race).grounded).toBe(true)
    expect(kinds(race)).toContain('stuck')
  })
  it('เปลือกกล้วยและแตงโมกลิ้งทำให้ล้ม', () => {
    const peel = use('banana')
    Object.assign(peel.runners[1], { s: peel.traps[0].s, x: peel.traps[0].x })
    peel.step(idle())
    expect(peel.runners[1].mode).toBe('down')
    const melon = use('melon')
    until(melon, () => melon.runners[1].mode === 'down')
  })
  it('ไม่มีใครอยู่ใกล้พอ หมึกและลูกตุ้มไม่หายไปเปล่า ๆ', () => {
    for (const item of ['ink', 'weight'] as const) {
      const race = duel('dog', 'cow', { items: true })
      race.runners[1].s = 400
      race.runners[0].item = item
      useItem(race, race.runners[0])
      expect([race.runners[0].item, kinds(race)]).toEqual([item, ['far']])
    }
  })
  it('ทิ้งเปลือกกล้วยตอนเพิ่งข้ามหลุม เปลือกไปอยู่บนถนน ไม่ลอยเหนือหลุม', () => {
    const race = solo(flat({ gaps: [{ s0: 96, s1: 100 }] }))
    Object.assign(me(race), { s: 101, item: 'banana' })
    useItem(race, me(race))
    expect(race.traps[0].s).toBeLessThan(96)
  })
})

describe('ชุดและเกจ', () => {
  it('ชุดเพิ่มค่าพลังชิ้นละ 1 และเร็วขึ้นจริงในสนาม', () => {
    const base = ANIMALS[0].stats
    expect(withGear(base, { hat: 'speed', top: 'speed', shoes: 'power' })).toEqual({ ...base, speed: base.speed + 2, power: base.power + 1 })
    const go = (outfits: RaceOptions['outfits']): number => {
      const race = new Race({ course: flat(), player: 'dog', field: ['dog'], difficulty: 'normal', seed: 1, outfits })
      race.time = 0
      run(race, 5)
      return me(race).s
    }
    expect(go({ dog: { hat: 'speed', top: 'speed', shoes: 'speed' } })).toBeGreaterThan(go({}))
  })
  it('เด้งจากแผ่นสปริงเติมเกจ', () => {
    const race = solo(flat())
    race.bounce(me(race), 'pad')
    expect(me(race).gauge).toBeGreaterThan(10)
  })
})

describe('แข่งทั้งสนาม', () => {
  const field = ANIMALS.map((a) => a.id)
  it('สรุปผลบนสำเนาไม่ขยับการแข่งที่กำลังแสดงอยู่', () => {
    const race = new Race({ course: buildCourse('rice'), player: 'cat', field, difficulty: 'normal', seed: 3, rules: { items: true, stomp: true } })
    // ให้ผู้เล่นเข้าเส้นก่อนตอนที่ตัวอื่นยังวิ่งอยู่
    run(race, 20)
    race.runners[0].s = race.course.length - 30
    until(race, () => race.runners[0].finish !== null)
    expect(race.done).toBe(false)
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
      const race = new Race({ course: buildCourse('rice'), player: null, field, difficulty: 'hard', seed: 7, rules: { items: true, stomp: true } })
      race.finishAll()
      return race.ranking().map((r) => [r.animal.id, r.finish])
    }
    expect(go()).toEqual(go())
  })
})
