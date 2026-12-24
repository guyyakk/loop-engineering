import { ANIMALS, type AnimalId } from './core/animals'
import { buildCourse, COURSES, type CourseId } from './core/course'
import { Race, STEP, type Input, type RaceEvent, type Runner } from './core/race'
import type { Controls } from './input'
import type { Stage } from './render/stage'
import type { Sound } from './sound'
import { save, type Saved } from './store'
import { el, type Screen, type Ui } from './ui/ui'

const KEY_TIP = '<span><kbd>←</kbd><kbd>→</kbd> เลี้ยว</span><span><kbd>Space</kbd> กระโดด</span><span>กด <kbd>F</kbd> ค้างไว้เพื่อแดช</span><span><kbd>E</kbd> ท่าไม้ตายเมื่อเกจเต็ม</span>'
const TOUCH_TIP = '<span>ลากนิ้วครึ่งซ้ายของจอเพื่อเลี้ยว</span><span>แตะปุ่มกระโดดซ้ำกลางอากาศได้</span><span>กดแดชค้างไว้</span>'

/** ลำดับของเกม: เลือกตัว → แข่ง → ผล และเชื่อมกติกาเข้ากับภาพ เสียง และหน้าจอ */
export class Game {
  screen: Screen = 'menu'
  race: Race | null = null
  private last = 0
  private bank = 0
  private endWait = 0
  private hurried = false
  private shownAt = 0

  constructor(
    readonly state: Saved,
    private readonly stage: Stage,
    private readonly ui: Ui,
    private readonly controls: Controls,
    private readonly sound: Sound,
  ) {}

  start(): void {
    this.bind()
    this.menu()
    requestAnimationFrame((t) => this.frame(t))
  }

  private bind(): void {
    const { state, ui, sound, stage } = this
    el('cast').addEventListener('change', (e) => this.choose((e.target as HTMLInputElement).value as AnimalId))
    el('courses').addEventListener('change', (e) => {
      state.course = (e.target as HTMLInputElement).value as CourseId
      sound.play('click')
      stage.setCourse(state.course)
      sound.music(state.course, true)
      this.refresh()
    })
    el('levels').addEventListener('change', (e) => {
      state.difficulty = (e.target as HTMLInputElement).value as Saved['difficulty']
      sound.play('click')
      this.refresh()
    })
    el('card').addEventListener('submit', (e) => {
      e.preventDefault()
      this.go()
    })
    el('mute').addEventListener('click', () => {
      state.sound = sound.toggle()
      ui.mute(state.sound)
      save(state)
    })
    el('view').addEventListener('click', (e) => {
      const hit = this.screen === 'menu' ? stage.pick(e.clientX, e.clientY) : null
      if (hit) this.choose(hit)
    })
    el('pause').addEventListener('click', () => this.pause())
    el('resume').addEventListener('click', () => this.resume())
    el('retry').addEventListener('click', () => this.go())
    el('quit').addEventListener('click', () => this.menu())
    el('again').addEventListener('click', () => this.go())
    el('back').addEventListener('click', () => this.menu())
    el('next').addEventListener('click', () => {
      state.course = this.nextCourse()
      this.go()
    })
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.screen === 'race') this.pause()
        else if (this.screen === 'paused') this.resume()
      }
      const onButton = document.activeElement instanceof HTMLButtonElement
      if (this.screen === 'result' && e.code === 'Enter' && !e.repeat && !onButton && performance.now() - this.shownAt > 500) return this.go()
      // เลือกตัวละครด้วยปุ่มลูกศรได้เลยโดยไม่ต้องคลิกก่อน
      const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0
      const typing = document.activeElement?.closest('fieldset')
      if (this.screen !== 'menu' || typing) return
      if (step) {
        const at = ANIMALS.findIndex((a) => a.id === state.animal)
        this.choose(ANIMALS[(at + step + ANIMALS.length) % ANIMALS.length].id)
      } else if (e.code === 'Enter' && document.activeElement === document.body) this.go()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'race' && !this.race?.player?.finish) this.pause()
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

  private choose(id: AnimalId): void {
    this.state.animal = id
    this.sound.play('jump')
    this.stage.showLineup(id)
    this.refresh()
  }
  private refresh(): void {
    this.ui.menu(this.state)
    save(this.state)
    this.layout()
  }

  /** บอกฉาก 3 มิติว่าแผงข้อมูลบังส่วนไหนของจอ */
  private layout(): void {
    const { innerWidth: w, innerHeight: h } = window
    if (this.screen === 'race' || this.screen === 'paused') return this.stage.setInsets({ top: 0, right: 0, bottom: 0 })
    const panel = (this.screen === 'menu' ? el('card') : el('table').parentElement ?? el('table')).getBoundingClientRect()
    const beside = panel.left > w * 0.35
    const right = beside ? w - panel.left : 0
    if (this.screen === 'result') return this.stage.setInsets({ top: 0, right, bottom: beside ? 0 : h - panel.top })
    document.documentElement.style.setProperty('--card', `${Math.round(panel.height)}px`)
    const cast = el('cast').getBoundingClientRect()
    this.stage.setInsets({ top: el('logo').getBoundingClientRect().bottom, right, bottom: h - cast.top + 14 })
  }

  private nextCourse(): CourseId {
    const at = COURSES.findIndex((c) => c.id === this.state.course)
    return COURSES[(at + 1) % COURSES.length].id
  }

  private open(screen: Screen): void {
    this.screen = screen
    this.ui.show(screen)
    this.controls.active = screen === 'race'
    this.controls.release()
    this.layout()
  }

  menu(): void {
    this.race = null
    this.stage.setCourse(this.state.course)
    this.stage.showLineup(this.state.animal)
    this.sound.music(this.state.course, true)
    this.ui.tip(null)
    this.open('menu')
    this.refresh()
  }

  go(): void {
    const { state } = this
    this.sound.unlock()
    save(state)
    this.stage.setCourse(state.course)
    // ผู้เล่นอยู่กลางแถว คู่แข่งสลับที่ทุกรอบ
    const rivals = ANIMALS.map((a) => a.id).filter((id) => id !== state.animal)
    for (let i = rivals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[rivals[i], rivals[j]] = [rivals[j], rivals[i]]
    }
    rivals.splice(3, 0, state.animal)
    this.race = new Race({ course: buildCourse(state.course), player: state.animal, field: rivals, difficulty: state.difficulty, seed: Math.floor(Math.random() * 1e9) })
    this.bank = this.endWait = 0
    this.hurried = false
    this.stage.startRace(this.race)
    const me = this.race.player
    if (me) this.ui.startRace(me)
    this.sound.music(null)
    ;(document.activeElement as HTMLElement | null)?.blur()
    this.open('race')
    this.ui.tip(document.body.classList.contains('touch') ? TOUCH_TIP : KEY_TIP)
  }

  pause(): void {
    if (this.screen !== 'race' || this.endWait > 0) return
    this.sound.music(null)
    this.open('paused')
    el('resume').focus()
  }
  private resume(): void {
    this.open('race')
    if (this.race && this.race.time >= 0) this.sound.music(this.state.course)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t))
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000))
    this.last = now
    this.tick(dt)
  }

  /** เดินเกมไป dt วินาทีแล้ววาดหนึ่งภาพ */
  tick(dt: number, input?: Input): void {
    const { race } = this
    const live = this.screen === 'race' || this.screen === 'result'
    if (race && live) {
      this.bank += dt
      while (this.bank >= STEP) {
        this.bank -= STEP
        this.stage.capture()
        race.step(input ?? this.controls.read())
        const { events } = race
        race.events = []
        this.stage.react(events)
        for (const e of events) this.react(e, race)
      }
      const me = race.player
      if (me && this.screen === 'race') {
        this.ui.hud(race, me)
        if (race.time > 7) this.ui.tip(null)
        if (!this.hurried && me.s > race.course.length * 0.8) {
          this.hurried = true
          this.sound.hurry()
        }
        if (me.finish !== null) {
          this.endWait += dt
          if (this.endWait > 2.6) this.finish(race, me)
        }
      }
    }
    this.stage.render(dt, this.bank / STEP, this.screen !== 'paused')
  }

  private finish(race: Race, me: Runner): void {
    // ตัวที่ยังวิ่งไม่ถึงจำลองต่อบนสำเนา ภาพบนจอจะได้ไม่กระโดด
    const table = race.fork()
    table.finishAll()
    const mine = table.runners[me.index]
    const { best, course, animal } = this.state
    const old = best[course]
    const time = me.finish ?? 0
    const fresh = !old || time < old.time
    if (fresh) best[course] = { time, animal }
    save(this.state)
    this.ui.result(table, mine, { best: best[course]?.time ?? time, fresh }, this.nextCourse())
    this.open('result')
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
      sound.music(this.state.course)
      return ui.call('ไป!', { tone: '#7dff9b' })
    }
    const r = race.runners[e.runner]
    if (!r.human) {
      const near = Math.abs(r.s - (race.player?.s ?? 0)) < 30
      if (e.kind === 'skill' && near) {
        ui.toast(r.animal.id, `${r.animal.name} ใช้${r.animal.skill.name}`)
        if (r.animal.skill.kind === 'quake') sound.play('quake')
      }
      if (e.kind === 'smash' && near) sound.play('smash')
      return
    }
    switch (e.kind) {
      case 'jump': case 'jump2': case 'land': case 'star': case 'smash': case 'boost':
        return sound.play(e.kind)
      case 'spring':
        return sound.play('boost')
      case 'perfect':
        sound.play('boost')
        return ui.call('ออกตัวพุ่ง!', { tone: '#7fe3ff', small: true, stay: 1.1 })
      case 'stumble':
        sound.play('stumble')
        return ui.call('สะดุด!', { tone: '#ff8a75', small: true })
      case 'fall':
        sound.play('fall')
        return ui.call(race.course.info.id === 'mist' ? 'ตกเหว!' : 'ตกน้ำ!', { tone: '#7fe3ff', small: true })
      case 'ready':
        return sound.play('ready')
      case 'skill':
        sound.play(r.animal.skill.kind === 'quake' ? 'quake' : 'skill')
        return ui.call(`${r.animal.skill.name}!`, { tone: '#ffc928', small: true, stay: 1.2 })
      case 'finish':
        sound.music(null)
        sound.play(e.value <= 3 ? 'win' : 'lose')
        return ui.call(e.value === 1 ? 'ที่ 1!' : `ที่ ${e.value}`, { tone: '#ffc928', stay: 2.4 })
    }
  }
}
