import { idle, type Input } from './core/runner'

type Action = 'up' | 'down' | 'left' | 'right' | 'jump' | 'dash' | 'rage' | 'item'

/** ใช้ตำแหน่งปุ่ม (code) ไม่ใช่ตัวอักษร จึงเล่นได้แม้แป้นพิมพ์อยู่ที่ภาษาไทย */
export const KEYS: Record<string, Action> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', KeyK: 'jump',
  KeyF: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'dash',
  KeyE: 'rage', KeyX: 'rage', KeyL: 'rage', Enter: 'rage',
  KeyQ: 'item', KeyC: 'item', KeyI: 'item',
}
/** ลากนิ้วไกลเท่านี้ (px) = ไปทางนั้นเต็มที่ ขึ้นลงสั้นกว่าเพราะนิ้วโป้งเอื้อมได้น้อยกว่า */
const STICK = { x: 48, y: 32 }
/** ลากข้างล้วน ๆ นิ้วมักเอียงนิดหน่อย ไม่นับเป็นหน้าหรือหลัง */
const DEAD = 0.2

export class Controls {
  private readonly keys = new Set<string>()
  private readonly touch = new Map<number, Action | 'stick'>()
  private origin = { x: 0, y: 0 }
  /** x ขวาเป็นบวก y ไปข้างหน้าเป็นบวก */
  private pull = { x: 0, y: 0 }
  /** คำสั่งที่เพิ่งกดใหม่ กดแล้วปล่อยเร็วกว่าหนึ่งเฟรมก็ยังนับ */
  private readonly taps = new Set<Action>()
  /** นิ้วที่เลื่อนจากปุ่มอื่นมาอยู่บนปุ่มกระโดด */
  private readonly slid = new Set<number>()
  active = false

  constructor(pad: HTMLElement, private readonly stick: HTMLElement, buttons: readonly (readonly [HTMLElement, Action])[]) {
    window.addEventListener('keydown', (e) => {
      const action = KEYS[e.code]
      if (!this.active || !action || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      if (!e.repeat) this.taps.add(action)
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.release())

    const jump = buttons.find(([, action]) => action === 'jump')?.[0]
    for (const [button, action] of buttons) {
      if (jump && button !== jump) button.addEventListener('pointermove', (e) => this.slide(e, jump))
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        this.hold(button, e.pointerId)
        this.touch.set(e.pointerId, action)
        this.taps.add(action)
        button.classList.add('held')
      })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
        button.addEventListener(type, (e) => {
          this.touch.delete(e.pointerId)
          this.slid.delete(e.pointerId)
          if (![...this.touch.values()].includes(action)) button.classList.remove('held')
        })
      }
    }
    pad.addEventListener('pointerdown', (e) => {
      if (!this.active || e.pointerType === 'mouse') return
      e.preventDefault()
      this.hold(pad, e.pointerId)
      // ครึ่งซ้ายคือก้านวิ่ง ครึ่งขวาแตะตรงไหนก็กระโดด
      if (e.clientX > pad.clientWidth * 0.5) {
        this.touch.set(e.pointerId, 'jump')
        this.taps.add('jump')
        return
      }
      // นิ้วที่แตะทีหลังแทนนิ้วเก่า ฝ่ามือหรือนิ้วที่วางค้างไว้จึงไม่แย่งทิศ
      for (const [id, action] of this.touch) if (action === 'stick') this.touch.delete(id)
      this.touch.set(e.pointerId, 'stick')
      this.origin = { x: e.clientX, y: e.clientY }
      this.drag(e.clientX, e.clientY)
      stick.hidden = false
      stick.style.translate = `${e.clientX}px ${e.clientY}px`
    })
    pad.addEventListener('pointermove', (e) => {
      if (this.touch.get(e.pointerId) === 'stick') this.drag(e.clientX, e.clientY)
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      pad.addEventListener(type, (e) => {
        if (this.touch.get(e.pointerId) === 'stick') this.letGo()
        this.touch.delete(e.pointerId)
      })
    }
  }

  private hold(el: HTMLElement, id: number): void {
    try {
      el.setPointerCapture(id)
    } catch {
      // pointer หายไปแล้ว (เช่นยกนิ้วพอดี) ไม่ต้องจับ
    }
  }
  /** นิ้วโป้งที่ค้างบนปุ่มแดชเลื่อนมาถึงปุ่มกระโดดไม่มี pointerdown ใหม่ จึงต้องดูตำแหน่งนิ้วเอง แดชยังค้างต่อ */
  private slide(e: PointerEvent, jump: HTMLElement): void {
    if (!this.touch.has(e.pointerId)) return
    const b = jump.getBoundingClientRect()
    if (Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) > b.width * 0.42) this.slid.delete(e.pointerId)
    else if (!this.slid.has(e.pointerId)) {
      this.slid.add(e.pointerId)
      this.taps.add('jump')
    }
  }
  private drag(x: number, y: number): void {
    // นิ้วลากเกินระยะ: เลื่อนจุดเริ่มตาม จะได้สวนกลับทันที
    this.origin.x = Math.max(x - STICK.x, Math.min(x + STICK.x, this.origin.x))
    this.origin.y = Math.max(y - STICK.y, Math.min(y + STICK.y, this.origin.y))
    this.pull = { x: (x - this.origin.x) / STICK.x, y: (this.origin.y - y) / STICK.y }
    this.stick.style.setProperty('--pull', `${this.pull.x * 34}px ${this.pull.y * -34}px`)
  }
  private letGo(): void {
    this.pull = { x: 0, y: 0 }
    this.stick.hidden = true
  }

  release(): void {
    this.keys.clear()
    this.touch.clear()
    this.slid.clear()
    this.taps.clear()
    this.letGo()
    document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'))
  }

  /** อ่านค่าสำหรับหนึ่ง step แล้วล้างการกดที่นับไปแล้ว */
  read(): Input {
    const input = idle()
    const pressed = new Set<Action>(this.taps)
    const down = new Set<Action>(pressed)
    this.taps.clear()
    for (const code of this.keys) down.add(KEYS[code])
    for (const action of this.touch.values()) if (action !== 'stick') down.add(action)
    const axis = (plus: Action, minus: Action, pull: number): number => Math.max(-1, Math.min(1, (down.has(plus) ? 1 : 0) - (down.has(minus) ? 1 : 0) + pull))
    input.steer = axis('right', 'left', this.pull.x)
    input.move = axis('up', 'down', Math.abs(this.pull.y) < DEAD ? 0 : this.pull.y)
    input.dash = down.has('dash')
    // นับทีละครั้งที่กด ไม่ใช่ที่กดค้าง: คนที่กดปุ่มอื่นค้างหรือพักนิ้วไว้บนจอ ต้องกดกระโดดได้เสมอ
    input.jump = pressed.has('jump')
    input.rage = pressed.has('rage')
    input.item = pressed.has('item')
    return input
  }
}
