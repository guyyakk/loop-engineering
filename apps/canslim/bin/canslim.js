#!/usr/bin/env node
// ใช้:
//   node bin/canslim.js --demo [--html รายงาน.html]
//   node bin/canslim.js ข้อมูล.json [--html รายงาน.html]
//   node bin/canslim.js fetch <ticker…> [--list ไฟล์] --out ข้อมูล.json [--market ^GSPC] [--html รายงาน.html]
// exit 0 สำเร็จ, 1 fetch ได้ไม่ครบทุก ticker (หรือไม่ได้เลย), 2 ใช้คำสั่งผิดหรือข้อมูลผิดรูปแบบ
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { evaluate } from '../src/canslim.js'
import { fetchDataset, parseTickers } from '../src/fetch.js'
import { getJson } from '../src/http.js'
import { InputError, validate } from '../src/input.js'
import { htmlReport, textReport } from '../src/report.js'
import { demoData } from '../src/synthetic.js'

const USAGE = [
  'ใช้: node bin/canslim.js (--demo | <ไฟล์.json>) [--html <ไฟล์.html>]',
  '     node bin/canslim.js fetch <ticker…> [--list <ไฟล์>] --out <ไฟล์.json> [--market ^GSPC] [--html <ไฟล์.html>]',
].join('\n')

function parseReport(args) {
  const options = { demo: false, file: null, html: null }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--demo') options.demo = true
    else if (arg === '--html') {
      options.html = args[++i]
      if (!options.html) throw new InputError('--html ต้องตามด้วยชื่อไฟล์')
    } else if (arg.startsWith('-')) throw new InputError(`ไม่รู้จักตัวเลือก ${arg}`)
    else if (options.file) throw new InputError('ใส่ไฟล์ข้อมูลได้ไฟล์เดียว')
    else options.file = arg
  }
  if (options.demo === Boolean(options.file)) throw new InputError('เลือก --demo หรือไฟล์ข้อมูลอย่างใดอย่างหนึ่ง')
  return options
}

function parseFetch(args) {
  const options = { tickers: [], list: null, out: null, market: '^GSPC', html: null }
  const value = (i, flag) => {
    const next = args[i + 1]
    if (!next || next.startsWith('--')) throw new InputError(`${flag} ต้องตามด้วยค่า`)
    return next
  }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--list') options.list = value(i++, arg)
    else if (arg === '--out') options.out = value(i++, arg)
    else if (arg === '--market') options.market = value(i++, arg)
    else if (arg === '--html') options.html = value(i++, arg)
    else if (arg.startsWith('-')) throw new InputError(`ไม่รู้จักตัวเลือก ${arg}`)
    else options.tickers.push(arg)
  }
  if (options.list) options.tickers.push(...parseTickers(readText(options.list)))
  if (options.tickers.length === 0) throw new InputError('fetch ต้องมี ticker อย่างน้อย 1 ตัว (หรือ --list <ไฟล์>)')
  if (!options.out) throw new InputError('fetch ต้องมี --out <ไฟล์.json> สำหรับเก็บข้อมูล')
  return options
}

function readText(file) {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    throw new InputError(`อ่านไฟล์ ${file} ไม่ได้: ${error.code ?? error.message}`)
  }
}

function load(file) {
  const text = readText(file)
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new InputError(`${file} ไม่ใช่ JSON: ${error.message}`)
  }
}

/** ชื่อ+อีเมลผู้ติดต่อสำหรับ SEC: env ก่อน แล้ว apps/canslim/.env (ไฟล์นี้ไม่ลง git) */
function secUserAgent() {
  const fromEnv = process.env.SEC_USER_AGENT?.trim()
  if (fromEnv) return fromEnv
  try {
    return parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8')).SEC_USER_AGENT?.trim() || null
  } catch {
    return null
  }
}

function write(file, text) {
  mkdirSync(dirname(resolve(file)), { recursive: true })
  writeFileSync(file, text)
}

function report(data, html, title) {
  const result = evaluate(data)
  console.log(textReport(result))
  if (html) {
    write(html, htmlReport(result, { title }))
    console.log(`\nเขียนรายงาน HTML ที่ ${html}`)
  }
}

async function runFetch(options) {
  const { data, failures } = await fetchDataset(
    { tickers: options.tickers, market: options.market, secUserAgent: secUserAgent() },
    { getJson, log: (line) => console.error(line) },
  )
  if (data.stocks.length === 0) {
    console.error('ไม่ได้ข้อมูลหุ้นเลย จึงไม่เขียนไฟล์')
    return 1
  }
  validate(data)
  write(options.out, JSON.stringify(data))
  const self = relative(process.cwd(), fileURLToPath(import.meta.url))
  console.error(`เขียนข้อมูลที่ ${options.out} — รันซ้ำแบบ offline: node ${self} ${options.out}\n`)
  report(data, options.html, 'CANSLIM prelim — หุ้นสหรัฐ')
  return failures.length ? 1 : 0
}

async function main(args) {
  if (args[0] === 'fetch') return runFetch(parseFetch(args.slice(1)))
  const options = parseReport(args)
  const data = validate(options.demo ? demoData() : load(options.file))
  report(data, options.html, options.demo ? 'CANSLIM prelim — ข้อมูลสาธิต' : 'CANSLIM prelim')
  return 0
}

try {
  process.exitCode = await main(process.argv.slice(2))
} catch (error) {
  if (!(error instanceof InputError)) throw error
  console.error(`ผิดพลาด: ${error.message}\n${USAGE}`)
  process.exitCode = 2
}
