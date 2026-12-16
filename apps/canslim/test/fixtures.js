// คำตอบจำลองรูปแบบเดียวกับ API จริง (สร้างเอง ไม่ใช่ข้อมูลจริงของ Yahoo/SEC)

export const DAY = 86_400
export const START = Date.UTC(2025, 0, 6, 14, 30) / 1000 // 09:30 เวลานิวยอร์ก

/** rows: [open, high, low, close, volume] ต่อวัน */
export function chartJson({ name = 'Test Inc.', start = START, rows, meta = {}, splits } = {}) {
  return {
    chart: {
      result: [
        {
          meta: { currency: 'USD', longName: name, gmtoffset: -18_000, ...meta },
          timestamp: rows.map((_, i) => start + i * DAY),
          indicators: {
            quote: [
              {
                open: rows.map((row) => row[0]),
                high: rows.map((row) => row[1]),
                low: rows.map((row) => row[2]),
                close: rows.map((row) => row[3]),
                volume: rows.map((row) => row[4]),
              },
            ],
          },
          ...(splits ? { events: { splits } } : {}),
        },
      ],
      error: null,
    },
  }
}

export const rowsFrom = (closes, volume = 1000) => closes.map((close) => [close, close * 1.01, close * 0.99, close, volume])

export const fact = (start, end, val, filed, form = '10-Q') => ({ start, end, val, filed, form })

export function companyFacts(concepts) {
  return {
    cik: 1,
    entityName: 'Test Co',
    facts: {
      'us-gaap': Object.fromEntries(
        Object.entries(concepts).map(([name, list]) => [name, { units: { 'USD/shares': list } }]),
      ),
    },
  }
}

/**
 * บริษัทปีบัญชีตามปฏิทิน: 10-Q ไตรมาส 1–3 และ 10-K รายปี (ไม่มีไตรมาส 4 แยก แบบที่ SEC มีจริง)
 * eps: { ปี: [q1, q2, q3, รายปี?] }, report(value, filed) แปลงค่าที่รายงาน (เช่น ก่อนแตกพาร์)
 */
export function calendarCompany(eps, report = (value) => value) {
  const list = []
  for (const [year, [q1, q2, q3, annual]] of Object.entries(eps)) {
    list.push(fact(`${year}-01-01`, `${year}-03-31`, report(q1, `${year}-05-01`), `${year}-05-01`))
    list.push(fact(`${year}-04-01`, `${year}-06-30`, report(q2, `${year}-08-01`), `${year}-08-01`))
    list.push(fact(`${year}-07-01`, `${year}-09-30`, report(q3, `${year}-11-01`), `${year}-11-01`))
    if (annual !== undefined) {
      const filed = `${Number(year) + 1}-02-01`
      list.push(fact(`${year}-01-01`, `${year}-12-31`, report(annual, filed), filed, '10-K'))
    }
  }
  return list
}

/** ไตรมาส 4 ที่คำนวณได้: 2023 = 1.3, 2024 = 1.8, 2025 = 2.4 */
export const EPS = { 2023: [1.0, 1.1, 1.2, 4.6], 2024: [1.3, 1.4, 1.5, 6.0], 2025: [1.7, 1.8, 2.0, 7.9], 2026: [2.2, 2.3, 2.6] }
