import { animal, ANIMALS, type AnimalId } from '../core/animals'
import { courseInfo, COURSES, type CourseId } from '../core/course'
import type { Race, Runner } from '../core/race'
import { teamColor } from '../render/animal-model'
import { clock, DIFFICULTIES, type Saved } from '../store'
import { drawLogo } from './logo'

export const el = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id)
  if (!found) throw new Error(`ไม่มี #${id} ในหน้าเว็บ`)
  return found as T
}
const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  on: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9c1.500 1.800 1.500 4.200 0 6M20 6c3 3.500 3 8.500 0 12"/>'),
  off: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>'),
}
const STATS = [['speed', 'ความเร็ว'], ['accel', 'ออกตัว'], ['jump', 'กระโดด'], ['stamina', 'แรง']] as const
export type Screen = 'menu' | 'race' | 'paused' | 'result'

/** สีตัวหนังสือที่อ่านออกบนพื้นสีทีม */
function inkOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.6 ? '#2b1d2a' : '#ffffff'
}

/** หน้าจอทั้งหมดที่ไม่ใช่ภาพ 3 มิติ ข้อความที่ใส่ด้วย innerHTML เป็นค่าคงที่ในเกมเท่านั้น */
export class Ui {
  private readonly dots = new Map<AnimalId, HTMLElement>()
  private lastPlace = 0
  private toastTimer = 0

  constructor(private readonly faces: Record<AnimalId, string>) {
    drawLogo(el<HTMLCanvasElement>('logo'))
    el('cast').insertAdjacentHTML('beforeend', ANIMALS.map((a) =>
      `<input type="radio" name="animal" id="a-${a.id}" value="${a.id}"><label for="a-${a.id}"><img src="${faces[a.id]}" alt="">${a.species}</label>`).join(''))
    el('levels').insertAdjacentHTML('beforeend', DIFFICULTIES.map((d) =>
      `<input type="radio" name="level" id="d-${d.id}" value="${d.id}"><label for="d-${d.id}">${d.name}</label>`).join(''))
    el('courses').insertAdjacentHTML('beforeend', COURSES.map((c) =>
      `<input type="radio" name="course" id="c-${c.id}" value="${c.id}"><label for="c-${c.id}"><b>${c.name}</b><small>${c.level}</small><span>${c.text}</span><time id="best-${c.id}"></time></label>`).join(''))
    el('pause').innerHTML = ICON.pause
    for (const a of ANIMALS) {
      // กล่องกว้างเท่าเส้นทาง จึงเลื่อนเป็น % ได้โดยไม่ต้องอ่านขนาดจอทุกเฟรม
      const dot = document.createElement('span')
      dot.append(Object.assign(new Image(), { src: faces[a.id], alt: '' }))
      el('route').append(dot)
      this.dots.set(a.id, dot)
    }
  }

  show(screen: Screen): void {
    el('boot').hidden = true
    el('menu').hidden = screen !== 'menu'
    el('hud').hidden = screen === 'menu' || screen === 'result'
    el('paused').hidden = screen !== 'paused'
    el('result').hidden = screen !== 'result'
    document.body.classList.toggle('racing', screen === 'race')
  }

  menu(s: Saved): void {
    const a = animal(s.animal)
    const team = teamColor(a.id)
    document.documentElement.style.setProperty('--team', team)
    document.documentElement.style.setProperty('--on-team', inkOn(team))
    el<HTMLInputElement>(`a-${s.animal}`).checked = true
    el<HTMLInputElement>(`c-${s.course}`).checked = true
    el<HTMLInputElement>(`d-${s.difficulty}`).checked = true
    el('bib').textContent = String(a.bib)
    el('name').textContent = `${a.name} (${a.species})`
    el('line').textContent = a.line
    el('stats').innerHTML = STATS.map(([key, label]) =>
      `<dt>${label}</dt><dd role="img" aria-label="${a.stats[key]} จาก 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= a.stats[key] ? 'on' : ''}"></i>`).join('')}</dd>`).join('')
    el('power').innerHTML = `<b>${a.skill.name}</b>${a.skill.text}`
    for (const c of COURSES) {
      const best = s.best[c.id]
      const time = el(`best-${c.id}`)
      time.textContent = best ? `ดีที่สุด ${clock(best.time)}` : 'ยังไม่เคยวิ่ง'
      time.classList.toggle('has', best !== undefined)
    }
    this.mute(s.sound)
  }
  mute(on: boolean): void {
    const b = el('mute')
    b.innerHTML = on ? ICON.on : ICON.off
    b.setAttribute('aria-label', on ? 'ปิดเสียง' : 'เปิดเสียง')
  }

  startRace(me: Runner): void {
    this.lastPlace = 0
    const team = teamColor(me.animal.id)
    document.documentElement.style.setProperty('--team', team)
    el('skill').querySelector<HTMLElement>('.face')?.style.setProperty('background-image', `url(${this.faces[me.animal.id]})`)
    const label = el('skill').querySelector('small')
    if (label) label.textContent = me.animal.skill.name
    for (const [id, dot] of this.dots) dot.classList.toggle('me', id === me.animal.id)
    el('call').className = ''
    el('toast').className = ''
  }

  hud(race: Race, me: Runner): void {
    const place = race.ranking().indexOf(me) + 1
    if (place !== this.lastPlace) {
      const box = el('place')
      const number = box.querySelector('b')
      if (number) number.textContent = String(place)
      box.classList.remove('up')
      if (this.lastPlace && place < this.lastPlace) {
        void box.offsetWidth
        box.classList.add('up')
      }
      this.lastPlace = place
    }
    el('time').textContent = clock(me.finish ?? Math.max(0, race.time))
    for (const r of race.runners) {
      const dot = this.dots.get(r.animal.id)
      if (dot) dot.style.transform = `translateX(${(Math.min(1, r.s / race.course.length) * 100).toFixed(2)}%)`
    }
    const done = el('route').querySelector('i')
    if (done) done.style.transform = `scaleX(${Math.min(1, me.s / race.course.length)})`
    const energy = el('energy')
    energy.classList.toggle('tired', me.tired)
    energy.classList.toggle('low', !me.tired && me.stamina < 30)
    const bar = energy.querySelector('i')
    if (bar) bar.style.transform = `scaleX(${me.stamina / 100})`
    const skill = el('skill')
    skill.style.setProperty('--fill', (me.skillTime > 0 ? me.skillTime / me.animal.skill.seconds : me.gauge / 100).toFixed(2))
    skill.classList.toggle('ready', me.gauge >= 100)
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
  toast(id: AnimalId, text: string): void {
    const box = el('toast')
    box.className = ''
    void box.offsetWidth
    box.replaceChildren(Object.assign(new Image(), { src: this.faces[id], alt: '' }), text)
    box.className = 'show'
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (box.className = ''), 2000)
  }
  tip(html: string | null): void {
    const box = el('tip')
    box.hidden = html === null
    if (html) box.innerHTML = html
  }

  result(race: Race, me: Runner, record: { best: number; fresh: boolean }, next: CourseId): void {
    const order = race.ranking()
    const place = order.indexOf(me) + 1
    el('result-title').textContent = place === 1 ? 'ชนะเลิศ!' : `เข้าที่ ${place}`
    const note = el('result-note')
    note.replaceChildren(`${courseInfo(race.course.info.id).name} ${clock(me.finish ?? 0)} `)
    if (record.fresh) note.append(Object.assign(document.createElement('b'), { textContent: 'สถิติใหม่' }))
    else note.append(`(ดีที่สุด ${clock(record.best)})`)
    el('table').innerHTML = order.map((r, i) =>
      `<li class="${r === me ? 'me' : ''}"><span>${i + 1}</span><img src="${this.faces[r.animal.id]}" alt=""><span>${r.animal.name} (${r.animal.species})</span><time>${clock(r.finish ?? 0)}</time></li>`).join('')
    el('next').textContent = `ไป${courseInfo(next).name}`
  }
}
