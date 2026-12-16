// เกณฑ์ C A N S L I M แบบวัดได้จากตัวเลข — แต่ละข้อคืน { status: 'pass' | 'fail' | 'unknown', value, detail }
import { growth, percentileRank, sma } from './indicators.js'
import { analyzePattern, PATTERN } from './pattern.js'

export const RULES = {
  C: { minGrowth: 0.25 },
  A: { minGrowth: 0.25, years: 3 },
  N: { maxFromHigh: 0.15, lookback: 252 },
  S: { lookback: 50 },
  L: { minRating: 80, lookback: 252 },
}

export const LETTERS = ['C', 'A', 'N', 'S', 'L', 'I', 'M']

export const LABELS = {
  C: 'กำไรไตรมาสล่าสุดโต ≥ 25% (เทียบไตรมาสเดียวกันปีก่อน)',
  A: 'กำไรรายปีโต ≥ 25% ทุกปี 3 ปีล่าสุด',
  N: 'ราคาห่างจุดสูงสุด 52 สัปดาห์ไม่เกิน 15%',
  S: 'วอลุ่มวันขึ้นมากกว่าวันลง (50 วัน)',
  L: 'Relative Strength ≥ 80 ในกลุ่มที่ตรวจ',
  I: 'กองทุนถือเพิ่มขึ้นจากไตรมาสก่อน',
  M: 'ตลาดขาขึ้น (ดัชนี > SMA50 > SMA200)',
}

const result = (status, value, detail) => ({ status, value, detail })
const pct = (value) => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}%`

/** ends: วันสิ้นไตรมาส, derived: ไตรมาสที่คำนวณจากรายปี (มีเมื่อข้อมูลมาจาก SEC) */
export function checkC(quarterlyEps, { ends, derived } = {}) {
  if (!quarterlyEps || quarterlyEps.length < 5) return result('unknown', null, 'ต้องมี EPS อย่างน้อย 5 ไตรมาส')
  const latest = quarterlyEps.at(-1)
  const yearAgo = quarterlyEps.at(-5)
  const label = (offset) => (ends ? `ไตรมาสสิ้น ${ends.at(offset)}${derived?.at(offset) ? '*' : ''} ` : '')
  const star = derived?.at(-1) || derived?.at(-5) ? ' · * ไตรมาส 4 คำนวณจากรายปี − 3 ไตรมาส' : ''
  if (latest <= 0) return result('fail', null, `EPS ${label(-1)}ไม่เป็นบวก (${latest})${star}`)
  const rate = growth(latest, yearAgo)
  if (rate === null) return result('unknown', null, `EPS ${label(-5)}ไม่เป็นบวก (${yearAgo}) วัดการโตไม่ได้${star}`)
  return result(
    rate >= RULES.C.minGrowth ? 'pass' : 'fail',
    rate,
    `EPS ${label(-5)}${yearAgo} → ${label(-1)}${latest} (${pct(rate)})${star}`,
  )
}

/** ends: วันสิ้นปีบัญชี (มีเมื่อข้อมูลมาจาก SEC) */
export function checkA(annualEps, { ends } = {}) {
  const { years, minGrowth } = RULES.A
  if (!annualEps || annualEps.length < years + 1) {
    return result('unknown', null, `ต้องมี EPS รายปีอย่างน้อย ${years + 1} ปี`)
  }
  const recent = annualEps.slice(-(years + 1))
  const recentEnds = ends?.slice(-(years + 1))
  const name = (i) => (recentEnds ? `ปีบัญชีสิ้น ${recentEnds[i]}` : `ปีที่ ${i + 1} จาก ${recent.length}`)
  const rates = []
  for (let i = 1; i < recent.length; i++) {
    const rate = growth(recent[i], recent[i - 1])
    if (rate === null) return result('fail', null, `EPS ${name(i - 1)} ไม่เป็นบวก (${recent[i - 1]}) จึงไม่โตต่อเนื่อง`)
    rates.push(rate)
  }
  const lowest = Math.min(...rates)
  const span = recentEnds ? ` (ปีบัญชีสิ้น ${recentEnds[1]} ถึง ${recentEnds.at(-1)})` : ''
  return result(lowest >= minGrowth ? 'pass' : 'fail', lowest, `โตรายปี ${rates.map(pct).join(', ')}${span}`)
}

export function checkN(bars) {
  const window = bars.slice(-RULES.N.lookback)
  const high = Math.max(...window.map((bar) => bar.high))
  const close = bars.at(-1).close
  const fromHigh = (high - close) / high
  return result(
    fromHigh <= RULES.N.maxFromHigh ? 'pass' : 'fail',
    fromHigh,
    `ต่ำกว่าจุดสูงสุด ${(fromHigh * 100).toFixed(1)}%`,
  )
}

export function checkS(bars) {
  const { lookback } = RULES.S
  if (bars.length < lookback + 1) return result('unknown', null, `ต้องมีข้อมูลอย่างน้อย ${lookback + 1} วัน`)
  let up = 0
  let down = 0
  for (let i = bars.length - lookback; i < bars.length; i++) {
    if (bars[i].close > bars[i - 1].close) up += bars[i].volume
    else if (bars[i].close < bars[i - 1].close) down += bars[i].volume
  }
  if (down === 0) return result('pass', Infinity, 'ไม่มีวันลงใน 50 วัน')
  const ratio = up / down
  return result(ratio > 1 ? 'pass' : 'fail', ratio, `วอลุ่มขึ้น/ลง ${ratio.toFixed(2)}`)
}

/** ผลตอบแทน 12 เดือน — ข้อมูลไม่ถึงปีคืน null */
export function oneYearReturn(bars) {
  const { lookback } = RULES.L
  if (bars.length < lookback + 1) return null
  return bars.at(-1).close / bars.at(-1 - lookback).close - 1
}

export function checkL(ownReturn, universeReturns) {
  if (ownReturn === null) return result('unknown', null, 'ข้อมูลราคาไม่ถึง 1 ปี')
  const rating = percentileRank(ownReturn, universeReturns.filter((value) => value !== null))
  if (rating === null) return result('unknown', null, 'ต้องมีหุ้นอย่างน้อย 2 ตัวที่มีข้อมูล 1 ปีเพื่อจัดอันดับ')
  return result(
    rating >= RULES.L.minRating ? 'pass' : 'fail',
    rating,
    `RS ${rating} (ผลตอบแทน 12 เดือน ${pct(ownReturn)})`,
  )
}

export function checkI(institutions) {
  if (!institutions || institutions.length < 2) return result('unknown', null, 'ไม่มีข้อมูลกองทุนถือ 2 ไตรมาส')
  const latest = institutions.at(-1)
  const previous = institutions.at(-2)
  return result(latest > previous ? 'pass' : 'fail', latest - previous, `กองทุนถือ ${previous} → ${latest}`)
}

export function checkM(marketBars) {
  if (!marketBars || marketBars.length < 200) return result('unknown', null, 'ต้องมีดัชนีตลาดอย่างน้อย 200 วัน')
  const closes = marketBars.map((bar) => bar.close)
  const close = closes.at(-1)
  const sma50 = sma(closes, 50)
  const sma200 = sma(closes, 200)
  const up = close > sma50 && sma50 > sma200
  return result(
    up ? 'pass' : 'fail',
    close / sma200 - 1,
    `ดัชนี ${close.toFixed(2)}, SMA50 ${sma50.toFixed(2)}, SMA200 ${sma200.toFixed(2)}`,
  )
}

/** ภาพรวม: ผ่านเมื่อไม่มีข้อใดไม่ผ่าน — ข้อที่ไม่ทราบนับแยก */
export function verdict(checks) {
  const statuses = LETTERS.map((letter) => checks[letter].status)
  const failed = LETTERS.filter((letter) => checks[letter].status === 'fail')
  const unknown = LETTERS.filter((letter) => checks[letter].status === 'unknown')
  return {
    pass: failed.length === 0,
    passed: statuses.filter((status) => status === 'pass').length,
    failed,
    unknown,
  }
}

/** ประเมินทั้งชุดข้อมูล { market?, stocks[], note?, notes?, skipped? } */
export function evaluate(data, pattern = PATTERN) {
  const market = checkM(data.market?.bars)
  const returns = data.stocks.map((stock) => oneYearReturn(stock.bars))
  const stocks = data.stocks.map((stock, index) => {
    const checks = {
      C: checkC(stock.quarterlyEps, { ends: stock.quarterEnds, derived: stock.quarterDerived }),
      A: checkA(stock.annualEps, { ends: stock.yearEnds }),
      N: checkN(stock.bars),
      S: checkS(stock.bars),
      L: checkL(returns[index], returns),
      I: checkI(stock.institutions),
      M: market,
    }
    return {
      symbol: stock.symbol,
      name: stock.name ?? '',
      bars: stock.bars,
      checks,
      verdict: verdict(checks),
      pattern: analyzePattern(stock.bars, pattern),
      notes: stock.notes ?? [],
    }
  })
  const asOf = data.stocks.map((stock) => stock.bars.at(-1).date).sort().at(-1)
  return {
    market,
    stocks,
    asOf,
    note: data.note ?? '',
    notes: [...(data.notes ?? []), ...(data.market?.notes ?? []).map((note) => `ตลาด: ${note}`)],
    skipped: data.skipped ?? [],
  }
}
