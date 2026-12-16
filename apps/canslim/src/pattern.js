// หาฐานรูปถ้วยมีด้าม (cup with handle), จุดเข้า (pivot), โซนซื้อ และ stop loss
// ค่าตั้งต้นตามหนังสือของ William O'Neil — เป็นกฎแบบง่ายสำหรับต้นแบบ ไม่ใช่ตัวจับรูปแบบที่สมบูรณ์
import { argmax, argmin, sma } from './indicators.js'

export const PATTERN = {
  cupMin: 35, // ถ้วยยาวอย่างน้อย 7 สัปดาห์ (วันทำการ)
  cupMax: 325, // ไม่เกิน 65 สัปดาห์
  depthMin: 0.12, // ถ้วยลึก 12–33%
  depthMax: 0.33,
  lipMin: 0.9, // ขอบขวาสูง 90–105% ของขอบซ้าย
  lipMax: 1.05,
  nearBottomShare: 0.4, // อย่างน้อย 40% ของวันในถ้วยปิดในหนึ่งในสามล่างของถ้วย (ก้นมน ไม่ใช่ตัว V)
  handleMin: 5, // ด้ามยาว 1–5 สัปดาห์
  handleMax: 25,
  handleDepthMax: 0.12, // ด้ามลึกไม่เกิน 12%
  breakoutVolume: 1.4, // วันทะลุวอลุ่ม ≥ 1.4 เท่าของเฉลี่ย 50 วัน
  volumeAverage: 50,
  buyZone: 0.05, // ซื้อได้ไม่เกิน 5% เหนือ pivot
  stop: 0.07, // ตัดขาดทุน 7% จากราคาซื้อ
  stopMax: 0.08, // เพดาน 8%
  scanDays: 10, // หาวันทะลุย้อนหลังกี่วัน
}

const fail = (reason, code = 'shape') => ({ ok: false, reason, code })

/**
 * ตรวจว่าข้อมูล bars[0..end] จบด้วยฐาน cup with handle หรือไม่
 * คืน { ok: true, pivot, ... } หรือ { ok: false, reason }
 */
export function findBase(bars, end, p = PATTERN) {
  const highs = bars.map((bar) => bar.high)
  const lows = bars.map((bar) => bar.low)
  if (end - p.handleMin - p.cupMin < 0) return fail('ข้อมูลสั้นเกินไปสำหรับฐาน')

  // ขอบขวาของถ้วย = จุดสูงสุดก่อนด้าม
  const right = argmax(highs, Math.max(0, end - p.handleMax), end - p.handleMin)
  const pivot = highs[right]
  for (let i = right + 1; i <= end; i++) {
    if (highs[i] > pivot) return fail('ยังไม่มีด้าม: ราคายังทำจุดสูงใหม่ในช่วงท้าย', 'no-handle')
  }
  const handleLowIndex = argmin(lows, right + 1, end)
  const handleLow = lows[handleLowIndex]
  const handleDepth = (pivot - handleLow) / pivot
  if (handleDepth > p.handleDepthMax) return fail(`ด้ามลึกเกิน (${pct(handleDepth)})`)

  // ขอบซ้าย = จุดสูงสุดในช่วงที่ทำให้ถ้วยยาว cupMin–cupMax วัน
  if (right - p.cupMin < 0) return fail('ข้อมูลสั้นเกินไปสำหรับถ้วย')
  const left = argmax(highs, Math.max(0, right - p.cupMax), right - p.cupMin)
  const leftLip = highs[left]
  const lipRatio = pivot / leftLip
  if (lipRatio < p.lipMin || lipRatio > p.lipMax) {
    return fail(`ขอบขวาไม่ใกล้ขอบซ้าย (${pct(lipRatio)} ของขอบซ้าย)`)
  }

  const bottomIndex = argmin(lows, left + 1, right - 1)
  const bottom = lows[bottomIndex]
  const depth = (leftLip - bottom) / leftLip
  if (depth < p.depthMin) return fail(`ถ้วยตื้นเกิน (${pct(depth)})`)
  if (depth > p.depthMax) return fail(`ถ้วยลึกเกิน (${pct(depth)})`)

  const lowerThird = bottom + (leftLip - bottom) / 3
  let nearBottom = 0
  for (let i = left; i <= right; i++) if (bars[i].close <= lowerThird) nearBottom++
  const nearBottomShare = nearBottom / (right - left + 1)
  if (nearBottomShare < p.nearBottomShare) {
    return fail(`ก้นถ้วยแหลมเป็นตัว V (อยู่ใกล้ก้นแค่ ${pct(nearBottomShare)} ของเวลา)`)
  }

  const midpoint = bottom + (leftLip - bottom) / 2
  if (handleLow < midpoint) return fail('ด้ามลงต่ำกว่าครึ่งบนของถ้วย')

  return {
    ok: true,
    pivot,
    leftLip: { index: left, price: leftLip },
    bottom: { index: bottomIndex, price: bottom },
    rightLip: { index: right, price: pivot },
    handleLow: { index: handleLowIndex, price: handleLow },
    cupLength: right - left,
    depth,
    nearBottomShare,
    handleLength: end - right,
    handleDepth,
  }
}

/** stop loss สำหรับราคาที่ซื้อจริง: แนะนำ 7% และห้ามเกิน 8% */
export function stopLossFor(entry, p = PATTERN) {
  return { stop: entry * (1 - p.stop), stopMax: entry * (1 - p.stopMax) }
}

/**
 * วิเคราะห์กราฟทั้งชุด:
 * - breakout: ปิดเหนือ pivot พร้อมวอลุ่ม ≥ breakoutVolume เท่า
 * - weak-breakout: ปิดเหนือ pivot แต่วอลุ่มไม่พอ
 * - stopped: ทะลุแล้วแต่ราคาลงมาโดน stop loss 7% หลังจากนั้น
 * - forming: มีฐานแล้ว รอราคาทะลุ pivot
 * - none: ไม่พบฐาน (reason บอกเหตุผล)
 */
export function analyzePattern(bars, p = PATTERN) {
  const n = bars.length
  const volumes = bars.map((bar) => bar.volume)

  for (let b = Math.max(1, n - p.scanDays); b < n; b++) {
    const base = findBase(bars, b - 1, p)
    if (!base.ok || bars[b].close <= base.pivot) continue
    const average = sma(volumes, p.volumeAverage, b - 1)
    const volumeRatio = average ? volumes[b] / average : null
    const plan = withPlan(base, bars, p)
    let status = volumeRatio !== null && volumeRatio >= p.breakoutVolume ? 'breakout' : 'weak-breakout'
    for (let i = b; i < n; i++) {
      if (bars[i].low <= plan.stop) {
        status = 'stopped'
        break
      }
    }
    return { status, breakoutIndex: b, volumeRatio, ...plan }
  }

  const base = findBase(bars, n - 1, p)
  if (!base.ok) return { status: 'none', reason: noBaseReason(bars, base, p) }
  return { status: 'forming', ...withPlan(base, bars, p) }
}

/** ถ้าวันท้าย ๆ ทำจุดสูงใหม่ (ยังไม่มีด้าม) ให้บอกเหตุผลของฐานก่อนหน้านั้นแทน ซึ่งมีประโยชน์กว่า */
function noBaseReason(bars, base, p) {
  if (base.code !== 'no-handle') return base.reason
  for (let end = bars.length - 2; end >= Math.max(0, bars.length - 1 - p.scanDays); end--) {
    const earlier = findBase(bars, end, p)
    if (!earlier.ok && earlier.code !== 'no-handle') return `${earlier.reason} (ฐานก่อนวันทำจุดสูงใหม่)`
  }
  return base.reason
}

function withPlan(base, bars, p) {
  const lastClose = bars[bars.length - 1].close
  const buyZoneHigh = base.pivot * (1 + p.buyZone)
  return {
    ...base,
    entry: base.pivot,
    buyZone: [base.pivot, buyZoneHigh],
    ...stopLossFor(base.pivot, p),
    lastClose,
    extended: lastClose > buyZoneHigh,
  }
}

function pct(value) {
  return `${(value * 100).toFixed(1)}%`
}
