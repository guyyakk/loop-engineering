import type { Difficulty } from '../core/ai'
import { ANIMALS, type AnimalId } from '../core/animals'
import { BLOWS } from '../core/contact'
import { COURSES, type CourseId } from '../core/course'
import { BARE, PERKS, SLOTS, type Perk, type Slot } from '../core/gear'
import { FRESH_TRAP, ITEMS } from '../core/items'
import type { News } from '../core/race'
import type { Mode, Runner } from '../core/runner'
import { DYES, TRAILS, type Style } from '../core/shop'
import { cleanNick, DIFFICULTIES } from '../store'

/** ทุกอย่างที่ส่งระหว่างเครื่อง ข้อมูลขาเข้าเชื่อไม่ได้: ตัวอ่านทุกตัวตรวจชนิดและขอบเขต ค่าที่ผิดกลายเป็น null หรือค่าปลอดภัย */

/** รุ่นของข้อความ เครื่องที่ใช้คนละรุ่นมองไม่เห็นกัน */
export const VERSION = 1
export const GREETINGS = ['สวัสดี!', 'พร้อมแล้ว!', 'ไปกันเลย!', 'รอแป๊บ', 'เก่งมาก!', '555', 'ขออีกรอบ!', 'แพ้ไม่ได้!'] as const
/** sit = นั่งรอแข่ง, dress = แต่งตัวอยู่, run = อยู่ในสนาม, away = สลับไปหน้าอื่น */
const DOINGS = ['sit', 'dress', 'run', 'away'] as const
export type Doing = (typeof DOINGS)[number]

/** ส่วนของห้องรวมบน claude.ai ที่เกมใช้ (ชื่อฟังก์ชันเป็นของแพลตฟอร์ม) */
export interface Peer {
  readonly peer: string
  readonly sameTab: boolean
  readonly kind: string
  readonly presence: Readonly<Record<string, unknown>>
}
/** กติกาของโต๊ะ เจ้าของห้องเป็นคนเลือก */
export interface Table { course: CourseId; difficulty: Difficulty; items: boolean; stomp: boolean }
/** ช่องออกตัวหนึ่งช่อง peer = เครื่องของคนที่คุม ว่าง = คอมพิวเตอร์ */
export interface Seat { animal: AnimalId; style: Style; peer: string | null; nick: string }
export interface Grid { id: string; seed: number; table: Table; seats: readonly Seat[] }
export interface Guest {
  peer: string
  since: number
  nick: string
  want: AnimalId
  style: Style
  /** คำทักล่าสุด n เพิ่มทุกครั้งที่ทัก ทักคำเดิมซ้ำจึงยังรู้ */
  say: { id: number; n: number }
  doing: Doing
  table: Table | null
  grid: Grid | null
}

const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : null)
const nth = <T>(list: readonly T[], v: unknown): T | null => (Number.isInteger(v) ? (list[v as number] ?? null) : null)
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>
const arr = (v: unknown, most: number): readonly unknown[] => (Array.isArray(v) ? v.slice(0, most) : [])
/** ชื่อเครื่องในห้อง แพลตฟอร์มเป็นคนตั้ง ไม่บอกว่าใช้ตัวอักษรอะไรบ้าง จึงดูแค่ความยาว */
const label = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 80 ? v : null)

// ---------- ห้องนั่งเล่น ----------

/** 0 = ไม่มี นอกนั้นคือลำดับ + 1 */
const code = (list: readonly { id: string }[], id: string | null): number => list.findIndex((x) => x.id === id) + 1
const decode = <T extends string>(list: readonly { id: T }[], v: unknown): T | null => (Number.isInteger(v) ? (list[(v as number) - 1]?.id ?? null) : null)

export const packStyle = ({ outfit, dye, trail }: Style): number[] => [...SLOTS.map((s) => code(PERKS, outfit[s.id])), code(DYES, dye), code(TRAILS, trail)]
export function readStyle(raw: unknown): Style {
  const v = arr(raw, SLOTS.length + 2)
  const outfit: Record<Slot, Perk | null> = { ...BARE }
  SLOTS.forEach((s, i) => (outfit[s.id] = decode(PERKS, v[i])))
  return { outfit, dye: decode(DYES, v[SLOTS.length]), trail: decode(TRAILS, v[SLOTS.length + 1]) }
}

export const packTable = (t: Table): number[] => [COURSES.findIndex((c) => c.id === t.course), DIFFICULTIES.findIndex((d) => d.id === t.difficulty), +t.items, +t.stomp]
export function readTable(raw: unknown): Table | null {
  const v = arr(raw, 4)
  const course = nth(COURSES, v[0])
  const level = nth(DIFFICULTIES, v[1])
  return course && level ? { course: course.id, difficulty: level.id, items: v[2] === 1, stomp: v[3] === 1 } : null
}

export const animalCode = (id: AnimalId): number => ANIMALS.findIndex((a) => a.id === id)
export const packGrid = (g: Grid): unknown => ({ id: g.id, seed: g.seed, t: packTable(g.table), g: g.seats.map((s) => [animalCode(s.animal), ...packStyle(s.style), s.peer ?? '', s.nick]) })
/** แถวออกตัวต้องมีสัตว์ครบทุกตัวไม่ซ้ำ และเครื่องหนึ่งคุมได้ช่องเดียว */
export function readGrid(raw: unknown): Grid | null {
  const o = obj(raw)
  const id = label(o.id)
  const seed = num(o.seed, 0, 2 ** 31)
  const table = readTable(o.t)
  const seats = arr(o.g, ANIMALS.length).map((s): Seat | null => {
    const v = arr(s, 8)
    const who = nth(ANIMALS, v[0])
    return who && { animal: who.id, style: readStyle(v.slice(1, 6)), peer: label(v[6]), nick: cleanNick(v[7]) }
  })
  if (id === null || seed === null || !table || seats.length !== ANIMALS.length) return null
  const full = seats.filter((s): s is Seat => s !== null)
  const peers = full.flatMap((s) => s.peer ?? [])
  if (new Set(full.map((s) => s.animal)).size !== ANIMALS.length || new Set(peers).size !== peers.length) return null
  return { id, seed: Math.floor(seed), table, seats: full }
}

const known = new WeakMap<object, Guest | null>()
/** คนที่อยู่ในห้องนั่งเล่น คนที่เปิดหน้าไว้เฉย ๆ หรือใช้รุ่นอื่นได้ null */
export function readGuest(p: Peer): Guest | null {
  // สถานะที่ไม่เปลี่ยนเป็น object ตัวเดิม ไม่ต้องอ่านซ้ำทุกเฟรม
  const done = known.get(p.presence)
  if (done !== undefined) return done
  const o = p.presence
  const since = num(o.since, 0, Number.MAX_SAFE_INTEGER)
  const say = arr(o.say, 2)
  const guest = p.kind !== 'viewer' || o.v !== VERSION || since === null || label(p.peer) === null ? null : {
    peer: p.peer, since, nick: cleanNick(o.nick), want: (nth(ANIMALS, o.want) ?? ANIMALS[0]).id, style: readStyle(o.look),
    say: { id: Math.floor(num(say[0], 0, GREETINGS.length - 1) ?? 0), n: num(say[1], 0, 1e9) ?? 0 },
    doing: DOINGS.find((d) => d === o.doing) ?? 'away', table: readTable(o.table), grid: o.race ? readGrid(o.race) : null,
  }
  known.set(p.presence, guest)
  return guest
}

// ---------- ระหว่างแข่ง ----------

/** ค่าของตัววิ่งที่ส่ง: คูณเท่าไรก่อนปัดเป็นจำนวนเต็ม และขอบเขตที่ยอมรับ */
const FIELDS = [
  ['s', 100, -10, 3000], ['x', 100, -6, 6], ['y', 100, -30, 40], ['speed', 100, -40, 60], ['vx', 100, -30, 30], ['vy', 100, -60, 40], ['modeTime', 100, 0, 9],
  ['stamina', 1, 0, 100], ['gauge', 1, 0, 100], ['safe', 20, 0, 5], ['boostTime', 20, 0, 9], ['hot', 20, 0, 9], ['rage', 20, 0, 20], ['inked', 20, 0, 9], ['heavy', 20, 0, 9], ['springy', 20, 0, 9], ['shield', 20, 0, 12],
] as const
const MODES: readonly Mode[] = ['run', 'down', 'stun', 'flat', 'fall']
/** ภาพหนึ่งขณะของตัววิ่งจากเครื่องที่คุมอยู่ */
export type Sample = Record<(typeof FIELDS)[number][0], number> & Pick<Runner, 'mode' | 'jumps' | 'grounded' | 'dashing' | 'tired' | 'item' | 'finish'>

const packRunner = (r: Runner): number[] => [
  r.index, ...FIELDS.map(([key, scale]) => Math.round(r[key] * scale)),
  MODES.indexOf(r.mode) + 5 * r.jumps + 15 * (+r.grounded + 2 * +r.dashing + 4 * +r.tired), code(ITEMS, r.item), r.finish === null ? -1 : Math.round(r.finish * 1000),
]
function readRunner(raw: unknown): [number, Sample] | null {
  const v = arr(raw, FIELDS.length + 4)
  if (v.length !== FIELDS.length + 4 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  const [index, ...rest] = v as number[]
  const [bits, item, finish] = rest.slice(FIELDS.length)
  if (!ANIMALS[index] || !Number.isInteger(bits) || bits < 0 || bits >= 120) return null
  const flags = Math.floor(bits / 15)
  return [index, {
    ...Object.fromEntries(FIELDS.map(([key, scale, min, max], i) => [key, Math.max(min, Math.min(max, rest[i] / scale))])) as Record<(typeof FIELDS)[number][0], number>,
    mode: MODES[bits % 5], jumps: Math.floor(bits / 5) % 3, grounded: (flags & 1) > 0, dashing: (flags & 2) > 0, tired: (flags & 4) > 0,
    item: decode(ITEMS, item), finish: finish > 0 ? finish / 1000 : null,
  }]
}

/** ข่าวหนึ่งเรื่อง n เรียงต่อกันไปเรื่อย ๆ ต่อเครื่อง t = เวลาในสนามที่เกิด */
export interface Told { n: number; t: number; what: News }
const DROP = 10
const GONE = 11
const SMASH = 12
const whole = (n: number, scale: number): number => Math.round(n * scale)

function packNews({ n, t, what }: Told): number[] {
  const head = [n, whole(t, 100)]
  switch (what.kind) {
    case 'blow': return [...head, BLOWS.indexOf(what.blow), what.by, what.to, whole(what.speed, 10), whole(what.vx, 10)]
    case 'drop': return [...head, DROP, what.trap.id, +(what.trap.kind === 'melon'), whole(what.trap.s, 100), whole(what.trap.x, 100), what.trap.owner]
    case 'gone': return [...head, GONE, what.trap, what.runner, +what.fell]
    case 'smash': return [...head, SMASH, what.runner, what.obstacle]
  }
}
function readNews(raw: unknown): Told | null {
  const v = arr(raw, 8)
  if (v.length < 5 || !v.every((x) => Number.isInteger(x))) return null
  const [n, time, kind, a, b, c = 0, d = 0, e = 0] = v as number[]
  const t = time / 100
  const seat = (i: number): boolean => i >= 0 && i < ANIMALS.length
  if (BLOWS[kind]) return seat(a) && seat(b) && a !== b ? { n, t, what: { kind: 'blow', blow: BLOWS[kind], by: a, to: b, speed: num(c / 10, -40, 40) ?? 0, vx: num(d / 10, -20, 20) ?? 0 } } : null
  if (kind === DROP) {
    const trap = b ? 'melon' : 'banana'
    return seat(e) ? { n, t, what: { kind: 'drop', trap: { id: a, kind: trap, ...FRESH_TRAP[trap], s: num(c / 100, -10, 3000) ?? 0, x: num(d / 100, -5, 5) ?? 0, owner: e } } } : null
  }
  if (kind === GONE) return seat(b) ? { n, t, what: { kind: 'gone', trap: a, runner: b, fell: c === 1 } } : null
  return kind === SMASH && seat(a) ? { n, t, what: { kind: 'smash', runner: a, obstacle: b } } : null
}

/** ข่าวจากสนามที่แต่ละเครื่องส่งซ้ำเรื่อย ๆ ตัวใหม่ทับตัวเก่า ข่าวเรื่องเดียวกันจึงแนบซ้ำหลายฉบับเผื่อบางฉบับหาย */
export interface Report {
  id: string
  t: number
  /** เครื่องนี้เห็นเครื่องอื่นช้ากว่าตัวเองกี่วินาทีโดยเฉลี่ย */
  lag: number
  /** สลับไปหน้าอื่นอยู่ ให้คนอื่นคุมแทนก่อน */
  off: boolean
  /** ใบตอบรับ: อ่านข่าวของเครื่องในแต่ละช่องถึงเรื่องที่เท่าไรแล้ว */
  read: readonly number[]
  runners: ReadonlyMap<number, Sample>
  news: readonly Told[]
}
export const packReport = (r: Omit<Report, 'runners'> & { runners: readonly Runner[] }): unknown =>
  ({ id: r.id, t: whole(r.t, 1000), lag: whole(r.lag, 1000), off: +r.off, ok: r.read, r: r.runners.map(packRunner), n: r.news.map(packNews) })
export function readReport(raw: unknown): Report | null {
  const o = obj(raw)
  const id = label(o.id)
  const t = num(o.t, -60_000, 3_600_000)
  if (id === null || t === null) return null
  return {
    id, t: t / 1000, lag: (num(o.lag, -5000, 5000) ?? 0) / 1000, off: o.off === 1,
    read: arr(o.ok, ANIMALS.length).map((n) => num(n, 0, 1e9) ?? 0),
    runners: new Map(arr(o.r, ANIMALS.length).map(readRunner).filter((x) => x !== null)),
    news: arr(o.n, 40).map(readNews).filter((x) => x !== null),
  }
}
