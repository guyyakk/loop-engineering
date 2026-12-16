import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkA, checkC } from '../src/canslim.js'
import { companyFactsUrl, epsSeries, normalizeTicker, tickerIndex } from '../src/sources/sec.js'
import { calendarCompany, companyFacts, EPS, fact } from './fixtures.js'

const diluted = (list) => companyFacts({ EarningsPerShareDiluted: list })

test('ไตรมาส 4 = รายปี − 3 ไตรมาส, เก็บ 12 ไตรมาสล่าสุดและรายปี', () => {
  const eps = epsSeries(diluted(calendarCompany(EPS)))
  assert.deepEqual(eps.quarterEnds, [
    '2023-12-31',
    '2024-03-31',
    '2024-06-30',
    '2024-09-30',
    '2024-12-31',
    '2025-03-31',
    '2025-06-30',
    '2025-09-30',
    '2025-12-31',
    '2026-03-31',
    '2026-06-30',
    '2026-09-30',
  ])
  assert.deepEqual(eps.quarterlyEps, [1.3, 1.3, 1.4, 1.5, 1.8, 1.7, 1.8, 2, 2.4, 2.2, 2.3, 2.6])
  assert.deepEqual(
    eps.quarterDerived,
    [true, false, false, false, true, false, false, false, true, false, false, false],
  )
  assert.deepEqual(eps.annualEps, [4.6, 6, 7.9])
  assert.deepEqual(eps.yearEnds, ['2023-12-31', '2024-12-31', '2025-12-31'])
  assert.match(eps.notes.join(), /ไตรมาส 4 คำนวณจากรายปี − 3 ไตรมาส 3 งวด/)
})

test('ใช้เฉพาะ 10-Q/10-K, ตัดงวดสะสม 6/9 เดือน, ค่าที่ยื่นล่าสุดชนะ', () => {
  const list = [
    fact('2024-01-01', '2024-03-31', 1.25, '2025-05-01'), // ตัวเปรียบเทียบใน 10-Q ปีถัดไป (ปรับย้อนหลัง)
    ...calendarCompany(EPS),
    fact('2024-01-01', '2024-03-31', 9.9, '2024-04-15'), // ยื่นก่อน — ต้องไม่ชนะ
    fact('2025-01-01', '2025-06-30', 3.5, '2025-08-01'), // 6 เดือน
    fact('2025-01-01', '2025-09-30', 5.5, '2025-11-01'), // 9 เดือน
    fact('2026-07-01', '2026-09-30', 99, '2026-12-01', '8-K'),
  ]
  const eps = epsSeries(diluted(list))
  const at = (end) => eps.quarterlyEps[eps.quarterEnds.indexOf(end)]
  assert.equal(at('2024-03-31'), 1.25)
  assert.equal(at('2024-12-31'), 1.85) // 6.0 − 1.25 − 1.4 − 1.5
  assert.equal(at('2026-09-30'), 2.6)
  assert.equal(at('2025-06-30'), 1.8)
})

test('concept: Diluted ก่อน แล้ว BasicAndDiluted, Basic — เลือกต่องวดและบอกใน notes', () => {
  const basic = calendarCompany(EPS, (value) => value + 0.1)
  const dilutedList = calendarCompany(EPS).filter((item) => item.end !== '2026-09-30')
  const mixed = epsSeries(companyFacts({ EarningsPerShareDiluted: dilutedList, EarningsPerShareBasic: basic }))
  assert.equal(mixed.quarterlyEps.at(-2), 2.3) // Diluted
  assert.equal(mixed.quarterlyEps.at(-1), 2.7) // Basic เติมงวดที่ Diluted ไม่มี
  assert.match(mixed.notes.join(), /ใช้ EPS จาก EarningsPerShareDiluted, EarningsPerShareBasic/)

  const small = epsSeries(companyFacts({ EarningsPerShareBasicAndDiluted: calendarCompany(EPS) }))
  assert.deepEqual(small.annualEps, [4.6, 6, 7.9])
  assert.match(small.notes.join(), /ใช้ EPS จาก EarningsPerShareBasicAndDiluted/)
  assert.doesNotMatch(epsSeries(diluted(calendarCompany(EPS))).notes.join(), /ใช้ EPS จาก/)
})

test('แตกพาร์: หารค่าที่ยื่นก่อนวันแตกพาร์ ค่าที่ยื่นหลังไม่แตะ', () => {
  const split = { date: '2025-06-15', ratio: 10, label: '10:1' }
  // ก่อนแตกพาร์รายงานตามจำนวนหุ้นเดิม (มากกว่า 10 เท่า); หลังแตกพาร์รายงานตามหุ้นใหม่
  const reported = calendarCompany(EPS, (value, filed) => (filed < split.date ? value : value / 10))
  const eps = epsSeries(diluted(reported), [split])
  assert.deepEqual(eps.quarterlyEps, [0.13, 0.13, 0.14, 0.15, 0.18, 0.17, 0.18, 0.2, 0.24, 0.22, 0.23, 0.26])
  assert.deepEqual(eps.annualEps, [0.46, 0.6, 0.79])
  // 6 ไตรมาสที่ยื่นก่อน 2025-06-15 หรือคำนวณจากค่าที่ยื่นก่อน (รวมไตรมาส 4 ปี 2025 ที่ใช้ไตรมาส 1 ปี 2025) + รายปี 2023, 2024
  assert.match(eps.notes.join(), /ปรับ EPS 9 งวดที่ยื่นก่อนแตกพาร์ 10:1 \(2025-06-15\)/)

  const before = epsSeries(diluted(calendarCompany(EPS)), [{ date: '2020-01-01', ratio: 4, label: '4:1' }])
  assert.deepEqual(before.annualEps, [4.6, 6, 7.9])
  assert.doesNotMatch(before.notes.join(), /แตกพาร์/)
})

test('ไม่คำนวณไตรมาส 4 เมื่อไตรมาสในปีไม่ครบ หรือมีไตรมาส 4 ที่รายงานแล้ว', () => {
  const partial = calendarCompany({ 2024: [1, 1, 1, 5] }).filter((item) => item.end !== '2024-09-30')
  const eps = epsSeries(diluted(partial))
  assert.ok(!eps.quarterDerived.includes(true))
  assert.ok(!eps.quarterEnds.includes('2024-12-31'))

  // ครบ 3 งวดแต่ไม่ต่อกัน (งวดที่ 3 ซ้อนกับงวดที่ 2) — ไม่เดาไตรมาส 4
  const overlapping = [
    fact('2024-01-01', '2024-03-31', 1, '2024-05-01'),
    fact('2024-04-01', '2024-06-30', 1, '2024-08-01'),
    fact('2024-05-01', '2024-07-31', 1, '2024-09-01'),
    fact('2024-01-01', '2024-12-31', 5, '2025-02-01', '10-K'),
  ]
  assert.ok(!epsSeries(diluted(overlapping)).quarterDerived.includes(true))

  const reportedQ4 = [...calendarCompany(EPS), fact('2025-10-01', '2025-12-31', 2.5, '2026-02-01', '10-K')]
  const withQ4 = epsSeries(diluted(reportedQ4))
  const index = withQ4.quarterEnds.indexOf('2025-12-31')
  assert.equal(withQ4.quarterlyEps[index], 2.5)
  assert.equal(withQ4.quarterDerived[index], false)
})

test('ไตรมาสขาดช่วง: ใช้เฉพาะช่วงต่อเนื่องล่าสุด แล้วข้อ C เป็น ไม่ทราบ', () => {
  const gap = calendarCompany(EPS).filter((item) => item.end !== '2025-06-30')
  const eps = epsSeries(diluted(gap))
  assert.deepEqual(eps.quarterEnds, ['2026-03-31', '2026-06-30', '2026-09-30'])
  assert.match(eps.notes.join(), /ไตรมาสขาดช่วง/)
  assert.equal(checkC(eps.quarterlyEps).status, 'unknown')
})

test('ไม่มี EPS ใน SEC: array ว่างพร้อม note', () => {
  for (const facts of [{ facts: {} }, companyFacts({ EarningsPerShareDiluted: [] }), null]) {
    const eps = epsSeries(facts)
    assert.deepEqual([eps.quarterlyEps, eps.annualEps], [[], []])
    assert.match(eps.notes.join(), /ไม่มี EPS/)
  }
})

test('ข้อ C/A บอกวันสิ้นงวดและ * ของไตรมาสที่คำนวณ', () => {
  const eps = epsSeries(diluted(calendarCompany(EPS)))
  const c = checkC(eps.quarterlyEps, { ends: eps.quarterEnds, derived: eps.quarterDerived })
  assert.equal(c.status, 'pass') // 2.0 → 2.6 = +30%
  assert.equal(c.detail, 'EPS ไตรมาสสิ้น 2025-09-30 2 → ไตรมาสสิ้น 2026-09-30 2.6 (+30.0%)')
  const q4 = checkC([1, 1, 1, 1, 1.5], { ends: ['a', 'b', 'c', 'd', 'e'], derived: [true, false, false, false, true] })
  assert.match(q4.detail, /ไตรมาสสิ้น a\* 1 → ไตรมาสสิ้น e\* 1.5 .*\* ไตรมาส 4 คำนวณจากรายปี/)
  const a = checkA(eps.annualEps, { ends: eps.yearEnds })
  assert.equal(a.status, 'unknown') // มีแค่ 3 ปี
  const four = checkA([1, 1.3, 1.7, 2.2], { ends: ['2022-12-31', '2023-12-31', '2024-12-31', '2025-12-31'] })
  assert.match(four.detail, /ปีบัญชีสิ้น 2023-12-31 ถึง 2025-12-31/)
  const loss = checkA([-0.3, 2.9, 5.5, 7.2], { ends: ['2022-12-31', '2023-12-31', '2024-12-31', '2025-12-31'] })
  assert.equal(loss.status, 'fail')
  assert.match(loss.detail, /EPS ปีบัญชีสิ้น 2022-12-31 ไม่เป็นบวก \(-0.3\)/)
})

test('ticker → CIK และรูปแบบ ticker', () => {
  const index = tickerIndex({
    0: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' },
    1: { cik_str: 1067983, ticker: 'brk.b', title: 'Berkshire' },
    2: { cik_str: 999, ticker: 'AAPL', title: 'ซ้ำ' },
    3: { ticker: 'NOCIK' },
    4: null,
  })
  assert.deepEqual(index.get('AAPL'), { cik: 320193, title: 'Apple Inc.' })
  assert.equal(index.get('BRK-B').cik, 1067983)
  assert.equal(index.has('NOCIK'), false)
  assert.equal(normalizeTicker(' brk.b '), 'BRK-B')
  assert.equal(companyFactsUrl(320193), 'https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json')
})
