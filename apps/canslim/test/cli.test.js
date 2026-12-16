import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { InputError, validate } from '../src/input.js'
import { DISCLAIMER, htmlReport, textReport } from '../src/report.js'
import { evaluate } from '../src/canslim.js'
import { demoData, toBars, trendPoints } from '../src/synthetic.js'

const cli = fileURLToPath(new URL('../bin/canslim.js', import.meta.url))
const dir = mkdtempSync(join(tmpdir(), 'canslim-test-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' })

test('--demo พิมพ์ตารางทุกหุ้นพร้อมข้อความว่าไม่ใช่คำแนะนำการลงทุน', () => {
  const result = run('--demo')
  assert.equal(result.status, 0, result.stderr)
  for (const stock of demoData().stocks) assert.match(result.stdout, new RegExp(stock.symbol))
  assert.ok(result.stdout.includes(DISCLAIMER))
  assert.match(result.stdout, /ทะลุ pivot พร้อมวอลุ่ม/)
  assert.match(result.stdout, /stop \d+\.\d\d/)
})

test('--html สร้างหน้าที่มีกราฟ เส้น pivot/stop และไม่โหลดไฟล์ภายนอก', () => {
  const file = join(dir, 'report.html')
  const result = run('--demo', '--html', file)
  assert.equal(result.status, 0, result.stderr)
  const html = readFileSync(file, 'utf8')
  assert.match(html, /^<!DOCTYPE html>/)
  assert.equal((html.match(/<svg /g) ?? []).length, demoData().stocks.length)
  assert.match(html, />pivot \d/)
  assert.match(html, />stop \d/)
  assert.ok(html.includes(DISCLAIMER))
  assert.doesNotMatch(html, /<script|src="http|href="http/)
})

test('อ่านไฟล์ JSON ของผู้ใช้ได้ ข้อมูลที่ขาดแสดงเป็น ไม่ทราบ', () => {
  const file = join(dir, 'data.json')
  const bars = toBars(trendPoints(10, 20, 300), { seed: 3 })
  writeFileSync(file, JSON.stringify({ stocks: [{ symbol: 'MINE', bars }] }))
  const result = run(file)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /ตลาด \(M\): \?/)
  assert.match(result.stdout, /MINE\s+\? \? ✓ ✓ \? \? \?/)
})

test('ข้อมูลหรือคำสั่งผิด หยุดพร้อมเหตุผลและ exit 2', () => {
  const bad = join(dir, 'bad.json')
  writeFileSync(bad, JSON.stringify({ stocks: [{ symbol: 'X', bars: [{ date: '2025-01-02', high: 1, low: 2, close: 1, volume: 1 }] }] }))
  const notJson = join(dir, 'not.json')
  writeFileSync(notJson, '{oops')
  const cases = [
    [[bad], /stocks\[0\]\.bars\[0\] high ต่ำกว่า low/],
    [[notJson], /ไม่ใช่ JSON/],
    [[join(dir, 'missing.json')], /อ่านไฟล์/],
    [[], /เลือก --demo หรือไฟล์ข้อมูล/],
    [['--demo', '--html'], /--html ต้องตามด้วยชื่อไฟล์/],
    [['--nope'], /ไม่รู้จักตัวเลือก/],
  ]
  for (const [args, message] of cases) {
    const result = run(...args)
    assert.equal(result.status, 2, args.join(' '))
    assert.match(result.stderr, message)
  }
})

test('validate ตรวจรูปแบบทุกส่วน', () => {
  const bar = { date: '2025-01-02', high: 2, low: 1, close: 1.5, volume: 10 }
  const ok = { stocks: [{ symbol: 'A', bars: [bar] }] }
  assert.equal(validate(ok), ok)
  const broken = [
    null,
    { stocks: [] },
    { stocks: [{ symbol: '', bars: [bar] }] },
    { stocks: [{ symbol: 'A', bars: [bar] }, { symbol: 'A', bars: [bar] }] },
    { stocks: [{ symbol: 'A', bars: [{ ...bar, date: '2/1/2025' }] }] },
    { stocks: [{ symbol: 'A', bars: [bar, bar] }] },
    { stocks: [{ symbol: 'A', bars: [{ ...bar, close: 3 }] }] },
    { stocks: [{ symbol: 'A', bars: [{ ...bar, volume: 'x' }] }] },
    { stocks: [{ symbol: 'A', bars: [bar], quarterlyEps: [1, 'x'] }] },
    { market: { bars: [] }, stocks: [{ symbol: 'A', bars: [bar] }] },
    // ป้ายกำกับ EPS ต้องคู่กับค่า
    { stocks: [{ symbol: 'A', bars: [bar], quarterlyEps: [1, 2], quarterEnds: ['2025-03-31'] }] },
    { stocks: [{ symbol: 'A', bars: [bar], quarterlyEps: [1], quarterEnds: ['31/3/2025'] }] },
    { stocks: [{ symbol: 'A', bars: [bar], quarterlyEps: [1], quarterDerived: ['yes'] }] },
    { stocks: [{ symbol: 'A', bars: [bar], yearEnds: ['2025-12-31'] }] },
    { stocks: [{ symbol: 'A', bars: [bar], notes: [1] }] },
    { notes: 'x', stocks: [{ symbol: 'A', bars: [bar] }] },
    { note: 1, stocks: [{ symbol: 'A', bars: [bar] }] },
    { skipped: [{ symbol: 'X' }], stocks: [{ symbol: 'A', bars: [bar] }] },
    { market: { bars: [bar], notes: [null] }, stocks: [{ symbol: 'A', bars: [bar] }] },
  ]
  for (const data of broken) assert.throws(() => validate(data), InputError, JSON.stringify(data))
  const labelled = {
    note: 'n',
    notes: ['a'],
    skipped: [{ symbol: 'X', reason: 'r' }],
    market: { bars: [bar], notes: ['m'] },
    stocks: [
      {
        symbol: 'A',
        bars: [bar],
        quarterlyEps: [1],
        quarterEnds: ['2025-03-31'],
        quarterDerived: [false],
        annualEps: [4],
        yearEnds: ['2025-12-31'],
        notes: ['b'],
      },
    ],
  }
  assert.equal(validate(labelled), labelled)
})

test('fetch: คำสั่งผิดหยุดก่อนเรียกเน็ต และ exit 2', () => {
  const cases = [
    [['fetch'], /ต้องมี ticker อย่างน้อย 1 ตัว/],
    [['fetch', 'AAPL'], /ต้องมี --out/],
    [['fetch', 'AAPL', '--out'], /--out ต้องตามด้วยค่า/],
    [['fetch', 'AAPL', '--out', join(dir, 'x.json'), '--list', join(dir, 'none.txt')], /อ่านไฟล์/],
    [['fetch', 'AAPL', '--out', join(dir, 'x.json'), '--wat'], /ไม่รู้จักตัวเลือก --wat/],
  ]
  for (const [args, message] of cases) {
    const result = run(...args)
    assert.equal(result.status, 2, args.join(' '))
    assert.match(result.stderr, message)
    assert.match(result.stderr, /fetch <ticker…>/)
  }
})

test('รายงานแสดงวันที่ของข้อมูล, ตัวที่ดึงไม่ได้ และหมายเหตุ', () => {
  const data = demoData()
  data.note = 'แหล่งข้อมูลทดสอบ'
  data.notes = ['หมายเหตุชุดข้อมูล']
  data.skipped = [{ symbol: 'GONE', reason: 'ไม่มีข้อมูล' }]
  data.market.notes = ['ตัดแท่งวันนี้']
  data.stocks[0].notes = ['หมายเหตุ <หุ้น>']
  const result = evaluate(validate(data))
  const text = textReport(result)
  assert.match(text, /^ข้อมูลราคาถึง \d{4}-\d{2}-\d{2}/)
  assert.match(text, /ดึงไม่ได้: GONE — ไม่มีข้อมูล/)
  assert.match(text, /หมายเหตุ: หมายเหตุชุดข้อมูล/)
  assert.match(text, /หมายเหตุ: ตลาด: ตัดแท่งวันนี้/)
  assert.match(text, /แหล่งข้อมูลทดสอบ/)
  const html = htmlReport(result)
  assert.ok(html.includes('<li>หมายเหตุ &lt;หุ้น&gt;</li>'))
  assert.ok(html.includes('ดึงไม่ได้: GONE'))
  assert.ok(html.includes('ข้อมูลราคาถึง'))
})

test('HTML escape ชื่อหุ้นที่มีอักขระพิเศษ', () => {
  const data = demoData()
  data.stocks[0].symbol = '<b>X</b>'
  data.stocks[0].name = '"&'
  const html = htmlReport(evaluate(data))
  assert.ok(!html.includes('<b>X</b>'))
  assert.ok(html.includes('&lt;b&gt;X&lt;/b&gt;'))
})
