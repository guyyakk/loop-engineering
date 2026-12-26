import { animal, ANIMALS, type AnimalId, type Stats } from '../core/animals'
import { courseInfo, COURSES, type CourseId } from '../core/course'
import { PERKS, SLOTS, withGear } from '../core/gear'
import { itemInfo, ITEMS, LASTS, type ItemKind } from '../core/items'
import type { Race } from '../core/race'
import type { Runner } from '../core/runner'
import { DYES, TRAILS, type Pay, type Shelf, type Style, type Ware } from '../core/shop'
import { teamColor } from '../render/animal-model'
import type { Icons } from '../render/booth'
import { postcard } from '../render/postcard'
import { doneToday, dayKey, missions, streakNow } from '../daily'
import type { Table } from '../party/wire'
import { clock, DIFFICULTIES, records, type Saved } from '../store'
import { el, ICON, money, part } from './dom'
import { splatter } from './ink'
import { called } from './lounge'
import { drawLogo } from './logo'
import { Wardrobe, type Tab } from './wardrobe'

const STATS: readonly (readonly [keyof Stats, string])[] = [['speed', 'ความเร็ว'], ['accel', 'อัตราเร่ง'], ['jump', 'กระโดด'], ['stamina', 'ความอึด'], ['power', 'แรงชน'], ['control', 'ควบคุม']]
/** ค่าพลังเต็ม 5 บวกชุดได้อีก 3 ชิ้น */
const CELLS = 8
/** ผลของไอเทมที่ติดตัวผู้เล่น แสดงเป็นป้ายมีแถบเวลาถอยหลัง (หมึกเห็นเต็มจออยู่แล้ว) */
const EFFECTS = [['heavy', 'weight', 'กระโดดไม่ได้'], ['springy', 'spring', 'เด้งทุกก้าว'], ['shield', 'bubble', 'มีฟองกันแกล้ง'], ['hot', 'chili', 'วิ่งเร็วขึ้น']] as const
export type Screen = 'lobby' | 'lounge' | 'room' | 'shop' | 'race' | 'paused' | 'result'
export type Board = 'setup' | 'card' | 'help'
/** ผลของรอบที่เพิ่งจบเทียบกับที่เคยทำ */
export interface Outcome {
  best: number
  /** เวลาดีที่สุดก่อนรอบนี้ ไม่มีถ้าเพิ่งวิ่งครั้งแรก */
  before?: number
  fresh: boolean
  /** บรรทัดบนสุดของหน้าผล เช่น ภารกิจที่เพิ่งทำได้ */
  news: readonly string[]
  pay: Pay
  coins: number
}
const MEDALS = ['🏆', '🥈', '🥉']

/** สีตัวหนังสือที่อ่านออกบนพื้นสีทีม */
function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.6 ? '#2b1d2a' : '#ffffff'
}
const paintTeam = (box: HTMLElement, id: AnimalId): void => {
  const team = teamColor(id)
  box.style.setProperty('--team', team)
  box.style.setProperty('--on-team', inkOn(team))
}

/** หน้าจอทั้งหมดที่ไม่ใช่ภาพ 3 มิติ ข้อความที่ใส่ด้วย innerHTML เป็นค่าคงที่ในเกมเท่านั้น */
export class Ui {
  private readonly faces = {} as Record<AnimalId, string>
  private readonly dots = new Map<AnimalId, HTMLElement>()
  private readonly chips: { box: HTMLElement; bar: HTMLElement }[] = []
  private lastPlace = 0
  private lastLead = -Infinity
  private readonly ghost: HTMLElement
  private ghostTime = 0
  private lastItem: ItemKind | null = null
  private raging: boolean | null = null
  private rageFace = ''
  private toastTimer = 0
  private readonly wardrobe: Wardrobe

  constructor(private readonly icons: Icons) {
    drawLogo(el<HTMLCanvasElement>('logo'))
    const face = (id: AnimalId): string => `<img data-face="${id}" alt="">`
    el('cast').insertAdjacentHTML('beforeend', ANIMALS.map((a) =>
      `<input type="radio" name="animal" id="a-${a.id}" value="${a.id}"><label for="a-${a.id}">${face(a.id)}${a.species}</label>`).join(''))
    el('levels').insertAdjacentHTML('beforeend', DIFFICULTIES.map((d) =>
      `<input type="radio" name="level" id="d-${d.id}" value="${d.id}"><label for="d-${d.id}">${d.name}</label>`).join(''))
    el('courses').insertAdjacentHTML('beforeend', COURSES.map((c) =>
      `<input type="radio" name="course" id="c-${c.id}" value="${c.id}"><label for="c-${c.id}"><img src="${postcard(c.id)}" alt=""><b>${c.name}</b><small>${c.level}</small><i id="cup-${c.id}"></i></label>`).join('') + '<p id="course-line"><span></span><time></time></p>')
    this.wardrobe = new Wardrobe(icons)
    el('kinds').innerHTML = ITEMS.map((i) => `<li><img src="${icons.items[i.id]}" alt=""><b>${i.name}</b>${i.text}</li>`).join('')
    el('pause').innerHTML = ICON.pause
    for (const b of document.querySelectorAll('[data-icon="shop"]')) b.innerHTML = ICON.shop
    for (const b of document.querySelectorAll('[data-icon="friends"]')) b.innerHTML = ICON.friends
    for (const b of document.querySelectorAll('.close, #leave, #out')) b.innerHTML = ICON.close
    el('ink').innerHTML = splatter()
    for (const [, kind, text] of EFFECTS) {
      el('effects').insertAdjacentHTML('beforeend', `<p hidden><img src="${icons.items[kind]}" alt="">${text}<i></i></p>`)
      const box = part(el('effects'), 'p:last-child')
      this.chips.push({ box, bar: part(box, 'i') })
    }
    for (const a of ANIMALS) {
      // กล่องกว้างเท่าเส้นทาง จึงเลื่อนเป็น % ได้โดยไม่ต้องอ่านขนาดจอทุกเฟรม
      const dot = document.createElement('span')
      dot.innerHTML = face(a.id)
      el('route').append(dot)
      this.dots.set(a.id, dot)
    }
    this.ghost = Object.assign(document.createElement('span'), { className: 'ghost', innerHTML: '<b></b>' })
    el('route').append(this.ghost)
  }

  has(id: AnimalId): boolean {
    return id in this.faces
  }
  /** รูปหน้าใหม่หลังเปลี่ยนชุด */
  face(id: AnimalId, url: string): void {
    this.faces[id] = url
    for (const img of document.querySelectorAll<HTMLImageElement>(`img[data-face="${id}"]`)) img.src = url
  }

  show(screen: Screen): void {
    el('boot').hidden = true
    el('lobby').hidden = screen !== 'lobby'
    el('lounge').hidden = screen !== 'lounge'
    el('room').hidden = screen !== 'room' && screen !== 'shop'
    el('closet').hidden = screen === 'shop'
    el('shop').hidden = screen !== 'shop'
    // ในร้านมีชื่อร้านอยู่บนแผงแล้ว
    el('room-title').hidden = screen === 'shop'
    el('hud').hidden = screen !== 'race' && screen !== 'paused'
    el('paused').hidden = screen !== 'paused'
    el('result').hidden = screen !== 'result'
    document.body.classList.toggle('racing', screen === 'race')
  }

  // ---------- ห้องนั่งรอและห้องตัวละคร ----------

  board(which: Board): void {
    for (const id of ['setup', 'card', 'help'] as const) el(id).hidden = id !== which
  }

  lobby(s: Saved): void {
    const a = animal(s.animal)
    const me = el('me')
    const face = part<HTMLImageElement>(me, 'img')
    face.dataset.face = a.id
    face.src = this.faces[a.id]
    part(me, 'b').textContent = a.name
    part(el('to-shop'), 'small').textContent = money(s.coins)
    this.table(s, s)
    const now = Date.now()
    const done = doneToday(s.daily, now)
    const streak = streakNow(s.daily, now)
    el('daily-title').textContent = streak ? `ภารกิจวันนี้ · ครบติดกัน ${streak} วัน 🔥` : 'ภารกิจวันนี้'
    el('daily-list').innerHTML = missions(dayKey(now)).map((m) => `<li class="${done.includes(m.key) ? 'done' : ''}">${m.text}</li>`).join('')
    this.mute(s.sound)
  }

  /** ด่าน กติกา และระดับคู่แข่งที่เลือกอยู่ ของตัวเองหรือของห้องนั่งเล่น พร้อมถ้วยและเวลาที่เราเคยทำ */
  table(s: Saved, t: Table): void {
    el<HTMLInputElement>(`c-${t.course}`).checked = true
    el<HTMLInputElement>(`d-${t.difficulty}`).checked = true
    el<HTMLInputElement>('rule-items').checked = t.items
    el<HTMLInputElement>('rule-stomp').checked = t.stomp
    for (const c of COURSES) {
      const place = s.wins[c.id][t.difficulty]
      const cup = el(`cup-${c.id}`)
      cup.textContent = MEDALS[(place ?? 9) - 1] ?? ''
      cup.setAttribute('aria-label', place ? `เคยได้ที่ ${place}` : '')
    }
    const best = records(s, t.items)[t.course]
    part(el('course-line'), 'span').textContent = courseInfo(t.course).text
    part(el('course-line'), 'time').textContent = best ? `ดีที่สุด ${clock(best.time)}` : 'ยังไม่เคยวิ่ง'
  }
  /** ป้ายบนประตูห้องนั่งเล่น */
  door(guests: number): void {
    part(el('to-lounge'), 'small').textContent = guests ? `มี ${guests} คนอยู่` : 'แข่งกับเพื่อน'
    el('to-lounge').classList.toggle('busy', guests > 0)
  }

  /** หัวป้าย ค่าพลัง และพลังแปลงร่าง ใช้ทั้งป้ายในห้องนั่งรอและห้องตัวละคร */
  private profile(box: HTMLElement, id: AnimalId, { outfit }: Style): void {
    const a = animal(id)
    const full = withGear(a.stats, outfit)
    paintTeam(box, id)
    part(box, '.bib').textContent = String(a.bib)
    part(box, '.bib').classList.toggle('long', a.bib > 99)
    part(box, '.name').textContent = `${a.name} (${a.species})`
    part(box, '.line').textContent = a.line
    part(box, '.power').innerHTML = `<b>ร่างเกรี้ยวกราด: ${a.skill.name}</b>${a.skill.text}`
    part(box, '.stats').innerHTML = STATS.map(([key, label]) => {
      const base = a.stats[key]
      const extra = full[key] - base
      const cells = Array.from({ length: CELLS }, (_, i) => `<i class="${i < base ? 'on' : i < full[key] ? 'plus' : ''}"></i>`).join('')
      return `<dt>${label}</dt><dd role="img" aria-label="${full[key]}${extra ? ` จากชุด ${extra}` : ''}">${cells}</dd>`
    }).join('')
  }

  card(id: AnimalId, style: Style, mine: boolean): void {
    const box = el('card')
    const { outfit } = style
    this.profile(box, id, style)
    el('worn').innerHTML = SLOTS.map((slot) => {
      const perk = PERKS.find((p) => p.id === outfit[slot.id])
      return perk ? `<li><img src="${this.icons.gear[slot.id][perk.id]}" alt=""><b>${slot.gear[perk.id]}</b><span>${perk.name} +1</span></li>` : `<li class="none">ไม่ได้ใส่${slot.name}</li>`
    }).join('') + [DYES.find((d) => d.id === style.dye), TRAILS.find((t) => t.id === style.trail)].map((x, i) => (x ? `<li class="none">${['สีขน', 'เอฟเฟกต์วิ่ง'][i]} ${x.name}</li>` : '')).join('')
    part(box, 'footer').hidden = !mine
    this.board('card')
  }

  private cast(id: AnimalId): void {
    paintTeam(el('cast'), id)
    el<HTMLInputElement>(`a-${id}`).checked = true
  }
  closet(s: Saved, style: Style, tab: Tab): void {
    this.cast(s.animal)
    this.profile(el('closet'), s.animal, style)
    this.wardrobe.closet(s, style, s.animal, tab)
  }
  shop(s: Saved, style: Style, shelf: Shelf, picked: Ware | null): void {
    this.cast(s.animal)
    this.wardrobe.shop(s, style, shelf, picked)
  }
  /** บอกว่าได้ของแล้วแป๊บหนึ่ง ระหว่างนั้นกดปุ่มไม่ได้ */
  bought(): void {
    const button = el<HTMLButtonElement>('buy')
    const action = button.innerHTML
    button.disabled = true
    button.textContent = 'ได้แล้ว ใส่ให้เลย!'
    window.setTimeout(() => {
      if (button.textContent !== 'ได้แล้ว ใส่ให้เลย!') return
      button.innerHTML = action
      button.disabled = false
    }, 1100)
  }

  /** คำพูดลอยเหนือหัวเพื่อนร่วมห้อง */
  say(text: string | null): void {
    const box = el('bubble')
    box.hidden = text === null
    if (text) box.textContent = text
  }
  bubbleAt(x: number, y: number): void {
    el('bubble').style.translate = `${Math.round(x)}px ${Math.round(y)}px`
  }

  mute(on: boolean): void {
    const b = el('mute')
    b.innerHTML = on ? ICON.on : ICON.off
    const label = on ? 'ปิดเสียงและการสั่น' : 'เปิดเสียงและการสั่น'
    b.setAttribute('aria-label', label)
    b.title = label
  }

  // ---------- ระหว่างแข่ง ----------

  /** best = เวลาดีที่สุดเดิม ใช้เดินจุดเทียบบนแถบระยะ (0 = ยังไม่มี) */
  startRace(race: Race, me: Runner, rageFace: string, best: number): void {
    this.lastPlace = 0
    this.ghostTime = best
    this.ghost.hidden = best <= 0
    this.lastItem = null
    this.raging = null
    this.rageFace = rageFace
    paintTeam(el('hud'), me.animal.id)
    el('item').hidden = !race.rules.items
    this.holding(null)
    for (const [id, dot] of this.dots) dot.classList.toggle('me', id === me.animal.id)
    el('call').className = ''
    el('toast').className = ''
  }

  private holding(kind: ItemKind | null): void {
    const box = el('item')
    const img = part<HTMLImageElement>(box, 'img')
    img.hidden = kind === null
    if (kind) img.src = this.icons.items[kind]
    part(box, 'small').textContent = kind ? itemInfo(kind).name : 'ไอเทม'
    box.classList.remove('has')
    if (!kind) return
    void box.offsetWidth
    box.classList.add('has')
  }

  hud(race: Race, me: Runner): void {
    const place = race.ranking().indexOf(me) + 1
    if (place !== this.lastPlace) {
      const box = el('place')
      part(box, 'b').textContent = String(place)
      box.classList.remove('up')
      if (this.lastPlace && place < this.lastPlace) {
        void box.offsetWidth
        box.classList.add('up')
        if (place === 1 && me.finish === null && performance.now() - this.lastLead > 4000) {
          this.lastLead = performance.now()
          this.call('ขึ้นนำ!', { tone: '#ffd23f', small: true, stay: 0.9 })
        }
      }
      box.classList.toggle('lead', place === 1)
      this.lastPlace = place
    }
    el('time').textContent = clock(me.finish ?? Math.max(0, race.time))
    const along = (s: number): number => Math.max(0, Math.min(1, s / race.course.length))
    for (const r of race.runners) {
      const dot = this.dots.get(r.animal.id)
      if (dot) dot.style.transform = `translateX(${(along(r.s) * 100).toFixed(2)}%)`
    }
    part(el('route'), 'i').style.transform = `scaleX(${along(me.s)})`
    if (this.ghostTime) this.ghost.style.transform = `translateX(${(Math.min(1, Math.max(0, race.time) / this.ghostTime) * 100).toFixed(2)}%)`
    const energy = el('energy')
    energy.classList.toggle('tired', me.tired)
    energy.classList.toggle('low', !me.tired && me.stamina < 30)
    part(energy, 'i').style.transform = `scaleX(${me.stamina / 100})`

    if (me.item !== this.lastItem) this.holding(this.lastItem = me.item)
    const rage = el('rage')
    const raging = me.rage > 0
    rage.style.setProperty('--fill', (raging ? me.rage / me.animal.skill.seconds : me.gauge / 100).toFixed(2))
    rage.classList.toggle('ready', me.gauge >= 100)
    if (raging !== this.raging) {
      this.raging = raging
      rage.classList.toggle('raging', raging)
      part(rage, '.face').style.backgroundImage = `url(${raging ? this.rageFace : this.faces[me.animal.id]})`
    }
    const racing = me.finish === null
    EFFECTS.forEach(([key, kind], i) => {
      const { box, bar } = this.chips[i]
      const left = racing ? me[key] : 0
      box.hidden = left <= 0
      if (left > 0) bar.style.transform = `scaleX(${Math.min(1, left / LASTS[kind]).toFixed(3)})`
    })
    el('jump').classList.toggle('stuck', racing && me.heavy > 0)
    const ink = el('ink')
    ink.hidden = !racing || me.inked <= 0
    ink.classList.toggle('fade', me.inked < 0.9)
  }

  /** ข้อความใหญ่กลางจอ */
  call(text: string, o: { tone?: string; small?: boolean; stay?: number } = {}): void {
    const box = el('call')
    box.className = ''
    void box.offsetWidth
    box.textContent = text
    box.style.setProperty('--tone', o.tone ?? '#ffffff')
    box.style.setProperty('--stay', `${o.stay ?? 0.9}s`)
    box.className = o.small ? 'show small' : 'show'
  }
  /** แถบข้างจอ: หน้าของตัวที่พูดถึง หรือรูปไอเทม */
  toast(who: { face: AnimalId } | { item: ItemKind }, text: string): void {
    const box = el('toast')
    box.className = ''
    void box.offsetWidth
    box.replaceChildren(Object.assign(new Image(), { src: 'face' in who ? this.faces[who.face] : this.icons.items[who.item], alt: '' }), text)
    box.className = 'show'
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (box.className = ''), 2200)
  }
  tip(html: string | null): void {
    const box = el('tip')
    box.hidden = html === null
    if (html) box.innerHTML = html
  }

  /** live = คนอื่นยังวิ่งต่อระหว่างที่เราพัก, lounge = มาจากห้องนั่งเล่น เริ่มสนามใหม่คนเดียวไม่ได้ */
  paused(live: boolean, lounge: boolean): void {
    el('paused-title').textContent = live ? 'คนอื่นยังวิ่งอยู่!' : 'พักเหนื่อย'
    el('retry').hidden = lounge
    el('quit').textContent = lounge ? 'กลับห้องนั่งเล่น' : 'กลับห้องนั่งรอ'
  }

  /** ตารางอันดับและเราได้ที่เท่าไร nicks = ชื่อของคนที่แข่งด้วยกัน ใครยังไม่ถึงเส้นชัยบอกว่ายังวิ่งอยู่ */
  standings(race: Race, me: Runner, nicks: ReadonlyMap<AnimalId, string>, again = false): void {
    const ranking = race.ranking()
    const place = ranking.indexOf(me) + 1
    const title = el('result-title')
    title.textContent = place === 1 ? 'ชนะเลิศ!' : `เข้าที่ ${place}`
    title.classList.toggle('win', place === 1)
    title.classList.toggle('podium', place <= 3)
    // แถวเลื่อนเข้ามาเฉพาะครั้งแรก
    el('table').classList.toggle('still', again)
    el('table').replaceChildren(...ranking.map((r, i) => {
      const { id, species } = r.animal
      const row = document.createElement('li')
      row.className = `${r === me ? 'me' : ''}${i < 3 && r.finish !== null ? ` p${i + 1}` : ''}`
      row.style.setProperty('--i', String(i))
      const cell = (tag: string, text: string): HTMLElement => Object.assign(document.createElement(tag), { textContent: text })
      row.append(cell('span', String(i + 1)), Object.assign(new Image(), { src: this.faces[id], alt: '' }), cell('span', nicks.has(id) ? called(nicks.get(id) ?? '', id) : `${r.animal.name} (${species})`), cell('time', r.finish === null ? 'ยังวิ่งอยู่' : clock(r.finish)))
      return row
    }))
  }

  /** next = ด่านถัดไป ไม่มีถ้าแข่งจากห้องนั่งเล่น */
  result(race: Race, me: Runner, outcome: Outcome, nicks: ReadonlyMap<AnimalId, string>, next: CourseId | null): void {
    const note = el('result-note')
    const time = me.finish ?? 0
    note.replaceChildren(`${courseInfo(race.course.info.id).name} ${clock(time)} `)
    if (outcome.fresh) {
      note.append(Object.assign(document.createElement('b'), { textContent: 'สถิติใหม่' }))
      if (outcome.before !== undefined) note.append(` เร็วขึ้น ${Math.max(0, outcome.before - time).toFixed(2)} วิ`)
    } else note.append(`(ดีที่สุด ${clock(outcome.best)})`)
    const { bump, stomp, ram } = me.score
    const deeds = [...outcome.news, ...[[bump, 'ชนหยุด'], [stomp, 'เหยียบหัว'], [ram, 'ชนกระเด็น']].filter(([n]) => n).map(([n, what]) => `${what} ${n} ครั้ง`)]
    el('deeds').hidden = deeds.length === 0
    el('deeds').innerHTML = deeds.map((d) => `<span>${d}</span>`).join('')
    const { pay, coins } = outcome
    el('pay').innerHTML = `<b><i class="coin"></i>+${money(pay.total)}</b><span>มี ${money(coins)}</span><small>${[[pay.place, 'อันดับ'], [pay.stars, 'ดาว'], [pay.missions, 'ภารกิจ'], [pay.cup, 'ถ้วย']].filter(([n]) => n).map(([n, what]) => `${what} ${n}`).join(' · ')}</small>`
    this.standings(race, me, nicks)
    el('again').textContent = next ? 'วิ่งอีกรอบ' : 'กลับห้องนั่งเล่น'
    el('next').parentElement!.hidden = !next
    if (next) el('next').textContent = `ไป${courseInfo(next).name}`
  }
}
