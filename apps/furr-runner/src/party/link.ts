import type { Peer } from './wire'

/** ห้องรวมของหน้า claude.ai: ทุกคนที่เปิดหน้านี้อยู่ แต่ละคนถือสถานะของตัวเองหนึ่งก้อนที่คนอื่นเห็น */
export interface Room {
  peers(): readonly Peer[]
  presence(patch: Record<string, unknown>): Promise<void>
  connected(): boolean
  onConnection(handler: (on: boolean) => void, onError?: (e: { code: string }) => void): () => void
}
export type Use = (name: string) => Promise<unknown>
/** asking = กำลังขอเข้า, open = ใช้ได้, lost = หลุดชั่วคราว, none = ใช้ไม่ได้ในหน้านี้ */
export type LinkState = 'asking' | 'open' | 'lost' | 'none'

/** หลุดสั้นกว่านี้ (วินาที) เป็นเรื่องปกติ แพลตฟอร์มต่อใหม่ให้เอง */
const BLIP = 2
const OVER = ['revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error']

/** ทางเดียวที่เกมคุยกับห้องรวม ไม่มีห้องก็ไม่มีอะไรพัง แค่ไม่เห็นใคร */
export class Link {
  private room: Room | null = null
  private over = false
  private met = false
  private lostAt = 0

  constructor(use: Use | undefined, private readonly clock: () => number = () => performance.now() / 1000) {
    if (!use) {
      this.over = true
      return
    }
    use('room').then((room) => {
      if (!room) {
        this.over = true
        return
      }
      this.room = room as Room
      this.room.onConnection((on) => {
        this.met ||= on
        this.lostAt = this.clock()
      }, (e) => this.fail(e))
    }).catch(() => (this.over = true))
  }

  get state(): LinkState {
    if (this.over) return 'none'
    if (!this.room || (!this.met && !this.room.connected())) return 'asking'
    return this.room.connected() || this.clock() - this.lostAt < BLIP ? 'open' : 'lost'
  }
  /** ส่งสถานะได้แล้ว */
  get ready(): boolean {
    return !this.over && this.room !== null
  }
  peers(): readonly Peer[] {
    return this.over || !this.room ? [] : this.room.peers()
  }
  /** ชื่อของเครื่องนี้ในห้อง รู้หลังต่อติดแล้ว */
  get me(): string | null {
    return this.peers().find((p) => p.sameTab)?.peer ?? null
  }
  /** ส่งเฉพาะช่องที่เปลี่ยน null = ลบช่องนั้น */
  say(patch: Record<string, unknown>): void {
    if (!this.over) this.room?.presence(patch).catch((e: { code: string }) => this.fail(e))
  }
  private fail(e: { code: string }): void {
    if (OVER.includes(e.code)) this.over = true
    else console.warn('ห้องรวม:', e)
  }
}
