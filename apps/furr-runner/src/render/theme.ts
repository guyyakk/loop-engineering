import type { CourseId } from '../core/course'

export interface Theme {
  /** ฟ้าบน กลาง และขอบฟ้า (ขอบฟ้า = สีหมอก) */
  sky: readonly [string, string, string]
  ridges: readonly string[]
  fog: readonly [near: number, far: number]
  sun: { color: string; strength: number }
  hemi: { sky: string; ground: string; strength: number }
  fields: readonly string[]
  bund: string
  soil: string
  water: string
  road: { base: string; light: string; dark: string; edge: string }
  arch: readonly string[]
  night: boolean
}

export const THEMES: Record<CourseId, Theme> = {
  rice: {
    sky: ['#2f9fe0', '#8fd6f2', '#fff1c9'],
    ridges: ['#b9dccb', '#8cc7a0', '#6bb07a'],
    fog: [70, 235],
    sun: { color: '#fff2cf', strength: 2.7 },
    hemi: { sky: '#dff4ff', ground: '#e0b070', strength: 1.75 },
    fields: ['#f4c93f', '#eebb34', '#b9cf46', '#f7d65c', '#93c247', '#e9b12c'],
    bund: '#5fa33f',
    soil: '#a85a34',
    water: '#3aa6c9',
    road: { base: '#df8a52', light: '#f0a86f', dark: '#c26d3b', edge: '#8fae3c' },
    arch: ['#ff5a36', '#ffffff', '#ffc928'],
    night: false,
  },
  fair: {
    sky: ['#0f1546', '#3b2f86', '#d0608f'],
    ridges: ['#7a3f86', '#4c2f74', '#2f2459'],
    fog: [55, 215],
    sun: { color: '#fff0de', strength: 2.3 },
    hemi: { sky: '#d6ccff', ground: '#ffb48a', strength: 1.75 },
    fields: ['#3f6f5c', '#386453', '#457a60', '#335c50'],
    bund: '#4f8765',
    soil: '#6b4256',
    water: '#3a55c4',
    road: { base: '#dba872', light: '#efc28d', dark: '#bd8757', edge: '#4b7a5c' },
    arch: ['#ff4f8b', '#ffd23f', '#38d0ff'],
    night: true,
  },
  mist: {
    sky: ['#5fa6d6', '#bfe0f0', '#ffe6df'],
    ridges: ['#d3d8ea', '#a9bfd6', '#84a8bd'],
    fog: [34, 175],
    sun: { color: '#fff0e2', strength: 2.4 },
    hemi: { sky: '#eef4ff', ground: '#a7bfa0', strength: 1.85 },
    fields: ['#6fae72', '#62a26d', '#7db97a', '#579768'],
    bund: '#8cc47e',
    soil: '#8a6f63',
    water: '#f6f3f8',
    road: { base: '#cdb8a4', light: '#e2d2c1', dark: '#a8907c', edge: '#5f9a63' },
    arch: ['#ff8fb8', '#ffffff', '#5cc7c0'],
    night: false,
  },
}
