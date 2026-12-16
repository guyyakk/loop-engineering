import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyzePattern, findBase, PATTERN, stopLossFor } from '../src/pattern.js'
import { cupWithHandlePoints, toBars } from '../src/synthetic.js'

const bars = (options, seed = 11) => toBars(cupWithHandlePoints(options), { seed })

test('พบ cup with handle ในฐานมาตรฐาน และวัดสัดส่วนได้ตามที่สร้าง', () => {
  const series = bars({ breakout: 'none' })
  const base = findBase(series, series.length - 1)
  assert.equal(base.ok, true, base.reason)
  assert.equal(base.handleLength, 10)
  assert.ok(Math.abs(base.cupLength - 60) <= 1, `cup ${base.cupLength}`)
  assert.ok(base.depth > 0.22 && base.depth < 0.28, `depth ${base.depth}`)
  assert.ok(base.handleDepth > 0.04 && base.handleDepth < 0.08, `handle ${base.handleDepth}`)
  assert.equal(base.pivot, series[base.rightLip.index].high)
  assert.ok(base.bottom.index > base.leftLip.index && base.bottom.index < base.rightLip.index)
})

test('ไม่พบฐานเมื่อรูปไม่เข้าเกณฑ์ และบอกเหตุผล', () => {
  const cases = [
    [{ depth: 0.08 }, /ตื้นเกิน/],
    [{ depth: 0.45 }, /ลึกเกิน/],
    [{ shape: 'v' }, /ตัว V/],
    [{ handleDepth: 0.16 }, /ด้ามลึกเกิน/],
    [{ cupLength: 25 }, /.+/],
    [{ handleLength: 3 }, /ยังไม่มีด้าม/],
  ]
  for (const [options, reason] of cases) {
    const result = analyzePattern(bars({ breakout: 'none', ...options }))
    assert.equal(result.status, 'none', JSON.stringify(options))
    assert.match(result.reason, reason, JSON.stringify(options))
  }
})

test('ด้ามที่ลงต่ำกว่าครึ่งบนของถ้วยไม่นับ', () => {
  // ถ้วยลึก 15% ด้ามลึก 10% (ไม่เกิน 12%) แต่ต่ำกว่าครึ่งบนของถ้วย
  const series = bars({ breakout: 'none', depth: 0.15, handleDepth: 0.1 })
  const base = findBase(series, series.length - 1)
  assert.equal(base.ok, false)
  assert.match(base.reason, /ครึ่งบน/)
})

test('breakout: ปิดเหนือ pivot พร้อมวอลุ่ม ≥ 1.4 เท่า', () => {
  const series = bars({ breakout: 'volume' })
  const result = analyzePattern(series)
  assert.equal(result.status, 'breakout')
  assert.equal(result.breakoutIndex, series.length - 1)
  assert.ok(result.volumeRatio >= PATTERN.breakoutVolume)
  assert.ok(series.at(-1).close > result.pivot)
})

test('weak-breakout: ทะลุแต่วอลุ่มไม่ถึง 1.4 เท่า', () => {
  const result = analyzePattern(bars({ breakout: 'weak' }))
  assert.equal(result.status, 'weak-breakout')
  assert.ok(result.volumeRatio < PATTERN.breakoutVolume)
})

test('forming: มีฐาน ยังไม่ทะลุ', () => {
  const result = analyzePattern(bars({ breakout: 'none' }))
  assert.equal(result.status, 'forming')
  assert.equal(result.breakoutIndex, undefined)
})

test('โซนซื้อ +5% และ stop loss 7% (เพดาน 8%) จาก pivot', () => {
  const result = analyzePattern(bars({ breakout: 'none' }))
  assert.equal(result.entry, result.pivot)
  assert.ok(Math.abs(result.buyZone[1] - result.pivot * 1.05) < 1e-9)
  assert.ok(Math.abs(result.stop - result.pivot * 0.93) < 1e-9)
  assert.ok(Math.abs(result.stopMax - result.pivot * 0.92) < 1e-9)
  assert.deepEqual(stopLossFor(100), { stop: 93, stopMax: 92 })
})

test('stopped: ราคาหลังทะลุลงมาโดน stop', () => {
  assert.equal(analyzePattern(bars({ after: [0.01, -0.05, -0.11] })).status, 'stopped')
  // ลงแค่ 4% ยังไม่โดน stop
  assert.equal(analyzePattern(bars({ after: [0.01, -0.04] })).status, 'breakout')
})

test('extended: ราคาเลยโซนซื้อ 5% ไปแล้ว', () => {
  assert.equal(analyzePattern(bars({ after: [0.04, 0.08] })).extended, true)
  assert.equal(analyzePattern(bars({})).extended, false)
})

test('ข้อมูลสั้นเกินไปไม่ทำให้พัง', () => {
  const result = analyzePattern(toBars([{ close: 10 }, { close: 11 }, { close: 12 }]))
  assert.equal(result.status, 'none')
  assert.match(result.reason, /สั้นเกินไป/)
})
