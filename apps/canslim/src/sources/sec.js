// EPS รายไตรมาสและรายปีจาก SEC EDGAR (XBRL companyfacts)
// SEC กำหนดให้คำขออัตโนมัติมี User-Agent ที่บอกชื่อและอีเมลผู้ติดต่อ: https://www.sec.gov/os/accessing-edgar-data

export const SEC = {
  concepts: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic'],
  forms: new Set(['10-Q', '10-Q/A', '10-K', '10-K/A']),
  quarterDays: [80, 100],
  yearDays: [350, 380],
  quarterGap: [75, 105],
  yearGap: [350, 380],
  keepQuarters: 12,
  keepYears: 6,
}

export const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json'
export const companyFactsUrl = (cik) =>
  `https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, '0')}.json`

/** รูปแบบ ticker ที่ Yahoo และ SEC ใช้: ตัวพิมพ์ใหญ่, BRK.B → BRK-B */
export const normalizeTicker = (ticker) => ticker.trim().toUpperCase().replace(/\./g, '-')

/** ticker → { cik, title } จาก company_tickers.json */
export function tickerIndex(json) {
  const index = new Map()
  for (const entry of Object.values(json ?? {})) {
    if (typeof entry?.ticker !== 'string' || !Number.isInteger(entry.cik_str)) continue
    const key = normalizeTicker(entry.ticker)
    if (!index.has(key)) index.set(key, { cik: entry.cik_str, title: entry.title ?? '' })
  }
  return index
}

const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86_400_000
const daysBetween = (start, end) => dayNumber(end) - dayNumber(start)
const nextDay = (date) => new Date((dayNumber(date) + 1) * 86_400_000).toISOString().slice(0, 10)
const within = (value, [min, max]) => value >= min && value <= max
const byEnd = (a, b) => (a.end < b.end ? -1 : a.end > b.end ? 1 : 0)
const round = (value) => Math.round(value * 10_000) / 10_000

/**
 * EPS ที่มีความยาวงวดในช่วง lengthDays หนึ่งค่าต่อวันสิ้นงวด:
 * concept ลำดับต้นชนะ แล้วเอาค่าที่ยื่นล่าสุด; หารด้วยอัตราแตกพาร์ทุกครั้งที่เกิดหลังวันยื่น
 */
function periods(facts, splits, lengthDays) {
  const gaap = facts?.facts?.['us-gaap'] ?? {}
  const byEndDate = new Map()
  SEC.concepts.forEach((concept, rank) => {
    for (const fact of gaap[concept]?.units?.['USD/shares'] ?? []) {
      if (!SEC.forms.has(fact.form) || typeof fact.val !== 'number' || !fact.start || !fact.end || !fact.filed) continue
      if (!within(daysBetween(fact.start, fact.end), lengthDays)) continue
      const current = byEndDate.get(fact.end)
      if (current && (current.rank < rank || (current.rank === rank && current.filed >= fact.filed))) continue
      byEndDate.set(fact.end, { start: fact.start, end: fact.end, filed: fact.filed, rank, concept, raw: fact.val })
    }
  })
  return [...byEndDate.values()]
    .map((period) => {
      const later = splits.filter((split) => split.date > period.filed)
      const factor = later.reduce((product, split) => product * split.ratio, 1)
      return { ...period, value: period.raw / factor, splitAdjusted: factor !== 1, derived: false }
    })
    .sort(byEnd)
}

/** ช่วงท้ายที่งวดต่อกัน (ห่างกันตาม gap) */
function latestRun(list, gap) {
  let first = list.length - 1
  while (first > 0 && within(daysBetween(list[first - 1].end, list[first].end), gap)) first--
  return list.slice(Math.max(0, first))
}

/** ไตรมาส 4 = ทั้งปี − ไตรมาส 1–3 ของปีบัญชีเดียวกัน (ต้องครบ 3 ไตรมาสที่ต่อกันตั้งแต่ต้นปี) */
function deriveFourthQuarters(quarters, years) {
  const derived = []
  for (const year of years) {
    const inside = quarters.filter(
      (quarter) => dayNumber(quarter.start) >= dayNumber(year.start) - 7 && dayNumber(quarter.end) <= dayNumber(year.end) + 7,
    )
    if (inside.some((quarter) => Math.abs(daysBetween(quarter.end, year.end)) <= 7)) continue
    if (inside.length !== 3) continue
    const [first, second, third] = inside
    const contiguous =
      Math.abs(daysBetween(year.start, first.start)) <= 7 &&
      within(daysBetween(first.end, second.end), SEC.quarterGap) &&
      within(daysBetween(second.end, third.end), SEC.quarterGap) &&
      within(daysBetween(third.end, year.end), SEC.quarterGap)
    if (!contiguous) continue
    derived.push({
      start: nextDay(third.end),
      end: year.end,
      filed: year.filed,
      concept: year.concept,
      value: year.value - first.value - second.value - third.value,
      splitAdjusted: year.splitAdjusted || inside.some((quarter) => quarter.splitAdjusted),
      derived: true,
    })
  }
  return derived
}

/**
 * EPS สำหรับข้อ C และ A จาก companyfacts
 * splits: [{ date, ratio, label }] จาก Yahoo — ใช้ปรับค่าที่ยื่นก่อนแตกพาร์
 */
export function epsSeries(facts, splits = []) {
  const years = periods(facts, splits, SEC.yearDays)
  const reported = periods(facts, splits, SEC.quarterDays)
  const quarters = [...reported, ...deriveFourthQuarters(reported, years)].sort(byEnd)
  const q = latestRun(quarters, SEC.quarterGap).slice(-SEC.keepQuarters)
  const y = latestRun(years, SEC.yearGap).slice(-SEC.keepYears)

  const notes = []
  if (q.length === 0 && y.length === 0) {
    notes.push('ไม่มี EPS จาก 10-Q/10-K ใน SEC (เช่น บริษัทต่างชาติที่ยื่น 20-F) — ข้อ C และ A เป็น ?')
    return { quarterlyEps: [], quarterEnds: [], quarterDerived: [], annualEps: [], yearEnds: [], notes }
  }
  const used = [...q, ...y]
  const concepts = [...new Set(used.map((period) => period.concept))]
  if (concepts.some((concept) => concept !== SEC.concepts[0])) notes.push(`ใช้ EPS จาก ${concepts.join(', ')}`)
  const derivedCount = q.filter((quarter) => quarter.derived).length
  if (derivedCount) notes.push(`ไตรมาส 4 คำนวณจากรายปี − 3 ไตรมาส ${derivedCount} งวด (*)`)
  const adjusted = used.filter((period) => period.splitAdjusted).length
  if (adjusted) {
    const labels = splits.map((split) => `${split.label} (${split.date})`).join(', ')
    notes.push(`ปรับ EPS ${adjusted} งวดที่ยื่นก่อนแตกพาร์ ${labels}`)
  }
  if (quarters.length > q.length && q.length < SEC.keepQuarters) notes.push(`ไตรมาสขาดช่วง ใช้เฉพาะช่วงต่อเนื่องล่าสุด ${q.length} ไตรมาส`)

  return {
    quarterlyEps: q.map((quarter) => round(quarter.value)),
    quarterEnds: q.map((quarter) => quarter.end),
    quarterDerived: q.map((quarter) => quarter.derived),
    annualEps: y.map((year) => round(year.value)),
    yearEnds: y.map((year) => year.end),
    notes,
  }
}
