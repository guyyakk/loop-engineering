import { idle, type Input } from './core/race'

type Action = 'left' | 'right' | 'jump' | 'dash' | 'skill'

/** ใช้ตำแหน่งปุ่ม (code) ไม่ใช่ตัวอักษร จึงเล่นได้แม้แป้นพิมพ์อยู่ที่ภาษาไทย */
export const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyK: 'jump',
  KeyF: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', ArrowDown: 'dash', KeyS: 'dash', KeyJ: 'dash',
  KeyE: 'skill', KeyX: 'skill', KeyL: 'skill', Enter: 'skill',
}
/** ลากนิ้วไกลเท่านี้ (px) = เลี้ยวเต็มที่ */
const STICK = 48

export class Controls {
  private readonly keys = new Set<string>()
  private readonly touch = new Map<number, Action | 'stick'>()
  private origin = { x: 0, y: 0 }
  private pull = 0
  /** กดแล้วปล่อยเร็วกว่าหนึ่งเฟรมก็ยังนับ */
  private readonly taps = new Set<Action>()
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

    for (const [button, action] of buttons) {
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
          if (![...this.touch.values()].includes(action)) button.classList.remove('held')
        })
      }
    }
    pad.addEventListener('pointerdown', (e) => {
      if (!this.active || e.pointerType === 'mouse') return
      e.preventDefault()
      this.hold(pad, e.pointerId)
      // ครึ่งซ้ายคือก้านเลี้ยว ครึ่งขวาแตะตรงไหนก็กระโดด
      if (e.clientX > pad.clientWidth * 0.5) {
        this.touch.set(e.pointerId, 'jump')
        this.taps.add('jump')
        return
      }
      this.touch.set(e.pointerId, 'stick')
      this.origin = { x: e.clientX, y: e.clientY }
      this.drag(e.clientX)
      stick.hidden = false
      stick.style.translate = `${e.clientX}px ${e.clientY}px`
    })
    pad.addEventListener('pointermove', (e) => {
      if (this.touch.get(e.pointerId) === 'stick') this.drag(e.clientX)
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
  private drag(x: number): void {
    this.pull = Math.max(-1, Math.min(1, (x - this.origin.x) / STICK))
    // นิ้วลากเกินระยะ: เลื่อนจุดเริ่มตาม จะได้สวนกลับทันที
    if (Math.abs(x - this.origin.x) > STICK) this.origin.x = x - Math.sign(x - this.origin.x) * STICK
    this.stick.style.setProperty('--pull', `${this.pull * 34}px`)
  }
  private letGo(): void {
    this.pull = 0
    this.stick.hidden = true
  }

  release(): void {
    this.keys.clear()
    this.touch.clear()
    this.taps.clear()
    this.letGo()
    document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'))
  }

  /** อ่านค่าสำหรับหนึ่ง step แล้วล้างการแตะสั้น ๆ ที่นับไปแล้ว */
  read(): Input {
    const input = idle()
    const down = new Set<Action>(this.taps)
    this.taps.clear()
    for (const code of this.keys) down.add(KEYS[code])
    for (const action of this.touch.values()) if (action !== 'stick') down.add(action)
    input.steer = Math.max(-1, Math.min(1, (down.has('right') ? 1 : 0) - (down.has('left') ? 1 : 0) + this.pull))
    input.jump = down.has('jump')
    input.dash = down.has('dash')
    input.skill = down.has('skill')
    return input
  }
}
