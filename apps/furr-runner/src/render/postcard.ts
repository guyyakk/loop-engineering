import type { CourseId } from '../core/course'
import { makeRng } from '../core/rng'
import { THEMES } from './theme'

const W = 264
const H = 120
const LAND = 70

type Pen = CanvasRenderingContext2D
const shape = (g: Pen, color: string, points: readonly (readonly [number, number])[]): void => {
  g.fillStyle = color
  g.beginPath()
  points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y))
  g.fill()
}
const dot = (g: Pen, color: string, x: number, y: number, rx: number, ry = rx): void => {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, 7)
  g.fill()
}
const palm = (g: Pen, x: number, y: number, size: number, lean: number, leaf: string): void => {
  g.strokeStyle = '#9a7348'
  g.lineWidth = 5 * size
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(x + lean * 0.2, y - 26 * size, x + lean, y - 46 * size)
  g.stroke()
  g.strokeStyle = leaf
  g.lineWidth = 7 * size
  for (const [dx, dy] of [[-24, 8], [-20, -8], [-4, -17], [14, -13], [25, 2], [18, 14], [-12, 16]] as const) {
    g.beginPath()
    g.moveTo(x + lean, y - 46 * size)
    g.quadraticCurveTo(x + lean + dx * size * 0.6, y + (dy * 1.1 - 50) * size, x + lean + dx * size, y + (dy - 40) * size)
    g.stroke()
  }
}
const pine = (g: Pen, x: number, y: number, size: number, green: string, cap?: string): void => {
  for (let i = 0; i < 3; i++) {
    const [wide, top] = [(22 - i * 5) * size, y - (30 + i * 15) * size]
    shape(g, green, [[x - wide, top + 26 * size], [x, top], [x + wide, top + 26 * size]])
    if (cap) shape(g, cap, [[x - wide * 0.55, top + 14 * size], [x, top], [x + wide * 0.55, top + 14 * size]])
  }
}

/** ของเด่นของแต่ละที่ วาดทับทุ่งกับฟ้า แล้วถนนทับอีกที */
const SIGHTS: Record<CourseId, (g: Pen) => void> = {
  rice: (g) => {
    palm(g, 40, 92, 0.95, 4, '#3f8f4a')
    palm(g, 214, 88, 0.8, -4, '#57a84f')
    palm(g, 246, 98, 1.05, 3, '#3f8f4a')
    shape(g, '#d98b45', [[70, 84], [92, 62], [114, 84]])
    g.fillStyle = '#8b5a34'
    g.fillRect(78, 83, 28, 11)
  },
  beach: (g) => {
    g.fillStyle = '#2bb8d0'
    g.fillRect(0, LAND - 4, W, 20)
    shape(g, '#2bb8d0', [[0, LAND], [118, LAND], [40, H], [0, H]])
    shape(g, '#ffffff', [[118, LAND + 4], [126, LAND + 4], [54, H], [40, H]])
    for (const [x, w, h] of [[34, 13, 34], [56, 18, 48], [98, 10, 24]] as const) {
      dot(g, '#5f9f8c', x, LAND - 2, w, h)
      g.fillStyle = '#2bb8d0'
      g.fillRect(x - w, LAND - 3, w * 2, h)
    }
    palm(g, 218, 106, 1.25, 12, '#3f9f54')
    shape(g, '#ff6b57', [[164, 84], [186, 66], [208, 84]])
  },
  fair: (g) => {
    g.strokeStyle = '#ff8fbf'
    g.lineWidth = 4
    g.beginPath()
    g.arc(204, 48, 34, 0, 7)
    g.stroke()
    for (let i = 0; i < 8; i++) {
      const [dx, dy] = [Math.cos(i * 0.785) * 34, Math.sin(i * 0.785) * 34]
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(204, 48)
      g.lineTo(204 + dx, 48 + dy)
      g.stroke()
      dot(g, ['#ffd23f', '#38d0ff', '#ff4f8b', '#8fe67a'][i % 4], 204 + dx, 48 + dy, 6)
    }
    for (const [x, c] of [[16, '#ff4f8b'], [58, '#38b6ff']] as const) {
      g.fillStyle = '#fff0c4'
      g.fillRect(x, 72, 32, 20)
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#ffffff' : c
        g.fillRect(x - 4 + i * 10, 62, 10, 12)
      }
    }
    for (let i = 0; i < 11; i++) dot(g, ['#fff0b0', '#ff8fbf', '#8fe6ff'][i % 3], i * 27 - 2, 16 + Math.sin(i * 1.57) * 7, 4)
  },
  snow: (g) => {
    pine(g, 34, 98, 1.05, '#38807a', '#ffffff')
    pine(g, 74, 88, 0.7, '#439088', '#ffffff')
    pine(g, 232, 98, 1.1, '#38807a', '#ffffff')
    dot(g, '#ffffff', 190, 90, 13)
    dot(g, '#ffffff', 190, 71, 9)
    g.fillStyle = '#3a3350'
    g.fillRect(180, 60, 20, 4)
    g.fillRect(184, 48, 12, 13)
    dot(g, '#ff8a2e', 187, 72, 3, 2)
    for (let i = 0; i < 26; i++) dot(g, '#ffffff', (i * 61) % W, (i * 37) % 92, 1.6 + (i % 3) * 0.6)
  },
  mist: (g) => {
    shape(g, '#5f9f78', [[150, H], [264, 40], [264, H]])
    pine(g, 226, 74, 0.7, '#3f7f68')
    pine(g, 248, 64, 0.75, '#4d8f74')
    for (const [x, y, r] of [[34, 62, 20], [52, 70, 16], [18, 74, 15], [40, 78, 14]] as const) dot(g, '#ffb3cf', x, y, r)
    dot(g, '#ffd3e2', 30, 58, 10)
    g.fillStyle = '#7a5348'
    g.fillRect(32, 86, 6, 22)
    for (const [x, y, r] of [[96, 78, 26], [130, 82, 20], [70, 98, 24], [8, 104, 22]] as const) dot(g, '#ffffffd9', x, y, r, r * 0.34)
  },
  city: (g) => {
    for (const [x, w, h, c] of [[2, 34, 84, '#8f79bd'], [40, 26, 56, '#b78bc4'], [70, 22, 38, '#e39aa8'], [174, 24, 44, '#e39aa8'], [200, 28, 72, '#a583c4'], [232, 32, 94, '#7d6ab3']] as const) {
      g.fillStyle = c
      g.fillRect(x, 96 - h, w, h + 24)
      for (let y = 102 - h; y < 98; y += 11) for (let i = 0; i < Math.floor(w / 9); i++) {
        g.fillStyle = (i * 7 + y * 3 + x) % 5 < 2 ? '#ffe08a' : '#4a3a78'
        g.fillRect(x + 4 + i * 9, y, 5, 6)
      }
    }
  },
}

/** ภาพเล็กของด่าน วาดจากสีชุดเดียวกับฉากจริง */
export function postcard(id: CourseId): string {
  const { sky, disc, ridges, fields, road, night, skyline, clouds } = THEMES[id]
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return ''
  const rng = makeRng(id.length * 31)
  const air = g.createLinearGradient(0, 0, 0, LAND)
  sky.forEach((c, i) => air.addColorStop([0, 0.62, 1][i], c))
  g.fillStyle = air
  g.fillRect(0, 0, W, H)
  if (night) for (let i = 0; i < 26; i++) dot(g, '#ffffff', rng() * W, rng() * 48, 0.8 + rng())
  dot(g, disc.color, 132, id === 'city' ? 54 : 24, disc.size / 4)
  if (!night && skyline !== 'towers') for (const [x, y, r] of [[62, 24, 11], [76, 20, 14], [92, 25, 10], [176, 34, 9], [188, 31, 11]] as const) dot(g, clouds[1], x, y, r, r * 0.62)
  if (skyline === 'hills') ridges.forEach((c, i) => {
    g.fillStyle = c
    g.beginPath()
    g.moveTo(0, H)
    for (let x = 0; x <= W; x += 6) g.lineTo(x, LAND - 22 + i * 9 + Math.sin(x / (30 - i * 5) + i * 2 + id.length) * 7)
    g.lineTo(W, H)
    g.fill()
  })
  g.fillStyle = fields[0]
  g.fillRect(0, LAND, W, H)
  SIGHTS[id](g)
  shape(g, road.edge, [[126, LAND + 2], [140, LAND + 2], [206, H], [60, H]])
  shape(g, road.base, [[127, LAND + 2], [139, LAND + 2], [194, H], [72, H]])
  shape(g, road.light, [[132, LAND + 2], [134, LAND + 2], [142, H], [124, H]])
  return canvas.toDataURL('image/png')
}
