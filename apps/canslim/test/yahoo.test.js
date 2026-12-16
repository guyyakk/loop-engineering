import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chartUrl, marketDate, parseChart, SourceError, YAHOO } from '../src/sources/yahoo.js'
import { chartJson, DAY, rowsFrom, START } from './fixtures.js'

test('chartUrl: ย้อนหลัง 6 ปี รายวัน พร้อมวันแตกพาร์ และ encode สัญลักษณ์ดัชนี', () => {
  const now = 1_800_000_000
  const url = new URL(chartUrl('^GSPC', now))
  assert.equal(url.pathname, '/v8/finance/chart/%5EGSPC')
  assert.equal(url.searchParams.get('interval'), '1d')
  assert.equal(url.searchParams.get('events'), 'split')
  assert.equal(Number(url.searchParams.get('period2')), now)
  assert.equal(now - Number(url.searchParams.get('period1')), Math.round(6 * 365.25 * DAY))
})

test('แปลงเป็นแท่งรายวันตามวันของตลาด ปัดทศนิยม 4 ตำแหน่ง และใช้ชื่อบริษัท', () => {
  const parsed = parseChart(chartJson({ rows: [[1.123456, 1.2, 1.0, 1.1, 500], ...rowsFrom([2, 3])] }))
  assert.equal(parsed.name, 'Test Inc.')
  assert.deepEqual(
    parsed.bars.map((bar) => bar.date),
    ['2025-01-06', '2025-01-07', '2025-01-08'],
  )
  assert.equal(parsed.bars[0].open, 1.1235)
  assert.equal(parsed.bars[0].volume, 500)
  assert.deepEqual(parsed.notes, [])
  // 03:00 UTC ของวันที่ 7 = 22:00 ของวันที่ 6 ที่นิวยอร์ก — ต้องใช้ gmtoffset ของตลาด
  assert.equal(marketDate(Date.UTC(2025, 0, 7, 3) / 1000, -18_000), '2025-01-06')
  const lateUtc = parseChart(chartJson({ start: Date.UTC(2025, 0, 7, 3) / 1000, rows: rowsFrom([1]) }))
  assert.equal(lateUtc.bars[0].date, '2025-01-06')
  const short = chartJson({ rows: rowsFrom([1]) })
  delete short.chart.result[0].meta.longName
  short.chart.result[0].meta.shortName = 'Short'
  assert.equal(parseChart(short).name, 'Short')
})

test('ตัดแท่งของวันที่ตลาดยังไม่ปิด แต่เก็บไว้เมื่อปิดแล้วหรือเป็นวันก่อนหน้า', () => {
  const rows = rowsFrom([1, 2, 3])
  const last = START + 2 * DAY
  const session = (marketTime, start = last) => ({
    regularMarketTime: marketTime,
    currentTradingPeriod: { regular: { start, end: start + 23_400 } },
  })
  const open = parseChart(chartJson({ rows, meta: session(last + 600) }))
  assert.deepEqual(open.bars.map((bar) => bar.close), [1, 2])
  assert.match(open.notes.join(), /ตัดแท่ง 2025-01-08 เพราะตลาดยังไม่ปิด/)

  const closed = parseChart(chartJson({ rows, meta: session(last + 23_400) }))
  assert.equal(closed.bars.length, 3)
  const nextMorning = parseChart(chartJson({ rows, meta: session(last + DAY - 3_600, last + DAY) }))
  assert.equal(nextMorning.bars.length, 3)
  const noMeta = parseChart(chartJson({ rows }))
  assert.equal(noMeta.bars.length, 3)
})

test('ข้อมูลเสีย: ข้ามแถว null, วันซ้ำใช้ค่าหลัง, ขยาย high/low, วอลุ่ม null = 0 — บอกใน notes', () => {
  const json = chartJson({
    rows: [
      [10, 11, 9, 10, 100],
      [null, null, null, null, null],
      [10, 10, 9, 10.5, 100], // ปิดเหนือ high
      [10, 11, 9, 10, null],
    ],
  })
  json.chart.result[0].timestamp.push(START + 3 * DAY + 3_600) // วันเดียวกับแถวสุดท้าย
  const quote = json.chart.result[0].indicators.quote[0]
  quote.open.push(20)
  quote.high.push(21)
  quote.low.push(19)
  quote.close.push(20)
  quote.volume.push(700)
  const parsed = parseChart(json)
  assert.deepEqual(
    parsed.bars.map((bar) => [bar.date, bar.close]),
    [
      ['2025-01-06', 10],
      ['2025-01-08', 10.5],
      ['2025-01-09', 20],
    ],
  )
  assert.equal(parsed.bars[1].high, 10.5)
  const notes = parsed.notes.join(' | ')
  assert.match(notes, /ข้ามแถวที่ไม่มีราคา 1 วัน/)
  assert.match(notes, /วันซ้ำ 1 วัน/)
  assert.match(notes, /ขยาย high\/low ให้ครอบราคาเปิด\/ปิด 1 วัน/)
  assert.match(notes, /ไม่มีวอลุ่ม 1 วัน/)
})

test('เก็บแค่ keepBars วันล่าสุด', () => {
  const parsed = parseChart(chartJson({ rows: rowsFrom(Array.from({ length: 10 }, (_, i) => i + 1)) }), { keepBars: 4 })
  assert.deepEqual(parsed.bars.map((bar) => bar.close), [7, 8, 9, 10])
  assert.equal(YAHOO.keepBars, 504)
})

test('อ่านวันแตกพาร์เรียงตามวัน', () => {
  const splits = {
    b: { date: Date.UTC(2024, 5, 10, 13, 30) / 1000, numerator: 10, denominator: 1, splitRatio: '10:1' },
    a: { date: Date.UTC(2021, 6, 20, 13, 30) / 1000, numerator: 4, denominator: 1, splitRatio: '4:1' },
    bad: { date: 1, numerator: 0, denominator: 1 },
  }
  const parsed = parseChart(chartJson({ rows: rowsFrom([1]), splits }))
  assert.deepEqual(parsed.splits, [
    { date: '2021-07-20', ratio: 4, label: '4:1' },
    { date: '2024-06-10', ratio: 10, label: '10:1' },
  ])
})

test('ไม่มีข้อมูล: โยน SourceError พร้อมข้อความของ Yahoo', () => {
  const missing = { chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } }
  assert.throws(() => parseChart(missing), (error) => error instanceof SourceError && /No data found/.test(error.message))
  assert.throws(() => parseChart({}), SourceError)
  assert.throws(() => parseChart(chartJson({ rows: [[null, null, null, null, null]] })), /ไม่มีแท่งราคา/)
})
