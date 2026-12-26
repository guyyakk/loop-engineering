import { makeRng, type Rng } from '../core/rng'

/** หมึกเปื้อนจอ: วางเป็น % ของจอและขนาดเป็น vmin จึงบังกลางจอเท่ากันทั้งแนวตั้งและแนวนอน */
const SPOTS: readonly (readonly [x: number, y: number, size: number])[] = [
  [50, 30, 50], [27, 44, 40], [74, 41, 42], [12, 20, 30], [89, 19, 32], [49, 57, 26], [35, 16, 22], [66, 13, 24], [7, 58, 20], [94, 55, 20],
]

/** ก้อนหมึกขอบหยัก มีหยดไหลลง */
function blot(rng: Rng): string {
  const n = 13
  const ring = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const r = 62 + rng() * 30
    return [Math.cos(a) * r, Math.sin(a) * r] as const
  })
  const mid = (i: number): string => {
    const [a, b] = [ring[i % n], ring[(i + 1) % n]]
    return `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  }
  const body = `M${mid(0)}${ring.map((_, i) => { const p = ring[(i + 1) % n]; return `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(i + 1)}` }).join('')}Z`
  const drips = [-34, 4, 38].map((x) => {
    const long = 90 + rng() * 75
    const w = 7 + rng() * 5
    return `<path d="M${x - w} 30V${long.toFixed(0)}a${w.toFixed(1)} ${(w * 1.5).toFixed(1)} 0 0 0 ${(w * 2).toFixed(1)} 0V30Z"/>`
  }).join('')
  const drops = [0, 1, 2].map(() => {
    const a = rng() * Math.PI * 2
    const r = 96 + rng() * 14
    return `<circle cx="${(Math.cos(a) * r).toFixed(0)}" cy="${(Math.sin(a) * r).toFixed(0)}" r="${(5 + rng() * 7).toFixed(1)}"/>`
  }).join('')
  return `<path d="${body}"/>${drips}${drops}<path class="shine" d="M-46 -34q14 -26 42 -30"/>`
}

export function splatter(): string {
  const rng = makeRng(11)
  return SPOTS.map(([x, y, size], i) => `<svg viewBox="-115 -115 230 300" style="left:${x}%;top:${y}%;width:${size}vmin;--turn:${Math.round(rng() * 24 - 12)}deg;--late:${(i * 0.035).toFixed(2)}s">${blot(rng)}</svg>`).join('')
}
