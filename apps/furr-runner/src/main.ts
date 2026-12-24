import './styles.css'
import { Game } from './game'
import { Controls } from './input'
import { Stage } from './render/stage'
import { Sound } from './sound'
import { load, parse } from './store'
import { el, Ui } from './ui/ui'

/** หน้า claude.ai โหลดหน้าใหม่เองเมื่อมีเวอร์ชันใหม่ ใช้ช่องนี้ฝากตัวเลือกไว้ข้ามการโหลด */
interface Hot { snapshot?: (get: () => unknown) => void; ready?: (start: (data: unknown) => void) => void; data?: unknown }
const hot = (window as { claude?: { hot?: Hot } }).claude?.hot

async function boot(kept: unknown): Promise<void> {
  // ป้ายซุ้มและเบอร์เสื้อวาดลง canvas จึงต้องรอฟอนต์ก่อน (ไม่เกิน 3 วินาที)
  const fonts = Promise.all([document.fonts.load('600 40px Mitr', 'กA1'), document.fonts.load('400 16px Mitr', 'กA1')])
  await Promise.race([fonts, new Promise((done) => setTimeout(done, 3000))]).catch(() => undefined)
  const state = kept && typeof kept === 'object' && 'animal' in kept ? parse(kept) : load()
  let stage: Stage
  try {
    stage = new Stage(el<HTMLCanvasElement>('view'))
  } catch (error) {
    console.error(error)
    el('boot').querySelector('span')!.textContent = 'เครื่องนี้เปิดภาพ 3 มิติ (WebGL) ไม่ได้ ลองเปิดด้วยเบราว์เซอร์อื่น หรือเปิดการเร่งด้วยฮาร์ดแวร์'
    return
  }
  const ui = new Ui(stage.portraits())
  const controls = new Controls(el('pad'), el('stick'), [[el('jump'), 'jump'], [el('dash'), 'dash'], [el('skill'), 'skill']])
  const game = new Game(state, stage, ui, controls, new Sound(state.sound))
  hot?.snapshot?.(() => state)
  game.start()
  if (import.meta.env.DEV) Object.assign(window, { game })
}

if (hot?.ready) hot.ready((data) => void boot(data))
else void boot(hot?.data)
