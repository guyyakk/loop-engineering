// ข้อมูลสังเคราะห์สำหรับ demo และ test — สัญลักษณ์ DEMO-* เป็นหุ้นสมมติ ไม่ใช่ข้อมูลตลาดจริง
// ใช้ตัวสุ่มที่กำหนด seed ได้ ผลจึงเหมือนเดิมทุกครั้ง

export function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** วันทำการ (จันทร์–ศุกร์) ต่อกัน count วัน เริ่มจาก start */
export function tradingDates(count, start = '2025-01-02') {
  const dates = []
  const day = new Date(`${start}T00:00:00Z`)
  while (dates.length < count) {
    const weekday = day.getUTCDay()
    if (weekday !== 0 && weekday !== 6) dates.push(day.toISOString().slice(0, 10))
    day.setUTCDate(day.getUTCDate() + 1)
  }
  return dates
}

/**
 * แปลงเส้นราคาปิดเป็นแท่ง OHLCV
 * points: [{ close, volume?: ตัวคูณวอลุ่ม, quiet?: วอลุ่มเบา }]
 */
export function toBars(points, { seed = 1, baseVolume = 1_000_000, noise = 0.002 } = {}) {
  const rand = random(seed)
  const dates = tradingDates(points.length)
  const bars = []
  let previous = null
  points.forEach((point, index) => {
    const close = point.close * (1 + (rand() - 0.5) * 2 * noise)
    const high = close * (1.003 + rand() * 0.002)
    const low = close * (0.997 - rand() * 0.002)
    const open = previous === null ? close : previous + (close - previous) * rand()
    const direction = previous === null || close >= previous ? 1.25 : 0.8
    const multiplier = point.volume ?? direction * (point.quiet ? 0.6 : 1)
    const volume = Math.round(baseVolume * multiplier * (0.9 + rand() * 0.2))
    bars.push({ date: dates[index], open: round(open), high: round(high), low: round(low), close: round(close), volume })
    previous = close
  })
  return bars
}

const round = (value) => Math.round(value * 100) / 100

/** เส้นตรงจาก from ไป to ยาว length วัน */
export function trendPoints(from, to, length) {
  return Array.from({ length }, (_, i) => ({ close: from + ((to - from) * i) / Math.max(1, length - 1) }))
}

/**
 * ขาขึ้นก่อนฐาน → ถ้วย → ด้าม → (วันทะลุ) → (วันหลังทะลุ)
 * shape: 'u' ก้นมน | 'v' ก้นแหลม
 * breakout: 'volume' ทะลุพร้อมวอลุ่ม | 'weak' ทะลุวอลุ่มปกติ | 'none' ยังไม่ทะลุ
 */
export function cupWithHandlePoints({
  priorStart = 55,
  priorLength = 200,
  top = 100,
  depth = 0.25,
  cupLength = 60,
  shape = 'u',
  handleLength = 10,
  handleDepth = 0.06,
  breakout = 'volume',
  after = [],
} = {}) {
  const points = trendPoints(priorStart, top, priorLength)
  const lip = top * 0.98
  for (let i = 1; i <= cupLength; i++) {
    const t = i / cupLength
    const level = top + (lip - top) * t
    const dip = shape === 'v' ? 1 - Math.abs(2 * t - 1) : Math.sin(Math.PI * t)
    points.push({ close: level * (1 - depth * dip) })
  }
  for (let j = 1; j <= handleLength; j++) {
    const s = j / handleLength
    const close =
      s <= 0.4
        ? lip * (1 - (handleDepth * s) / 0.4)
        : lip * (1 - handleDepth) + ((lip * handleDepth * 2) / 3) * ((s - 0.4) / 0.6)
    points.push({ close, quiet: true })
  }
  if (breakout !== 'none') points.push({ close: lip * 1.03, volume: breakout === 'volume' ? 2.4 : 1.0 })
  for (const change of after) points.push({ close: lip * 1.03 * (1 + change) })
  return points
}

/** ชุดข้อมูล demo: ดัชนีตลาดขาขึ้น + หุ้นสมมติ 10 ตัวที่ครอบคลุมทุกสถานะ */
export function demoData() {
  const goodQuarters = [0.5, 0.55, 0.6, 0.62, 0.7, 0.75, 0.85, 1.0]
  const goodYears = [1.0, 1.3, 1.7, 2.2]
  const weakQuarters = [1.0, 1.0, 1.02, 1.0, 1.05, 1.04, 1.06, 1.1]
  const weakYears = [4.0, 4.2, 4.1, 4.3]

  const stock = (symbol, name, points, seed, fundamentals) => ({
    symbol,
    name,
    bars: toBars(points, { seed }),
    ...fundamentals,
  })

  return {
    note: 'ข้อมูลสังเคราะห์สำหรับสาธิต — DEMO-* เป็นหุ้นสมมติ',
    market: { symbol: 'DEMO-INDEX', bars: toBars(trendPoints(1000, 1250, 300), { seed: 99, noise: 0.003 }) },
    stocks: [
      stock('DEMO-A', 'ทะลุฐานพร้อมวอลุ่ม', cupWithHandlePoints({ priorStart: 40 }), 1, {
        quarterlyEps: goodQuarters,
        annualEps: goodYears,
        institutions: [210, 225, 240],
      }),
      stock('DEMO-B', 'ฐานสมบูรณ์ รอทะลุ', cupWithHandlePoints({ priorStart: 45, breakout: 'none' }), 2, {
        quarterlyEps: goodQuarters,
        annualEps: goodYears,
        institutions: [100, 112],
      }),
      stock('DEMO-C', 'ทะลุแต่วอลุ่มไม่พอ', cupWithHandlePoints({ priorStart: 55, breakout: 'weak' }), 3, {
        quarterlyEps: goodQuarters,
        annualEps: goodYears,
        institutions: [80, 85],
      }),
      stock('DEMO-D', 'ก้นแหลมรูปตัว V กำไรโตช้า', cupWithHandlePoints({ priorStart: 58, shape: 'v' }), 4, {
        quarterlyEps: weakQuarters,
        annualEps: weakYears,
        institutions: [50, 48],
      }),
      stock('DEMO-E', 'ขาลง', trendPoints(100, 50, 280), 5, {
        quarterlyEps: [1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3],
        annualEps: [4.0, 3.5, 3.0, 2.0],
        institutions: [300, 250],
      }),
      stock('DEMO-F', 'ทะลุแล้วโดน stop loss', cupWithHandlePoints({ priorStart: 50, after: [0.02, -0.03, -0.06, -0.1] }), 6, {
        quarterlyEps: goodQuarters,
        annualEps: goodYears,
      }),
      stock('DEMO-G', 'ออกข้าง', trendPoints(60, 62, 280), 7, { quarterlyEps: weakQuarters, annualEps: weakYears }),
      stock('DEMO-H', 'ขาลงช้า', trendPoints(80, 70, 280), 8, { quarterlyEps: weakQuarters, annualEps: weakYears }),
      stock('DEMO-I', 'ขึ้นช้า', trendPoints(50, 55, 280), 9, { quarterlyEps: weakQuarters, annualEps: weakYears }),
      stock('DEMO-J', 'ออกข้างต่ำ', trendPoints(30, 30, 280), 10, { quarterlyEps: weakQuarters, annualEps: weakYears }),
    ],
  }
}
