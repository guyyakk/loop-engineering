import type { CourseId } from '../core/course'

export interface Theme {
  /** ฟ้าบน กลาง และขอบฟ้า (ขอบฟ้า = สีหมอก) */
  sky: readonly [string, string, string]
  /** เส้นขอบฟ้าจากไกลมาใกล้ และเป็นรูปอะไร */
  ridges: readonly string[]
  skyline: 'hills' | 'isles' | 'towers'
  clouds: readonly [shade: string, light: string]
  /** ดวงอาทิตย์หรือจันทร์ up = สูงจากขอบฟ้า */
  disc: { color: string; halo: string; size: number; up: number }
  fog: readonly [near: number, far: number]
  sun: { color: string; strength: number }
  hemi: { sky: string; ground: string; strength: number }
  fields: readonly string[]
  bund: string
  soil: string
  /** พื้นไกลสุดสายตา และต่ำกว่าจุดต่ำสุดของถนนเท่าไร */
  far: readonly [color: string, drop: number]
  /** ก้นหลุม: ระดับน้ำกับความลึกของผนังเทียบกับถนน */
  pit: { water: string; foam: string; level: number; depth: number; splash: readonly string[] }
  road: { base: string; light: string; dark: string; edge: string }
  arch: readonly string[]
  /** เศษที่กระเด็นตอนของในสนามพัง */
  debris: readonly string[]
  /** มีดาว จันทร์ และไฟส่องเอง */
  night: boolean
}

const DAY = { clouds: ['#d5e8f2', '#ffffff'], disc: { color: '#fffdf0', halo: 'rgba(255,255,240,.85)', size: 44, up: 190 } } as const
const CANAL = { water: '#3aa6c9', foam: '#bfeaf2', level: -1.6, depth: 6, splash: ['#dff6ff', '#7fd0e8'] } as const
const FARM_DEBRIS = ['#efc255', '#d9914f', '#ff4b3a', '#fff6e2']

export const THEMES: Record<CourseId, Theme> = {
  rice: {
    sky: ['#2f9fe0', '#8fd6f2', '#fff1c9'],
    ridges: ['#b9dccb', '#8cc7a0', '#6bb07a'],
    skyline: 'hills',
    ...DAY,
    fog: [70, 235],
    sun: { color: '#fff2cf', strength: 2.7 },
    hemi: { sky: '#dff4ff', ground: '#e0b070', strength: 1.75 },
    fields: ['#f4c93f', '#eebb34', '#b9cf46', '#f7d65c', '#93c247', '#e9b12c'],
    bund: '#5fa33f',
    soil: '#a85a34',
    far: ['#f4c93f', 4],
    pit: CANAL,
    road: { base: '#df8a52', light: '#f0a86f', dark: '#c26d3b', edge: '#8fae3c' },
    arch: ['#ff5a36', '#ffffff', '#ffc928'],
    debris: FARM_DEBRIS,
    night: false,
  },
  fair: {
    sky: ['#0f1546', '#3b2f86', '#d0608f'],
    ridges: ['#7a3f86', '#4c2f74', '#2f2459'],
    skyline: 'hills',
    clouds: ['#5a4a9c', '#7a62b8'],
    disc: { color: '#fff3cf', halo: 'rgba(255,236,190,.55)', size: 58, up: 235 },
    fog: [55, 215],
    sun: { color: '#fff0de', strength: 2.3 },
    hemi: { sky: '#d6ccff', ground: '#ffb48a', strength: 1.75 },
    fields: ['#3f6f5c', '#386453', '#457a60', '#335c50'],
    bund: '#4f8765',
    soil: '#6b4256',
    far: ['#3f6f5c', 4],
    pit: { ...CANAL, water: '#3a55c4' },
    road: { base: '#dba872', light: '#efc28d', dark: '#bd8757', edge: '#4b7a5c' },
    arch: ['#ff4f8b', '#ffd23f', '#38d0ff'],
    debris: FARM_DEBRIS,
    night: true,
  },
  mist: {
    sky: ['#5fa6d6', '#bfe0f0', '#ffe6df'],
    ridges: ['#d3d8ea', '#a9bfd6', '#84a8bd'],
    skyline: 'hills',
    ...DAY,
    fog: [34, 175],
    sun: { color: '#fff0e2', strength: 2.4 },
    hemi: { sky: '#eef4ff', ground: '#a7bfa0', strength: 1.85 },
    fields: ['#6fae72', '#62a26d', '#7db97a', '#579768'],
    bund: '#8cc47e',
    soil: '#8a6f63',
    far: ['#ffffff', 14],
    pit: { ...CANAL, water: '#f6f3f8', foam: '#ffffff', splash: ['#ffffff'] },
    road: { base: '#cdb8a4', light: '#e2d2c1', dark: '#a8907c', edge: '#5f9a63' },
    arch: ['#ff8fb8', '#ffffff', '#5cc7c0'],
    debris: ['#8f8896', '#ac7a58', '#c4bdc8'],
    night: false,
  },
  beach: {
    sky: ['#1f8fe0', '#7fd4f5', '#e9fbf6'],
    ridges: ['#b7dfe0', '#8cc4bf', '#5f9f8c'],
    skyline: 'isles',
    ...DAY,
    fog: [80, 245],
    sun: { color: '#fff6da', strength: 2.8 },
    hemi: { sky: '#e6f8ff', ground: '#f0cf95', strength: 1.8 },
    fields: ['#f7e0a8', '#f3d796', '#fbe9bd', '#f0d08a'],
    bund: '#f6dca0',
    soil: '#d2a262',
    far: ['#2bb8d0', 0.72],
    pit: { water: '#2bb8d0', foam: '#e9fbff', level: -0.72, depth: 4, splash: ['#e9fbff', '#6fdcea'] },
    road: { base: '#c8965c', light: '#dfb079', dark: '#a97843', edge: '#f3d796' },
    arch: ['#ff6b57', '#ffffff', '#2fb4e8'],
    debris: ['#e8c37c', '#f7e0a8', '#ff6b57', '#ffffff'],
    night: false,
  },
  snow: {
    sky: ['#2f7fd0', '#9fd6f5', '#f2fbff'],
    ridges: ['#dcebf7', '#b9d5ea', '#8fb8d8'],
    skyline: 'hills',
    clouds: ['#d3e4f2', '#ffffff'],
    disc: { color: '#ffffff', halo: 'rgba(255,255,255,.9)', size: 40, up: 210 },
    fog: [48, 205],
    sun: { color: '#fff4e4', strength: 2.2 },
    hemi: { sky: '#e6f3ff', ground: '#b9cfe6', strength: 1.7 },
    fields: ['#f3f9fe', '#e8f2fa', '#ffffff', '#dfecf7'],
    bund: '#ffffff',
    soil: '#8fb4d2',
    far: ['#eaf4fb', 5],
    pit: { water: '#2f86bf', foam: '#e3f6ff', level: -1.6, depth: 6, splash: ['#ffffff', '#9fd8f5'] },
    road: { base: '#c3d6e8', light: '#d8e6f3', dark: '#a5bfd8', edge: '#ffffff' },
    arch: ['#ff4b5c', '#ffffff', '#35b6ff'],
    debris: ['#ffffff', '#cdeefc', '#a5dbf5'],
    night: false,
  },
  city: {
    sky: ['#3a2a86', '#d65a94', '#ffc07c'],
    ridges: ['#c8609a', '#8d4391', '#56307c'],
    skyline: 'towers',
    clouds: ['#c65a9a', '#ff9fae'],
    disc: { color: '#ffe9a8', halo: 'rgba(255,214,130,.8)', size: 74, up: 96 },
    fog: [62, 230],
    sun: { color: '#ffd9ae', strength: 2.5 },
    hemi: { sky: '#e9c8ff', ground: '#b98ac0', strength: 1.75 },
    fields: ['#4a3a78', '#433570', '#524180'],
    bund: '#a79fc0',
    soil: '#7a6aa6',
    far: ['#6a3f83', 24],
    pit: { water: '#392c66', foam: '#392c66', level: -19.4, depth: 20, splash: ['#ffffff', '#cbb8ff'] },
    road: { base: '#9d95b8', light: '#b0a8ca', dark: '#857da2', edge: '#ffd23f' },
    arch: ['#ffd23f', '#ff4f8b', '#38d0ff'],
    debris: ['#cfd3e2', '#8d93a8', '#ffd23f', '#3a3350'],
    night: false,
  },
}
