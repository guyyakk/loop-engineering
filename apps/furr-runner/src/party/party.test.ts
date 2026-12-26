import { describe, expect, it } from 'vitest'
import { ANIMALS } from '../core/animals'
import { STARTER } from '../core/gear'
import { makeRng } from '../core/rng'
import type { Style } from '../core/shop'
import { NICK } from '../store'
import { FakeRoom, type Weather } from './fake-room'
import { Link } from './link'
import { Party, type Mine } from './party'
import { casting, hostOf, lineUp } from './seats'
import { SharedRace } from './shared'
import { packGrid, packReport, readGrid, readGuest, readReport, VERSION, type Peer, type Table } from './wire'

const TABLE: Table = { course: 'rice', difficulty: 'normal', items: true, stomp: true }
const STYLE: Style = { outfit: STARTER.cat, dye: 'night', trail: 'rainbow' }
const mine = (over: Partial<Mine> = {}): Mine => ({ nick: '', want: 'cat', style: STYLE, ...over })

/** หลายเครื่องที่เปิดหน้าเดียวกันอยู่ ยังไม่เข้าห้องนั่งเล่น */
async function open(ids: readonly string[], weather: Weather = { delay: [0.04, 0.16], loss: 0.1 }) {
  const room = new FakeRoom(makeRng(3), weather)
  const make = async (id: string): Promise<Party> => {
    const joined = room.join(id)
    const party = new Party(new Link(() => Promise.resolve(joined), () => room.now), mine(), TABLE)
    await Promise.resolve()
    return party
  }
  const all = await Promise.all(ids.map(make))
  const run = (seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) {
      room.tick(1 / 60)
      for (const p of all) if (p.inside) p.sync()
    }
  }
  run(1)
  return { room, all, run, make }
}
/** สิ่งที่ทุกเครื่องต้องเห็นตรงกัน */
const view = (p: Party): string => {
  const guests = p.guests()
  return JSON.stringify([guests.map((g) => [g.peer, g.nick, g.doing, g.say]), [...casting(guests)], hostOf(guests)?.peer, p.table])
}
const agree = (all: readonly Party[]): void => expect(new Set(all.filter((p) => p.inside).map(view)).size, all.map(view).join('\n')).toBe(1)

describe('ห้องนั่งเล่น', () => {
  it('ทุกเครื่องเห็นคน ชื่อ คำทัก ตัวละคร และเจ้าของห้องตรงกัน ตัวละครไม่ซ้ำ', async () => {
    const { all, run } = await open(['a', 'บี/+=~ 2', 'c'])
    const [a, b, c] = all
    a.enter(mine({ nick: 'นุ่น' }), { ...TABLE, course: 'city' }, 1000)
    run(1)
    // นาฬิกาของเครื่องนี้ช้ากว่าจริงมาก ก็ยังไม่แซงคนที่นั่งอยู่ก่อน
    b.enter(mine({ nick: 'บอส' }), TABLE, 5)
    run(1)
    c.enter(mine({ want: 'dog' }), TABLE, 2000)
    c.greet(3)
    run(1)
    agree(all)
    expect(a.guests().map((g) => g.nick)).toEqual(['นุ่น', 'บอส', ''])
    expect([...casting(b.guests()).values()]).toEqual(['cat', 'dog', 'sheep'])
    expect(hostOf(c.guests())?.peer).toBe('a')
    expect(b.table.course).toBe('city')
    expect(a.guests()[2].say).toEqual({ id: 3, n: 1 })
    expect(b.guests()[0].style).toEqual(STYLE)
  })
  it('เจ้าของห้องไปแต่งตัวหรือออกไป คนถัดไปดูแลแทนด้วยกติกาเดิม แล้วคืนให้เมื่อกลับมา', async () => {
    const { all, run } = await open(['a', 'b'])
    const [a, b] = all
    a.enter(mine(), { ...TABLE, course: 'snow', items: false }, 1)
    run(1)
    b.enter(mine(), TABLE, 2)
    run(1)
    a.update({}, 'dress')
    run(1)
    agree(all)
    expect(hostOf(a.guests())?.peer).toBe('b')
    expect(b.table).toEqual({ ...TABLE, course: 'snow', items: false })
    b.table = { ...b.table, course: 'fair' }
    run(1)
    a.update({}, 'sit')
    run(1)
    agree(all)
    expect(hostOf(b.guests())?.peer).toBe('a')
    expect(a.table.course).toBe('fair')
    a.leave()
    run(1)
    expect(b.guests().map((g) => g.peer)).toEqual(['b'])
  })
  it('เริ่มแข่งแล้วทุกคนที่นั่งรอได้สนามเดียวกันครั้งเดียว คนที่แต่งตัวอยู่และคนที่ 8 ไม่ถูกดึงไป', async () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']
    const { room, all } = await open(ids, { delay: [0.05, 0.3], loss: 0.4 })
    all.forEach((p, i) => p.enter(mine({ nick: ids[i] }), TABLE, i))
    const calls = new Map<string, string[]>(ids.map((id) => [id, []]))
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) {
        room.tick(1 / 60)
        all.forEach((p, k) => {
          const grid = p.sync()
          if (grid) calls.get(ids[k])?.push(JSON.stringify(grid))
        })
      }
    }
    run(2)
    all[2].update({}, 'dress')
    run(2)
    const grid = all[0].begin()
    run(3)
    all[0].hush()
    run(3)
    const got = [...calls].filter(([, list]) => list.length).map(([id]) => id)
    expect(got).toEqual(['b', 'd', 'e', 'f', 'g'])
    for (const id of got) expect(calls.get(id)).toEqual([JSON.stringify(grid)])
    expect(new Set(grid.seats.map((s) => s.animal)).size).toBe(ANIMALS.length)
    expect(grid.seats.filter((s) => s.peer).length).toBe(6)
    // คนที่ไม่ได้ลงเริ่มสนามของตัวเองได้เลย ไม่ต้องรอ
    all[2].update({}, 'sit')
    run(1)
    expect(hostOf(all[2].guests())?.peer).toBe('c')
  })
  it('หน้าที่ไม่มีห้องรวม: เห็นแค่ตัวเอง ไม่มีอะไรพัง', async () => {
    for (const use of [undefined, () => Promise.resolve(null), () => Promise.reject(new Error('ไม่ให้ใช้'))]) {
      const link = new Link(use)
      const party = new Party(link, mine(), TABLE)
      await new Promise((done) => setTimeout(done, 0))
      expect(link.state).toBe('none')
      party.enter(mine({ nick: 'ฉัน' }), TABLE)
      party.greet(1)
      expect(party.sync()).toBeNull()
      expect(party.guests().map((g) => g.nick)).toEqual(['ฉัน'])
      party.leave()
    }
  })
})

describe('ข้อมูลจากเครื่องอื่นที่เชื่อไม่ได้', () => {
  const rng = makeRng(99)
  const junk = (depth = 0): unknown => {
    const roll = Math.floor(rng() * (depth > 3 ? 9 : 12))
    if (roll < 9) return [null, true, NaN, Infinity, -1e300, 3.7, '<img src=x onerror=alert(1)>', 'g1', Math.floor(rng() * 40) - 10][roll]
    return roll === 9 ? Object.fromEntries(['id', 't', 'r', 'n', 'g', 'seed', 'off', 'ok'].map((k) => [k, junk(depth + 1)])) : Array.from({ length: Math.floor(rng() * 30) }, () => junk(depth + 1))
  }
  const peer = (presence: Record<string, unknown>, id = 'x'): Peer => ({ peer: id, sameTab: false, kind: 'viewer', presence })

  it('ค่ามั่ว ๆ ในห้องไม่ทำให้พัง ได้ค่าที่อยู่ในขอบเขตเสมอ', () => {
    for (let i = 0; i < 3000; i++) {
      const g = readGuest(peer({ v: VERSION, since: 5, nick: junk(), want: junk(), look: junk(), say: junk(), doing: junk(), table: junk(), race: junk(), run: junk() }))
      expect(g).not.toBeNull()
      if (!g) continue
      expect([...new Intl.Segmenter('th').segment(g.nick)].length).toBeLessThanOrEqual(NICK)
      expect(ANIMALS.some((a) => a.id === g.want)).toBe(true)
      expect(g.say.id).toBeGreaterThanOrEqual(0)
      expect(g.grid).toBeNull()
    }
    expect(readGuest(peer({ v: 99, since: 1 }))).toBeNull()
    expect(readGuest({ ...peer({ v: VERSION, since: 1 }), kind: 'agent' })).toBeNull()
  })
  it('แถวออกตัวที่สัตว์ซ้ำ ขาด หรือเครื่องเดียวคุมสองช่องใช้ไม่ได้', () => {
    const good = lineUp([], TABLE, 'a.1', makeRng(1))
    const bad = (change: (seats: unknown[][]) => void): unknown => {
      const raw = JSON.parse(JSON.stringify(packGrid(good))) as { g: unknown[][] }
      change(raw.g)
      return readGrid(raw)
    }
    expect(bad(() => undefined)).toEqual(good)
    expect(bad((g) => (g[0][0] = g[1][0]))).toBeNull()
    expect(bad((g) => g.pop())).toBeNull()
    expect(bad((g) => (g[0][6] = g[1][6] = 'b'))).toBeNull()
  })
  it('รายงานมั่ว ๆ ระหว่างแข่งไม่ทำให้สนามพังหรือมีค่าที่ไม่ใช่ตัวเลข', () => {
    const grid = { ...lineUp([], TABLE, 'g1', makeRng(1)), id: 'g1' }
    const seats = grid.seats.map((s, i) => ({ ...s, peer: i === 3 ? 'me' : i === 2 ? 'x' : null }))
    const shared = new SharedRace({ ...grid, seats }, 'me')
    const { race } = shared
    const real = readReport(JSON.parse(JSON.stringify(packReport({ id: 'g1', t: 1, lag: 0, off: false, read: [], runners: race.runners, news: [] }))))
    expect(real?.runners.size).toBe(7)
    for (let i = 0; i < 6000; i++) {
      const num = (): number => (rng() < 0.1 ? 1e9 : Math.floor(rng() * 4000) - 1000)
      const r = Array.from({ length: 7 }, () => [Math.floor(rng() * 8), ...Array.from({ length: 17 }, num), Math.floor(rng() * 130), Math.floor(rng() * 10), rng() < 0.02 ? 30_000 : -1])
      const n = Array.from({ length: 4 }, (_, k) => [i * 4 + k, i * 2, Math.floor(rng() * 14), Math.floor(rng() * 8), Math.floor(rng() * 8), num(), num(), Math.floor(rng() * 8)])
      shared.hear([peer({ run: i % 3 ? { id: 'g1', t: i * 16, lag: num(), off: 0, r, n, ok: junk() } : { ...(junk() as object), id: 'g1' } })], i / 60)
      race.step({ move: 1, steer: 0, jump: i % 50 === 0, dash: false, rage: true, item: true })
      race.events = []
      shared.speak()
      const broken = race.runners.filter((x) => ![x.s, x.x, x.y, x.speed, x.vx, x.vy, x.gauge, x.modeTime].every(Number.isFinite))
      if (broken.length) expect(broken, `รอบที่ ${i}`).toEqual([])
    }
    expect(race.traps.length).toBeLessThan(2000)
    expect(race.time).toBeGreaterThan(50)
  })
  it('ก้อนที่ใหญ่ที่สุดที่เกมส่งได้ยังไม่เกิน 4096 ไบต์', async () => {
    const { room, all, run } = await open(['peer-label-16xx-0', 'b'])
    const [a] = all
    const nick = 'กี้'.repeat(NICK)
    a.enter(mine({ nick }), TABLE, Number.MAX_SAFE_INTEGER - 9)
    run(1)
    const grid = lineUp(a.guests(), TABLE, 'peer-label-16xx-0.zzzzzz', makeRng(1))
    const seats = grid.seats.map((s, i) => ({ ...s, style: { outfit: { hat: 'stamina', top: 'stamina', shoes: 'stamina' }, dye: 'gold', trail: 'rainbow' } as Style, nick, peer: s.peer ?? `peer-label-16xx-${i}` }))
    const shared = new SharedRace({ ...grid, seats }, 'peer-label-16xx-0')
    for (const r of shared.race.runners) Object.assign(r, { s: 812.345, x: -4.321, y: 12.345, speed: -23.456, vx: -12.345, vy: -23.456, modeTime: 0.945, stamina: 99, gauge: 99, safe: 1.55, boostTime: 1.55, hot: 1.55, rage: 6.55, inked: 4.15, heavy: 3.75, springy: 4.95, shield: 8.95, own: true, item: 'melon' })
    shared.race.time = 123.456
    for (let i = 0; i < 40; i++) shared.tell({ kind: 'blow', blow: 'weight', by: 1, to: 2, speed: -23.4, vx: -12.3 })
    let run1: unknown = null
    while (!run1) run1 = shared.speak()
    a.begin()
    a.report(run1)
    // ปกติเจ้าของห้องมีช่องว่างเป็นคอมพิวเตอร์ ชื่อยาวครบทุกช่องคือกรณีแย่สุด
    void room.join('z').presence({ v: 1, since: 1, nick, want: 1, look: [1, 2, 3, 4, 5], say: [1, 99], doing: 'run', table: [1, 1, 1, 1], race: packGrid({ ...grid, seats }), run: run1 })
    console.info('ก้อนใหญ่สุด', room.biggest, 'ไบต์')
    expect(room.biggest).toBeGreaterThan(2500)
    expect(room.biggest).toBeLessThan(4096)
  })
})
