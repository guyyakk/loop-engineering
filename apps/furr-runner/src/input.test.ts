import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCourse } from './core/course'
import { COUNTDOWN, Race } from './core/race'
import { STEP } from './core/runner'
import { Controls } from './input'

/** ส่วนของหน้าเว็บเท่าที่ Controls ใช้ เพราะ test รันใน Node ที่ไม่มีหน้าเว็บ */
class Box extends EventTarget {
  hidden = true
  clientWidth = 1000
  style = { translate: '', setProperty: () => undefined }
  classList = { add: () => undefined, remove: () => undefined }
  setPointerCapture = () => undefined
  getBoundingClientRect = () => ({ left: 800, top: 500, width: 100, height: 100 })
}
const box = () => new Box() as unknown as HTMLElement
const fire = (target: EventTarget, type: string, detail: object) => target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), detail))

let page: EventTarget
let pad: HTMLElement
let button: HTMLElement
let dash: HTMLElement
let controls: Controls
let race: Race

const press = (code: string, repeat = false) => fire(page, 'keydown', { code, repeat })
const letGo = (code: string) => fire(page, 'keyup', { code })
const touch = (target: HTMLElement, pointerId: number, clientX = 0) => fire(target, 'pointerdown', { pointerId, clientX, clientY: 0, pointerType: 'touch' })
const slide = (target: HTMLElement, pointerId: number, clientX: number) => fire(target, 'pointermove', { pointerId, clientX, clientY: 550 })
const lift = (target: HTMLElement, pointerId: number) => fire(target, 'pointerup', { pointerId })
/** เดินเกมด้วยปุ่มที่กดอยู่ แล้วบอกว่ากระโดดจังหวะไหนไปบ้าง */
const play = (seconds: number): string[] => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) race.step(controls.read())
  return race.events.splice(0).map((e) => e.kind).filter((kind) => kind.startsWith('jump'))
}

beforeEach(() => {
  page = new EventTarget()
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', { querySelectorAll: () => [] })
  pad = box()
  button = box()
  dash = box()
  controls = new Controls(pad, box(), [[button, 'jump'], [dash, 'dash'], [box(), 'rage']])
  controls.active = true
  const course = { ...buildCourse('rice'), obstacles: [], zones: [], gaps: [], stars: [], boxes: [] }
  race = new Race({ course, player: 'cat', field: ['cat'], difficulty: 'normal', seed: 1 })
})
afterEach(() => vi.unstubAllGlobals())

describe('กดกระโดด', () => {
  it.each(['ArrowUp', 'KeyW'])('Space ได้ผลทั้งสองจังหวะแม้กด %s ค้างไว้ตั้งแต่นับถอยหลัง', (held) => {
    press(held)
    play(COUNTDOWN + 0.2)
    press('Space')
    expect(play(0.1)).toEqual(['jump'])
    letGo('Space')
    press('Space')
    expect(play(0.1)).toEqual(['jump2'])
  })
  it('นิ้วที่พักอยู่ครึ่งขวาของจอไม่บังปุ่ม และนิ้วบนปุ่มไม่บังการแตะจอ', () => {
    touch(pad, 1, 800)
    play(COUNTDOWN + 0.2)
    touch(button, 2)
    expect(play(1.5)).toEqual(['jump'])
    lift(pad, 1)
    touch(pad, 3, 800)
    expect(play(0.1)).toEqual(['jump'])
  })
  it('เลื่อนนิ้วจากปุ่มแดชมาปุ่มกระโดดโดยไม่ยกก็กระโดด และแดชยังค้างอยู่', () => {
    play(COUNTDOWN + 0.2)
    touch(dash, 1)
    slide(dash, 1, 770)
    expect(play(0.1)).toEqual([])
    slide(dash, 1, 850)
    slide(dash, 1, 855)
    expect(play(0.1)).toEqual(['jump'])
    expect(controls.read().dash).toBe(true)
    slide(dash, 1, 770)
    slide(dash, 1, 850)
    expect(play(0.1)).toEqual(['jump2'])
  })
  it('กดค้างกระโดดครั้งเดียว ไม่เด้งเองเมื่อลงพื้น', () => {
    play(COUNTDOWN + 0.2)
    press('Space')
    const jumps = play(0.5)
    for (let i = 0; i < 40; i++) {
      press('Space', true)
      jumps.push(...play(0.05))
    }
    expect(jumps).toEqual(['jump'])
  })
})

describe('วิ่งทุกทิศ', () => {
  it('ปุ่มลูกศรและ WASD สั่งหน้า หลัง และเฉียง ปล่อยแล้วเป็นศูนย์', () => {
    press('ArrowUp')
    press('KeyD')
    expect(controls.read()).toMatchObject({ move: 1, steer: 1 })
    letGo('ArrowUp')
    letGo('KeyD')
    press('KeyS')
    expect(controls.read()).toMatchObject({ move: -1, steer: 0 })
    letGo('KeyS')
    expect(controls.read()).toMatchObject({ move: 0, steer: 0 })
  })
  it('ก้านบนจอไปทางที่ลาก สวนกลับได้ทันที และหยุดเมื่อยกนิ้ว', () => {
    const drag = (clientX: number, clientY: number) => fire(pad, 'pointermove', { pointerId: 1, clientX, clientY })
    touch(pad, 1, 200)
    drag(200, -90)
    expect(controls.read()).toMatchObject({ move: 1, steer: 0 })
    drag(200, -26)
    expect(controls.read().move).toBe(-1)
    drag(260, -55)
    expect(controls.read()).toMatchObject({ move: 0, steer: 1 })
    lift(pad, 1)
    expect(controls.read()).toMatchObject({ move: 0, steer: 0 })
  })
  it('วางสองนิ้วบนครึ่งซ้าย นิ้วที่แตะทีหลังเป็นคนสั่ง นิ้วเก่าขยับหรือยกก็ไม่กวน', () => {
    const drag = (pointerId: number, clientX: number, clientY: number) => fire(pad, 'pointermove', { pointerId, clientX, clientY })
    touch(pad, 1, 100)
    touch(pad, 2, 300)
    drag(2, 300, -90)
    drag(1, 100, 90)
    expect(controls.read()).toMatchObject({ move: 1, steer: 0 })
    lift(pad, 1)
    expect(controls.read()).toMatchObject({ move: 1, steer: 0 })
    lift(pad, 2)
    expect(controls.read()).toMatchObject({ move: 0, steer: 0 })
  })
})

describe('คำสั่งอื่น', () => {
  it('แดชและเลี้ยวนับตลอดที่กดค้าง หยุดเมื่อปล่อย', () => {
    press('KeyF')
    press('ArrowRight')
    for (let i = 0; i < 3; i++) expect(controls.read()).toMatchObject({ dash: true, steer: 1 })
    letGo('KeyF')
    letGo('ArrowRight')
    expect(controls.read()).toMatchObject({ dash: false, steer: 0 })
  })
  it('แปลงร่างกดใหม่ได้แม้ปุ่มแปลงร่างอื่นค้างอยู่ และนับครั้งเดียวต่อการกด', () => {
    press('KeyX')
    controls.read()
    controls.read()
    press('KeyE')
    expect([controls.read().rage, controls.read().rage]).toEqual([true, false])
  })
})
