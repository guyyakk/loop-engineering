import type { AnimalId } from '../core/animals'
import { makeRng } from '../core/rng'
import type { Style } from '../core/shop'
import type { Link } from './link'
import { byArrival, hostOf, lineUp } from './seats'
import { animalCode, packGrid, packStyle, packTable, readGuest, VERSION, type Doing, type Grid, type Guest, type Table } from './wire'

/** สิ่งที่คนอื่นเห็นเกี่ยวกับเรา */
export interface Mine { nick: string; want: AnimalId; style: Style }

/** การอยู่ในห้องนั่งเล่นของเครื่องนี้ */
export class Party {
  inside = false
  private since = 0
  private doing: Doing = 'sit'
  private say = { id: 0, n: 0 }
  private call: Grid | null = null
  /** สนามที่ลงแล้วหรือไม่เอาแล้ว ไม่ลงซ้ำ */
  private readonly seen = new Set<string>()
  private readonly sent = new Map<string, string>()

  /** table = กติกาของโต๊ะ ตามเจ้าของห้องเสมอ พอเราได้เป็นเจ้าของจึงต่อจากของเดิมได้เลย */
  constructor(private readonly link: Link, private mine: Mine, public table: Table) {}

  /** คนอื่นในห้องนั่งเล่น */
  private others(): Guest[] {
    return this.link.peers().filter((p) => !p.sameTab).map(readGuest).filter((g) => g !== null)
  }
  /** ทุกคนในห้องรวมเรา ใครมาก่อนอยู่หน้า */
  guests(): Guest[] {
    const { since, doing, say, table, mine, link: { me } } = this
    const others = this.others()
    return (this.inside ? [{ peer: me ?? '', since, doing, say, table, grid: null, ...mine }, ...others] : others).sort(byArrival)
  }
  get me(): string {
    return this.link.me ?? ''
  }

  enter(mine: Mine, table: Table, now = Date.now()): void {
    // นาฬิกาแต่ละเครื่องไม่ตรงกัน คนที่เห็นว่านั่งอยู่ก่อนแล้วต้องได้ลำดับก่อนเราเสมอ
    this.since = Math.max(now, ...this.others().map((g) => g.since + 1))
    this.inside = true
    this.doing = 'sit'
    this.mine = mine
    this.table = table
    this.push()
  }
  leave(): void {
    this.inside = false
    this.call = null
    this.link.say(Object.fromEntries([...this.sent.keys(), 'run'].map((key) => [key, null])))
    this.sent.clear()
  }
  /** เปลี่ยนชื่อ ตัวละคร ชุด หรือสิ่งที่กำลังทำ */
  update(mine: Partial<Mine>, doing = this.doing): void {
    this.mine = { ...this.mine, ...mine }
    this.doing = doing
    this.push()
  }
  greet(id: number): void {
    this.say = { id, n: this.say.n + 1 }
    this.push()
  }

  /** เรียกทุกเฟรมที่อยู่ในห้อง: ตามกติกาของเจ้าของห้อง และคืนสนามใหม่ถ้ามีคนชวนเราลง */
  sync(guests = this.guests()): Grid | null {
    const { me } = this
    const host = hostOf(guests)
    if (host && host.peer !== me && host.table) this.table = host.table
    this.push()
    if (!me) return null
    const sits = (g: Grid, peer: string): boolean => g.seats.some((s) => s.peer === peer)
    const grid = guests.map((g) => (g.grid && !this.seen.has(g.grid.id) && sits(g.grid, g.peer) && sits(g.grid, me) ? g.grid : null)).find((g) => g !== null) ?? null
    if (grid) this.join(grid)
    return grid
  }
  /** เจ้าของห้องเริ่มแข่ง */
  begin(guests = this.guests()): Grid {
    const seed = Math.floor(Math.random() * 2 ** 31)
    const grid = lineUp(guests, this.table, `${this.me}.${seed.toString(36)}`, makeRng(seed))
    this.call = grid
    this.join(grid)
    return grid
  }
  private join(grid: Grid): void {
    this.seen.add(grid.id)
    this.doing = 'run'
    this.push()
  }
  /** ทุกคนออกวิ่งแล้ว ไม่ต้องประกาศสนามอีก */
  hush(): void {
    if (!this.call) return
    this.call = null
    this.push()
  }
  report(run: unknown): void {
    this.link.say({ run })
  }
  /** กลับจากสนามมานั่งรอ */
  back(): void {
    this.call = null
    this.doing = 'sit'
    this.link.say({ run: null })
    this.push()
  }

  /** ส่งเฉพาะช่องที่ต่างจากที่ส่งไปแล้ว ถ้าห้องยังไม่เปิด sync รอบถัดไปจะส่งให้เอง */
  private push(): void {
    if (!this.inside || !this.link.ready) return
    const { since, doing, say, call, mine, table } = this
    const now: Record<string, unknown> = {
      v: VERSION, since, nick: mine.nick, want: animalCode(mine.want), look: packStyle(mine.style), say: [say.id, say.n], doing, table: packTable(table), race: call && packGrid(call),
    }
    const patch = Object.entries(now).filter(([key, value]) => this.sent.get(key) !== JSON.stringify(value))
    if (!patch.length) return
    for (const [key, value] of patch) this.sent.set(key, JSON.stringify(value))
    this.link.say(Object.fromEntries(patch))
  }
}
