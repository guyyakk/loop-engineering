import { suffer } from '../core/contact'
import { buildCourse, gapAt } from '../core/course'
import { MEND_SECONDS, Race, type News, type Relay } from '../core/race'
import { GRAVITY, idle, STEP, type Runner } from '../core/runner'
import { ORDER } from './seats'
import { packReport, readReport, type Grid, type Peer, type Report, type Sample, type Told } from './wire'

/** สนามที่หลายเครื่องวิ่งด้วยกัน: แต่ละเครื่องคุมตัวของตัวเอง เครื่องแรกที่ยังอยู่คุมคอมพิวเตอร์และตัวของคนที่หลุดไป
 *  ฝ่ายที่ลงมือชนตัดสินว่าโดน เจ้าของตัวที่โดนเป็นคนรับผล ทุกอย่างส่งเป็นสถานะล่าสุดซ้ำ ๆ จึงทนสัญญาณช้าและหายได้ */

/** ส่งรายงานทุกกี่ step (12 ครั้งต่อวินาที) มีข่าวการชนรอได้แค่ URGENT step */
const EVERY = 5
const URGENT = 2
/** ไม่ได้รายงานนานเท่านี้ (วินาที) ถือว่าหลุด ให้คนอื่นคุมแทน */
const STALE = 2
/** ต้นเกมรอให้ทุกเครื่องเปิดสนามก่อน (เวลาในสนาม) */
const GRACE = 1.5
/** ข่าวแต่ละเรื่องแนบซ้ำนานเท่านี้ และแนบพร้อมกันได้ไม่เกินเท่านี้ */
const KEEP = 2.5
const MOST_NEWS = 24
/** เดาตำแหน่งล่วงหน้าไม่เกินเท่านี้ ห่างจากของจริงเกิน SNAP เมตรย้ายไปเลย */
const AHEAD = 0.5
const SNAP = 7

interface Voice {
  /** รายงานล่าสุด และเวลาของเครื่องนี้ตอนที่ได้มา */
  report: Report | null
  raw: unknown
  at: number
  here: boolean
  /** อ่านข่าวถึงเรื่องไหนแล้ว */
  read: number
  /** รายงานของเขาช้ากว่านาฬิกาเรากี่วินาทีโดยเฉลี่ย */
  lag: number
}
const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n))
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length

export class SharedRace implements Relay {
  readonly race: Race
  /** ช่องของเครื่องนี้ */
  readonly seat: number
  private readonly voices = new Map<string, Voice>()
  private readonly feeds: ({ t: number; m: Sample } | null)[]
  /** โดนอะไรครั้งล่าสุดเมื่อไหร่ ใช้แยกล้มเพราะคนอื่นกับสะดุดเอง */
  private readonly struck: number[]
  /** ข่าวการโดนที่เจ้าของตัวนั้นยังไม่ตอบรับ: เรื่องที่ n ของเครื่องในช่อง seat */
  private readonly unread: ({ seat: number; n: number } | null)[]
  private readonly spent = new Set<number>()
  /** ช่องของคนที่ไม่ได้คุมตัวเองอยู่ตอนนี้ (หลุด ออก หรือสลับไปหน้าอื่น) */
  absent: readonly number[] = []
  private news: Told[] = []
  private told = 0
  private since = 0
  private urgent = false

  constructor(readonly grid: Grid, private readonly me: string) {
    const { seats, table, seed } = grid
    this.seat = seats.findIndex((s) => s.peer === me)
    this.race = new Race({
      course: buildCourse(table.course), difficulty: table.difficulty, seed, rules: { items: table.items, stomp: table.stomp },
      field: seats.map((s) => s.animal), player: seats[this.seat]?.animal ?? null, people: seats.filter((s) => s.peer).map((s) => s.animal),
      outfits: Object.fromEntries(seats.map((s) => [s.animal, s.style.outfit])), trapId: this.seat * 10_000,
    })
    this.race.relay = this
    this.feeds = seats.map(() => null)
    this.struck = seats.map(() => -9)
    this.unread = seats.map(() => null)
    for (const { peer } of seats) if (peer && peer !== me) this.voices.set(peer, { report: null, raw: null, at: 0, here: true, read: 0, lag: 0 })
    this.settle(0)
  }

  // ---------- ขาเข้า ----------

  /** อ่านรายงานล่าสุดของทุกเครื่อง now = นาฬิกาของเครื่องนี้ (วินาที) */
  hear(peers: readonly Peer[], now: number): void {
    const { race } = this
    const fresh: [string, Report][] = []
    for (const [peer, v] of this.voices) {
      const found = peers.find((p) => p.peer === peer)
      v.here = found !== undefined
      const raw = found?.presence.run
      if (!raw || raw === v.raw) {
        if (!raw && v.report) v.here = false
        continue
      }
      v.raw = raw
      const report = readReport(raw)
      if (report?.id !== this.grid.id) {
        v.here = false
        continue
      }
      if (report.t === v.report?.t && report.off === v.report.off) continue
      const lag = race.time - report.t
      v.lag = v.report ? v.lag + (lag - v.lag) * 0.15 : lag
      v.report = report
      v.at = now
      fresh.push([peer, report])
      // ข่าวมาถึงก่อนเวลาที่ส่งไม่ได้ แปลว่านาฬิกาเราช้าอยู่ ช่วงนับถอยหลังข้ามไปให้ทันได้เลย
      if (!report.off && lag < 0 && race.time < 0) {
        const jump = Math.min(-lag, -race.time - STEP)
        race.time += jump
        for (const other of this.voices.values()) other.lag += jump
      }
    }
    const owners = this.settle(now)
    for (const [peer, report] of fresh) {
      const v = this.voices.get(peer)
      for (const told of report.news) {
        if (!v || told.n <= v.read) continue
        v.read = told.n
        this.take(told, this.grid.seats.findIndex((s) => s.peer === peer))
      }
      for (const [index, m] of report.runners) if (owners[index] === peer) this.feed(race.runners[index], m, report)
    }
  }

  /** เครื่องนี้ยังวิ่งอยู่ไหม */
  private awake(peer: string, now: number): boolean {
    const v = this.voices.get(peer)
    if (!v?.here || v.report?.off) return false
    return v.report ? now - v.at < STALE || this.race.time < GRACE : this.race.time < GRACE
  }
  private get live(): Voice[] {
    return [...this.voices.values()].filter((v) => v.here && v.report && !v.report.off)
  }
  /** อยู่ในสนามกับคนอื่นที่ยังวิ่งอยู่ไหม */
  get together(): boolean {
    return this.live.length > 0
  }

  /** ใครคุมตัวไหน: คนที่ยังอยู่คุมตัวของตัวเอง ที่เหลือเป็นของคนแรกตามลำดับช่องที่ยังอยู่ */
  private settle(now: number): string[] {
    const { seats } = this.grid
    const up = new Set(seats.flatMap(({ peer }) => (peer && (peer === this.me || this.awake(peer, now)) ? [peer] : [])))
    const boss = ORDER.map((i) => seats[i].peer).find((p) => p && up.has(p)) ?? this.me
    this.absent = seats.flatMap(({ peer }, i) => (peer && !up.has(peer) ? [i] : []))
    return seats.map(({ peer }, i) => {
      const owner = peer && up.has(peer) ? peer : boss
      const r = this.race.runners[i]
      if (owner !== this.me) r.own = false
      else if (!r.own) this.adopt(r)
      return owner
    })
  }
  /** รับตัวที่เครื่องอื่นเคยคุมมาเดินต่อจากตรงที่เห็นอยู่ */
  private adopt(r: Runner): void {
    r.own = true
    r.guess = r.jumpBuffer = r.coyote = 0
    r.prev = idle()
    this.feeds[r.index] = null
    if (r.mode !== 'fall') return
    r.gap = gapAt(this.race.course, r.s) ?? null
    if (r.gap) return
    r.mode = 'run'
    r.y = r.vy = 0
    r.grounded = true
  }

  /** ข่าวหนึ่งเรื่องจากเครื่องในช่อง seat */
  private take({ n, t, what }: Told, seat: number): void {
    const { race } = this
    const { runners, course } = race
    switch (what.kind) {
      case 'blow': {
        const to = runners[what.to]
        const soft = what.blow === 'ink' || what.blow === 'weight'
        // เจ้าของตัวที่โดนมีสิทธิ์ปัด: เพิ่งลุก นอนอยู่แล้ว หรือกระโดดหลบแผ่นดินไหวทัน
        if (to.finish !== null || (!soft && (to.mode !== 'run' || to.safe > 0 || (what.blow === 'quake' && !to.grounded)))) return
        this.struck[to.index] = race.time
        this.unread[to.index] = { seat, n }
        suffer(race, what.blow, what.by, to, what.speed, what.vx)
        return
      }
      case 'drop': {
        const { trap } = what
        const late = clamp(race.time - t, 0, KEEP)
        if (!this.spent.has(trap.id)) race.traps.push({ ...trap, s: trap.s + trap.speed * late, life: trap.life - late, fresh: Math.max(0, trap.fresh - late) })
        return
      }
      case 'gone': {
        const trap = race.traps.find((x) => x.id === what.trap)
        this.spent.add(what.trap)
        race.traps = race.traps.filter((x) => x !== trap)
        this.struck[what.runner] = race.time
        if (what.fell && trap) race.emit('slip', what.runner, trap.owner)
        return
      }
      case 'smash':
        if (!course.obstacles.some((o) => o.id === what.obstacle)) return
        race.broken.set(what.obstacle, race.time + MEND_SECONDS)
        race.emit('smash', what.runner, what.obstacle)
    }
  }

  /** ภาพใหม่ของตัวที่เครื่องอื่นคุม ตำแหน่งค่อย ๆ ไหลไปหาใน walk ที่เหลือใช้ได้ทันที */
  private feed(r: Runner, m: Sample, { t, read }: Report): void {
    const { race } = this
    const first = this.feeds[r.index] === null
    this.feeds[r.index] = { t, m }
    if (m.finish !== r.finish) {
      r.finish = m.finish
      if (m.finish !== null) race.emit('finish', r.index, race.runners.filter((o) => o.finish !== null).length)
    }
    if (r.finish !== null) return
    // เราเห็นว่าโดนแล้วแต่เจ้าของยังไม่ได้อ่านข่าว: แสดงผลที่คาดไว้ต่อจนกว่าจะตอบรับ
    const wait = this.unread[r.index]
    if (r.guess > 0 && wait && (read[wait.seat] ?? 0) < wait.n) return
    r.guess = 0
    if (!first) this.show(r, m)
    const age = clamp(race.time - t, 0, AHEAD)
    for (const key of ['safe', 'boostTime', 'hot', 'rage', 'inked', 'heavy', 'springy', 'shield'] as const) r[key] = Math.max(0, m[key] - age)
    Object.assign(r, { mode: m.mode, jumps: m.jumps, dashing: m.dashing, tired: m.tired, item: m.item, stamina: m.stamina, gauge: m.gauge, speed: m.speed, vx: m.vx, modeTime: m.modeTime + age })
  }
  /** เหตุการณ์ที่ดูออกจากภาพสองใบติดกัน ไว้วาดเอฟเฟกต์ */
  private show(r: Runner, m: Sample): void {
    const { race } = this
    if (m.rage > r.rage + 1) race.emit('rage', r.index)
    if (m.jumps > r.jumps) race.emit(m.jumps === 1 ? 'jump' : 'jump2', r.index)
    if (m.mode === r.mode) return
    if (m.mode === 'fall') race.emit('fall', r.index)
    else if (m.mode === 'down' && race.time - this.struck[r.index] > 1) race.emit('stumble', r.index)
  }

  /** เดินตัวที่เครื่องอื่นคุมหนึ่ง step: เดาจากภาพล่าสุดว่าตอนนี้อยู่ไหน แล้วขยับเข้าหาให้เนียน */
  walk(r: Runner): void {
    const { race } = this
    const feed = this.feeds[r.index]
    r.modeTime += STEP
    if (r.guess > 0 || !feed) {
      r.guess = Math.max(0, r.guess - STEP)
      if (r.guess === 0 && r.mode !== 'run' && feed) r.mode = feed.m.mode
      this.coast(r)
      return
    }
    const { m, t } = feed
    const age = race.time - t
    const flying = !m.grounded
    // ล้มหรือมึนอยู่บนพื้นแทบไม่ขยับแล้ว ไม่ต้องเดาไปไกล
    const span = clamp(age, -0.2, m.mode === 'run' || flying ? AHEAD : 0.08)
    const s = m.s + m.speed * span
    const x = clamp(m.x + m.vx * span, -5, 5)
    const lift = m.y + m.vy * span - (GRAVITY * span * span) / 2
    const landed = !flying || (lift <= 0 && m.mode !== 'fall' && !gapAt(race.course, s))
    r.grounded = landed
    r.vy = landed ? 0 : m.vy - GRAVITY * span
    const y = landed ? 0 : lift
    if (Math.abs(s - r.s) > SNAP) {
      Object.assign(r, { s, x, y })
      return
    }
    const steady = age < span + 0.001 && m.mode === 'run'
    r.s += steady ? m.speed * STEP : 0
    r.s += (s - r.s) * 0.16
    r.x += (x - r.x) * 0.2
    r.y += (y - r.y) * 0.45
  }
  /** ยังไม่มีภาพใหม่: ไถลต่ออีกนิดแล้วหยุด */
  private coast(r: Runner): void {
    r.s += r.speed * STEP
    r.x = clamp(r.x + r.vx * STEP, -5, 5)
    r.vy -= GRAVITY * STEP
    r.y = Math.max(0, r.y + r.vy * STEP)
    if (r.y > 0) return
    r.vy = 0
    r.speed *= 0.86
    r.vx *= 0.86
  }

  // ---------- เวลา ----------

  /** นาฬิกาควรเดินเร็วกี่เท่า ให้เวลาในสนามของทุกเครื่องเข้าหากัน: ถ้าเราเห็นคนอื่นช้ากว่าที่คนอื่นเห็นเรา แปลว่าเราเร็วไป */
  get pace(): number {
    const { live } = this
    if (!live.length) return 1
    const ahead = (mean(live.map((v) => v.lag)) - mean(live.map((v) => v.report?.lag ?? 0))) * (live.length / (live.length + 1)) ** 2
    return 1 - clamp(ahead * 0.6, -0.06, 0.06)
  }

  /** กลับมาหลังหน้าถูกซ่อนหรือเครื่องค้างไป gap วินาที: รับตัวเราต่อจากคนที่คุมแทนอยู่ ถ้าไม่มีใครเลยถือว่าเวลาหยุดรอ */
  wake(peers: readonly Peer[], now: number, gap: number): void {
    const { race } = this
    for (const r of race.runners) r.own = false
    this.hear(peers, now)
    const news = this.live.filter((v) => now - v.at < 0.5)
    if (!news.length) return
    race.time = Math.max(race.time + gap, ...news.map((v) => v.report?.t ?? 0))
    for (const r of race.runners) {
      // ภาพล่าสุดของตัวนี้จากใครก็ได้
      const best = news.flatMap((v) => (v.report?.runners.has(r.index) ? [v.report] : [])).sort((a, b) => b.t - a.t)[0] as Report | undefined
      const m = best?.runners.get(r.index)
      if (!best || !m) continue
      const { own } = r
      r.guess = 0
      r.own = false
      this.feed(r, m, best)
      Object.assign(r, { s: m.s, x: m.x, y: m.y, vy: m.vy, grounded: m.grounded })
      if (own) this.adopt(r)
    }
    for (const v of this.voices.values()) v.lag = race.time - (v.report?.t ?? race.time)
  }

  // ---------- ขาออก ----------

  tell(what: News): void {
    this.news.push({ n: ++this.told, t: this.race.time, what })
    if (what.kind === 'blow') this.unread[what.to] = { seat: this.seat, n: this.told }
    this.urgent = true
  }
  /** เรียกทุก step คืนรายงานเมื่อถึงเวลาส่ง */
  speak(): unknown {
    this.since += 1
    const { race } = this
    if (this.since < (this.urgent ? URGENT : EVERY * (race.done ? 6 : 1))) return null
    this.since = 0
    this.urgent = false
    this.news = this.news.filter((x) => race.time - x.t < KEEP).slice(-MOST_NEWS)
    return this.report(false)
  }
  /** กำลังจะหายไปจากหน้าจอ: บอกให้คนอื่นคุมแทนได้เลยไม่ต้องรอ */
  rest(): unknown {
    return this.report(true)
  }
  private report(off: boolean): unknown {
    const { race, live } = this
    return packReport({
      id: this.grid.id, t: race.time, lag: live.length ? mean(live.map((v) => v.lag)) : 0, off,
      read: this.grid.seats.map(({ peer }) => this.voices.get(peer ?? '')?.read ?? 0), runners: race.runners.filter((r) => r.own), news: this.news,
    })
  }
}
