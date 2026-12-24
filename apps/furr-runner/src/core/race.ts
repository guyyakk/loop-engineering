import { animal, type Animal, type AnimalId } from './animals'
import { decide, makeBrain, type Brain, type Difficulty } from './ai'
import { FALL_SECONDS, gapAt, HALF_WIDTH, obstacleX, type Course, type Gap } from './course'
import { makeRng } from './rng'

/** กติกาของเกมทั้งหมดอยู่ที่นี่ ไม่รู้จักจอหรือเบราว์เซอร์ เดินทีละ STEP วินาทีเท่ากันเสมอ */
export const STEP = 1 / 60
export const COUNTDOWN = 3
export const GRAVITY = 30
const EDGE = HALF_WIDTH - 0.45
const BODY = 0.38
const DASH = 1.34
const DOWN_SECONDS = 0.8
export const QUAKE_RANGE = 9
/** กดแดชใกล้สัญญาณปล่อยตัวเท่านี้ (วินาที) ได้ออกตัวพุ่ง */
export const PERFECT_START = 0.28

export interface Input { steer: number; jump: boolean; dash: boolean; skill: boolean }
export const idle = (): Input => ({ steer: 0, jump: false, dash: false, skill: false })

export type Mode = 'run' | 'down' | 'fall'
export interface Runner {
  index: number
  animal: Animal
  human: boolean
  s: number
  x: number
  y: number
  vx: number
  vy: number
  speed: number
  grounded: boolean
  jumps: number
  mode: Mode
  modeTime: number
  safe: number
  stamina: number
  tired: boolean
  dashing: boolean
  gauge: number
  skillTime: number
  boostTime: number
  stars: Set<number>
  finish: number | null
  stumbles: number
  brain: Brain
  prev: Input
  jumpBuffer: number
  coyote: number
  gap: Gap | null
}

export type EventKind =
  | 'count' | 'go' | 'perfect' | 'jump' | 'jump2' | 'land' | 'stumble' | 'fall' | 'respawn'
  | 'boost' | 'spring' | 'star' | 'skill' | 'smash' | 'finish' | 'ready'
export interface RaceEvent { kind: EventKind; runner: number; value: number }

export interface RaceOptions { course: Course; player: AnimalId | null; field: readonly AnimalId[]; difficulty: Difficulty; seed: number }

export const topSpeed = (a: Animal): number => 12 + a.stats.speed * 0.12
export const acceleration = (a: Animal): number => 8 + a.stats.accel * 2
export const jumpSpeed = (a: Animal): number => 9.9 + a.stats.jump * 0.24
export const staminaRegen = (a: Animal): number => 8 + a.stats.stamina * 1.5

export class Race {
  readonly course: Course
  readonly runners: Runner[]
  readonly broken = new Set<number>()
  readonly difficulty: Difficulty
  time = -COUNTDOWN
  events: RaceEvent[] = []
  private readonly rng

  constructor(o: RaceOptions) {
    this.course = o.course
    this.difficulty = o.difficulty
    this.rng = makeRng(o.seed)
    const count = o.field.length
    this.runners = o.field.map((id, index) => {
      const a = animal(id)
      return {
        index, animal: a, human: id === o.player, s: 0, x: count > 1 ? -4.2 + (index * 8.4) / (count - 1) : 0,
        y: 0, vx: 0, vy: 0, speed: 0, grounded: true, jumps: 0, mode: 'run', modeTime: 0, safe: 0,
        stamina: 100, tired: false, dashing: false, gauge: 0, skillTime: 0, boostTime: 0, stars: new Set<number>(),
        finish: null, stumbles: 0, brain: makeBrain(this.rng), prev: idle(), jumpBuffer: 0, coyote: 0, gap: null,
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
    const copy = new Race({ course: this.course, player: this.player?.animal.id ?? null, field: this.runners.map((r) => r.animal.id), difficulty: this.difficulty, seed: 1 })
    copy.time = this.time
    this.broken.forEach((id) => copy.broken.add(id))
    const rng = this.rng.fork()
    this.runners.forEach((r, i) => {
      copy.runners[i] = { ...r, stars: new Set(r.stars), prev: { ...r.prev }, brain: { ...r.brain, rng, judged: new Map(r.brain.judged) } }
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
    for (const r of this.runners) {
      const wish = r.human && r.finish === null ? input : r.finish === null ? decide(this, r) : idle()
      this.advance(r, wish)
      r.prev = { ...wish }
    }
    if (this.time >= 0) this.shove()
  }

  private emit(kind: EventKind, runner: number, value = 0): void {
    this.events.push({ kind, runner, value })
  }

  private advance(r: Runner, input: Input): void {
    const pressedDash = input.dash && !r.prev.dash
    if (pressedDash && Math.abs(this.time) <= PERFECT_START && r.boostTime <= 0 && r.s < 5) {
      r.boostTime = 1.1 + Math.max(0, -this.time)
      this.emit('perfect', r.index)
    }
    if (this.time < 0) return
    r.safe = Math.max(0, r.safe - STEP)
    r.boostTime = Math.max(0, r.boostTime - STEP)
    r.skillTime = Math.max(0, r.skillTime - STEP)
    r.jumpBuffer = input.jump && !r.prev.jump ? 0.13 : Math.max(0, r.jumpBuffer - STEP)

    if (r.finish !== null) return this.coolDown(r)
    if (r.mode !== 'run') return this.recover(r)

    if (input.skill && !r.prev.skill && r.gauge >= 100) this.useSkill(r)
    this.addGauge(r, STEP * 1.6)
    this.move(r, input)
    this.vertical(r)
    if ((r.mode as Mode) === 'run') this.touch(r)
    if (r.s >= this.course.length) {
      // คิดเศษของ step ด้วย เวลาจะได้ไม่เสมอกันง่าย
      r.finish = this.time - (r.s - this.course.length) / Math.max(1, r.speed)
      this.emit('finish', r.index, this.runners.filter((o) => o.finish !== null).length)
    }
  }

  private move(r: Runner, input: Input): void {
    const skill = r.skillTime > 0 ? r.animal.skill : null
    const freeDash = skill?.kind === 'freeDash'
    if (r.stamina <= 0) r.tired = true
    if (r.tired && (r.stamina >= 22 || !input.dash)) r.tired = false
    r.dashing = input.dash && !r.tired && !freeDash && r.stamina > 0
    if (r.dashing) r.stamina = Math.max(0, r.stamina - 30 * STEP)
    else r.stamina = Math.min(100, r.stamina + staminaRegen(r.animal) * STEP)

    // ผลเร่งไม่คูณซ้อนกันทั้งหมด ใช้ตัวที่แรงที่สุดแล้วบวกส่วนเหลือเล็กน้อย
    const pushes = [r.dashing ? DASH : 1, skill?.boost ?? 1, r.boostTime > 0 ? 1.5 : 1].sort((a, b) => b - a)
    let target = topSpeed(r.animal) * (pushes[0] + (pushes[1] - 1) * 0.3)
    const zone = r.grounded ? this.zoneAt(r) : undefined
    if (zone?.kind === 'mud' && skill?.kind !== 'ghost') target *= 0.62
    if (!r.human) target *= this.paceFor(r)
    const rate = r.speed < target ? acceleration(r.animal) * (r.boostTime > 0 ? 2.6 : 1) : 14
    r.speed += Math.sign(target - r.speed) * Math.min(rate * STEP, Math.abs(target - r.speed))
    r.s += r.speed * STEP

    const wantX = Math.max(-1, Math.min(1, input.steer)) * 8.2
    r.vx += (wantX - r.vx) * Math.min(1, STEP * (r.grounded ? 13 : 8))
    r.x += r.vx * STEP
    if (Math.abs(r.x) > EDGE) {
      r.x = Math.sign(r.x) * EDGE
      r.vx = 0
    }
  }

  /** คู่แข่งผ่อนเมื่อทิ้งผู้เล่นไกลและเร่งนิดหน่อยเมื่อตามหลัง ให้ลุ้นทั้งสนาม */
  private paceFor(r: Runner): number {
    const base = { easy: 0.935, normal: 0.985, hard: 0.997 }[this.difficulty]
    const player = this.player
    if (!player) return base
    const lead = r.s - player.s
    return base - Math.max(-0.035, Math.min(0.07, lead * 0.0016))
  }

  private vertical(r: Runner): void {
    const floating = r.skillTime > 0 && r.animal.skill.kind === 'float'
    if (floating) {
      r.grounded = false
      r.jumps = 1
      r.vy = (2.7 - r.y) * 6
      r.y += r.vy * STEP
      return
    }
    const gap = gapAt(this.course, r.s)
    if (r.grounded) {
      if (gap) {
        r.grounded = false
        r.coyote = 0.1
      } else r.coyote = 0.1
    } else r.coyote = Math.max(0, r.coyote - STEP)

    if (r.jumpBuffer > 0) {
      if (r.grounded || (r.coyote > 0 && r.jumps === 0)) this.jump(r, jumpSpeed(r.animal), 1)
      else if (r.jumps < 2) this.jump(r, jumpSpeed(r.animal) * 0.92, 2)
    }
    if (r.grounded) return
    r.vy -= GRAVITY * STEP
    r.y += r.vy * STEP
    if (r.y > 0) return
    if (gap) {
      // ตกพ้นขอบแล้ว แต่ยังให้กระโดดจังหวะสองช่วยชีวิตได้ถ้าเพิ่งพ้นขอบ
      if (r.y < -0.9) {
        r.mode = 'fall'
        r.modeTime = 0
        r.gap = gap
        r.dashing = false
        r.stumbles += 1
        this.emit('fall', r.index)
      }
      return
    }
    r.y = 0
    r.grounded = true
    r.jumps = 0
    if (r.vy < -4) this.emit('land', r.index, -r.vy)
    r.vy = 0
  }

  private jump(r: Runner, v: number, jumps: 1 | 2): void {
    r.vy = v
    r.y = Math.max(r.y, 0)
    r.jumps = jumps
    r.grounded = false
    r.jumpBuffer = 0
    r.coyote = 0
    this.emit(jumps === 1 ? 'jump' : 'jump2', r.index)
  }

  private zoneAt(r: Runner) {
    return this.course.zones.find((z) => r.s >= z.s0 && r.s <= z.s1 && r.x >= z.x0 && r.x <= z.x1)
  }

  private touch(r: Runner): void {
    const zone = r.y < 0.3 ? this.zoneAt(r) : undefined
    if (zone?.kind === 'boost' && r.boostTime < 0.8) {
      r.boostTime = 1.25
      this.emit('boost', r.index)
    }
    if (zone?.kind === 'spring' && r.vy <= 0) {
      r.vy = 15.2
      r.y = 0.05
      r.grounded = false
      r.jumps = 1
      this.emit('spring', r.index)
    }
    for (const star of this.course.stars) {
      if (Math.abs(star.s - r.s) < 0.9 && Math.abs(star.x - r.x) < 1.15 && Math.abs(star.y - (r.y + 0.9)) < 1.15 && !r.stars.has(star.id)) {
        r.stars.add(star.id)
        this.addGauge(r, 11)
        this.emit('star', r.index, star.id)
      }
    }
    const kind = r.skillTime > 0 ? r.animal.skill.kind : null
    if (r.safe > 0 || kind === 'ghost') return
    for (const o of this.course.obstacles) {
      if (Math.abs(o.s - r.s) > o.d + BODY || this.broken.has(o.id)) continue
      if (Math.abs(obstacleX(o, this.time) - r.x) > o.w + BODY - 0.08 || r.y > o.h - 0.15) continue
      if (kind === 'smash') {
        this.broken.add(o.id)
        this.emit('smash', r.index, o.id)
      } else {
        r.s = Math.min(r.s, o.s - o.d - BODY)
        this.knock(r)
        return
      }
    }
  }

  private addGauge(r: Runner, amount: number): void {
    if (r.skillTime > 0 || r.gauge >= 100) return
    r.gauge = Math.min(100, r.gauge + amount)
    if (r.gauge >= 100) this.emit('ready', r.index)
  }

  private knock(r: Runner): void {
    r.mode = 'down'
    r.modeTime = 0
    r.speed = 0
    r.vx = 0
    r.boostTime = 0
    r.dashing = false
    r.stumbles += 1
    this.emit('stumble', r.index)
  }

  private useSkill(r: Runner): void {
    const { kind, seconds } = r.animal.skill
    r.gauge = 0
    r.skillTime = seconds
    this.emit('skill', r.index)
    if (kind === 'milk') r.stamina = 100
    if (kind !== 'quake') return
    for (const o of this.runners) {
      const shielded = o.skillTime > 0 && (o.animal.skill.kind === 'ghost' || o.animal.skill.kind === 'smash')
      if (o !== r && o.finish === null && o.mode === 'run' && o.grounded && o.safe <= 0 && !shielded && Math.abs(o.s - r.s) < QUAKE_RANGE) this.knock(o)
    }
  }

  private recover(r: Runner): void {
    r.modeTime += STEP
    if (r.mode === 'fall') {
      r.vy -= GRAVITY * STEP
      r.y += r.vy * STEP
      r.s += r.speed * STEP * 0.25
      if (r.modeTime < FALL_SECONDS || !r.gap) return
      r.s = r.gap.s1 + 1.2
      r.gap = null
      r.speed = 3
      this.emit('respawn', r.index)
    } else {
      r.y = Math.max(0, r.y - 7 * STEP)
      if (r.modeTime < DOWN_SECONDS) return
      r.speed = 4
    }
    r.y = 0
    r.vy = 0
    r.vx = 0
    r.grounded = true
    r.jumps = 0
    r.mode = 'run'
    r.modeTime = 0
    r.safe = 1.6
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
    r.vy -= GRAVITY * STEP
    r.y = Math.max(0, r.y + r.vy * STEP)
    if (r.y === 0) {
      r.grounded = true
      r.vy = 0
    }
    r.speed = Math.max(0, Math.min(r.speed, Math.sqrt(Math.max(0, stop - r.s) * 16)))
    r.s += r.speed * STEP
  }

  /** เบียดกันด้านข้าง ตัวหนักขยับน้อยกว่า */
  private shove(): void {
    const rs = this.runners
    for (let i = 0; i < rs.length; i++) {
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]
        const b = rs[j]
        if (a.mode !== 'run' || b.mode !== 'run' || a.finish !== null || b.finish !== null) continue
        const dx = b.x - a.x
        if (Math.abs(b.s - a.s) > 0.85 || Math.abs(dx) > 0.85 || Math.abs(a.y - b.y) > 1) continue
        const push = (0.85 - Math.abs(dx)) * 0.22 * (dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx))
        const total = a.animal.mass + b.animal.mass
        a.x = Math.max(-EDGE, Math.min(EDGE, a.x - (push * b.animal.mass) / total))
        b.x = Math.max(-EDGE, Math.min(EDGE, b.x + (push * a.animal.mass) / total))
      }
    }
  }
}
