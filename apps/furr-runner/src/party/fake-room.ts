import type { Rng } from '../core/rng'
import type { Room } from './link'
import type { Peer } from './wire'

/** ห้องรวมจำลองสำหรับ test ทำตามข้อตกลงของห้องจริง: ส่งสถานะทั้งก้อนไม่เกิน 30 ครั้งต่อวินาที ถึงช้าไม่เท่ากัน บางครั้งหาย และไม่ย้อนลำดับ */
interface Member {
  id: string
  own: Record<string, unknown>
  dirty: boolean
  sentAt: number
  version: number
  /** สถานะของคนอื่นเท่าที่เครื่องนี้ได้รับแล้ว */
  view: Map<string, { version: number; presence: Record<string, unknown> }>
  list: readonly Peer[] | null
}
interface Mail { at: number; to: string; from: string; version: number; text: string }
export interface Weather { delay: readonly [number, number]; loss: number }

export class FakeRoom {
  now = 0
  /** ก้อนใหญ่สุดที่เคยส่ง (ไบต์) ห้องจริงรับไม่เกิน 4096 */
  biggest = 0
  private readonly members = new Map<string, Member>()
  private mail: Mail[] = []

  constructor(private readonly rng: Rng, public weather: Weather = { delay: [0.04, 0.16], loss: 0.1 }) {}

  join(id: string): Room {
    const me: Member = { id, own: {}, dirty: true, sentAt: -1, version: 0, view: new Map(), list: null }
    this.members.set(id, me)
    // ผู้มาใหม่ได้รับสถานะของทุกคน
    for (const m of this.members.values()) m.dirty = true
    return {
      peers: () => me.list ??= [...me.view].map(([peer, { presence }]) => ({ peer, sameTab: false, kind: 'viewer', presence })).concat({ peer: id, sameTab: true, kind: 'viewer', presence: me.own }),
      presence: (patch) => {
        const next: Record<string, unknown> = { ...me.own, ...(JSON.parse(JSON.stringify(patch)) as object) }
        for (const key of Object.keys(next)) if (next[key] === null) delete next[key]
        const size = new TextEncoder().encode(JSON.stringify(next)).length
        this.biggest = Math.max(this.biggest, size)
        if (size > 4096) return Promise.reject(Object.assign(new Error('ก้อนใหญ่เกิน'), { code: 'invalid_argument' }))
        Object.assign(me, { own: next, dirty: true, list: null })
        return Promise.resolve()
      },
      connected: () => this.members.has(id),
      onConnection: () => () => undefined,
    }
  }
  leave(id: string): void {
    this.members.delete(id)
    for (const m of this.members.values()) {
      m.view.delete(id)
      m.list = null
    }
  }

  tick(dt: number): void {
    this.now += dt
    for (const m of this.members.values()) {
      if (!m.dirty || this.now - m.sentAt < 1 / 30) continue
      m.dirty = false
      m.sentAt = this.now
      m.version += 1
      const text = JSON.stringify(m.own)
      for (const to of this.members.keys()) {
        if (to === m.id) continue
        const [least, most] = this.weather.delay
        // ฉบับที่หายถูกส่งซ้ำอีกครั้งในอีกครู่หนึ่ง ถ้าระหว่างนั้นมีฉบับใหม่กว่าก็ไม่มีผลแล้ว
        const late = this.rng() < this.weather.loss ? 0.4 : 0
        this.mail.push({ at: this.now + late + least + (most - least) * this.rng(), to, from: m.id, version: m.version, text })
      }
    }
    const due = this.mail.filter((x) => x.at <= this.now)
    this.mail = this.mail.filter((x) => x.at > this.now)
    for (const { to, from, version, text } of due) {
      const me = this.members.get(to)
      if (!me || !this.members.has(from) || (me.view.get(from)?.version ?? 0) >= version) continue
      me.view.set(from, { version, presence: JSON.parse(text) as Record<string, unknown> })
      me.list = null
    }
  }
}
