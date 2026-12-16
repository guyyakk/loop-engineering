import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkA, checkC, checkI, checkL, checkM, checkN, checkS, evaluate, oneYearReturn } from '../src/canslim.js'
import { demoData, toBars, trendPoints } from '../src/synthetic.js'

test('C: EPS ไตรมาสล่าสุดเทียบไตรมาสเดียวกันปีก่อน ≥ 25%', () => {
  assert.equal(checkC([1, 1, 1, 1, 1.25]).status, 'pass')
  assert.equal(checkC([1, 1, 1, 1, 1.24]).status, 'fail')
  assert.equal(checkC([1, 1, 1, 1.25]).status, 'unknown', 'ไม่ถึง 5 ไตรมาส')
  assert.equal(checkC([-1, 1, 1, 1, 0.5]).status, 'unknown', 'ฐานติดลบวัดการโตไม่ได้')
  assert.equal(checkC([1, 1, 1, 1, -0.1]).status, 'fail', 'ไตรมาสล่าสุดขาดทุน')
  assert.ok(Math.abs(checkC([0.8, 0, 0, 0, 1]).value - 0.25) < 1e-9)
})

test('A: EPS รายปีโต ≥ 25% ทุกปีใน 3 ปีล่าสุด', () => {
  assert.equal(checkA([1, 1.25, 1.5625, 1.953125]).status, 'pass')
  assert.equal(checkA([1, 1.25, 1.4, 2]).status, 'fail', 'มีปีที่โตแค่ 12%')
  assert.equal(checkA([0.1, 1, 1.25, 1.5625, 1.953125]).status, 'pass', 'ดูแค่ 3 ปีล่าสุด')
  assert.equal(checkA([1, 2, 3]).status, 'unknown')
  assert.equal(checkA([-1, 1, 2, 3]).status, 'fail')
})

const flatBars = (closes) => toBars(closes.map((close) => ({ close })), { noise: 0 })

test('N: ห่างจุดสูงสุด 52 สัปดาห์ไม่เกิน 15%', () => {
  assert.equal(checkN(flatBars([100, 90, 86])).status, 'pass')
  assert.equal(checkN(flatBars([100, 90, 80])).status, 'fail')
  // จุดสูงสุดเก่ากว่า 252 วันไม่นับ
  assert.equal(checkN(flatBars([200, ...Array(252).fill(50)])).status, 'pass')
})

test('S: วอลุ่มวันขึ้นมากกว่าวันลงใน 50 วัน', () => {
  const up = toBars(
    Array.from({ length: 60 }, (_, i) => ({ close: 100 + (i % 2 ? -1 : 1), volume: i % 2 ? 1 : 2 })),
    { noise: 0 },
  )
  const down = toBars(
    Array.from({ length: 60 }, (_, i) => ({ close: 100 + (i % 2 ? -1 : 1), volume: i % 2 ? 2 : 1 })),
    { noise: 0 },
  )
  assert.equal(checkS(up).status, 'pass')
  assert.equal(checkS(down).status, 'fail')
  assert.equal(checkS(up.slice(0, 50)).status, 'unknown')
})

test('L: RS เป็น percentile ของผลตอบแทน 12 เดือนในกลุ่ม ≥ 80', () => {
  const returns = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]
  assert.equal(checkL(0.6, returns).value, 100)
  assert.equal(checkL(0.6, returns).status, 'pass')
  assert.equal(checkL(0.5, returns).value, 80)
  assert.equal(checkL(0.5, returns).status, 'pass')
  assert.equal(checkL(0.4, returns).status, 'fail')
  assert.equal(checkL(null, returns).status, 'unknown')
  assert.equal(checkL(0.3, [0.3, null]).status, 'unknown', 'มีตัวเดียวที่มีข้อมูล')
  const year = flatBars(trendPoints(50, 100, 253).map((point) => point.close))
  assert.ok(Math.abs(oneYearReturn(year) - 1) < 1e-9)
  assert.equal(oneYearReturn(year.slice(1)), null)
})

test('I: กองทุนถือเพิ่มจากไตรมาสก่อน', () => {
  assert.equal(checkI([10, 12]).status, 'pass')
  assert.equal(checkI([12, 12]).status, 'fail')
  assert.equal(checkI([12]).status, 'unknown')
  assert.equal(checkI(undefined).status, 'unknown')
})

test('M: ดัชนีเหนือ SMA50 และ SMA50 เหนือ SMA200', () => {
  assert.equal(checkM(flatBars(trendPoints(1000, 1300, 250).map((p) => p.close))).status, 'pass')
  assert.equal(checkM(flatBars(trendPoints(1300, 1000, 250).map((p) => p.close))).status, 'fail')
  // เด้งสั้น ๆ หลังขาลงยาว: ดัชนีเหนือ SMA50 แต่ SMA50 ยังต่ำกว่า SMA200
  const bounce = [...trendPoints(1300, 1000, 220), ...trendPoints(1000, 1100, 30)].map((p) => p.close)
  assert.equal(checkM(flatBars(bounce)).status, 'fail')
  assert.equal(checkM(flatBars(Array(199).fill(1000))).status, 'unknown')
  assert.equal(checkM(undefined).status, 'unknown')
})

test('ชุด demo ครอบคลุมทุกสถานะของกราฟและผลรวม', () => {
  const result = evaluate(demoData())
  const by = Object.fromEntries(result.stocks.map((stock) => [stock.symbol, stock]))
  assert.equal(result.market.status, 'pass')
  assert.equal(by['DEMO-A'].pattern.status, 'breakout')
  assert.equal(by['DEMO-A'].verdict.pass, true)
  assert.equal(by['DEMO-B'].pattern.status, 'forming')
  assert.equal(by['DEMO-B'].verdict.pass, true)
  assert.equal(by['DEMO-C'].pattern.status, 'weak-breakout')
  assert.equal(by['DEMO-D'].pattern.status, 'none')
  assert.match(by['DEMO-D'].pattern.reason, /ตัว V/)
  assert.equal(by['DEMO-E'].pattern.status, 'none')
  assert.equal(by['DEMO-F'].pattern.status, 'stopped')
  assert.deepEqual(by['DEMO-F'].verdict.unknown, ['I'])
  assert.deepEqual(by['DEMO-E'].verdict.failed, ['C', 'A', 'N', 'S', 'L', 'I'])
})
