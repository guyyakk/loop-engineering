import type { Photo } from './backup'
import {
  addAction,
  cancelCapa,
  checkCapa,
  findingText,
  linkNcr,
  nextCapaNo,
  openCapa,
  problemKey,
  saveCause,
  tickAction,
  type Capa,
} from './capa'
import { addDays, daysBetween, fromDateKey, toDateKey, type DateKey } from './dates'
import { newId } from './id'
import { DEFAULT_LISTS, type Lists } from './lists'
import {
  CLOSE_DUE_DAYS,
  DISPOSITIONS,
  cancelNcr,
  closeNcr,
  createNcr,
  decide,
  nextNcrNo,
  type DispositionKind,
  type DispositionLine,
  type Ncr,
  type NcrDraft,
  type Stage,
} from './ncr'
import { addMonths, monthDays, monthOf } from './report'

// ข้อมูลตัวอย่างสำหรับโหมดตัวอย่าง (?demo) — สร้างตามเวลาตอนนี้ทุกครั้ง จึงมีทั้งงานค้าง งานเกินกำหนด และงานที่ปิดแล้วเสมอ
// สร้างผ่านฟังก์ชันเดียวกับที่หน้าจอใช้ ประวัติจึงหน้าตาเหมือนของจริง
// มีสองส่วน: ตัวอย่างล่าสุดที่เขียนเอง (SAMPLES) และประวัติย้อนหลังประมาณ 11 เดือนที่สุ่มแบบกำหนดผลได้ (history) ให้หน้าภาพรวมมีแนวโน้มให้ดู

interface Planned {
  found: DateKey
  stage: Stage
  origin: string
  product: string
  lot: string
  defectType: string
  qty: number
  unit?: string
  description?: string
  containment?: string
  reportedBy: string
  photo?: string
  decide?: { after: number; lines: DispositionLine[]; by: string; approvedBy?: string; note?: string }
  close?: { after: number; by: string; note: string }
  cancel?: { by: string; reason: string }
}

/** ตัวอย่างล่าสุด: พบเมื่อ daysAgo วันก่อน */
type Sample = Omit<Planned, 'found'> & { daysAgo: number }

const SAMPLES: Sample[] = [
  {
    daysAgo: 24, stage: 'incoming', origin: 'บจก. สยามสตีล', product: 'แผ่นเหล็ก SPCC 1.2 มม.', lot: 'SS-2611-014',
    defectType: 'ขนาดไม่ได้ตามสเปก', qty: 40, unit: 'แผ่น', description: 'ความหนาวัดได้ 1.32 มม. เกินพิกัด ±0.08', reportedBy: 'มาลี',
    decide: { after: 1, lines: [{ kind: 'return', qty: 40 }], by: 'วิภา' },
    close: { after: 4, by: 'วิภา', note: 'ส่งคืนผู้ขายแล้ว ใบคืนสินค้า RT-118' },
  },
  {
    daysAgo: 21, stage: 'in-process', origin: 'ไลน์ปั๊ม 2', product: 'ฝาครอบ A-120', lot: 'A120-2611-03',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย', qty: 25, reportedBy: 'อนันต์', containment: 'กักแยกใส่ลังแดง',
    decide: { after: 0, lines: [{ kind: 'rework', qty: 22 }, { kind: 'scrap', qty: 3 }], by: 'วิภา' },
    close: { after: 3, by: 'วิภา', note: 'แก้ไขแล้ว ตรวจซ้ำผ่าน 22 ชิ้น ทิ้ง 3 ชิ้น' },
  },
  {
    daysAgo: 19, stage: 'final', origin: 'ไลน์ประกอบ 1', product: 'ชุดประกอบ B-45', lot: 'B45-2611-07',
    defectType: 'ประกอบผิดหรือชิ้นส่วนขาด', qty: 12, description: 'สกรูยึดฝาหลังขาด 1 ตัว', reportedBy: 'มาลี',
    decide: { after: 0, lines: [{ kind: 'rework', qty: 12 }], by: 'สมชาย' },
    close: { after: 2, by: 'วิภา', note: 'แก้ไขแล้ว ตรวจซ้ำผ่าน' },
  },
  {
    daysAgo: 17, stage: 'customer', origin: 'บจก. ไทยออโต้พาร์ท', product: 'ฝาครอบ A-120', lot: 'A120-2610-22',
    defectType: 'บุบ แตก ร้าว', qty: 6, description: 'ลูกค้าพบร้าวที่มุมขณะประกอบ', reportedBy: 'สมชาย',
    decide: { after: 1, lines: [{ kind: 'scrap', qty: 6 }], by: 'สมชาย', note: 'ส่งของทดแทนให้ลูกค้าแล้ว' },
  },
  {
    daysAgo: 15, stage: 'in-process', origin: 'ไลน์ปั๊ม 2', product: 'ฝาครอบ A-120', lot: 'A120-2611-09',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย', qty: 30, reportedBy: 'อนันต์',
    decide: { after: 0, lines: [{ kind: 'rework', qty: 30 }], by: 'วิภา' },
    close: { after: 2, by: 'วิภา', note: 'แก้ไขแล้ว ตรวจซ้ำผ่าน' },
  },
  {
    daysAgo: 12, stage: 'incoming', origin: 'หจก. พลาสติกไทย', product: 'ถุง PE 30x40', lot: 'PE-2611-88',
    defectType: 'ปนเปื้อนหรือสิ่งแปลกปลอม', qty: 2, unit: 'ม้วน', description: 'มีจุดดำในเนื้อถุง', reportedBy: 'มาลี',
    decide: { after: 1, lines: [{ kind: 'use-as-is', qty: 2 }], by: 'วิภา', approvedBy: 'ประเสริฐ', note: 'ใช้กับงานภายในเท่านั้น' },
    close: { after: 2, by: 'วิภา', note: 'ส่งใช้ตามที่อนุมัติแล้ว' },
  },
  {
    daysAgo: 10, stage: 'in-process', origin: 'ไลน์ฉีด 3', product: 'ตลับ C-9', lot: 'C9-2611-11',
    defectType: 'สีผิดหรือไม่สม่ำเสมอ', qty: 150, description: 'สีอ่อนกว่าตัวอย่างมาตรฐาน', reportedBy: 'อนันต์',
    decide: { after: 1, lines: [{ kind: 'regrade', qty: 120 }, { kind: 'scrap', qty: 30 }], by: 'สมชาย' },
  },
  {
    daysAgo: 7, stage: 'final', origin: 'ไลน์ประกอบ 1', product: 'ชุดประกอบ B-45', lot: 'B45-2611-15',
    defectType: 'ทดสอบการทำงานไม่ผ่าน', qty: 4, reportedBy: 'มาลี',
    cancel: { by: 'วิภา', reason: 'บันทึกซ้ำกับใบถัดไป' },
  },
  {
    daysAgo: 7, stage: 'final', origin: 'ไลน์ประกอบ 1', product: 'ชุดประกอบ B-45', lot: 'B45-2611-15',
    defectType: 'ทดสอบการทำงานไม่ผ่าน', qty: 4, description: 'มอเตอร์ไม่หมุนตอนทดสอบ', reportedBy: 'มาลี',
    decide: { after: 1, lines: [{ kind: 'rework', qty: 4 }], by: 'วิภา' },
  },
  {
    daysAgo: 5, stage: 'in-process', origin: 'ไลน์ปั๊ม 2', product: 'ฝาครอบ A-120', lot: 'A120-2611-21',
    defectType: 'ขนาดไม่ได้ตามสเปก', qty: 18, description: 'รูยึดเยื้อง 0.5 มม.', reportedBy: 'อนันต์', containment: 'หยุดเครื่องและกักแยก',
  },
  {
    daysAgo: 3, stage: 'incoming', origin: 'บจก. สยามสตีล', product: 'แผ่นเหล็ก SPCC 1.2 มม.', lot: 'SS-2611-031',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย', qty: 15, unit: 'แผ่น', reportedBy: 'มาลี',
  },
  {
    daysAgo: 1, stage: 'in-process', origin: 'ไลน์ฉีด 3', product: 'ตลับ C-9', lot: 'C9-2612-02',
    defectType: 'บุบ แตก ร้าว', qty: 8, reportedBy: 'อนันต์', photo: 'crack',
  },
  {
    daysAgo: 0, stage: 'final', origin: 'ไลน์ประกอบ 1', product: 'ชุดประกอบ B-45', lot: 'B45-2612-01',
    defectType: 'ฉลากหรือบรรจุภัณฑ์ผิด', qty: 60, description: 'ฉลากรุ่น B-44 ติดบนกล่อง B-45', reportedBy: 'มาลี',
    containment: 'กักแยกทั้งพาเลท ติดป้ายแดง', photo: 'label',
  },
  {
    daysAgo: 0, stage: 'in-process', origin: 'ไลน์ปั๊ม 2', product: 'ฝาครอบ A-120', lot: 'A120-2612-01',
    defectType: 'รอยขีดข่วนหรือผิวไม่สวย', qty: 9, reportedBy: 'อนันต์',
  },
]

// ---------- ประวัติย้อนหลัง ----------
// NCR ที่ปิดแล้ว (ยกเลิกบ้าง) ตั้งแต่ต้นเดือนเมื่อ 11 เดือนก่อน จนถึงวันก่อนตัวอย่างล่าสุดใบแรก
// สุ่มด้วย seed ตายตัว เปิดในวันเดียวกันได้ข้อมูลเดิมทุกครั้ง

type Weighted<T> = [T, number][]

interface Item {
  name: string
  /** ต้นเลขล็อต */
  code: string
  unit: string
  min: number
  max: number
}

const ORIGINS: Record<Stage, Weighted<string>> = {
  'in-process': [['ไลน์ปั๊ม 2', 5], ['ไลน์ฉีด 3', 3], ['ไลน์ปั๊ม 1', 2]],
  final: [['ไลน์ประกอบ 1', 7], ['ไลน์ประกอบ 2', 3]],
  incoming: [['บจก. สยามสตีล', 5], ['หจก. พลาสติกไทย', 3], ['บจก. ไทยสกรู', 2]],
  customer: [['บจก. ไทยออโต้พาร์ท', 7], ['บจก. อีสเทิร์นแอสเซมบลี', 3]],
}

const ITEMS: Record<string, Weighted<Item>> = {
  'ไลน์ปั๊ม 2': [[{ name: 'ฝาครอบ A-120', code: 'A120', unit: 'ชิ้น', min: 5, max: 40 }, 1]],
  'ไลน์ปั๊ม 1': [[{ name: 'ขายึด D-30', code: 'D30', unit: 'ชิ้น', min: 10, max: 80 }, 1]],
  'ไลน์ฉีด 3': [[{ name: 'ตลับ C-9', code: 'C9', unit: 'ชิ้น', min: 20, max: 200 }, 1]],
  'ไลน์ประกอบ 1': [[{ name: 'ชุดประกอบ B-45', code: 'B45', unit: 'ชิ้น', min: 2, max: 30 }, 1]],
  'ไลน์ประกอบ 2': [[{ name: 'ชุดประกอบ B-60', code: 'B60', unit: 'ชิ้น', min: 2, max: 20 }, 1]],
  'บจก. สยามสตีล': [[{ name: 'แผ่นเหล็ก SPCC 1.2 มม.', code: 'SS', unit: 'แผ่น', min: 5, max: 60 }, 1]],
  'หจก. พลาสติกไทย': [
    [{ name: 'ถุง PE 30x40', code: 'PE', unit: 'ม้วน', min: 1, max: 6 }, 2],
    [{ name: 'เม็ดพลาสติก PP', code: 'PP', unit: 'กก.', min: 25, max: 200 }, 1],
  ],
  'บจก. ไทยสกรู': [[{ name: 'สกรู M4x10', code: 'SC', unit: 'กล่อง', min: 1, max: 8 }, 1]],
}

/** ลูกค้าแจ้งเรื่องสินค้าของเราเอง */
const SHIPPED: Weighted<Item> = [
  [{ name: 'ฝาครอบ A-120', code: 'A120', unit: 'ชิ้น', min: 2, max: 20 }, 2],
  [{ name: 'ชุดประกอบ B-45', code: 'B45', unit: 'ชิ้น', min: 1, max: 10 }, 2],
  [{ name: 'ตลับ C-9', code: 'C9', unit: 'ชิ้น', min: 5, max: 50 }, 1],
]

const DEFECTS: Record<Stage, Weighted<string>> = {
  'in-process': [['รอยขีดข่วนหรือผิวไม่สวย', 8], ['ขนาดไม่ได้ตามสเปก', 5], ['บุบ แตก ร้าว', 3], ['สีผิดหรือไม่สม่ำเสมอ', 2], ['อื่น ๆ', 1]],
  final: [['ประกอบผิดหรือชิ้นส่วนขาด', 6], ['ทดสอบการทำงานไม่ผ่าน', 3], ['ฉลากหรือบรรจุภัณฑ์ผิด', 3], ['รอยขีดข่วนหรือผิวไม่สวย', 2]],
  incoming: [['ขนาดไม่ได้ตามสเปก', 5], ['รอยขีดข่วนหรือผิวไม่สวย', 3], ['ปนเปื้อนหรือสิ่งแปลกปลอม', 2], ['อื่น ๆ', 1]],
  customer: [['บุบ แตก ร้าว', 4], ['ประกอบผิดหรือชิ้นส่วนขาด', 3], ['รอยขีดข่วนหรือผิวไม่สวย', 3]],
}

const REPORTERS: Record<Stage, Weighted<string>> = {
  'in-process': [['อนันต์', 3], ['สมชาย', 1]],
  final: [['มาลี', 1]],
  incoming: [['มาลี', 1]],
  customer: [['สมชาย', 1]],
}

/** mulberry32: ตัวเลขสุ่มที่ออกมาเหมือนเดิมทุกครั้งเมื่อเริ่มจาก seed เดียวกัน */
function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** ตัวอย่างล่าสุดที่เก่าที่สุดพบเมื่อกี่วันก่อน — ประวัติต้องจบก่อนวันนั้น เลข NCR จึงเรียงตามวันที่บันทึก */
const OLDEST_SAMPLE = Math.max(...SAMPLES.map((s) => s.daysAgo))

function history(today: DateKey): Planned[] {
  const rand = seeded(20261203)
  const between = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
  function pick<T>(options: Weighted<T>): T {
    let r = rand() * options.reduce((sum, [, w]) => sum + w, 0)
    for (const [value, w] of options) if ((r -= w) < 0) return value
    return options[options.length - 1][0]
  }

  const start = `${addMonths(monthOf(today), -11)}-01`
  const end = addDays(today, -(OLDEST_SAMPLE + 1))
  const days: DateKey[] = []
  for (let month = monthOf(start); month <= monthOf(end); month = addMonths(month, 1)) {
    const { first, last } = monthDays(month)
    const to = last < end ? last : end
    const span = daysBetween(first, to) + 1
    // เดือนที่ไม่เต็ม (เดือนท้าย) ได้จำนวนตามสัดส่วนวัน
    const count = Math.round((between(7, 13) * span) / (daysBetween(first, last) + 1))
    for (let i = 0; i < count; i++) {
      let day = addDays(first, between(0, span - 1))
      // วันอาทิตย์โรงงานหยุด
      if (fromDateKey(day).getDay() === 0) day = addDays(day, day < to ? 1 : -1)
      days.push(day)
    }
  }

  return days.sort().map((found): Planned => {
    const stage = pick<Stage>([['in-process', 45], ['incoming', 25], ['final', 20], ['customer', 10]])
    const origin = pick(ORIGINS[stage])
    const item = pick(stage === 'customer' ? SHIPPED : ITEMS[origin])
    const qty = between(item.min, item.max)
    const defectType = pick(DEFECTS[stage])
    const base = {
      found,
      stage,
      origin,
      product: item.name,
      lot: `${item.code}-${found.slice(2, 4)}${found.slice(5, 7)}-${String(between(1, 30)).padStart(2, '0')}`,
      defectType,
      qty,
      unit: item.unit,
      reportedBy: pick(REPORTERS[stage]),
    }
    if (rand() < 0.04) return { ...base, cancel: { by: 'วิภา', reason: pick([['บันทึกซ้ำกับใบอื่น', 1], ['บันทึกผิด ของไม่ได้เสีย', 1]]) } }

    const lines = linesFor(stage, defectType, qty, rand())
    const decideAfter = pick([[0, 5], [1, 4], [2, 1], [3, 1], [5, 1]])
    // ราว 1 ใน 8 ปิดช้ากว่ากำหนด 14 วัน
    const closeAfter = rand() < 0.12 ? between(CLOSE_DUE_DAYS + 1, CLOSE_DUE_DAYS + 7) : Math.min(CLOSE_DUE_DAYS, decideAfter + between(1, 6))
    const asIs = lines.some((l) => l.kind === 'use-as-is')
    return {
      ...base,
      decide: {
        after: decideAfter,
        lines,
        by: pick([['วิภา', 3], ['สมชาย', 2]]),
        approvedBy: asIs ? 'ประเสริฐ' : undefined,
        note: stage === 'customer' ? 'ส่งของทดแทนให้ลูกค้าแล้ว' : undefined,
      },
      close: { after: closeAfter, by: 'วิภา', note: DISPOSITIONS.find((d) => d.value === lines[0].kind)?.done ?? 'ตรวจยืนยันแล้ว' },
    }
  })
}

/** การตัดสินตามที่พบ: รับเข้าส่วนใหญ่คืนผู้ขาย ระหว่างผลิตส่วนใหญ่แก้ไข สีผิดลดเกรด */
function linesFor(stage: Stage, defectType: string, qty: number, r: number): DispositionLine[] {
  const all = (kind: DispositionKind): DispositionLine[] => [{ kind, qty }]
  if (stage === 'incoming') return all(r < 0.7 ? 'return' : r < 0.85 ? 'use-as-is' : 'scrap')
  if (stage === 'customer') return all(r < 0.6 ? 'scrap' : 'rework')
  if (stage === 'final') return all(r < 0.8 ? 'rework' : 'scrap')
  if (defectType === 'สีผิดหรือไม่สม่ำเสมอ') return all(r < 0.6 ? 'regrade' : 'scrap')
  if (r < 0.6 || qty < 2) return all('rework')
  if (r < 0.85) return all('scrap')
  const scrap = Math.max(1, Math.round(qty * 0.2))
  return [
    { kind: 'rework', qty: qty - scrap },
    { kind: 'scrap', qty: scrap },
  ]
}

/** รูปตัวอย่างวาดด้วย SVG แทนรูปถ่ายจริง */
function samplePhoto(kind: string): string {
  const mark =
    kind === 'crack'
      ? '<path d="M150 70 L170 105 L158 120 L182 160" stroke="#b8322b" stroke-width="5" fill="none"/>'
      : '<rect x="110" y="80" width="100" height="50" rx="4" fill="#fff" stroke="#b8322b" stroke-width="5"/><text x="160" y="112" font-size="20" text-anchor="middle" fill="#1e1d1a">B-44</text>'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="#d9d6cf"/><rect x="60" y="40" width="200" height="160" rx="16" fill="#8a8881"/>${mark}<circle cx="160" cy="115" r="70" fill="none" stroke="#b8322b" stroke-width="4" stroke-dasharray="10 8"/><text x="12" y="228" font-size="14" fill="#5d5b55">รูปตัวอย่าง</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** เวลาในวันที่ `day` ตามเวลาเครื่อง */
function at(day: DateKey, hours: number, minutes = 0): Date {
  const d = fromDateKey(day)
  d.setHours(hours, minutes)
  return d
}

// ---------- CAPA ตัวอย่าง ----------
// ครบทุกสถานะ: ปิดแล้ว (แก้ได้ผล แล้วภายหลังเกิดซ้ำ → เตือนในหน้ารายการ CAPA), รอตรวจผล (ลูกค้าแจ้ง),
// กำลังแก้ไข (มีงานเลยกำหนด และวันนี้พบปัญหาเดิมอีกใบให้ลองผูก), หาสาเหตุ (เกินกำหนด) และยกเลิก

const SPCC_THICKNESS = problemKey({ defectType: 'ขนาดไม่ได้ตามสเปก', product: 'แผ่นเหล็ก SPCC 1.2 มม.' })

function demoCapas(ncrs: Ncr[], today: DateKey): Capa[] {
  const day = (daysAgo: number, hours: number, minutes = 0) => at(addDays(today, -daysAgo), hours, minutes)
  const after = (from: DateKey, days: number, hours: number, minutes = 0) => at(addDays(from, days), hours, minutes)
  const live = ncrs.filter((n) => n.status !== 'cancelled')
  const sample = (daysAgo: number, product: string, defectType: string) =>
    live.find((n) => n.foundOn === addDays(today, -daysAgo) && n.product === product && n.defectType === defectType)
  const capas: Capa[] = []
  const open = (ncr: Ncr, owner: string, when: Date) =>
    openCapa(
      ncr,
      owner,
      nextCapaNo(
        capas.map((c) => c.no),
        when.getFullYear(),
      ),
      when,
    )

  // ปิดแล้ว: ปัญหาจากประวัติย้อนหลังที่แก้แล้วไม่เกิดซ้ำจนตรวจผล — เลือกความหนาแผ่นเหล็ก SPCC ก่อน
  // เพราะตัวอย่างล่าสุดใบแรก (24 วันก่อน) เป็นปัญหานี้ จึงเห็นการเตือน "เกิดซ้ำหลังแก้ไข"
  const quiet = (n: Ncr) => !live.some((m) => problemKey(m) === problemKey(n) && m.foundOn > n.foundOn && m.foundOn <= addDays(n.foundOn, 38))
  const older = live.filter((n) => n.status === 'closed' && n.foundOn <= addDays(today, -63) && quiet(n)).sort((a, b) => b.foundOn.localeCompare(a.foundOn))
  const source = older.find((n) => problemKey(n) === SPCC_THICKNESS) ?? older[0]
  if (source) {
    const d = source.foundOn
    const spcc = problemKey(source) === SPCC_THICKNESS
    let capa = open(source, 'วิภา', after(d, 1, 10))
    const before = live.filter((n) => n.id !== source.id && problemKey(n) === problemKey(source) && n.foundOn >= addDays(d, -89) && n.foundOn <= d)
    for (const n of before.slice(-2)) capa = linkNcr(capa, n, after(d, 1, 10, 5))
    capa = saveCause(
      capa,
      {
        whys: spcc
          ? ['แผ่นเหล็กจากผู้ขายหนาเกินพิกัด', 'ผู้ขายเปลี่ยนม้วนเหล็กต้นทางโดยไม่ได้แจ้ง', 'ข้อตกลงคุณภาพกับผู้ขายไม่ได้กำหนดให้แจ้งการเปลี่ยนแปลงและแนบผลวัดทุกล็อต']
          : ['ของเสียหลุดไปขั้นถัดไป', 'ไม่มีจุดตรวจก่อนส่งต่อ', 'มาตรฐานงานไม่ได้กำหนดวิธีและความถี่ในการตรวจ'],
        by: 'วิภา',
      },
      after(d, 2, 14),
    )
    const [first, second] = spcc
      ? [
          { text: 'แจ้งผู้ขายแก้ไขและขอผลวัดความหนาแนบมากับทุกล็อต', owner: 'วิภา' },
          { text: 'วัดความหนา 5 จุดทุกล็อตตอนรับเข้า', owner: 'มาลี' },
        ]
      : [
          { text: 'เพิ่มจุดตรวจก่อนส่งต่อและแก้มาตรฐานงาน', owner: 'วิภา' },
          { text: 'อบรมพนักงานตามมาตรฐานงานใหม่', owner: 'สมชาย' },
        ]
    capa = addAction(capa, { ...first, due: addDays(d, 9) }, after(d, 2, 14, 10), 'demo-a1')
    capa = addAction(capa, { ...second, due: addDays(d, 9) }, after(d, 2, 14, 12), 'demo-a2')
    capa = tickAction(capa, 'demo-a1', after(d, 6, 11))
    capa = tickAction(capa, 'demo-a2', after(d, 7, 16))
    capa = checkCapa(capa, { effective: true, note: '', by: 'ประเสริฐ' }, findingText(capa, ncrs, addDays(d, 38)), after(d, 38, 10))
    capas.push(capa)
  }

  // รอตรวจผล: ลูกค้าแจ้งชิ้นงานร้าว แก้เสร็จเมื่อ 8 วันก่อน
  const complaint = sample(17, 'ฝาครอบ A-120', 'บุบ แตก ร้าว')
  if (complaint) {
    let capa = open(complaint, 'วิภา', day(16, 9, 30))
    capa = saveCause(
      capa,
      {
        whys: ['ชิ้นงานกระแทกกันระหว่างขนส่งไปลูกค้า', 'วางชิ้นงานในกล่องสองชั้นโดยไม่มีแผ่นกันกระแทก', 'มาตรฐานการบรรจุ WI-PK-03 ไม่ได้ระบุวัสดุกันกระแทกสำหรับรุ่นนี้'],
        by: 'วิภา',
      },
      day(15, 14),
    )
    capa = addAction(capa, { text: 'ใส่แผ่นกันกระแทกระหว่างชั้นในกล่อง A-120', owner: 'สมชาย', due: addDays(today, -10) }, day(15, 14, 10), 'demo-b1')
    capa = addAction(capa, { text: 'แก้ WI-PK-03 และอบรมแผนกแพ็ก', owner: 'วิภา', due: addDays(today, -8) }, day(15, 14, 12), 'demo-b2')
    capa = tickAction(capa, 'demo-b1', day(11, 16))
    capa = tickAction(capa, 'demo-b2', day(8, 15))
    capas.push(capa)
  }

  // กำลังแก้ไข: รอยขีดข่วนที่ไลน์ปั๊ม 2 เกิดซ้ำ มีงานเลยกำหนด 1 งาน
  const scratch = sample(15, 'ฝาครอบ A-120', 'รอยขีดข่วนหรือผิวไม่สวย')
  if (scratch) {
    let capa = open(scratch, 'วิภา', day(14, 10))
    const earlier = sample(21, 'ฝาครอบ A-120', 'รอยขีดข่วนหรือผิวไม่สวย')
    if (earlier) capa = linkNcr(capa, earlier, day(14, 10, 5))
    capa = saveCause(
      capa,
      {
        whys: [
          'ชิ้นงานเสียดสีกันตอนเรียงลงลัง',
          'วางชิ้นงานซ้อนกันโดยไม่มีแผ่นคั่น',
          'แผ่นคั่นหมดบ่อยและไม่มีที่เก็บสำรองข้างไลน์',
          'ไม่ได้กำหนดจำนวนแผ่นคั่นขั้นต่ำและคนเติมประจำกะ',
        ],
        by: 'วิภา',
      },
      day(12, 15),
    )
    capa = addAction(capa, { text: 'ทำชั้นเก็บแผ่นคั่นสำรองข้างไลน์ปั๊ม 2', owner: 'สมชาย', due: addDays(today, -5) }, day(12, 15, 10), 'demo-c1')
    capa = addAction(capa, { text: 'กำหนดแผ่นคั่นขั้นต่ำ 50 แผ่น ให้หัวหน้ากะเติมทุกต้นกะ', owner: 'อนันต์', due: addDays(today, -2) }, day(12, 15, 12), 'demo-c2')
    capa = addAction(capa, { text: 'อบรมพนักงานไลน์ปั๊ม 2 เรื่องการเรียงชิ้นงานลงลัง', owner: 'วิภา', due: addDays(today, 5) }, day(12, 15, 14), 'demo-c3')
    capa = tickAction(capa, 'demo-c1', day(6, 11))
    capas.push(capa)
  }

  // หาสาเหตุ: สีตลับ C-9 ผิด เปิดมา 9 วันแล้วยังไม่ได้หาสาเหตุ (เกินกำหนด 7 วัน)
  const color = sample(10, 'ตลับ C-9', 'สีผิดหรือไม่สม่ำเสมอ')
  if (color) capas.push(open(color, 'สมชาย', day(9, 11)))

  // ยกเลิก: มอเตอร์เสียจากผู้ขาย จัดการกับผู้ขายแทน
  const motor = sample(7, 'ชุดประกอบ B-45', 'ทดสอบการทำงานไม่ผ่าน')
  if (motor) {
    const capa = open(motor, 'วิภา', day(6, 10))
    capas.push(cancelCapa(capa, { by: 'วิภา', reason: 'มอเตอร์เสียจากผู้ขาย — ให้ผู้ขายแก้และส่งผลการแก้ไขมาแทน' }, day(6, 13)))
  }
  return capas
}

/** เพิ่มเมื่อเปลี่ยนชุดข้อมูลตัวอย่าง ฐานข้อมูลตัวอย่างที่เป็นชุดเก่าจะได้ชุดใหม่เองตอนเปิด ?demo — 2 = มีประวัติย้อนหลังสำหรับหน้าภาพรวม (QMS spec 2), 3 = มี CAPA (spec 3) */
export const DEMO_VERSION = 3

export function demoData(now: Date): { ncrs: Ncr[]; photos: Photo[]; capas: Capa[]; lists: Lists } {
  const today = toDateKey(now)
  const recent = SAMPLES.map(({ daysAgo, ...s }): Planned => ({ ...s, found: addDays(today, -daysAgo) }))
  // เรียงตามวันที่พบอยู่แล้ว (ประวัติจบก่อนตัวอย่างล่าสุดใบแรก) เลข NCR จึงเรียงตามเวลาที่บันทึก
  const planned = [...history(today), ...recent]
  const perDay = new Map<DateKey, number>()
  const ncrs: Ncr[] = []
  const photos: Photo[] = []
  planned.forEach((s, i) => {
    // เปิดโหมดตัวอย่างก่อน 8 โมงเช้า ใบที่พบวันนี้ต้องไม่ถูกบันทึกในอนาคต — เลื่อนมาไว้ก่อนตอนนี้ไม่กี่วินาทีตามลำดับ
    const notAfterNow = (d: Date) => new Date(Math.min(d.getTime(), now.getTime() - (planned.length - i) * 1000))
    const found = s.found
    // ใบที่พบวันเดียวกันบันทึกห่างกัน 7 นาที เริ่ม 08:30
    const nth = perDay.get(found) ?? 0
    perDay.set(found, nth + 1)
    const minute = i % 60
    const created = notAfterNow(at(found, 8, 30 + nth * 7))
    const draft: NcrDraft = {
      foundOn: found,
      stage: s.stage,
      origin: s.origin,
      product: s.product,
      lot: s.lot,
      defectType: s.defectType,
      qty: s.qty,
      unit: s.unit ?? 'ชิ้น',
      description: s.description ?? '',
      containment: s.containment ?? '',
      reportedBy: s.reportedBy,
    }
    const id = newId()
    const photo: Photo | null = s.photo ? { id: newId(), ncrId: id, dataUrl: samplePhoto(s.photo), createdAt: created.toISOString() } : null
    const no = nextNcrNo(
      ncrs.map((n) => n.no),
      created.getFullYear(),
    )
    let ncr = createNcr(draft, no, photo ? [photo.id] : [], created, id)
    if (s.decide) {
      const { after, lines, by, approvedBy, note } = s.decide
      ncr = decide(ncr, { lines, by, approvedBy: approvedBy ?? null, note: note ?? '' }, notAfterNow(at(addDays(found, after), 10, minute)))
    }
    if (s.close) ncr = closeNcr(ncr, { by: s.close.by, note: s.close.note }, notAfterNow(at(addDays(found, s.close.after), 15, minute)))
    if (s.cancel) ncr = cancelNcr(ncr, s.cancel, notAfterNow(at(found, 11, minute)))
    ncrs.push(ncr)
    if (photo) photos.push(photo)
  })
  return {
    ncrs,
    photos,
    capas: demoCapas(ncrs, today),
    lists: { ...DEFAULT_LISTS, people: ['วิภา', 'สมชาย', 'อนันต์', 'มาลี', 'ประเสริฐ'], lastStage: 'in-process' },
  }
}
