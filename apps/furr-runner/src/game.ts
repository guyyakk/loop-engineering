import { ANIMALS, type AnimalId } from './core/animals'
import { buildCourse, COURSES, type CourseId } from './core/course'
import { randomOutfit, type Outfit, type Perk } from './core/gear'
import { itemInfo, type ItemKind } from './core/items'
import { Race } from './core/race'
import { makeRng } from './core/rng'
import { STEP, type EventKind, type Input, type RaceEvent, type Runner } from './core/runner'
import { buy, earn, fitted, owns, parseDye, parseTrail, wages, WARES, wearing, type Shelf, type Style, type Ware } from './core/shop'
import { settle, type Tally } from './daily'
import { buzz, keepAwake } from './device'
import type { Controls } from './input'
import type { Link } from './party/link'
import { Party, type Mine } from './party/party'
import { casting, hostOf, PIECES } from './party/seats'
import { SharedRace } from './party/shared'
import { GREETINGS, type Grid, type Table } from './party/wire'
import type { Stage } from './render/stage'
import type { Effect, Sound } from './sound'
import { cleanNick, DIFFICULTIES, records, save, type Saved } from './store'
import { el } from './ui/dom'
import { called, LoungeBoard, Tags } from './ui/lounge'
import type { Board, Screen, Ui } from './ui/ui'
import { shelfOf, type Tab } from './ui/wardrobe'

const KEY_TIP = (items: boolean): string => `<span><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> วิ่งทุกทิศ</span><span><kbd>Space</kbd> กระโดด</span><span><kbd>F</kbd> ค้างไว้เพื่อแดช</span><span><kbd>F</kbd>+<kbd>Space</kbd> กระโดดพุ่ง</span>${items ? '<span><kbd>Q</kbd> ใช้ไอเทม</span>' : ''}<span><kbd>E</kbd> แปลงร่าง</span>`
const TOUCH_TIP = '<span>ลากนิ้วครึ่งซ้ายของจอไปทางที่จะวิ่ง</span><span>กดแดชค้างแล้วแตะกระโดด = กระโดดพุ่ง</span><span>แตะปุ่มกระโดดซ้ำกลางอากาศได้</span>'

/** เหตุการณ์ที่มีคนทำกับคนโดน (value = คนทำ): เราโดน / เราทำเขา / ข้อความบอกว่าใครทำ */
const HITS: Partial<Record<EventKind, { sound: Effect; got?: string; did?: string; by?: string }>> = {
  bump: { sound: 'bump', got: 'โดนชน!', did: 'ชนหยุด!' },
  stomp: { sound: 'stomp', got: 'โดนเหยียบ!', did: 'เหยียบหัว!' },
  ram: { sound: 'ram', got: 'กระเด็น!', did: 'ชนกระเด็น!' },
  slip: { sound: 'slip', got: 'ลื่นล้ม!', did: 'ล้มเพราะเรา!' },
  ink: { sound: 'ink', by: 'ปล่อยเมฆหมึกใส่เรา' },
  weight: { sound: 'weight', got: 'กระโดดไม่ได้!', by: 'ใส่ลูกตุ้มให้เรา' },
}
/** คำพูดของเพื่อนร่วมห้องระหว่างรอ */
const CHAT: Record<AnimalId, readonly string[]> = {
  cat: ['ขอนอนอีกห้านาที', 'ใครเหยียบหางเราเจอดี', 'กล่องว่างไหม ขอเข้าไปนั่ง'],
  dog: ['เมื่อไหร่จะเริ่มสักที!', 'ได้กลิ่นไอเทมแล้ว', 'พร้อม! พร้อม! พร้อม!'],
  sheep: ['วันนี้ขนฟูเป็นพิเศษ', 'อย่ามาเหยียบหัวเรานะ', 'นับแกะอยู่ อย่าเพิ่งกวน'],
  goat: ['อย่าขวางทางก็แล้วกัน', 'เขาเพิ่งขัดมาใหม่', 'ชนมาชนกลับ'],
  elephant: ['ที่นั่งแคบจัง', 'ตัวเล็ก ๆ ระวังหน่อยนะ', 'ใครเห็นแตงโมบ้าง'],
  horse: ['ที่หนึ่งเราจองแล้ว', 'อุ่นเครื่องเสร็จนานแล้ว', 'ดูแค่หลังเราก็พอ'],
  cow: ['ดื่มนมก่อนแข่งไหม', 'ช้าแต่ชัวร์', 'ขอพักขาแป๊บนึง'],
}
/** ดาวที่เก็บห่างกันไม่เกินนี้ (วินาที) นับต่อกัน */
const STAR_CHAIN = 1.1
/** แข่งกับคนอื่นอยู่แล้วภาพค้างนานกว่านี้ (วินาที) ถือว่าหน้าถูกพัก ต้องตามคนอื่นให้ทัน */
const STALL = 1
/** ทุกเครื่องได้รับสนามแล้วแน่ ๆ หลังออกวิ่งเท่านี้ (วินาที) */
const CALLED = 3

/** ลำดับของเกม: ห้องนั่งรอหรือห้องนั่งเล่น (แวะห้องตัวละครและร้านได้) → แข่ง → ผล และเชื่อมกติกาเข้ากับภาพ เสียง และหน้าจอ */
export class Game {
  screen: Screen = 'lobby'
  race: Race | null = null
  private board: Board = 'setup'
  private rivals = {} as Record<AnimalId, Outfit>
  /** แท็บที่เปิดอยู่ในห้องตัวละครและในร้าน และเดินเข้าร้านมาจากห้องตัวละครไหม */
  private tab: Tab = 'hat'
  private shelf: Shelf = 'gear'
  private viaRoom = false
  /** ห้องที่กลับไปหลังแต่งตัวหรือแข่งจบ */
  private base: 'lobby' | 'lounge' = 'lobby'
  private readonly party: Party
  private readonly panel = new LoungeBoard()
  private readonly tags = new Tags()
  /** สนามที่แข่งกับคนอื่น ไม่มีเมื่อเล่นคนเดียว */
  private shared: SharedRace | null = null
  /** ชุดและชื่อของคนในห้องหรือสนามเดียวกัน ชุดทับของที่สุ่มให้คู่แข่ง */
  private company = new Map<AnimalId, Style>()
  private nicks = new Map<AnimalId, string>()
  /** คำทักของแต่ละคนที่แสดงไปแล้ว, คนกับชุดที่จัดที่นั่งไว้ล่าสุด, คนที่หลุดกลางสนาม และใครเข้าเส้นแล้วบ้างในตารางบนจอ */
  private readonly heard = new Map<string, number>()
  private seated = ''
  private readonly gone = new Set<number>()
  private listed = ''
  private crowd = -1
  /** ของที่เลือกอยู่ในร้าน trying = ตัวละครกำลังลองใส่ชิ้นนั้น */
  private picked: Ware | null = null
  private trying = false
  private last = 0
  private bank = 0
  private endWait = 0
  private hurried = false
  private shownAt = 0
  private tally: Tally = { falls: 0, rages: 0, flashes: 0 }
  private chain = { stars: 0, last: -9 }
  /** เพื่อนร่วมห้องที่กำลังพูด และเวลาจนกว่าจะเปลี่ยน */
  private talker: AnimalId | null = null
  private quiet = 1.5
  /** ไอเทมที่เคยได้แล้ว ได้ครั้งแรกบอกว่าใช้ทำอะไร */
  private readonly known = new Set<ItemKind>()

  constructor(
    readonly state: Saved,
    private readonly stage: Stage,
    private readonly ui: Ui,
    private readonly controls: Controls,
    private readonly sound: Sound,
    private readonly link: Link,
  ) {
    this.party = new Party(link, this.mine(), state)
  }

  start(): void {
    this.bind()
    this.reroll()
    this.lobby()
    requestAnimationFrame((t) => this.frame(t))
  }

  private bind(): void {
    const { state, ui, sound, stage } = this
    const value = (e: Event): string => (e.target as HTMLInputElement).value
    const click = (id: string, act: () => void): void => el(id).addEventListener('click', act)
    const submit = (id: string, act: () => void): void => el(id).addEventListener('submit', (e) => {
      e.preventDefault()
      act()
    })
    // ห้องนั่งรอ
    el('courses').addEventListener('change', (e) => this.set({ course: value(e) as CourseId }))
    el('levels').addEventListener('change', (e) => this.set({ difficulty: value(e) as Saved['difficulty'] }))
    el('rules').addEventListener('change', () => this.set({ items: el<HTMLInputElement>('rule-items').checked, stomp: el<HTMLInputElement>('rule-stomp').checked }))
    submit('setup', () => this.go())
    click('mute', () => {
      state.sound = sound.toggle()
      ui.mute(state.sound)
      save(state)
    })
    click('me', () => this.open(this.board === 'card' ? 'setup' : 'card'))
    click('how', () => this.open('help'))
    click('edit', () => this.room())
    click('to-shop', () => this.shop(false))
    click('to-lounge', () => this.lounge())
    for (const b of document.querySelectorAll('.close')) b.addEventListener('click', () => this.open('setup'))
    // ห้องนั่งเล่น
    submit('party', () => {
      const guests = this.party.guests()
      if (hostOf(guests)?.peer === this.party.me) this.together(this.party.begin(guests))
    })
    click('out', () => this.lobby())
    click('dress-up', () => this.room())
    el('greets').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (b) this.party.greet(Number(b.value))
    })
    const nick = el<HTMLInputElement>('nick')
    nick.addEventListener('input', () => {
      state.nick = cleanNick(nick.value)
      this.party.update({ nick: state.nick })
      save(state)
    })
    nick.addEventListener('change', () => (nick.value = state.nick))
    nick.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' || e.isComposing) return
      // Enter ในช่องชื่อแปลว่าตั้งชื่อเสร็จ ไม่ใช่เริ่มแข่ง
      e.preventDefault()
      nick.blur()
    })
    // ห้องตัวละคร
    el('cast').addEventListener('change', (e) => this.choose(value(e) as AnimalId))
    el('slots').addEventListener('change', (e) => {
      this.tab = value(e) as Tab
      sound.play('click')
      this.refresh()
    })
    el('gear').addEventListener('change', (e) => this.wear((e.target as HTMLInputElement).name as Tab, value(e) || null))
    el('gear').addEventListener('click', (e) => {
      const more = (e.target as HTMLElement).closest<HTMLButtonElement>('.more')
      if (more) this.shop(true, more.value as Shelf)
    })
    click('browse', () => this.shop(true, shelfOf(this.tab)))
    submit('closet', () => this.home())
    // ร้านค้า
    el('shelves').addEventListener('change', (e) => {
      this.shelf = value(e) as Shelf
      sound.play('click')
      this.look(null)
    })
    el('wares').addEventListener('change', (e) => {
      sound.play('wear')
      this.look(WARES.find((w) => w.id === value(e)) ?? null)
    })
    click('buy', () => this.purchase())
    click('leave', () => this.leave())
    // แตะตัวละครในห้องนั่งรอ หรือลากหมุนตัวบนแท่น
    const view = el('view')
    view.addEventListener('click', (e) => {
      if (this.screen !== 'lobby') return
      const hit = stage.pick(e.clientX, e.clientY)
      if (hit) this.open('card', hit)
      else if (this.board !== 'setup') this.open('setup')
    })
    view.addEventListener('pointermove', (e) => {
      if ((this.screen === 'room' || this.screen === 'shop') && e.buttons) stage.turn(e.movementX)
    })
    // ระหว่างแข่งและหลังแข่ง
    click('pause', () => this.pause())
    click('resume', () => this.resume())
    click('retry', () => this.go())
    click('quit', () => this.home())
    click('again', () => this.again())
    click('back', () => this.lobby())
    click('next', () => {
      state.course = this.nextCourse()
      this.go()
    })
    window.addEventListener('keydown', (e) => this.key(e))
    document.addEventListener('visibilitychange', () => {
      const { hidden } = document
      if (this.shared) {
        // ฝากคนอื่นคุมตัวเราแทน กลับมาแล้ว frame จะรับคืนเอง
        if (!hidden) return this.anthem()
        this.party.report(this.shared.rest())
        sound.music(null)
      } else if (this.party.inside) this.party.update({}, hidden ? 'away' : this.screen === 'lounge' ? 'sit' : 'dress')
      else if (hidden && this.screen === 'race' && !this.race?.player?.finish) this.pause()
    })
    // เสียงเริ่มได้หลังผู้เล่นแตะหรือกดปุ่มครั้งแรกเท่านั้น
    for (const type of ['pointerup', 'keydown', 'click'] as const) window.addEventListener(type, () => sound.unlock())
    window.addEventListener('resize', () => this.layout())
    // แตะจอครั้งแรกเปลี่ยนเป็นปุ่มแบบสัมผัส ขยับคีย์บอร์ดกลับเป็นแบบคอม
    const touch = (on: boolean): void => {
      if (document.body.classList.contains('touch') === on) return
      document.body.classList.toggle('touch', on)
      this.layout()
    }
    touch(window.matchMedia('(pointer: coarse)').matches)
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') touch(true)
    }, true)
    window.addEventListener('keydown', () => touch(false), true)
  }

  private key(e: KeyboardEvent): void {
    const { screen, state } = this
    const active = document.activeElement
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'race') return this.pause()
      if (screen === 'paused') return this.resume()
      if (e.code === 'KeyP') return
      if (screen === 'room') return this.home()
      if (screen === 'shop') return this.leave()
      if (screen === 'lounge') return active?.id === 'nick' ? (active as HTMLElement).blur() : this.lobby()
      if (screen === 'lobby' && this.board !== 'setup') return this.open('setup')
    }
    if (e.code === 'Enter' && !e.repeat) {
      if (screen === 'result' && !(active instanceof HTMLButtonElement) && performance.now() - this.shownAt > 500) return this.again()
      if (active !== document.body) return
      if (screen === 'lobby' && this.board === 'setup') return this.go()
      if (screen === 'room') return this.home()
    }
    // เปลี่ยนตัวละครด้วยลูกศรได้เลยโดยไม่ต้องคลิกก่อน
    const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0
    if ((screen !== 'room' && screen !== 'shop') || !step || active?.closest('fieldset')) return
    const at = ANIMALS.findIndex((a) => a.id === state.animal)
    this.choose(ANIMALS[(at + step + ANIMALS.length) % ANIMALS.length].id)
  }

  // ---------- ชุด ----------

  /** ของที่ใส่จริง คู่แข่งใช้สีขนเดิม จะได้จำหน้ากันได้ */
  private style(id: AnimalId): Style {
    return this.company.get(id) ?? (id === this.state.animal ? this.mine().style : { outfit: this.rivals[id], dye: null, trail: null })
  }
  /** ตัวเราที่คนอื่นเห็นในห้องนั่งเล่น */
  private mine(): Mine {
    const { nick, animal, outfits, dyes, trail } = this.state
    return { nick, want: animal, style: { outfit: outfits[animal], dye: dyes[animal], trail } }
  }
  private put({ outfit, dye, trail }: Style): void {
    const { state } = this
    state.outfits[state.animal] = outfit
    state.dyes[state.animal] = dye
    state.trail = trail
  }
  /** แต่งตัวละครตามชุดล่าสุด เปลี่ยนจริงถึงถ่ายรูปหน้าใหม่ */
  private dress(id: AnimalId, show = false): void {
    const { stage, ui } = this
    const style = this.style(id)
    const shown = id === this.state.animal && this.trying && this.picked ? fitted(style, this.picked) : style
    if (stage.dress(id, shown, show) || !ui.has(id)) ui.face(id, stage.face(id))
  }
  /** สุ่มชุดคู่แข่งใหม่ทุกครั้งที่จบสนาม ชุดที่เห็นในห้องนั่งรอคือชุดที่ใส่ลงแข่ง */
  private reroll(): void {
    const rng = makeRng(Math.floor(Math.random() * 1e9))
    for (const { id } of ANIMALS) {
      this.rivals[id] = randomOutfit(rng, PIECES[this.state.difficulty])
      this.dress(id)
    }
  }
  private wear(tab: Tab, value: string | null): void {
    const { state } = this
    const style = this.style(state.animal)
    if (tab === 'dye') this.put({ ...style, dye: parseDye(value) })
    else if (tab === 'trail') this.put({ ...style, trail: parseTrail(value) })
    else this.put({ ...style, outfit: { ...style.outfit, [tab]: value as Perk | null } })
    this.dress(state.animal, true)
    this.sound.play('wear')
    this.refresh()
  }
  private choose(id: AnimalId): void {
    const { state } = this
    const old = state.animal
    if (id === old) return
    state.animal = id
    this.dress(old)
    this.dress(id)
    this.stage.indoors(id, 'room')
    this.sound.play('jump')
    this.refresh()
  }

  // ---------- ห้อง ----------

  private refresh(): void {
    const { screen, state, ui } = this
    const style = this.style(state.animal)
    if (screen === 'room') ui.closet(state, style, this.tab)
    else if (screen === 'shop') ui.shop(state, style, this.shelf, this.picked)
    else if (screen === 'lounge') ui.table(state, this.party.table)
    else ui.lobby(state)
    this.stage.jog = (screen === 'room' && this.tab === 'trail') || (screen === 'shop' && this.shelf === 'trail')
    save(state)
    this.layout()
  }

  private enter(screen: Screen): void {
    this.screen = screen
    this.ui.show(screen)
    this.controls.active = screen === 'race'
    keepAwake(screen === 'race' || screen === 'paused' || screen === 'result' || screen === 'lounge')
    this.controls.release()
    this.hush()
    this.layout()
  }

  /** เปลี่ยนด่านหรือกติกา: ของตัวเองในห้องนั่งรอ หรือของทุกคนเมื่อเราเป็นหัวหน้าห้องนั่งเล่น */
  private set(change: Partial<Table>): void {
    const { party, stage, state } = this
    this.sound.play('click')
    if (this.screen === 'lounge') party.table = { ...party.table, ...change }
    else {
      Object.assign(state, change)
      if (change.difficulty) this.reroll()
    }
    if (change.course) stage.setCourse(change.course)
    this.refresh()
  }

  private home(): void {
    if (this.base === 'lounge') this.lounge()
    else this.lobby()
  }
  private again(): void {
    if (this.base === 'lounge') this.lounge()
    else this.go()
  }

  lobby(): void {
    const from = this.screen
    const social = this.base === 'lounge'
    if (social) {
      this.party.leave()
      this.panel.open(false)
      this.base = 'lobby'
      this.alone()
    }
    if (from === 'result' || social) this.reroll()
    this.race = this.shared = null
    this.stage.setCourse(this.state.course)
    this.stage.indoors(this.state.animal, 'lobby')
    this.sound.music('lobby')
    this.ui.tip(null)
    this.board = 'setup'
    this.ui.board('setup')
    this.enter('lobby')
    this.refresh()
    if (from === 'room') el('me').focus()
    else if (from === 'lounge') el('to-lounge').focus()
  }

  /** ห้องนั่งเล่นกับคนอื่น เข้าจากห้องนั่งรอ หรือกลับมาหลังแต่งตัวและหลังแข่ง */
  lounge(): void {
    const { party, state } = this
    this.sound.play('click')
    this.race = this.shared = null
    if (this.base === 'lounge') {
      party.update(this.mine())
      party.back()
    } else {
      const { course, difficulty, items, stomp } = state
      this.base = 'lounge'
      this.panel.open(true)
      party.enter(this.mine(), { course, difficulty, items, stomp })
      el<HTMLInputElement>('nick').value = state.nick
    }
    this.alone()
    this.heard.clear()
    this.seated = ''
    this.sound.music('lobby')
    this.ui.tip(null)
    this.enter('lounge')
    this.meet()
    this.refresh()
  }
  /** เลิกแสดงคนอื่น ตัวละครทุกตัวกลับเป็นของเครื่องนี้ */
  private alone(): void {
    this.company.clear()
    this.nicks.clear()
    this.tags.set(this.nicks)
  }
  /** ลุกจากห้องนั่งเล่นไปแต่งตัวหรือเข้าร้าน คนอื่นเห็นว่าเราแต่งตัวอยู่ */
  private rise(): void {
    if (this.screen !== 'lounge') return
    this.party.update({}, 'dress')
    this.alone()
    for (const { id } of ANIMALS) this.dress(id)
  }
  /** เรียกทุกเฟรมที่ยังไม่ลงสนาม: จัดที่นั่งตามคนที่อยู่ แสดงคำทัก และลงสนามเมื่อหัวหน้าห้องเริ่ม */
  private meet(): void {
    const { party, stage, tags, heard } = this
    const guests = party.guests()
    const grid = party.sync(guests)
    if (grid) return this.together(grid)
    if (this.screen !== 'lounge') return
    const { me, table } = party
    const cast = casting(guests)
    const key = JSON.stringify([me, table, guests.map((g) => [g.peer, g.nick, g.style, g.doing === 'sit' && cast.get(g.peer)]), [...cast]])
    if (key !== this.seated) {
      this.seated = key
      this.company = new Map(guests.flatMap((g) => (cast.has(g.peer) ? [[cast.get(g.peer) as AnimalId, g.style]] : [])))
      for (const id of this.company.keys()) this.dress(id)
      // คนที่ไปแต่งตัวหรือลงแข่งอยู่ เว้นที่นั่งไว้ให้
      const here = guests.filter((g) => g.doing === 'sit' && cast.has(g.peer))
      stage.gather(guests.map((g) => (here.includes(g) ? (cast.get(g.peer) ?? null) : null)))
      tags.set(new Map(here.map((g) => [cast.get(g.peer) as AnimalId, called(g.nick, cast.get(g.peer) as AnimalId)])), cast.get(me))
      stage.setCourse(table.course)
      this.ui.table(this.state, table)
    }
    this.panel.update({ state: this.link.state, me, guests, cast, host: hostOf(guests)?.peer })
    const first = heard.size === 0
    for (const { peer, say } of guests) {
      const before = heard.get(peer)
      heard.set(peer, say.n)
      const id = cast.get(peer)
      if (before === undefined) {
        if (!first && peer !== me) this.sound.play('ready')
      } else if (id && say.n > before) {
        tags.say(id, GREETINGS[say.id])
        this.sound.play('jump')
      }
    }
  }

  private room(): void {
    this.sound.play('click')
    this.rise()
    this.stage.indoors(this.state.animal, 'room')
    this.enter('room')
    this.refresh()
  }

  /** เข้าร้านค้า ของที่แตะจะลองใส่บนแท่นให้ดู ออกจากร้านแล้วกลับเป็นชุดที่ใส่จริง */
  private shop(viaRoom: boolean, shelf = this.shelf): void {
    this.sound.play('click')
    this.viaRoom = viaRoom
    this.shelf = shelf
    this.stage.indoors(this.state.animal, 'room')
    this.enter('shop')
    this.refresh()
  }
  private look(ware: Ware | null): void {
    this.picked = ware
    this.trying = ware !== null
    this.dress(this.state.animal, true)
    this.refresh()
  }
  private purchase(): void {
    const { state, picked, sound } = this
    if (!picked) return
    const style = this.style(state.animal)
    const mine = owns(state, picked.id)
    if (!mine && !buy(state, picked.id)) return sound.play('stuck')
    const on = !mine || !wearing(style, picked)
    this.put(fitted(style, picked, on))
    this.trying = on
    sound.play(mine ? 'wear' : 'buy')
    this.dress(state.animal, true)
    this.refresh()
    if (mine) return
    this.stage.cheer(state.animal)
    // กดรัวหลังซื้อจะได้ไม่กลายเป็นถอดออก
    this.ui.bought()
  }
  private leave(): void {
    this.look(null)
    if (this.viaRoom) this.room()
    else this.home()
  }

  /** เปลี่ยนป้ายในห้องนั่งรอ: ตั้งค่าห้อง ข้อมูลตัวละคร หรือวิธีเล่น */
  private open(board: Board, id = this.state.animal): void {
    this.sound.play('click')
    const mine = id === this.state.animal
    const back = board === 'setup' ? (this.board === 'help' ? 'how' : 'me') : null
    this.board = board
    if (board === 'card') this.ui.card(id, this.style(id), mine)
    else this.ui.board(board)
    this.layout()
    if (back) el(back).focus()
    else if (board === 'card' && mine) el('edit').focus()
    else el(board).querySelector<HTMLElement>('.close')?.focus()
  }

  private hush(): void {
    this.talker = null
    this.quiet = 1.5
    this.ui.say(null)
  }
  /** ระหว่างรอ เพื่อนร่วมห้องผลัดกันพูดทีละตัว */
  private chatter(dt: number): void {
    this.quiet -= dt
    if (this.quiet <= 0) {
      const next = this.talker ? null : ANIMALS[Math.floor(Math.random() * ANIMALS.length)].id
      this.talker = next === this.state.animal ? null : next
      const lines = this.talker ? CHAT[this.talker] : []
      this.ui.say(lines.length ? lines[Math.floor(Math.random() * lines.length)] : null)
      this.quiet = this.talker ? 2.8 : 1.8
    }
    if (!this.talker) return
    const { x, y } = this.stage.above(this.talker)
    this.ui.bubbleAt(x, y)
  }

  /** บอกฉาก 3 มิติว่าแผงข้อมูลบังส่วนไหนของจอ */
  private layout(): void {
    const { innerWidth: w, innerHeight: h } = window
    const { screen } = this
    if (screen === 'race' || screen === 'paused') return this.stage.setInsets({ top: 0, right: 0, bottom: 0 })
    const box = (at: HTMLElement): DOMRect => at.getBoundingClientRect()
    const panel = box(screen === 'result' ? el('table').parentElement ?? el('table') : el(screen === 'room' ? 'closet' : screen === 'shop' ? 'shop' : screen === 'lounge' ? 'party' : this.board))
    const beside = panel.left > w * 0.35
    const right = beside ? w - panel.left : 0
    if (screen === 'result' || screen === 'lounge') return this.stage.setInsets({ top: 0, right, bottom: beside ? 0 : h - panel.top })
    document.documentElement.style.setProperty('--board', `${Math.round(panel.height)}px`)
    const [head, foot] = screen === 'lobby' ? ['logo', 'doors'] : ['room-title', 'cast']
    this.stage.setInsets({ top: box(el(head)).bottom, right, bottom: h - box(el(foot)).top + 8 })
  }

  private nextCourse(): CourseId {
    const at = COURSES.findIndex((c) => c.id === this.state.course)
    return COURSES[(at + 1) % COURSES.length].id
  }

  // ---------- แข่ง ----------

  go(): void {
    const { state, stage } = this
    if (this.screen === 'result') this.reroll()
    this.sound.unlock()
    save(state)
    stage.setCourse(state.course)
    // ผู้เล่นอยู่กลางแถว คู่แข่งสลับที่ทุกรอบ
    const field = ANIMALS.map((a) => a.id).filter((id) => id !== state.animal)
    for (let i = field.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[field[i], field[j]] = [field[j], field[i]]
    }
    field.splice(3, 0, state.animal)
    const outfits = Object.fromEntries(field.map((id) => [id, this.style(id).outfit]))
    this.begin(new Race({ course: buildCourse(state.course), player: state.animal, field, difficulty: state.difficulty, seed: Math.floor(Math.random() * 1e9), outfits, rules: { items: state.items, stomp: state.stomp } }))
  }
  /** ลงสนามเดียวกับทุกคนในห้องนั่งเล่น */
  private together(grid: Grid): void {
    const { stage } = this
    this.sound.unlock()
    this.shared = new SharedRace(grid, this.party.me)
    this.picked = null
    this.gone.clear()
    this.company = new Map(grid.seats.map((s) => [s.animal, s.style]))
    this.nicks = new Map(grid.seats.flatMap((s) => (s.peer === null ? [] : [[s.animal, s.nick]])))
    for (const { animal } of grid.seats) this.dress(animal)
    stage.setCourse(grid.table.course)
    this.begin(this.shared.race)
    const me = this.race?.player?.animal.id
    this.tags.set(new Map([...this.nicks].filter(([id]) => id !== me).map(([id, nick]) => [id, called(nick, id)])))
  }
  private begin(race: Race): void {
    const { state, stage, ui } = this
    this.race = race
    this.bank = this.endWait = 0
    this.hurried = false
    this.tally = { falls: 0, rages: 0, flashes: 0 }
    this.chain = { stars: 0, last: -9 }
    const me = race.player
    if (me) ui.startRace(race, me, stage.face(me.animal.id, true), records(state, race.rules.items)[race.course.info.id]?.time ?? 0)
    stage.startRace(race)
    this.sound.music(null)
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.enter('race')
    ui.tip(document.body.classList.contains('touch') ? TOUCH_TIP : KEY_TIP(race.rules.items))
  }

  pause(): void {
    if (this.screen !== 'race' || this.endWait > 0) return
    const live = this.shared?.together ?? false
    if (!live) this.sound.music(null)
    this.ui.paused(live, this.base === 'lounge')
    this.enter('paused')
    el('resume').focus()
  }
  private resume(): void {
    this.enter('race')
    this.anthem()
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  /** เพลงของสนามที่วิ่งอยู่ */
  private anthem(): void {
    const { race } = this
    if (race && race.time >= 0 && !race.player?.finish) this.sound.music(race.course.info.id)
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t))
    const { shared } = this
    const gap = Math.max(0, (now - this.last) / 1000)
    this.last = now
    if (!shared || gap <= STALL) return this.tick(Math.min(shared ? STALL : 0.1, gap))
    // หน้านี้ถูกพักไป คนอื่นวิ่งต่อแล้ว
    shared.wake(this.link.peers(), performance.now() / 1000, gap)
    this.anthem()
    this.tick(STEP)
  }

  /** เดินเกมไป dt วินาทีแล้ววาดหนึ่งภาพ */
  tick(dt: number, input?: Input): void {
    if (this.party.inside && !this.shared) this.meet()
    const { race, shared } = this
    shared?.hear(this.link.peers(), performance.now() / 1000)
    // แข่งกับคนอื่นอยู่ กดพักได้แต่สนามไม่หยุด
    const still = this.screen === 'paused' && !shared?.together
    if (race && !still) {
      this.bank += dt * (shared?.pace ?? 1)
      while (this.bank >= STEP) {
        this.bank -= STEP
        this.stage.capture()
        race.step(input ?? this.controls.read())
        const { events } = race
        race.events = []
        this.stage.react(events)
        for (const e of events) this.react(e, race)
        const run = shared?.speak()
        if (run) this.party.report(run)
      }
      const me = race.player
      if (shared && me) this.keepUp(shared, race, me)
      if (me && this.screen === 'race') {
        this.ui.hud(race, me)
        // ออกวิ่งได้แล้วเก็บคำแนะนำ ก่อนถึงกล่องแถวแรกที่ป้ายไอเทมจะขึ้นตรงเดียวกัน
        if (race.time > 8 || me.s > 25) this.ui.tip(null)
        if (!this.hurried && me.s > race.course.length * 0.8) {
          this.hurried = true
          this.sound.hurry()
          if (me.finish === null) this.ui.call('ทางตรงสุดท้าย!', { tone: '#7fe3ff', small: true, stay: 1.1 })
        }
        if (me.finish !== null) {
          this.endWait += dt
          if (this.endWait > 2.6) this.finish(race, me)
        }
      }
    }
    this.stage.render(dt, this.bank / STEP, !still)
    if (this.screen === 'lobby') {
      this.chatter(dt)
      const crowd = this.party.guests().length
      if (crowd !== this.crowd) this.ui.door(this.crowd = crowd)
    }
    if (this.shared || this.screen === 'lounge') this.tags.follow(dt, (id) => this.stage.above(id))
  }
  /** ส่วนที่มีเฉพาะตอนแข่งกับคนอื่น: บอกว่าใครหลุดหรือกลับมา และเติมตารางเมื่อมีคนเข้าเส้นเพิ่ม */
  private keepUp(shared: SharedRace, race: Race, me: Runner): void {
    const { gone, ui } = this
    if (race.time > CALLED) this.party.hush()
    for (const [i, { peer }] of shared.grid.seats.entries()) {
      const out = shared.absent.includes(i)
      if (!peer || race.time < CALLED || out === gone.has(i)) continue
      if (out) gone.add(i)
      else gone.delete(i)
      const r = race.runners[i]
      if (r.finish === null) ui.toast({ face: r.animal.id }, `${this.name(r)}${out ? 'หลุดไป คอมพิวเตอร์วิ่งแทนให้' : 'กลับมาแล้ว'}`)
    }
    const listed = race.runners.filter((r) => r.finish !== null).map((r) => r.index).join()
    if (this.screen !== 'result' || listed === this.listed) return
    this.listed = listed
    ui.standings(race, me, this.nicks, true)
  }
  private name({ animal: { id } }: Runner): string {
    return called(this.nicks.get(id) ?? '', id)
  }

  private finish(race: Race, me: Runner): void {
    // ตัวที่ยังวิ่งไม่ถึงจำลองต่อบนสำเนา ภาพบนจอจะได้ไม่กระโดด ถ้าแข่งกับคนอื่นรอผลจริงแล้วค่อยเติมตาราง
    const { shared } = this
    const table = shared ? race : race.fork()
    if (!shared) table.finishAll()
    const mine = table.runners[me.index]
    const animal = me.animal.id
    const { difficulty } = race
    const course = race.course.info.id
    const { daily, wins } = this.state
    const best = records(this.state, race.rules.items)
    const before = best[course]?.time
    const time = me.finish ?? 0
    const fresh = before === undefined || time < before
    if (fresh) best[course] = { time, animal }
    const place = table.ranking().indexOf(mine) + 1
    // ถ้วยได้จากการแข่งกับคอมพิวเตอร์ครบ 6 ตัวเท่านั้น
    const top = wins[course][difficulty]
    if (!shared && (top === undefined || place < top)) wins[course][difficulty] = place
    const { fresh: solved, full } = settle(daily, { race: table, me: mine, place, tally: this.tally }, Date.now())
    const news = solved.map((m) => `✅ ${m.text}`)
    if (full !== null) news.push(`🔥 ครบภารกิจวันนี้ ติดกัน ${full} วัน`)
    const newCup = !shared && place === 1 && top !== 1
    if (newCup) news.push(`🏆 ได้ถ้วยระดับ${DIFFICULTIES.find((d) => d.id === difficulty)?.name.replace(/ๆ$/, 'ๆ ') ?? ''}แล้ว`)
    const pay = wages({ place, stars: mine.stars.size, difficulty, missions: solved.length, allDone: full !== null, newCup })
    earn(this.state, pay.total)
    save(this.state)
    this.ui.result(table, mine, { best: best[course]?.time ?? time, before, fresh, news, pay, coins: this.state.coins }, this.nicks, shared ? null : this.nextCourse())
    this.listed = race.runners.filter((r) => r.finish !== null).map((r) => r.index).join()
    this.enter('result')
    // โฟกัสที่หัวข้อ ไม่ใช่ปุ่ม: คนที่ยังรัว Space อยู่จะได้ไม่เผลอเริ่มใหม่ก่อนเห็นผล
    el('result-title').focus()
    this.shownAt = performance.now()
  }

  private react(e: RaceEvent, race: Race): void {
    const { sound, ui } = this
    if (e.kind === 'count') {
      sound.play('count')
      return ui.call(String(e.value), { tone: '#ffc928' })
    }
    if (e.kind === 'go') {
      sound.play('go')
      sound.music(race.course.info.id)
      return ui.call('ไป!', { tone: '#7dff9b' })
    }
    const r = race.runners[e.runner]
    if (r.human) this.count(e.kind, race)
    const hit = HITS[e.kind]
    if (hit) {
      const doer = race.runners[e.value] as Runner | undefined
      if (r.human) {
        sound.play(hit.sound)
        this.buzz(45)
        if (hit.got) ui.call(hit.got, { tone: '#ff8a75', small: true })
        if (hit.by && doer) ui.toast({ face: doer.animal.id }, `${this.name(doer)}${hit.by}`)
      } else if (doer?.human) {
        sound.play(hit.sound)
        if (hit.did) ui.call(hit.did, { tone: '#ffc928', small: true })
      }
      return
    }
    if (!r.human) {
      const near = Math.abs(r.s - (race.player?.s ?? 0)) < 30
      if (e.kind === 'rage' && near) {
        ui.toast({ face: r.animal.id }, `${this.name(r)}แปลงร่างแล้ว ระวังโดนชน`)
        if (r.animal.skill.kind === 'quake') sound.play('quake')
      }
      if (e.kind === 'smash' && near) sound.play('smash')
      return
    }
    switch (e.kind) {
      case 'jump': case 'jump2': case 'land': case 'star': case 'smash': case 'boost': case 'spring': case 'use': case 'stuck':
        return sound.play(e.kind)
      case 'box':
        sound.play('box')
        if (!r.item || this.known.has(r.item)) return
        this.known.add(r.item)
        return ui.toast({ item: r.item }, `${itemInfo(r.item).name}: ${itemInfo(r.item).text}`)
      case 'far':
        sound.play('stuck')
        if (r.item) ui.toast({ item: r.item }, 'ยังไม่มีใครอยู่ใกล้พอ')
        return
      case 'block':
        sound.play('block')
        return ui.call('ฟองกันไว้ได้!', { tone: '#7fe3ff', small: true })
      case 'perfect':
        sound.play('boost')
        return ui.call('ออกตัวพุ่ง!', { tone: '#7fe3ff', small: true, stay: 1.1 })
      case 'flash':
        sound.play('boost')
        this.buzz(20)
        if (this.tally.flashes === 1) ui.call('กระโดดพุ่ง!', { tone: '#7fe3ff', small: true, stay: 0.8 })
        return
      case 'stumble':
        sound.play('stumble')
        this.buzz(35)
        return ui.call('สะดุด!', { tone: '#ff8a75', small: true })
      case 'fall':
        sound.play('fall')
        this.buzz([30, 40, 60])
        return ui.call(race.course.info.fall, { tone: '#7fe3ff', small: true })
      case 'ready':
        sound.play('ready')
        return ui.call('เกจเต็ม แปลงร่างได้!', { tone: '#ffc928', small: true })
      case 'rage':
        sound.play(r.animal.skill.kind === 'quake' ? 'quake' : 'rage')
        return ui.call(`${r.animal.skill.name}!`, { tone: '#ff9d3c', small: true, stay: 1.2 })
      case 'finish':
        sound.music(null)
        sound.play(e.value <= 3 ? 'win' : 'lose')
        this.buzz(e.value <= 3 ? [40, 60, 40, 60, 90] : 50)
        return ui.call(e.value === 1 ? 'ที่ 1!' : `ที่ ${e.value}`, { tone: '#ffc928', stay: 2.4 })
    }
  }

  /** นับสิ่งที่ผู้เล่นทำไว้ตัดสินภารกิจ และเรียกเมื่อเก็บดาวติดกันหลายดวง */
  private count(kind: EventKind, race: Race): void {
    const { tally, chain } = this
    if (kind === 'fall') tally.falls += 1
    if (kind === 'rage') tally.rages += 1
    if (kind === 'flash') tally.flashes += 1
    if (kind !== 'star') return
    chain.stars = race.time - chain.last < STAR_CHAIN ? chain.stars + 1 : 1
    chain.last = race.time
    if (chain.stars >= 3) this.ui.call(`ดาว x${chain.stars}!`, { tone: '#ffd23f', small: true, stay: 0.7 })
  }
  /** สั่นเฉพาะตอนเล่นด้วยจอสัมผัสและเปิดเสียงอยู่ */
  private buzz(pattern: number | number[]): void {
    if (this.state.sound && document.body.classList.contains('touch')) buzz(pattern)
  }
}
