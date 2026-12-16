// ตัวช่วยคำนวณพื้นฐาน ใช้ index แบบรวมปลายทั้งสองข้าง (inclusive)

/** ค่าเฉลี่ยเคลื่อนที่ของ `period` ค่าที่จบที่ index `end` — ข้อมูลไม่พอคืน null */
export function sma(values, period, end = values.length - 1) {
  if (end + 1 < period || end >= values.length) return null
  let sum = 0
  for (let i = end - period + 1; i <= end; i++) sum += values[i]
  return sum / period
}

/** อัตราโตจาก before ไป now — ฐานติดลบหรือศูนย์วัดการโตไม่ได้ คืน null */
export function growth(now, before) {
  if (!(before > 0)) return null
  return (now - before) / before
}

/** index ของค่ามากสุดในช่วง [from, to] (ถ้าเท่ากันเอาตัวแรก) */
export function argmax(values, from, to) {
  let best = from
  for (let i = from + 1; i <= to; i++) if (values[i] > values[best]) best = i
  return best
}

/** index ของค่าน้อยสุดในช่วง [from, to] (ถ้าเท่ากันเอาตัวแรก) */
export function argmin(values, from, to) {
  let best = from
  for (let i = from + 1; i <= to; i++) if (values[i] < values[best]) best = i
  return best
}

/** percentile 0–100 ของ value เทียบกับตัวอื่นใน all (นับว่ามีกี่ตัวที่ต่ำกว่า) — มีตัวเดียวคืน null */
export function percentileRank(value, all) {
  if (all.length < 2) return null
  const lower = all.filter((other) => other < value).length
  return Math.round((100 * lower) / (all.length - 1))
}
