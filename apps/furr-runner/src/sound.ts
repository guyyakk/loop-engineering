import type { CourseId } from './core/course'

export type Effect = 'count' | 'go' | 'jump' | 'jump2' | 'land' | 'stumble' | 'fall' | 'boost' | 'spring' | 'star' | 'ready' | 'rage' | 'smash' | 'quake' | 'win' | 'lose' | 'click'
  | 'bump' | 'stomp' | 'ram' | 'box' | 'use' | 'ink' | 'weight' | 'slip' | 'block' | 'stuck' | 'wear' | 'buy'

interface Tune { bpm: number; root: number; lead: OscillatorType; melody: readonly (number | null)[]; bass: readonly number[] }
const _ = null
/** บันไดเสียงห้าเสียงแบบเพลงพื้นบ้าน ตัวเลขคือลำดับขั้น (5 = ขึ้นอีกคู่แปด) หนึ่งช่อง = เขบ็ตหนึ่งชั้น */
const SCALE = [0, 2, 4, 7, 9]
const TUNES: Record<CourseId | 'lobby', Tune> = {
  lobby: {
    bpm: 116, root: 440, lead: 'triangle', bass: [0, 3, 0, 4, 3, 1, 4, 0],
    melody: [0, _, 2, _, 4, _, 3, 2, 1, _, 3, _, 2, _, _, _, 0, _, 2, _, 4, _, 5, 4, 3, _, 2, 1, 2, _, _, _,
      5, _, 4, _, 3, _, 4, _, 2, _, 3, _, 1, _, _, _, 0, 1, 2, _, 3, _, 1, _, 0, _, _, 2, 0, _, _, _],
  },
  rice: {
    bpm: 150, root: 523.25, lead: 'triangle', bass: [0, 0, 3, 3, 4, 4, 3, 0],
    melody: [4, _, 3, 4, 2, _, 1, 2, 0, _, 1, 2, 3, _, 2, _, 4, _, 5, 4, 3, _, 2, 3, 1, 2, 1, 0, 0, _, _, _,
      5, _, 5, 6, 7, _, 6, 5, 4, _, 5, 4, 3, _, 4, _, 2, _, 3, 4, 5, _, 4, 3, 2, 3, 1, 2, 0, _, _, _],
  },
  fair: {
    bpm: 166, root: 587.33, lead: 'square', bass: [0, 0, 4, 4, 3, 3, 1, 3],
    melody: [5, 5, _, 4, 5, _, 7, _, 6, 5, _, 4, 3, _, 4, _, 5, 5, _, 4, 3, _, 2, _, 3, 4, 3, 2, 0, _, _, _,
      2, _, 3, 4, _, 4, 5, _, 7, _, 6, 5, _, 4, 5, _, 4, 4, _, 3, 2, _, 3, _, 1, 2, 1, 0, 0, _, 0, _],
  },
  mist: {
    bpm: 140, root: 440, lead: 'sine', bass: [0, 3, 4, 3, 0, 3, 1, 3],
    melody: [7, _, _, 5, 6, _, 4, _, 5, _, _, 3, 4, _, _, _, 2, _, 3, _, 4, _, 5, 4, 3, _, 2, _, 0, _, _, _,
      5, _, 7, _, 8, _, 7, 6, 5, _, 6, _, 4, _, _, _, 3, _, 4, 5, 4, _, 3, 2, 1, _, 2, _, 0, _, _, _],
  },
  beach: {
    bpm: 138, root: 466.16, lead: 'triangle', bass: [0, 3, 4, 0, 1, 4, 3, 0],
    melody: [4, _, _, 5, _, 4, 3, _, 2, _, _, 3, _, 2, 0, _, 1, _, 2, _, 3, _, _, 4, 3, _, 2, _, _, _, _, _,
      5, _, _, 7, _, 5, 4, _, 5, _, 4, 3, _, _, 2, _, 3, _, 4, 3, 2, _, 1, _, 0, _, _, 2, 0, _, _, _],
  },
  snow: {
    bpm: 132, root: 659.25, lead: 'sine', bass: [0, 4, 3, 4, 0, 1, 3, 0],
    melody: [5, _, 4, _, 2, _, 4, _, 5, _, 7, _, 5, _, _, _, 4, _, 3, _, 1, _, 3, _, 4, _, _, 2, 2, _, _, _,
      7, _, 5, _, 6, _, 4, _, 5, _, 3, _, 4, _, _, _, 2, _, 4, _, 3, _, 1, _, 0, _, 1, _, 0, _, _, _],
  },
  // วนอยู่กับขั้นที่ 4 เป็นหลัก เสียงจึงออกหม่นและเร่งกว่าด่านอื่น
  city: {
    bpm: 172, root: 392, lead: 'square', bass: [4, 4, 1, 1, 3, 3, 0, 4],
    melody: [4, _, 4, 5, _, 4, _, 2, 4, _, 5, _, 7, _, 5, _, 6, _, 6, 5, _, 6, _, 4, 5, _, 4, _, 2, _, _, _,
      3, _, 3, 4, _, 3, _, 1, 3, _, 4, _, 5, _, 7, _, 9, _, 7, 5, _, 7, 5, 4, 2, _, 3, _, 4, _, _, _],
  },
}

/** ความดังรวมก่อนเข้าตัวกันเสียงแตก */
const LOUD = 1

/** เสียงทั้งหมดสังเคราะห์สดด้วย Web Audio ไม่มีไฟล์เสียง */
export class Sound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private band: GainNode | null = null
  private hiss: AudioBuffer | null = null
  private tune: Tune | null = null
  private pace = 1
  private step = 0
  private next = 0
  private timer = 0
  private readonly played = new Map<Effect, number>()

  constructor(private on: boolean) {}

  get enabled(): boolean {
    return this.on
  }
  toggle(): boolean {
    this.on = !this.on
    if (this.on) this.unlock()
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.on ? LOUD : 0, this.ctx.currentTime, 0.03)
    return this.on
  }

  /** เบราว์เซอร์ยอมให้เริ่มเสียงเฉพาะตอนผู้เล่นแตะหรือกดปุ่ม */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.master = this.ctx.createGain()
        this.master.gain.value = this.on ? LOUD : 0
        // เสียงหลายอย่างซ้อนกันได้โดยไม่แตก
        const limit = new DynamicsCompressorNode(this.ctx, { threshold: -12, knee: 8, ratio: 12, attack: 0.002, release: 0.12 })
        this.master.connect(limit).connect(this.ctx.destination)
        this.band = this.ctx.createGain()
        this.band.connect(this.master)
        this.hiss = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate)
        const data = this.hiss.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined)
    } catch {
      this.ctx = null
    }
  }

  private note(at: number, freq: number, length: number, volume: number, type: OscillatorType = 'sine', to = freq, out = this.master): void {
    const { ctx } = this
    if (!ctx || !out) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, at)
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain).connect(out)
    osc.start(at)
    osc.stop(at + length + 0.02)
  }
  private noise(at: number, length: number, volume: number, filter: BiquadFilterType, freq: number, out = this.master): void {
    const { ctx, hiss } = this
    if (!ctx || !hiss || !out) return
    const src = ctx.createBufferSource()
    src.buffer = hiss
    const f = ctx.createBiquadFilter()
    f.type = filter
    f.frequency.value = freq
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    src.connect(f).connect(gain).connect(out)
    src.start(at, Math.random() * 0.5)
    src.stop(at + length)
  }

  play(effect: Effect): void {
    const { ctx } = this
    if (!ctx || !this.on || ctx.state !== 'running') return
    const t = ctx.currentTime
    // เหตุการณ์เดียวกันหลายตัวพร้อมกัน (เช่นกระทืบล้มทั้งแถว) ดังครั้งเดียวพอ
    if (t - (this.played.get(effect) ?? -1) < 0.05) return
    this.played.set(effect, t)
    const run = (notes: readonly number[], gap: number, length: number, volume: number, type: OscillatorType): void => notes.forEach((f, i) => this.note(t + i * gap, f, length, volume, type))
    switch (effect) {
      case 'click': return this.note(t, 620, 0.07, 0.16, 'triangle', 760)
      case 'count': return this.note(t, 440, 0.22, 0.4, 'square')
      case 'go': return this.note(t, 880, 0.55, 0.42, 'square')
      case 'jump': return this.note(t, 330, 0.16, 0.3, 'triangle', 700)
      case 'jump2': return this.note(t, 500, 0.18, 0.3, 'triangle', 1100)
      case 'land': return this.noise(t, 0.09, 0.22, 'lowpass', 420)
      case 'star': return run([1318.5, 1760], 0.06, 0.16, 0.2, 'sine')
      case 'ready': return run([784, 988, 1175], 0.07, 0.2, 0.24, 'triangle')
      case 'boost':
        this.noise(t, 0.4, 0.22, 'bandpass', 1500)
        return this.note(t, 260, 0.35, 0.22, 'sawtooth', 1040)
      case 'stumble':
        this.noise(t, 0.2, 0.4, 'lowpass', 700)
        return this.note(t, 300, 0.32, 0.3, 'square', 80)
      case 'fall':
        this.noise(t + 0.6, 0.35, 0.3, 'bandpass', 900)
        return this.note(t, 950, 0.65, 0.22, 'sine', 170)
      case 'rage':
        // คำรามแล้วพุ่งขึ้น
        this.noise(t, 0.5, 0.35, 'bandpass', 520)
        this.note(t, 74, 0.55, 0.42, 'sawtooth', 190)
        return run([392, 523, 659, 784, 1047, 1319], 0.05, 0.24, 0.2, 'square')
      case 'spring':
        this.note(t, 210, 0.2, 0.32, 'sine', 820)
        return this.note(t + 0.1, 420, 0.16, 0.16, 'triangle', 1180)
      case 'bump':
        this.noise(t, 0.13, 0.5, 'lowpass', 900)
        return this.note(t, 210, 0.2, 0.36, 'square', 70)
      case 'stomp':
        this.noise(t, 0.1, 0.35, 'lowpass', 500)
        return this.note(t + 0.03, 180, 0.26, 0.4, 'triangle', 900)
      case 'ram':
        this.noise(t, 0.28, 0.5, 'lowpass', 1500)
        this.note(t, 140, 0.3, 0.4, 'sawtooth', 48)
        return this.note(t + 0.08, 500, 0.4, 0.18, 'sine', 1500)
      case 'box': return run([659, 880, 1175, 1568], 0.045, 0.13, 0.22, 'triangle')
      case 'use':
        this.noise(t, 0.2, 0.25, 'bandpass', 1100)
        return this.note(t, 380, 0.17, 0.26, 'triangle', 980)
      case 'ink':
        this.noise(t, 0.3, 0.5, 'lowpass', 480)
        return this.note(t, 320, 0.3, 0.32, 'sine', 62)
      case 'weight':
        this.note(t, 186, 0.4, 0.26, 'square', 176)
        this.note(t, 263, 0.3, 0.16, 'square', 255)
        return this.note(t, 92, 0.35, 0.45, 'sine', 40)
      case 'slip':
        this.note(t, 1250, 0.34, 0.26, 'sine', 230)
        return this.noise(t + 0.3, 0.14, 0.4, 'lowpass', 620)
      case 'block':
        this.noise(t, 0.08, 0.2, 'highpass', 3000)
        return this.note(t, 760, 0.11, 0.34, 'sine', 2100)
      case 'stuck': return run([150, 118], 0.09, 0.09, 0.26, 'square')
      case 'wear':
        this.noise(t, 0.12, 0.16, 'highpass', 1800)
        return run([784, 1175], 0.06, 0.14, 0.2, 'triangle')
      case 'buy': return run([988, 1319, 1568, 2093], 0.07, 0.2, 0.22, 'triangle')
      case 'smash': return this.noise(t, 0.3, 0.5, 'lowpass', 1300)
      case 'quake':
        this.noise(t, 0.7, 0.6, 'lowpass', 180)
        return this.note(t, 95, 0.6, 0.5, 'sine', 34)
      case 'win': return run([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 0.34, 0.3, 'square')
      case 'lose': return run([523, 494, 440, 392], 0.17, 0.36, 0.26, 'triangle')
    }
  }

  /** ในห้องเล่นเบากว่าในสนาม เรียกซ้ำด้วยเพลงเดิมเพลงเล่นต่อไม่เริ่มใหม่ */
  music(id: CourseId | 'lobby' | null): void {
    const tune = id ? TUNES[id] : null
    if (tune && tune === this.tune) return
    this.tune = tune
    this.pace = 1
    this.step = 0
    this.next = 0
    if (this.ctx && this.band) this.band.gain.setTargetAtTime(id === 'lobby' ? 0.5 : 0.8, this.ctx.currentTime, 0.1)
    if (this.tune && !this.timer) this.timer = window.setInterval(() => this.schedule(), 90)
    if (!this.tune && this.timer) {
      window.clearInterval(this.timer)
      this.timer = 0
    }
  }
  hurry(): void {
    this.pace = 1.13
  }

  private schedule(): void {
    const { ctx, tune, band } = this
    if (!ctx || !tune || !band || ctx.state !== 'running') return
    const beat = 30 / (tune.bpm * this.pace)
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05
    while (this.next < ctx.currentTime + 0.32) {
      const i = this.step % tune.melody.length
      const degree = tune.melody[i]
      const pitch = (d: number): number => tune.root * 2 ** ((SCALE[d % 5] + 12 * Math.floor(d / 5)) / 12)
      if (degree !== null) {
        this.note(this.next, pitch(degree), beat * 1.7, tune.lead === 'square' ? 0.075 : 0.17, tune.lead, undefined, band)
        this.note(this.next, pitch(degree) * 2, beat * 0.8, 0.03, 'sine', undefined, band)
      }
      const chord = tune.bass[Math.floor(i / 8) % tune.bass.length]
      if (i % 4 === 0) this.note(this.next, pitch(chord) / 4, beat * 2.6, 0.24, 'triangle', undefined, band)
      if (i % 4 === 2) this.note(this.next, pitch(chord) / 2, beat, 0.07, 'triangle', undefined, band)
      // ฉิ่ง-ฉับ และกลอง
      if (i % 4 === 2) this.noise(this.next, i % 8 === 2 ? 0.16 : 0.05, 0.07, 'highpass', 6500, band)
      if (i % 8 === 0 || i % 16 === 11) this.note(this.next, 130, 0.14, 0.3, 'sine', 52, band)
      if (i % 8 === 4) this.noise(this.next, 0.09, 0.09, 'bandpass', 1900, band)
      this.step += 1
      this.next += beat
    }
  }
}
