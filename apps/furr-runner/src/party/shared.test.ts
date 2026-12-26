import { describe, expect, it } from 'vitest'
import { decide } from '../core/ai'
import { ANIMALS, type AnimalId } from '../core/animals'
import { BARE } from '../core/gear'
import { useItem } from '../core/items'
import { makeRng } from '../core/rng'
import { idle, STEP, type EventKind, type Input, type RaceEvent, type Runner } from '../core/runner'
import { FakeRoom, type Weather } from './fake-room'
import type { Room } from './link'
import { ORDER } from './seats'
import { SharedRace } from './shared'
import type { Grid, Seat, Table } from './wire'

const NO_STYLE = { outfit: BARE, dye: null, trail: null }
/** คนตามลำดับที่เข้าห้อง ที่เหลือเป็นคอมพิวเตอร์ */
function gridOf(people: readonly string[], table: Partial<Table> = {}): Grid {
  const seats: Seat[] = []
  ORDER.forEach((slot, i) => (seats[slot] = { animal: ANIMALS[i].id, style: NO_STYLE, peer: people[i] ?? null, nick: '' }))
  return { id: 'g1', seed: 7, table: { course: 'rice', difficulty: 'normal', items: true, stomp: true, ...table }, seats }
}

/** หนึ่งเครื่องในสนาม วิ่งด้วยสมองคอมพิวเตอร์แทนนิ้วคน */
class Machine {
  readonly shared: SharedRace
  readonly heard: RaceEvent[] = []
  private bank = 0
  private left = 0
  asleep = false

  constructor(readonly id: string, readonly room: Room, grid: Grid, late: number, private readonly input: (r: Runner, m: Machine) => Input = (r, m) => decide(m.shared.race, r)) {
    this.shared = new SharedRace(grid, id)
    this.left = late
  }
  get race() {
    return this.shared.race
  }
  get me(): Runner {
    return this.race.runners[this.shared.seat]
  }
  tick(now: number, dt: number): void {
    if (this.asleep) return
    // เปิดสนามช้ากว่าเครื่องอื่น
    if ((this.left -= dt) > 0) return
    this.shared.hear(this.room.peers(), now)
    this.bank += dt * this.shared.pace
    while (this.bank >= STEP) {
      this.bank -= STEP
      this.race.step(this.me.finish === null ? this.input(this.me, this) : idle())
      this.heard.push(...this.race.events.splice(0))
      const run = this.shared.speak()
      if (run) void this.room.presence({ run })
    }
  }
  sleep(): void {
    void this.room.presence({ run: this.shared.rest() })
    this.asleep = true
  }
  wake(now: number, gap: number): void {
    this.asleep = false
    this.shared.wake(this.room.peers(), now, gap)
  }
  count(kind: EventKind, runner: number, by: number): number {
    return this.heard.filter((e) => e.kind === kind && e.runner === runner && e.value === by).length
  }
  /** เวลาต้องเป็นเลขเดียวกันเป๊ะ ต่างกันนิดเดียวก็ปัดเป็นทศนิยมสองตำแหน่งบนจอได้ไม่เท่ากัน */
  table(): string {
    return this.race.ranking().map((r) => `${r.animal.id} ${r.finish ?? '-'}`).join(', ')
  }
}

function meet(people: readonly string[], table?: Partial<Table>, weather?: Weather, input?: (r: Runner, m: Machine) => Input, seed = 5) {
  const room = new FakeRoom(makeRng(seed), weather)
  const grid = gridOf(people, table)
  const crew = people.map((id, i) => new Machine(id, room.join(id), grid, i * 0.12, input))
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < seconds * 60; i++) {
      room.tick(1 / 60)
      for (const m of crew) m.tick(room.now, 1 / 60)
      each?.()
    }
  }
  const drop = (m: Machine): void => {
    crew.splice(crew.indexOf(m), 1)
    room.leave(m.id)
  }
  return { room, crew, run, drop }
}
const same = (crew: readonly Machine[]): void => expect(new Set(crew.map((m) => m.table())).size, crew.map((m) => m.table()).join('\n')).toBe(1)
const settled = (crew: readonly Machine[]): boolean => crew.every((m) => m.race.done)

describe('แข่งด้วยกันจนจบ', () => {
  it.each([[2, 'rice'], [3, 'fair'], [7, 'snow']] as const)('%i คนในด่าน %s: ทุกเครื่องได้ตารางเดียวกัน และเห็นตัวของกันและกันใกล้ที่จริง', (n, course) => {
    const { room, crew, run } = meet(['a', 'b', 'c', 'd', 'e', 'f', 'g'].slice(0, n), { course })
    const off: number[] = []
    let clocks = 0
    run(120, () => {
      if (settled(crew) || crew.some((m) => m.race.time < 1)) return
      clocks = Math.max(clocks, ...crew.map((m) => Math.abs(m.race.time - crew[0].race.time)))
      for (const m of crew) {
        const real = m.me
        if (real.finish !== null || real.mode !== 'run') continue
        for (const o of crew) if (o !== m) off.push(Math.hypot(o.race.runners[real.index].s - real.s, o.race.runners[real.index].x - real.x))
      }
    })
    expect(settled(crew)).toBe(true)
    same(crew)
    off.sort((a, b) => a - b)
    const [half, most] = [0.5, 0.95].map((p) => off[Math.floor(off.length * p)])
    console.info(n, 'คน เห็นคลาดกันครึ่งหนึ่งไม่เกิน', half.toFixed(2), 'เมตร 95% ไม่เกิน', most.toFixed(2), 'เมตร นาฬิกาต่างกันมากสุด', clocks.toFixed(3), 'วินาที ก้อนใหญ่สุด', room.biggest, 'ไบต์')
    expect(half).toBeLessThan(1)
    expect(most).toBeLessThan(4)
    expect(room.biggest).toBeLessThan(4096)
  }, 40_000)
})

/** a อยู่ช่อง 3 b อยู่ช่อง 2 ยืนนิ่งกลางถนนโล่ง ๆ คนละฝั่งกับคอมพิวเตอร์ที่ถูกย้ายไปไกล */
function duel(weather: Weather, input?: (r: Runner, m: Machine) => Input, people: readonly string[] = ['a', 'b']) {
  const game = meet(people, {}, weather, input ?? (() => idle()))
  const [a, b] = game.crew
  game.run(4)
  const place = (id: AnimalId, over: Partial<Runner>): void => {
    for (const m of game.crew) {
      const r = m.race.runners.find((x) => x.animal.id === id)
      if (r?.own) Object.assign(r, over)
    }
  }
  // คอมพิวเตอร์ถอยไปอยู่หลังรั้ว ไม่มายุ่ง
  for (const m of game.crew) for (const r of m.race.runners) if (r.own && !r.person) Object.assign(r, { finish: 0.001 })
  for (const m of game.crew) Object.assign(m.race.course, { obstacles: [], gaps: [], zones: [], boxes: [] })
  return { ...game, a, b, place }
}
const STORM: Weather = { delay: [0.05, 0.35], loss: 0.5 }

describe('ทำใส่กันข้ามเครื่อง', () => {
  it('ลูกตุ้มจากอีกเครื่องมีผลครั้งเดียว แม้สัญญาณช้าและหายครึ่งหนึ่ง', () => {
    const { a, b, run, place } = duel(STORM)
    place('cat', { s: 20, x: -1 })
    place('dog', { s: 30, x: 1 })
    run(1)
    a.me.item = 'weight'
    useItem(a.race, a.me)
    run(3)
    expect(b.count('weight', b.me.index, a.me.index)).toBe(1)
    expect(a.count('weight', b.me.index, a.me.index)).toBe(1)
    run(4)
    expect(b.me.heavy).toBe(0)
    expect(b.count('weight', b.me.index, a.me.index)).toBe(1)
  })
  it('วิ่งชนอีกเครื่องให้หยุด ฝ่ายชนได้แต้ม ฝ่ายโดนหยุดครั้งเดียว', () => {
    const { a, b, run, place } = duel(STORM, (r, m) => ({ ...idle(), move: m.id === 'a' && r.score.bump === 0 ? 1 : 0 }))
    place('cat', { s: 10, x: 0 })
    place('dog', { s: 30, x: 0 })
    run(6)
    expect(a.me.score.bump).toBe(1)
    expect(b.count('bump', b.me.index, a.me.index)).toBe(1)
    expect(b.me.stumbles).toBe(1)
    expect(b.me.score.bump).toBe(0)
  })
  it('เหยียบหัวข้ามเครื่อง: คนล่างแบนครั้งเดียว คนบนเด้งและได้เกจ', () => {
    const { a, b, run, place } = duel(STORM)
    place('dog', { s: 30, x: 0 })
    run(1.5)
    place('cat', { s: 30, x: 0, y: 3, vy: 0, grounded: false, jumps: 2 })
    run(3)
    expect(a.me.score.stomp).toBe(1)
    expect(a.me.gauge).toBeGreaterThan(20)
    expect(b.count('stomp', b.me.index, a.me.index)).toBe(1)
    expect(b.me.stumbles).toBe(1)
  })
  it('ร่างเกรี้ยวกราดวิ่งชนอีกเครื่องกระเด็นครั้งเดียว', () => {
    const { a, b, run, place } = duel(STORM, (r, m) => ({ ...idle(), move: m.id === 'a' ? 1 : 0, rage: r.gauge >= 100 }))
    place('dog', { s: 30, x: 0 })
    run(1)
    place('cat', { s: 14, x: 0, gauge: 100 })
    run(6)
    expect(a.me.score.ram).toBe(1)
    expect(b.count('ram', b.me.index, a.me.index)).toBe(1)
    expect(b.me.stumbles).toBe(1)
  })
  it('ช้างแปลงร่างกระทืบพื้น: คนใกล้ ๆ ล้มเครื่องละครั้ง คนไกลไม่โดน', () => {
    const { crew, run, place } = duel(STORM, (r) => ({ ...idle(), rage: r.gauge >= 100 }), ['a', 'b', 'c', 'd', 'e'])
    const [cat, dog, sheep, , elephant] = crew
    place('cat', { s: 34, x: 2 })
    place('dog', { s: 26, x: -2 })
    place('sheep', { s: 60, x: 0 })
    place('goat', { s: 80, x: 0 })
    run(1)
    place('elephant', { s: 30, x: 0, gauge: 100 })
    run(4)
    for (const [m, times] of [[cat, 1], [dog, 1], [sheep, 0]] as const) {
      expect(m.count('ram', m.me.index, elephant.me.index), m.id).toBe(times)
      expect(m.me.stumbles, m.id).toBe(times)
    }
    expect(elephant.me.score.ram).toBe(2)
  })
  it('เปลือกกล้วยของเครื่องหนึ่งทำให้อีกเครื่องลื่น แล้วหายไปจากทุกเครื่อง', () => {
    const { a, b, run, place } = duel(STORM, (_, m) => ({ ...idle(), move: m.id === 'b' ? 1 : 0 }))
    place('cat', { s: 40, x: 3 })
    place('dog', { s: 5, x: 3 })
    run(0.1)
    a.me.item = 'banana'
    useItem(a.race, a.me)
    run(1)
    expect(b.race.traps).toHaveLength(1)
    run(4)
    expect(b.count('slip', b.me.index, a.me.index)).toBe(1)
    expect(a.count('slip', b.me.index, a.me.index)).toBe(1)
    expect([...a.race.traps, ...b.race.traps]).toHaveLength(0)
  })
  it('ฟองสบู่ของคนโดนกันไว้ได้ แม้คนทำยังไม่เห็นว่ามีฟอง', () => {
    const { a, b, run, place } = duel(STORM)
    place('cat', { s: 20, x: -1 })
    place('dog', { s: 30, x: 1 })
    run(1)
    a.me.item = 'weight'
    b.me.shield = 9
    useItem(a.race, a.me)
    run(2)
    expect(b.me.heavy).toBe(0)
    expect(b.me.shield).toBe(0)
    expect(b.heard.filter((e) => e.kind === 'block')).toHaveLength(1)
  })
})

describe('มีคนหายกลางทาง', () => {
  it('เจ้าของห้องปิดหน้า: คนที่เหลือคุมคอมพิวเตอร์และตัวของคนที่ไปแทน แล้วแข่งจบด้วยตารางเดียวกัน', () => {
    const { crew, run, drop } = meet(['a', 'b', 'c'])
    run(20)
    const [host] = crew
    drop(host)
    run(110)
    expect(settled(crew)).toBe(true)
    same(crew)
    // คนแรกที่เหลือคุมทุกตัวยกเว้นของอีกคน
    expect(crew[0].race.runners.filter((r) => r.own)).toHaveLength(6)
    expect(crew[1].race.runners.filter((r) => r.own)).toHaveLength(1)
  }, 40_000)
  it('สลับไปหน้าอื่น 12 วินาทีแล้วกลับมา: มีคนวิ่งแทนให้ และได้ตัวคืนตรงที่ไปถึง', () => {
    const { room, crew, run } = meet(['a', 'b', 'c'])
    run(15)
    const [a, b] = crew
    const before = a.me.s
    a.sleep()
    run(12)
    const there = b.race.runners[a.me.index].s
    expect(there - before).toBeGreaterThan(80)
    a.wake(room.now, 12)
    expect(Math.abs(a.me.s - there)).toBeLessThan(6)
    expect(a.me.own).toBe(true)
    run(3)
    expect(Math.abs(a.race.time - b.race.time)).toBeLessThan(0.3)
    expect(crew.map((m) => m.race.runners.filter((r) => r.own).length)).toEqual([5, 1, 1])
    run(100)
    expect(settled(crew)).toBe(true)
    same(crew)
  }, 40_000)
  it('ค้างไปโดยไม่ได้บอก: คนอื่นรับช่วงเองหลังเงียบไปสองวินาที', () => {
    const { crew, run } = meet(['a', 'b'])
    run(10)
    crew[0].asleep = true
    run(1.5)
    expect(crew[1].race.runners.filter((r) => r.own)).toHaveLength(1)
    run(1.5)
    expect(crew[1].race.runners.every((r) => r.own)).toBe(true)
  })
})
