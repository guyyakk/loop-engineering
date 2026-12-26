import { animal, ANIMALS, type AnimalId } from '../core/animals'
import type { LinkState } from '../party/link'
import { GREETINGS, type Doing, type Guest } from '../party/wire'
import { el, part } from './dom'

const DOING: Record<Doing, string> = { sit: '', dress: 'แต่งตัวอยู่', run: 'แข่งอยู่', away: 'ไม่อยู่หน้าจอ' }
/** คำทักค้างเหนือหัวเท่านี้ (วินาที) */
const SPEAK = 3.2
/** ระหว่างแข่ง ป้ายชื่อของคนที่ไกลกว่านี้ (เมตร) ไม่แสดง */
const NEAR = 45

export interface RoomView {
  state: LinkState
  /** เครื่องนี้ */
  me: string
  guests: readonly Guest[]
  cast: ReadonlyMap<string, AnimalId>
  host: string | undefined
}
/** ชื่อที่ตั้งเอง ไม่ได้ตั้งใช้ชื่อตัวละคร */
export const called = (nick: string, id: AnimalId): string => nick || animal(id).name

/** แผงของห้องนั่งเล่น ชื่อและทุกอย่างที่มาจากเครื่องอื่นใส่ด้วย textContent เท่านั้น */
export class LoungeBoard {
  private shown = ''

  constructor() {
    for (const [i, text] of GREETINGS.entries()) el('greets').append(Object.assign(document.createElement('button'), { type: 'button', value: String(i), textContent: text }))
  }

  /** ย้ายช่องเลือกด่านและกติกาชุดเดียวกับห้องนั่งรอมาไว้ที่นี่ แล้วคืนตอนออก */
  open(on: boolean): void {
    const table = [el('courses'), el('rules'), el('levels')]
    if (on) part(el('party'), '.body').append(...table)
    else el('daily').before(...table)
    if (!on) this.lock(false)
    this.shown = ''
  }
  private lock(on: boolean): void {
    for (const id of ['courses', 'rules', 'levels']) el<HTMLFieldSetElement>(id).disabled = on
  }

  /** เรียกได้ทุกเฟรม แตะหน้าเว็บเฉพาะเมื่อมีอะไรเปลี่ยน */
  update({ state, me, guests, cast, host }: RoomView): void {
    const key = JSON.stringify([state, me, host, guests.map((g) => [g.peer, g.nick, g.doing, g.want]), [...cast]])
    if (key === this.shown) return
    this.shown = key
    const mine = guests.find((g) => g.peer === me)
    const role = cast.get(me)
    const others = guests.filter((g) => g !== mine)
    const lead = host === me
    this.lock(!lead)

    const row = (g: Guest): HTMLElement => {
      const id = cast.get(g.peer)
      const item = document.createElement('li')
      item.classList.toggle('me', g === mine)
      item.classList.toggle('out', g.doing !== 'sit' || !id)
      const face = new Image()
      face.alt = ''
      face.dataset.face = id ?? g.want
      face.src = part<HTMLImageElement>(el('cast'), `img[data-face="${id ?? g.want}"]`).src
      const about = [g === mine ? 'เรา' : '', g.peer === host ? 'หัวหน้า' : '', id ? DOING[g.doing] : 'รอที่ว่าง'].filter(Boolean).join(' · ')
      const text = document.createElement('span')
      text.append(Object.assign(document.createElement('b'), { textContent: called(g.nick, id ?? g.want) }), Object.assign(document.createElement('small'), { textContent: about || (id ? animal(id).species : '') }))
      item.append(face, text)
      return item
    }
    el('people').replaceChildren(...guests.map(row))

    const note = el('party-note')
    const say = state === 'none' ? 'เล่นกับเพื่อนได้เมื่อเปิดเกมจากหน้า claude.ai และลงชื่อเข้าใช้แล้ว ตอนนี้แข่งกับคอมพิวเตอร์ได้ตามปกติ'
      : state === 'asking' ? 'กำลังต่อเข้าห้อง…'
      : state === 'lost' ? 'สัญญาณหลุด กำลังต่อใหม่…'
      : mine && !role ? `ห้องเต็ม ${ANIMALS.length} คนแล้ว มีคนออกเมื่อไหร่ได้ที่นั่งเลย`
      : mine && role && role !== mine.want ? `${animal(mine.want).species}มีคนใช้ก่อนแล้ว รอบนี้เราเป็น${animal(role).species}`
      : others.length ? '' : 'ยังไม่มีคนอื่นในห้อง ระหว่างรอแข่งกับคอมพิวเตอร์ได้เลย'
    note.textContent = say
    note.hidden = !say

    const start = el<HTMLButtonElement>('race-all')
    const racers = guests.filter((g) => g.doing === 'sit' && cast.has(g.peer)).length
    const boss = guests.find((g) => g.peer === host)
    start.disabled = !lead
    const small = document.createElement('small')
    small.textContent = lead ? `คน ${racers} · คอมพิวเตอร์ ${ANIMALS.length - racers}` : role ? 'ลงสนามพร้อมกันอัตโนมัติ' : 'ยังไม่มีที่ว่าง'
    start.replaceChildren(lead ? 'เริ่มแข่ง' : `รอ${boss ? called(boss.nick, cast.get(boss.peer) ?? boss.want) : 'หัวหน้าห้อง'}เริ่ม`, small)
  }
}

/** ป้ายชื่อและคำทักลอยเหนือหัว ใช้ทั้งในห้องนั่งเล่นและในสนาม */
export class Tags {
  private readonly all = new Map<AnimalId, { box: HTMLElement; say: HTMLElement; name: HTMLElement; left: number }>()

  constructor() {
    for (const { id } of ANIMALS) {
      const box = document.createElement('p')
      const say = document.createElement('span')
      const name = document.createElement('b')
      box.append(say, name)
      box.hidden = say.hidden = true
      el('tags').append(box)
      this.all.set(id, { box, say, name, left: 0 })
    }
  }

  /** ใครมีป้ายบ้าง ตัวที่ไม่อยู่ในรายการไม่มีป้าย */
  set(names: ReadonlyMap<AnimalId, string>, mine: AnimalId | null = null): void {
    for (const [id, tag] of this.all) {
      const name = names.get(id)
      tag.box.hidden = name === undefined
      tag.box.classList.toggle('me', id === mine)
      tag.name.textContent = name ?? ''
      if (name !== undefined) continue
      tag.left = 0
      tag.say.hidden = true
    }
  }
  say(id: AnimalId, text: string): void {
    const tag = this.all.get(id)
    if (!tag) return
    tag.say.textContent = text
    tag.left = SPEAK
    tag.say.hidden = true
    void tag.box.offsetWidth
    tag.say.hidden = false
  }
  /** ตามหัวของแต่ละตัว at = จุดบนจอและระยะจากกล้อง */
  follow(dt: number, at: (id: AnimalId) => { x: number; y: number; far: number }): void {
    for (const [id, tag] of this.all) {
      if (tag.box.hidden) continue
      if (tag.left > 0 && (tag.left -= dt) <= 0) tag.say.hidden = true
      const { x, y, far } = at(id)
      const seen = far > 1 && far < NEAR
      tag.box.style.visibility = seen ? '' : 'hidden'
      if (seen) tag.box.style.translate = `${Math.round(x)}px ${Math.round(y)}px`
    }
  }
}
