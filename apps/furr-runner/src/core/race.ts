import { animal, type AnimalId } from './animals'
import { decide, makeBrain, type Difficulty } from './ai'
import { contacts, strike, type Blow } from './contact'
import { BACK_FENCE, FALL_SECONDS, gapAt, HALF_WIDTH, obstacleX, soaked, surf, type Course, type Zone } from './course'
import { BARE, withGear, type Outfit } from './gear'
import { moveTraps, pickItem, useItem, type Trap } from './items'
import { makeRng } from './rng'
import { acceleration, braking, grip, GRAVITY, idle, jumpSpeed, sideSpeed, staminaRegen, STEP, topSpeed, type EventKind, type Input, type Mode, type RaceEvent, type Runner } from './runner'

/** กติกาของเกมทั้งหมดอยู่ใน core ไม่รู้จักจอหรือเบราว์เซอร์ เดินทีละ STEP วินาทีเท่ากันเสมอ */
export const COUNTDOWN = 3
const EDGE = HALF_WIDTH - 0.45
const BODY = 0.38
const DASH = 1.34
/** วิ่งถอยหลังช้ากว่าไปข้างหน้า */
const BACKWARD = 0.78
/** ชนของในสนามช้ากว่านี้แค่หยุด ไม่ล้ม */
const TRIP_SPEED = 5
export const MEND_SECONDS = 5
export const QUAKE_RANGE = 9
/** กดแดชใกล้สัญญาณปล่อยตัวเท่านี้ (วินาที) ได้ออกตัวพุ่ง */
export const PERFECT_START = 0.28
/** นอนหรือยืนมึนนานแค่ไหน และหลังลุกปลอดภัยกี่วินาที */
const HALT: Record<Exclude<Mode, 'run' | 'fall'>, readonly [seconds: number, safe: number]> = { down: [0.95, 1.6], stun: [0.7, 1.3], flat: [0.95, 1.6] }
/** บนน้ำแข็ง: เลี้ยว หยุด และเร่งได้กี่ส่วนของปกติ แต่วิ่งเร็วสุดได้มากขึ้น */
const ICE = { grip: 0.22, brake: 0.3, push: 0.8, top: 1.1 } as const
/** กระโดดพุ่ง: กดแดชกับกระโดดห่างกันไม่เกินนี้ (วินาที) ใช้แรงเท่าไร และเร่งนานแค่ไหน */
const FLASH = { window: 0.15, least: 10, cost: 12, boost: 0.7, lift: 1.04 } as const
/** เด้งแต่ละแบบ: แรงส่งขึ้นและเกจที่ได้ */
const BOUNCE = { pad: [15.2, 13], stomp: [12.8, 22], item: [12, 7] } as const

/** เวลาที่เหลือของผลต่าง ๆ ลดลงหนึ่ง step */
const fade = (left: number): number => Math.max(0, left - STEP)

/** สวิตช์ของห้อง */
export interface Rules { items: boolean; stomp: boolean }
export interface RaceOptions {
  course: Course
  player: AnimalId | null
  field: readonly AnimalId[]
  difficulty: Difficulty
  seed: number
  outfits?: Partial<Record<AnimalId, Outfit>>
  rules?: Partial<Rules>
  /** ตัวของคนจริงทั้งหมด ไม่บอก = มีแค่ player */
  people?: readonly AnimalId[]
  /** เลขเริ่มของกับดัก ให้แต่ละเครื่องในสนามเดียวกันไม่ออกเลขซ้ำกัน */
  trapId?: number
}

/** ข่าวที่เครื่องอื่นในสนามเดียวกันต้องรู้ */
export type News =
  | { kind: 'blow'; blow: Blow; by: number; to: number; speed: number; vx: number }
  | { kind: 'drop'; trap: Trap }
  | { kind: 'gone'; trap: number; runner: number; fell: boolean }
  | { kind: 'smash'; runner: number; obstacle: number }
/** สนามที่เล่นกับเพื่อน: เดินตัวที่เครื่องอื่นคุม และส่งข่าวออกไป เล่นคนเดียวไม่มี */
export interface Relay {
  walk(r: Runner): void
  tell(news: News): void
}

export class Race {
  readonly course: Course
  readonly runners: Runner[]
  /** ของที่พังอยู่ และเวลาที่จะกลับมา */
  readonly broken = new Map<number, number>()
  readonly difficulty: Difficulty
  readonly rules: Rules
  time = -COUNTDOWN
  events: RaceEvent[] = []
  traps: Trap[] = []
  relay: Relay | null = null
  private dropped: number
  private readonly rng

  constructor(private readonly options: RaceOptions) {
    const { course, difficulty, field, outfits, player, rules, seed } = options
    this.course = course
    this.difficulty = difficulty
    this.rules = { items: false, stomp: false, ...rules }
    this.dropped = options.trapId ?? 0
    this.rng = makeRng(seed)
    this.runners = field.map((id, index) => {
      const a = animal(id)
      const outfit = outfits?.[id] ?? BARE
      return {
        index, animal: a, outfit, stats: withGear(a.stats, outfit), human: id === player, person: id === player || !!options.people?.includes(id), own: true, guess: 0,
        s: 0, x: field.length > 1 ? -4.2 + (index * 8.4) / (field.length - 1) : 0, y: 0, vx: 0, vy: 0, speed: 0,
        grounded: true, jumps: 0, mode: 'run', modeTime: 0, safe: 0, stamina: 100, tired: false, dashing: false,
        gauge: 0, rage: 0, boostTime: 0, hot: 0, item: null, inked: 0, heavy: 0, springy: 0, shield: 0,
        stars: new Set<number>(), boxes: new Set<number>(), finish: null, stumbles: 0, score: { bump: 0, stomp: 0, ram: 0 },
        brain: makeBrain(this.rng), prev: idle(), jumpBuffer: 0, coyote: 0, jumpAt: -9, flashAt: -9, gap: null,
      }
    })
  }

  get player(): Runner | undefined {
    return this.runners.find((r) => r.human)
  }

  /** เรียงจากที่หนึ่งถึงสุดท้าย คนเข้าเส้นแล้วเรียงตามเวลา */
  ranking(): Runner[] {
    return [...this.runners].sort((a, b) => {
      if (a.finish !== null && b.finish !== null) return a.finish - b.finish
      if (a.finish !== null) return -1
      if (b.finish !== null) return 1
      return b.s - a.s
    })
  }

  get done(): boolean {
    return this.runners.every((r) => r.finish !== null)
  }

  /** สำเนาที่เดินต่อเองได้โดยไม่กระทบการแข่งนี้ */
  fork(): Race {
    const copy = new Race(this.options)
    copy.time = this.time
    copy.dropped = this.dropped
    copy.traps = this.traps.map((t) => ({ ...t }))
    this.broken.forEach((until, id) => copy.broken.set(id, until))
    const rng = this.rng.fork()
    this.runners.forEach((r, i) => {
      copy.runners[i] = { ...r, stars: new Set(r.stars), boxes: new Set(r.boxes), score: { ...r.score }, prev: { ...r.prev }, brain: { ...r.brain, rng, judged: new Map(r.brain.judged) } }
    })
    return copy
  }

  /** จำลองต่อจนทุกตัวเข้าเส้น ใช้ตอนสรุปผลหลังผู้เล่นเข้าเส้นแล้ว */
  finishAll(): void {
    for (let i = 0; i < 60 * 240 && !this.done; i++) this.step(idle())
    this.events = []
  }

  step(input: Input): void {
    const before = this.time
    this.time += STEP
    if (before < 0) {
      for (const n of [3, 2, 1]) if (before <= -n + 1e-6 && this.time > -n + 1e-6) this.emit('count', -1, n)
      if (this.time >= 0) this.emit('go', -1)
    }
    this.broken.forEach((until, id) => {
      if (this.time > until) this.broken.delete(id)
    })
    for (const r of this.runners) {
      if (!r.own) {
        this.follow(r)
        continue
      }
      const wish = r.human && r.finish === null ? input : r.finish === null ? decide(this, r) : idle()
      this.advance(r, wish)
      r.prev = { ...wish }
    }
    if (this.time < 0) return
    contacts(this)
    if (this.traps.length) moveTraps(this)
  }

  // ---------- ใช้ร่วมกับ contact.ts และ items.ts ----------

  emit(kind: EventKind, runner: number, value = 0): void {
    this.events.push({ kind, runner, value })
  }

  drop(trap: Omit<Trap, 'id'>): void {
    const made = { ...trap, id: this.dropped++ }
    this.traps.push(made)
    this.relay?.tell({ kind: 'drop', trap: made })
  }

  bounce(r: Runner, from: keyof typeof BOUNCE): void {
    const [up, gauge] = BOUNCE[from]
    r.vy = up
    r.y = Math.max(r.y, 0.05)
    r.grounded = false
    // ยังกดกระโดดกลางอากาศได้อีกครั้ง
    r.jumps = 1
    r.coyote = 0
    this.addGauge(r, gauge)
    if (from !== 'stomp') this.emit('spring', r.index)
  }

  /** ร่างเกรี้ยวกราดหรือฟองสบู่กันไว้ได้ไหม (ฟองแตกเมื่อใช้) */
  guard(r: Runner): boolean {
    if (r.rage > 0) return true
    if (r.shield <= 0) return false
    r.shield = 0
    r.safe = Math.max(r.safe, 0.6)
    this.emit('block', r.index)
    return true
  }

  halt(r: Runner, mode: keyof typeof HALT): void {
    r.mode = mode
    r.modeTime = 0
    r.speed = 0
    r.vx = 0
    r.boostTime = r.hot = 0
    r.springy = 0
    r.dashing = false
    r.stumbles += 1
  }

  slip(r: Runner, by: number): void {
    this.halt(r, 'down')
    this.emit('slip', r.index, by)
  }

  // ---------- เดินหนึ่ง step ของแต่ละตัว ----------

  /** ตัวที่เครื่องอื่นคุม: เดินตามข่าวล่าสุด เข้าเส้นแล้วผ่อนหยุดเองได้เลย */
  private follow(r: Runner): void {
    if (this.time < 0) return
    this.age(r)
    if (r.finish !== null) this.coolDown(r)
    else this.relay?.walk(r)
  }

  private age(r: Runner): void {
    r.safe = fade(r.safe)
    r.boostTime = fade(r.boostTime)
    r.hot = fade(r.hot)
    r.rage = fade(r.rage)
    r.inked = fade(r.inked)
    r.heavy = fade(r.heavy)
    r.springy = fade(r.springy)
    r.shield = fade(r.shield)
  }

  private advance(r: Runner, input: Input): void {
    const pressedDash = input.dash && !r.prev.dash
    if (pressedDash && Math.abs(this.time) <= PERFECT_START && r.boostTime <= 0 && r.s < 5) {
      r.boostTime = 1.1 + Math.max(0, -this.time)
      this.emit('perfect', r.index)
    }
    if (this.time < 0) return
    const raging = r.rage > 0
    this.age(r)
    if (raging && r.rage === 0) this.emit('calm', r.index)
    r.jumpBuffer = input.jump && !r.prev.jump ? 0.13 : Math.max(0, r.jumpBuffer - STEP)

    if (r.finish !== null) return this.coolDown(r)
    if (r.mode !== 'run') return this.recover(r)

    if (input.rage && !r.prev.rage && r.gauge >= 100) this.transform(r)
    if (input.item && !r.prev.item) useItem(this, r)
    this.addGauge(r, STEP * 1.1)
    this.move(r, input)
    // กระโดดก่อนแล้วแดชตามติด ๆ ก็นับเป็นกระโดดพุ่ง
    if (pressedDash && r.dashing && r.jumps === 1 && !r.grounded && this.time - r.jumpAt < FLASH.window) this.flash(r)
    this.vertical(r)
    if ((r.mode as Mode) === 'run') this.touch(r)
    if (r.s >= this.course.length) {
      // คิดเศษของ step ด้วย เวลาจะได้ไม่เสมอกันง่าย และเก็บถึงหนึ่งในพันวินาทีเท่ากับที่ส่งให้เครื่องอื่น ตารางผลจะได้ตรงกันทุกเครื่อง
      r.finish = Math.round((this.time - (r.s - this.course.length) / Math.max(1, r.speed)) * 1000) / 1000
      this.emit('finish', r.index, this.runners.filter((o) => o.finish !== null).length)
    }
  }

  private move(r: Runner, input: Input): void {
    const { stats } = r
    const skill = r.rage > 0 ? r.animal.skill : null
    const freeDash = skill?.kind === 'freeDash'
    const going = Math.abs(input.move) > 0.15 || Math.abs(input.steer) > 0.3
    if (r.stamina <= 0) r.tired = true
    if (r.tired && (r.stamina >= 22 || !input.dash)) r.tired = false
    r.dashing = input.dash && going && !r.tired && !freeDash && r.stamina > 0
    if (r.dashing) r.stamina = Math.max(0, r.stamina - 30 * STEP)
    else r.stamina = Math.min(100, r.stamina + staminaRegen(stats) * STEP)

    // ผลเร่งไม่คูณซ้อนกันทั้งหมด ใช้ตัวที่แรงที่สุดแล้วบวกส่วนเหลือเล็กน้อย
    const dash = r.dashing ? DASH : 1
    const form = skill?.boost ?? 1
    const boost = r.boostTime > 0 ? 1.5 : 1
    const second = Math.max(Math.min(dash, form), Math.min(boost, Math.max(dash, form)))
    let top = topSpeed(stats) * (Math.max(dash, form, boost) + (second - 1) * 0.3)
    const zone = r.grounded ? this.zoneAt(r) : undefined
    if (zone?.kind === 'mud' && skill?.kind !== 'ghost') top *= 0.62
    const icy = zone?.kind === 'ice'
    if (icy) top *= ICE.top
    if (!r.human) top *= this.paceFor(r)

    const push = Math.max(-1, Math.min(1, input.move))
    const want = top * push * (push < 0 ? BACKWARD : 1)
    // เร่งไปทางเดิม / ผ่อนลงจากแดช / หยุดหรือกลับตัว
    const turning = want === 0 || want * r.speed < 0
    const rate = turning ? braking(stats) * (r.grounded ? (icy ? ICE.brake : 1) : 0.6) : Math.abs(want) > Math.abs(r.speed) ? acceleration(stats) * (r.boostTime > 0 ? 2.6 : 1) * (icy ? ICE.push : 1) : 14
    r.speed += Math.max(-rate * STEP, Math.min(rate * STEP, want - r.speed))
    // ทางเลื่อนพาไปเองแม้ยืนเฉย
    r.s += (r.speed + (zone?.kind === 'belt' ? (zone.push ?? 0) : 0)) * STEP
    if (r.s < BACK_FENCE) {
      r.s = BACK_FENCE
      r.speed = 0
    }

    const side = Math.max(-1, Math.min(1, input.steer)) * sideSpeed(stats)
    r.vx += (side - r.vx) * Math.min(1, STEP * grip(stats, r.grounded) * (icy ? ICE.grip : 1))
    if (zone?.kind === 'wave' && soaked(zone, this.time, r.x)) r.x += surf(zone, this.time).push * STEP
    this.slide(r)
  }

  private slide(r: Runner): void {
    r.x += r.vx * STEP
    if (Math.abs(r.x) <= EDGE) return
    r.x = Math.sign(r.x) * EDGE
    r.vx = 0
  }

  /** คู่แข่งคอมพิวเตอร์ผ่อนเมื่อทิ้งคนไกลและเร่งนิดหน่อยเมื่อตามหลัง ให้ลุ้นทั้งสนาม */
  private paceFor(r: Runner): number {
    const base = { easy: 0.935, normal: 0.985, hard: 0.997 }[this.difficulty]
    let sum = 0
    let people = 0
    for (const o of this.runners) {
      if (!o.person) continue
      sum += o.s
      people += 1
    }
    if (!people) return base
    const lead = r.s - sum / people
    return base - Math.max(-0.035, Math.min(0.07, lead * 0.0016))
  }

  private vertical(r: Runner): void {
    if (r.rage > 0 && r.animal.skill.kind === 'float') {
      r.grounded = false
      r.jumps = 1
      r.vy = (2.7 - r.y) * 6
      r.y += r.vy * STEP
      return
    }
    const gap = gapAt(this.course, r.s)
    if (r.grounded) {
      r.coyote = 0.1
      if (gap) r.grounded = false
    } else r.coyote = Math.max(0, r.coyote - STEP)

    if (r.jumpBuffer > 0) {
      if (r.heavy > 0) {
        r.jumpBuffer = 0
        this.emit('stuck', r.index)
      } else if (r.grounded || (r.coyote > 0 && r.jumps === 0)) this.jump(r, jumpSpeed(r.stats), 1)
      else if (r.jumps < 2) this.jump(r, jumpSpeed(r.stats) * 0.92, 2)
    }
    if (r.grounded) return
    r.vy -= GRAVITY * STEP
    r.y += r.vy * STEP
    if (r.y > 0) return
    if (gap) {
      // ตกพ้นขอบแล้ว แต่ยังให้กระโดดจังหวะสองช่วยชีวิตได้ถ้าเพิ่งพ้นขอบ
      if (r.y < -0.9) this.plunge(r)
      return
    }
    r.y = 0
    r.grounded = true
    r.jumps = 0
    if (r.vy < -4) this.emit('land', r.index, -r.vy)
    r.vy = 0
    if (r.springy > 0) this.bounce(r, 'item')
  }

  private plunge(r: Runner): void {
    r.gap = gapAt(this.course, r.s) ?? null
    if (r.mode === 'run') r.stumbles += 1
    r.mode = 'fall'
    r.modeTime = 0
    r.dashing = false
    r.springy = 0
    this.emit('fall', r.index)
  }

  private jump(r: Runner, v: number, jumps: 1 | 2): void {
    r.vy = v
    r.y = Math.max(r.y, 0)
    r.jumps = jumps
    r.grounded = false
    r.jumpBuffer = 0
    r.coyote = 0
    this.emit(jumps === 1 ? 'jump' : 'jump2', r.index)
    if (jumps === 2) return
    r.jumpAt = this.time
    if (r.dashing) this.flash(r)
  }

  /** กระโดดพุ่ง: กระโดดตอนแดชไปได้ไกลและเร็วขึ้น แลกกับแรงนิดหน่อย ได้ครั้งเดียวต่อการกระโดด */
  private flash(r: Runner): void {
    if (r.flashAt === r.jumpAt || r.stamina < FLASH.least || r.heavy > 0) return
    r.flashAt = r.jumpAt
    r.stamina = Math.max(0, r.stamina - FLASH.cost)
    r.boostTime = Math.max(r.boostTime, FLASH.boost)
    r.vy = Math.max(r.vy, jumpSpeed(r.stats) * FLASH.lift)
    this.emit('flash', r.index)
  }

  private zoneAt(r: Runner): Zone | undefined {
    return this.course.zones.find((z) => r.s >= z.s0 && r.s <= z.s1 && r.x >= z.x0 && r.x <= z.x1)
  }

  private touch(r: Runner): void {
    const zone = r.y < 0.3 ? this.zoneAt(r) : undefined
    if (zone?.kind === 'boost' && r.boostTime < 0.8 && r.speed > 0) {
      r.boostTime = 1.25
      this.emit('boost', r.index)
    }
    if (zone?.kind === 'spring' && r.vy <= 0) this.bounce(r, 'pad')
    for (const star of this.course.stars) {
      if (Math.abs(star.s - r.s) < 0.9 && Math.abs(star.x - r.x) < 1.15 && Math.abs(star.y - (r.y + 0.9)) < 1.15 && !r.stars.has(star.id)) {
        r.stars.add(star.id)
        this.addGauge(r, 7)
        this.emit('star', r.index, star.id)
      }
    }
    if (this.rules.items && r.item === null && r.y < 1.9) {
      for (const box of this.course.boxes) {
        if (Math.abs(box.s - r.s) > 0.9 || Math.abs(box.x - r.x) > 1 || r.boxes.has(box.id)) continue
        r.boxes.add(box.id)
        r.item = pickItem(this, r)
        this.emit('box', r.index, box.id)
        break
      }
    }
    this.collide(r)
  }

  /** สิ่งกีดขวางเป็นของแข็งทุกด้าน: วิ่งชนล้ม เดินชนหยุด เฉี่ยวข้างไถลไป */
  private collide(r: Runner): void {
    const kind = r.rage > 0 ? r.animal.skill.kind : null
    if (kind === 'ghost') return
    for (const o of this.course.obstacles) {
      const long = o.d + BODY
      const ds = r.s - o.s
      if (Math.abs(ds) > long || this.broken.has(o.id)) continue
      const wide = o.w + BODY - 0.08
      const dx = r.x - obstacleX(o, this.time)
      if (Math.abs(dx) > wide || r.y > o.h - 0.15) continue
      if (r.safe > 0) {
        // เพิ่งลุก เดินทะลุได้จนพ้นตัวมัน
        r.safe = Math.max(r.safe, 2 * STEP)
        return
      }
      if (r.rage > 0) {
        this.broken.set(o.id, this.time + MEND_SECONDS)
        if (kind !== 'smash') r.speed *= 0.72
        this.emit('smash', r.index, o.id)
        this.relay?.tell({ kind: 'smash', runner: r.index, obstacle: o.id })
        continue
      }
      if (!o.sway && wide - Math.abs(dx) < long - Math.abs(ds)) {
        r.x += Math.sign(dx) * (wide - Math.abs(dx))
        r.vx = 0
        continue
      }
      const hard = o.sway > 0 || Math.abs(r.speed) > TRIP_SPEED
      r.s = o.s + (ds > 0 ? long : -long)
      r.speed = 0
      if (!hard) continue
      if (this.guard(r)) return
      this.halt(r, 'down')
      this.emit('stumble', r.index)
      return
    }
  }

  private addGauge(r: Runner, amount: number): void {
    if (r.rage > 0 || r.gauge >= 100) return
    r.gauge = Math.min(100, r.gauge + amount)
    if (r.gauge >= 100) this.emit('ready', r.index)
  }

  /** แปลงร่างเกรี้ยวกราด: ล้างของที่ติดตัว วิ่งเร็วขึ้น ชนใครก็กระเด็น และได้พลังประจำตัว */
  private transform(r: Runner): void {
    const { kind, seconds } = r.animal.skill
    r.gauge = 0
    r.rage = seconds
    r.inked = r.heavy = 0
    this.emit('rage', r.index)
    if (kind === 'milk') r.stamina = 100
    if (kind !== 'quake') return
    for (const o of this.runners) {
      if (o === r || o.finish !== null || o.mode !== 'run' || !o.grounded || o.safe > 0 || Math.abs(o.s - r.s) >= QUAKE_RANGE) continue
      if (strike(this, 'quake', r, o)) r.score.ram += 1
    }
  }

  private recover(r: Runner): void {
    r.modeTime += STEP
    r.vy -= GRAVITY * STEP
    r.y += r.vy * STEP
    if (r.mode === 'fall') {
      r.s += r.speed * STEP * 0.25
      if (r.modeTime < FALL_SECONDS || !r.gap) return
      r.s = r.gap.s1 + 1.2
      r.gap = null
      r.speed = 3
      r.safe = 1.6
      this.emit('respawn', r.index)
      return this.standUp(r)
    }
    // ไถลหรือกระเด็นต่ออีกนิดแล้วหยุด
    r.s += r.speed * STEP
    this.slide(r)
    if (r.y <= 0) {
      if (gapAt(this.course, r.s)) return r.y < -0.9 ? this.plunge(r) : undefined
      r.y = 0
      r.vy = 0
      r.speed *= 0.86
      r.vx *= 0.86
    }
    const [seconds, safe] = HALT[r.mode as keyof typeof HALT]
    if (r.modeTime < seconds || r.y > 0) return
    r.safe = safe
    this.standUp(r)
  }

  private standUp(r: Runner): void {
    r.y = r.vy = r.vx = 0
    r.grounded = true
    r.jumps = 0
    r.mode = 'run'
    r.modeTime = 0
  }

  /** ผ่อนไปหยุดเป็นแถว ตัวที่เข้าก่อนผู้เล่นวิ่งเลยไปไกล ตัวที่ตามมาหยุดข้างหลัง หน้าผู้เล่นจึงไม่มีใครบัง */
  private coolDown(r: Runner): void {
    const finish = r.finish ?? 0
    const place = this.runners.filter((o) => o.finish !== null && o.finish < finish).length
    const me = this.player
    const ahead = me !== undefined && r !== me && (me.finish === null || finish < me.finish)
    const stop = this.course.length + (ahead ? 46 : 26) - place * 2.4
    r.dashing = false
    r.mode = 'run'
    r.springy = r.heavy = r.inked = 0
    r.vx = 0
    r.vy -= GRAVITY * STEP
    r.y = Math.max(0, r.y + r.vy * STEP)
    if (r.y === 0) {
      r.grounded = true
      r.vy = 0
    }
    r.speed = Math.max(0, Math.min(r.speed, Math.sqrt(Math.max(0, stop - r.s) * 16)))
    r.s += r.speed * STEP
  }
}
