// ดึงข้อมูลจริง: ราคาจาก Yahoo + EPS จาก SEC → ชุดข้อมูลรูปแบบเดียวกับ src/input.js
// ทุกคำขอผ่าน getJson ที่ส่งเข้ามา test จึงใช้คำตอบจำลองได้โดยไม่เรียกเน็ต
import { sleep as realSleep } from './http.js'
import { InputError } from './input.js'
import { companyFactsUrl, epsSeries, normalizeTicker, TICKERS_URL, tickerIndex } from './sources/sec.js'
import { chartUrl, parseChart, YAHOO } from './sources/yahoo.js'

export const LIMITS = { maxTickers: 100, yahooDelayMs: 250, secDelayMs: 150 }

export const DATA_NOTE =
  'ราคาจาก Yahoo Finance (ไม่ใช่ API ทางการ ใช้ส่วนตัวเท่านั้น) · EPS จาก SEC EDGAR · ไม่ใช่คำแนะนำการลงทุน'

export const NO_SEC_NOTE =
  'ไม่ได้ตั้ง SEC_USER_AGENT จึงไม่ดึง EPS จาก SEC — ข้อ C และ A เป็น ? (ใส่ชื่อ เว้นวรรค อีเมล ใน apps/canslim/.env ดู .env.example)'

/** แยก ticker จากข้อความ (เว้นวรรค, จุลภาค, ขึ้นบรรทัด) */
export function parseTickers(text) {
  return text.split(/[\s,;]+/).filter(Boolean)
}

/**
 * tickers: รายชื่อ ticker, market: ดัชนีสำหรับข้อ M, secUserAgent: ชื่อ+อีเมลผู้ติดต่อสำหรับ SEC (ไม่มี = ไม่เรียก SEC)
 * deps.getJson(url, { userAgent }) คืน JSON หรือโยน error ที่มี message
 * คืน { data, failures } — data.stocks มีเฉพาะตัวที่ได้ราคา
 */
export async function fetchDataset(
  { tickers, market = '^GSPC', secUserAgent = null, now = Date.now() },
  { getJson, wait = realSleep, log = () => {} },
) {
  const symbols = [...new Set(tickers.map(normalizeTicker).filter(Boolean))]
  if (symbols.length === 0) throw new InputError('ต้องมี ticker อย่างน้อย 1 ตัว')
  if (symbols.length > LIMITS.maxTickers) {
    throw new InputError(`ดึงได้ไม่เกิน ${LIMITS.maxTickers} ticker ต่อครั้ง (ได้ ${symbols.length})`)
  }
  const nowSeconds = Math.floor(now / 1000)
  const yahoo = (symbol) => getJson(chartUrl(symbol, nowSeconds), { userAgent: YAHOO.userAgent })
  const failures = []
  const notes = []

  let index = null
  if (!secUserAgent) {
    notes.push(NO_SEC_NOTE)
    log(`! ${NO_SEC_NOTE}`)
  } else {
    try {
      index = tickerIndex(await getJson(TICKERS_URL, { userAgent: secUserAgent }))
    } catch (error) {
      const note = `ดึงรายชื่อ ticker จาก SEC ไม่ได้ (${error.message}) — ข้อ C และ A เป็น ?`
      notes.push(note)
      log(`! ${note}`)
    }
  }

  let marketData
  try {
    const chart = parseChart(await yahoo(market))
    marketData = { symbol: market, name: chart.name, bars: chart.bars, notes: chart.notes }
    log(`✓ ตลาด ${market}: ${chart.bars.length} วัน ถึง ${chart.bars.at(-1).date}`)
  } catch (error) {
    failures.push({ symbol: market, reason: `ดัชนีตลาด: ${error.message}` })
    log(`✗ ตลาด ${market}: ${error.message}`)
  }

  const stocks = []
  for (const symbol of symbols) {
    await wait(LIMITS.yahooDelayMs)
    let chart
    try {
      chart = parseChart(await yahoo(symbol))
    } catch (error) {
      failures.push({ symbol, reason: error.message })
      log(`✗ ${symbol}: ${error.message}`)
      continue
    }
    const stock = { symbol, name: chart.name, bars: chart.bars, splits: chart.splits, notes: [...chart.notes] }
    if (index) {
      const company = index.get(symbol)
      if (!company) {
        stock.notes.push('ไม่พบใน SEC (อาจเป็นบริษัทต่างชาติหรือ ETF) — ข้อ C และ A เป็น ?')
      } else {
        stock.cik = company.cik
        if (!stock.name) stock.name = company.title
        await wait(LIMITS.secDelayMs)
        try {
          const eps = epsSeries(await getJson(companyFactsUrl(company.cik), { userAgent: secUserAgent }), chart.splits)
          if (eps.quarterlyEps.length) {
            Object.assign(stock, {
              quarterlyEps: eps.quarterlyEps,
              quarterEnds: eps.quarterEnds,
              quarterDerived: eps.quarterDerived,
            })
          }
          if (eps.annualEps.length) Object.assign(stock, { annualEps: eps.annualEps, yearEnds: eps.yearEnds })
          stock.notes.push(...eps.notes)
        } catch (error) {
          stock.notes.push(`ดึง EPS จาก SEC ไม่ได้: ${error.message} — ข้อ C และ A เป็น ?`)
        }
      }
    }
    stocks.push(stock)
    const eps = stock.quarterlyEps ? ` · EPS ${stock.quarterlyEps.length} ไตรมาส / ${stock.annualEps?.length ?? 0} ปี` : ''
    log(`✓ ${symbol}: ${stock.bars.length} วัน ถึง ${stock.bars.at(-1).date}${eps}`)
  }

  const data = {
    note: DATA_NOTE,
    fetchedAt: new Date(now).toISOString(),
    notes,
    ...(marketData ? { market: marketData } : {}),
    stocks,
    skipped: failures,
  }
  return { data, failures }
}
