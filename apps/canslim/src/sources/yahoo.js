// ราคารายวันและวันแตกพาร์จาก Yahoo Finance chart API
// ไม่ใช่ API ทางการ: เงื่อนไขของ Yahoo ให้ใช้ส่วนตัว และรูปแบบอาจเปลี่ยนได้โดยไม่แจ้ง

export const YAHOO = {
  userAgent: 'canslim-prelim/0.1',
  years: 6, // ย้อนหลังพอให้ได้วันแตกพาร์ที่ครอบงวด EPS
  keepBars: 504, // ~2 ปี: พอสำหรับ L (253 วัน) และฐาน (≤ 360 วัน)
  partialMarginSeconds: 60,
}

export class SourceError extends Error {}

export function chartUrl(symbol, nowSeconds, years = YAHOO.years) {
  const period1 = nowSeconds - Math.round(years * 365.25 * 86_400)
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${period1}&period2=${nowSeconds}&interval=1d&events=split`
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const round = (value) => Math.round(value * 10_000) / 10_000

/** วันที่ตามเวลาของตลาด (gmtoffset เป็นวินาที) */
export function marketDate(seconds, gmtoffset = 0) {
  return new Date((seconds + gmtoffset) * 1000).toISOString().slice(0, 10)
}

/**
 * แปลงคำตอบ chart เป็น { name, bars, splits, notes }
 * - ตัดแท่งของวันที่ตลาดยังไม่ปิด (วอลุ่มยังไม่ครบ)
 * - ข้ามแถวที่ราคาเป็น null, วันซ้ำเก็บค่าหลัง, ขยาย high/low ให้ครอบ open/close, วอลุ่ม null = 0
 */
export function parseChart(json, { keepBars = YAHOO.keepBars } = {}) {
  const result = json?.chart?.result?.[0]
  if (!result) throw new SourceError(json?.chart?.error?.description ?? 'Yahoo ไม่ส่งข้อมูลกลับมา')
  const meta = result.meta ?? {}
  const timestamps = result.timestamp ?? []
  const quote = result.indicators?.quote?.[0] ?? {}
  const offset = isNumber(meta.gmtoffset) ? meta.gmtoffset : 0
  const notes = []

  const regular = meta.currentTradingPeriod?.regular
  const lastIndex = timestamps.length - 1
  const partial =
    lastIndex >= 0 &&
    isNumber(regular?.start) &&
    isNumber(regular?.end) &&
    isNumber(meta.regularMarketTime) &&
    timestamps[lastIndex] >= regular.start &&
    meta.regularMarketTime < regular.end - YAHOO.partialMarginSeconds

  const byDate = new Map()
  let skipped = 0
  let widened = 0
  let duplicates = 0
  let noVolume = 0
  timestamps.forEach((seconds, index) => {
    if (partial && index === lastIndex) return
    const [open, high, low, close] = ['open', 'high', 'low', 'close'].map((key) => quote[key]?.[index])
    if (![open, high, low, close].every(isNumber) || !isNumber(seconds)) {
      skipped++
      return
    }
    let volume = quote.volume?.[index]
    if (!isNumber(volume)) {
      volume = 0
      noVolume++
    }
    const top = Math.max(high, open, close)
    const bottom = Math.min(low, open, close)
    if (top !== high || bottom !== low) widened++
    const date = marketDate(seconds, offset)
    if (byDate.has(date)) duplicates++
    byDate.set(date, { date, open: round(open), high: round(top), low: round(bottom), close: round(close), volume })
  })

  if (partial) notes.push(`ตัดแท่ง ${marketDate(timestamps[lastIndex], offset)} เพราะตลาดยังไม่ปิด`)
  if (skipped) notes.push(`ข้ามแถวที่ไม่มีราคา ${skipped} วัน`)
  if (duplicates) notes.push(`วันซ้ำ ${duplicates} วัน (ใช้ค่าหลัง)`)
  if (widened) notes.push(`ขยาย high/low ให้ครอบราคาเปิด/ปิด ${widened} วัน`)
  if (noVolume) notes.push(`ไม่มีวอลุ่ม ${noVolume} วัน (ใส่ 0)`)

  const bars = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-keepBars)
  if (bars.length === 0) throw new SourceError('ไม่มีแท่งราคาที่ใช้ได้')

  const splits = Object.values(result.events?.splits ?? {})
    .filter((split) => isNumber(split?.date) && split.numerator > 0 && split.denominator > 0)
    .map((split) => ({
      date: marketDate(split.date, offset),
      ratio: split.numerator / split.denominator,
      label: split.splitRatio ?? `${split.numerator}:${split.denominator}`,
    }))
    .sort((a, b) => (a.date < b.date ? -1 : 1))

  return { name: meta.longName ?? meta.shortName ?? '', bars, splits, notes }
}
