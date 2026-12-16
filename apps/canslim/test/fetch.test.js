import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { evaluate } from '../src/canslim.js'
import { fetchDataset, LIMITS, NO_SEC_NOTE, parseTickers } from '../src/fetch.js'
import { getJson, HttpError } from '../src/http.js'
import { InputError, validate } from '../src/input.js'
import { textReport } from '../src/report.js'
import { TICKERS_URL } from '../src/sources/sec.js'
import { YAHOO } from '../src/sources/yahoo.js'
import { calendarCompany, chartJson, companyFacts, EPS, rowsFrom } from './fixtures.js'

const SEC_UA = 'Test Person test@example.invalid'
const NOW = Date.UTC(2026, 11, 16)

/** getJson จำลอง: คืนคำตอบตาม URL และจดทุกคำขอ */
function fakeServer({ tickers = true, failCompany = false } = {}) {
  const calls = []
  const charts = {
    '%5EGSPC': chartJson({ name: 'S&P 500', rows: rowsFrom([100, 101, 102]) }),
    AAA: chartJson({ name: 'Alpha Inc.', rows: rowsFrom([10, 11, 12]) }),
    BBB: chartJson({ name: '', rows: rowsFrom([20, 21, 22]) }),
    CCC: chartJson({ name: 'Charlie', rows: rowsFrom([30, 31, 32]) }),
  }
  const getJsonFake = async (url, { userAgent }) => {
    calls.push({ url, userAgent })
    if (url === TICKERS_URL) {
      if (!tickers) throw new HttpError(403, 'HTTP 403')
      return {
        0: { cik_str: 1, ticker: 'AAA', title: 'Alpha (SEC)' },
        1: { cik_str: 2, ticker: 'BBB', title: 'Beta (SEC)' },
      }
    }
    if (url.includes('companyfacts/CIK0000000001')) return companyFacts({ EarningsPerShareDiluted: calendarCompany(EPS) })
    if (url.includes('companyfacts/CIK0000000002')) {
      if (failCompany) throw new HttpError(500, 'HTTP 500')
      return companyFacts({})
    }
    const symbol = url.match(/chart\/([^?]+)/)?.[1]
    if (charts[symbol]) return charts[symbol]
    throw new HttpError(404, 'No data found, symbol may be delisted (HTTP 404)')
  }
  return { calls, getJson: getJsonFake }
}

const run = (options, server, waits = []) =>
  fetchDataset({ now: NOW, ...options }, { getJson: server.getJson, wait: async (ms) => waits.push(ms) })

test('ดึงครบ: ราคา + EPS, ticker ที่ไม่มีถูกข้าม, ข้อมูลผ่าน validate และประเมินได้', async () => {
  const server = fakeServer({ failCompany: true })
  const waits = []
  const { data, failures } = await run({ tickers: ['aaa', 'BBB', 'CCC', 'BAD'], secUserAgent: SEC_UA }, server, waits)
  assert.deepEqual(data.stocks.map((stock) => stock.symbol), ['AAA', 'BBB', 'CCC'])
  assert.deepEqual(failures, [{ symbol: 'BAD', reason: 'No data found, symbol may be delisted (HTTP 404)' }])
  assert.deepEqual(data.skipped, failures)
  assert.equal(data.market.symbol, '^GSPC')
  assert.equal(data.fetchedAt, '2026-12-16T00:00:00.000Z')
  assert.equal(validate(data), data)

  const [aaa, bbb, ccc] = data.stocks
  assert.equal(aaa.cik, 1)
  assert.equal(aaa.name, 'Alpha Inc.')
  assert.equal(aaa.quarterlyEps.length, 12)
  assert.equal(aaa.quarterEnds.at(-1), '2026-09-30')
  assert.deepEqual(aaa.annualEps, [4.6, 6, 7.9])
  assert.equal(bbb.name, 'Beta (SEC)') // Yahoo ไม่มีชื่อ ใช้ชื่อจาก SEC
  assert.match(bbb.notes.join(), /ดึง EPS จาก SEC ไม่ได้: HTTP 500/)
  assert.equal(bbb.quarterlyEps, undefined)
  assert.match(ccc.notes.join(), /ไม่พบใน SEC/)

  const result = evaluate(data)
  assert.equal(result.stocks[0].checks.C.status, 'pass')
  assert.match(result.stocks[0].checks.C.detail, /ไตรมาสสิ้น 2026-09-30/)
  assert.equal(result.stocks[2].checks.C.status, 'unknown')

  // ไม่ส่งข้อมูลติดต่อของ SEC ไปที่ Yahoo และไม่เรียก companyfacts ของตัวที่ไม่มีใน SEC
  for (const call of server.calls) {
    const sec = call.url.includes('sec.gov')
    assert.equal(call.userAgent, sec ? SEC_UA : YAHOO.userAgent, call.url)
  }
  assert.equal(server.calls.filter((call) => call.url.includes('companyfacts')).length, 2)
  assert.ok(waits.includes(LIMITS.yahooDelayMs) && waits.includes(LIMITS.secDelayMs))
})

test('ไม่ได้ตั้ง SEC_USER_AGENT: ไม่เรียก SEC เลย, ยังได้ราคา, บอกวิธีตั้งค่า', async () => {
  const server = fakeServer()
  const logs = []
  const { data, failures } = await fetchDataset(
    { tickers: ['AAA', 'CCC'], now: NOW },
    { getJson: server.getJson, wait: async () => {}, log: (line) => logs.push(line) },
  )
  assert.deepEqual(failures, [])
  assert.equal(server.calls.some((call) => call.url.includes('sec.gov')), false)
  assert.deepEqual(data.notes, [NO_SEC_NOTE])
  assert.match(logs.join('\n'), /SEC_USER_AGENT/)
  assert.equal(data.stocks[0].quarterlyEps, undefined)
  const result = evaluate(validate(data))
  assert.equal(result.stocks[0].checks.C.status, 'unknown')
  assert.equal(result.stocks[0].checks.A.status, 'unknown')
})

test('ไฟล์ ticker ของ SEC ดึงไม่ได้: ไม่เรียก companyfacts และบอกเหตุผล', async () => {
  const server = fakeServer({ tickers: false })
  const { data } = await run({ tickers: ['AAA'], secUserAgent: SEC_UA }, server)
  assert.match(data.notes.join(), /ดึงรายชื่อ ticker จาก SEC ไม่ได้ \(HTTP 403\)/)
  assert.equal(server.calls.some((call) => call.url.includes('companyfacts')), false)
  assert.equal(data.stocks.length, 1)
})

test('ดัชนีตลาดดึงไม่ได้: นับเป็นตัวที่ไม่สำเร็จ และข้อ M เป็น ไม่ทราบ', async () => {
  const { data, failures } = await run({ tickers: ['AAA'], market: '^NOPE' }, fakeServer())
  assert.equal(data.market, undefined)
  assert.match(failures[0].reason, /^ดัชนีตลาด:/)
  assert.equal(evaluate(validate(data)).market.status, 'unknown')
})

test('ticker: ตัวพิมพ์, BRK.B → BRK-B, ตัดซ้ำ, ไม่เกิน 100 ตัว, ต้องมีอย่างน้อย 1', async () => {
  const server = fakeServer()
  const { data } = await run({ tickers: ['aaa', 'AAA', ' ccc '] }, server)
  assert.deepEqual(data.stocks.map((stock) => stock.symbol), ['AAA', 'CCC'])
  const many = Array.from({ length: LIMITS.maxTickers + 1 }, (_, i) => `T${i}`)
  await assert.rejects(run({ tickers: many }, server), InputError)
  await assert.rejects(run({ tickers: [] }, server), InputError)
  assert.deepEqual(parseTickers('AAPL, msft\nNVDA;  BRK.B\n'), ['AAPL', 'msft', 'NVDA', 'BRK.B'])
})

test('ไฟล์ JSON ที่เขียนออก อ่านกลับแล้วได้รายงานเท่ากัน (รันซ้ำแบบ offline)', async () => {
  const { data } = await run({ tickers: ['AAA', 'BBB', 'CCC'], secUserAgent: SEC_UA }, fakeServer())
  const reloaded = validate(JSON.parse(JSON.stringify(data)))
  assert.equal(textReport(evaluate(reloaded)), textReport(evaluate(data)))
})

// --- getJson กับ HTTP server ในเครื่อง (ไม่ออกเน็ต) ---
let server
let base
const hits = {}
before(async () => {
  server = createServer((request, response) => {
    hits[request.url] = (hits[request.url] ?? 0) + 1
    const json = (status, body) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(JSON.stringify(body))
    }
    if (request.url === '/ok') return json(200, { ua: request.headers['user-agent'] })
    if (request.url === '/flaky') return hits['/flaky'] === 1 ? json(429, {}) : json(200, { ok: true })
    if (request.url === '/missing') return json(404, { chart: { result: null, error: { description: 'No data found' } } })
    if (request.url === '/always500') return json(500, {})
    if (request.url === '/notjson') {
      response.writeHead(200)
      return response.end('<html>')
    }
    response.writeHead(403, { 'content-type': 'text/html' })
    response.end('<html>Undeclared Automated Tool</html>')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})
after(() => server.close())

const quick = { wait: async () => {}, timeoutMs: 5_000 }

test('getJson: ส่ง User-Agent, ลองใหม่เมื่อ 429/5xx, ข้อความ error ของ Yahoo, ไม่ลองใหม่เมื่อ 403', async () => {
  assert.deepEqual(await getJson(`${base}/ok`, { userAgent: 'canslim-test/1', ...quick }), { ua: 'canslim-test/1' })
  assert.deepEqual(await getJson(`${base}/flaky`, { userAgent: 'x', ...quick }), { ok: true })
  assert.equal(hits['/flaky'], 2)
  await assert.rejects(getJson(`${base}/missing`, { userAgent: 'x', ...quick }), (error) => {
    return error instanceof HttpError && error.status === 404 && error.message === 'No data found (HTTP 404)'
  })
  await assert.rejects(getJson(`${base}/always500`, { userAgent: 'x', ...quick }), { status: 500 })
  assert.equal(hits['/always500'], 2)
  await assert.rejects(getJson(`${base}/forbidden`, { userAgent: 'x', ...quick }), { status: 403, message: 'HTTP 403' })
  assert.equal(hits['/forbidden'], 1)
  await assert.rejects(getJson(`${base}/notjson`, { userAgent: 'x', ...quick }), /ไม่ใช่ JSON/)
  await assert.rejects(getJson(`${base}/ok`, { ...quick }), /ต้องระบุ User-Agent/)
})

test('getJson: เชื่อมต่อไม่ได้ → HttpError status 0 หลังลองใหม่', async () => {
  const closed = createServer()
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve))
  const port = closed.address().port
  await new Promise((resolve) => closed.close(resolve))
  let waited = 0
  await assert.rejects(
    getJson(`http://127.0.0.1:${port}/`, { userAgent: 'x', timeoutMs: 2_000, wait: async () => waited++ }),
    (error) => error instanceof HttpError && error.status === 0 && /เชื่อมต่อไม่ได้/.test(error.message),
  )
  assert.equal(waited, 1)
})
