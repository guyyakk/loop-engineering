// ตรวจรูปแบบไฟล์ข้อมูลของผู้ใช้ — ผิดรูปแบบให้หยุดพร้อมบอกตำแหน่ง ไม่เดาค่า
//
// {
//   "market": { "symbol": "INDEX", "bars": [Bar, ...] },          (ไม่ใส่ได้ → ข้อ M = ไม่ทราบ)
//   "stocks": [{
//     "symbol": "XYZ", "name": "...",
//     "bars": [{ "date": "2025-01-02", "open": 1, "high": 1, "low": 1, "close": 1, "volume": 1 }, ...],  เก่า → ใหม่
//     "quarterlyEps": [..],  เก่า → ใหม่ (ไม่ใส่ได้)
//     "annualEps": [..],     เก่า → ใหม่ (ไม่ใส่ได้)
//     "institutions": [..],  จำนวนกองทุนที่ถือ รายไตรมาส เก่า → ใหม่ (ไม่ใส่ได้)
//     "quarterEnds": ["YYYY-MM-DD", ..], "quarterDerived": [true/false, ..],  คู่กับ quarterlyEps (ไม่ใส่ได้)
//     "yearEnds": ["YYYY-MM-DD", ..],  คู่กับ annualEps (ไม่ใส่ได้)
//     "notes": ["..."]       หมายเหตุของข้อมูล แสดงในรายงาน HTML (ไม่ใส่ได้)
//   }],
//   "note": "...", "notes": ["..."], "skipped": [{ "symbol": "...", "reason": "..." }]  (ไม่ใส่ได้ — คำสั่ง fetch เขียนให้)
// }

export class InputError extends Error {}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)

function checkBars(bars, path) {
  if (!Array.isArray(bars) || bars.length === 0) throw new InputError(`${path} ต้องเป็น array ที่มีข้อมูล`)
  let previousDate = ''
  bars.forEach((bar, index) => {
    const at = `${path}[${index}]`
    if (typeof bar !== 'object' || bar === null) throw new InputError(`${at} ต้องเป็น object`)
    if (typeof bar.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(bar.date)) {
      throw new InputError(`${at}.date ต้องเป็นวันที่แบบ YYYY-MM-DD`)
    }
    if (bar.date <= previousDate) throw new InputError(`${at}.date ต้องเรียงจากเก่าไปใหม่และไม่ซ้ำ`)
    previousDate = bar.date
    for (const key of ['high', 'low', 'close', 'volume']) {
      if (!isNumber(bar[key]) || bar[key] < 0) throw new InputError(`${at}.${key} ต้องเป็นตัวเลขไม่ติดลบ`)
    }
    if (bar.high < bar.low) throw new InputError(`${at} high ต่ำกว่า low`)
    if (bar.close > bar.high || bar.close < bar.low) throw new InputError(`${at} close อยู่นอกช่วง low–high`)
  })
}

function checkNumbers(values, path) {
  if (values === undefined) return
  if (!Array.isArray(values) || !values.every(isNumber)) throw new InputError(`${path} ต้องเป็น array ของตัวเลข`)
}

/** ป้ายกำกับที่คู่กับ array ค่า (เช่น quarterEnds คู่ quarterlyEps) ต้องยาวเท่ากัน */
function checkLabels(labels, values, path, valuesPath, isLabel, kind) {
  if (labels === undefined) return
  if (!Array.isArray(labels) || !labels.every(isLabel)) throw new InputError(`${path} ต้องเป็น array ของ${kind}`)
  if (!Array.isArray(values) || values.length !== labels.length) {
    throw new InputError(`${path} ต้องยาวเท่ากับ ${valuesPath}`)
  }
}

const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isBoolean = (value) => typeof value === 'boolean'

function checkNotes(notes, path) {
  if (notes === undefined) return
  if (!Array.isArray(notes) || !notes.every((note) => typeof note === 'string')) {
    throw new InputError(`${path} ต้องเป็น array ของข้อความ`)
  }
}

export function validate(data) {
  if (typeof data !== 'object' || data === null) throw new InputError('ข้อมูลต้องเป็น JSON object')
  if (data.market !== undefined) {
    checkBars(data.market?.bars, 'market.bars')
    checkNotes(data.market.notes, 'market.notes')
  }
  checkNotes(data.notes, 'notes')
  if (data.note !== undefined && typeof data.note !== 'string') throw new InputError('note ต้องเป็นข้อความ')
  if (
    data.skipped !== undefined &&
    !(Array.isArray(data.skipped) && data.skipped.every((item) => typeof item?.symbol === 'string' && typeof item?.reason === 'string'))
  ) {
    throw new InputError('skipped ต้องเป็น array ของ { symbol, reason }')
  }
  if (!Array.isArray(data.stocks) || data.stocks.length === 0) throw new InputError('stocks ต้องเป็น array ที่มีหุ้นอย่างน้อย 1 ตัว')
  const seen = new Set()
  data.stocks.forEach((stock, index) => {
    const at = `stocks[${index}]`
    if (typeof stock?.symbol !== 'string' || stock.symbol.trim() === '') throw new InputError(`${at}.symbol ต้องเป็นข้อความ`)
    if (seen.has(stock.symbol)) throw new InputError(`${at}.symbol "${stock.symbol}" ซ้ำ`)
    seen.add(stock.symbol)
    checkBars(stock.bars, `${at}.bars`)
    checkNumbers(stock.quarterlyEps, `${at}.quarterlyEps`)
    checkNumbers(stock.annualEps, `${at}.annualEps`)
    checkNumbers(stock.institutions, `${at}.institutions`)
    checkLabels(stock.quarterEnds, stock.quarterlyEps, `${at}.quarterEnds`, `${at}.quarterlyEps`, isDate, 'วันที่ YYYY-MM-DD')
    checkLabels(stock.quarterDerived, stock.quarterlyEps, `${at}.quarterDerived`, `${at}.quarterlyEps`, isBoolean, 'true/false')
    checkLabels(stock.yearEnds, stock.annualEps, `${at}.yearEnds`, `${at}.annualEps`, isDate, 'วันที่ YYYY-MM-DD')
    checkNotes(stock.notes, `${at}.notes`)
  })
  return data
}
