// รันทุก job ใน .github/workflows/verify.yml ในเครื่อง บนสำเนาไฟล์ที่ git จะ commit — หลักฐานก่อน push ว่า CI จะผ่าน
// ใช้แค่ Node ไม่ต้องติดตั้ง package
// รัน: node scripts/ci-local.mjs [ชื่อ job ...]   (ไม่ใส่ = ทุก job ตามลำดับในไฟล์)
// exit 0 = ผ่านทุก job, 1 = มี job ไม่ผ่าน, 2 = รันไม่ได้ (เช่น verify.yml ใช้รูปแบบที่ยังไม่รองรับ)
// การออกแบบและสิ่งที่ยังต่างจาก GitHub อยู่ใน docs/tasks/2026-12-04-ci-local-runner.md
import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const WORKFLOW = '.github/workflows/verify.yml'

/** ปัญหาที่ทำให้ตอบไม่ได้ว่า CI จะผ่านหรือไม่ (exit 2) แยกจาก job ที่ไม่ผ่าน (exit 1) */
export class SetupError extends Error {}

function stop(line, message) {
  throw new SetupError(line ? `บรรทัด ${line}: ${message}` : message)
}

function unsupported(line, what) {
  stop(line, `ยังไม่รองรับ ${what} — ci-local อ่านได้เฉพาะรูปแบบที่ verify.yml ใช้อยู่ ถ้าจำเป็นให้เพิ่มใน scripts/ci-local.mjs พร้อม test`)
}

// ---------- YAML: เฉพาะรูปแบบที่ verify.yml ใช้ ----------
// comment, mapping และ list แบบ block, ค่าบรรทัดเดียวแบบไม่มี quote, flow list อย่าง [main]
// รูปแบบอื่นหยุดพร้อมเลขบรรทัด เพราะอ่านผิดแบบเงียบ ๆ แล้วได้ "ผ่าน" จะไม่ใช่หลักฐาน

/** เลขบรรทัดของแต่ละ key ใน mapping (ไม่นับเป็นข้อมูล) ใช้บอกตำแหน่งตอนเจอ key ที่ไม่รองรับ */
const LINES = Symbol('lines')
const KEY = /^(\w[\w./-]*):(?:[ \t]+(.*))?$/
const isItem = (content) => content === '-' || content.startsWith('- ')
const lineOf = (map, key) => map[LINES]?.get(key)

/** ค่าที่ YAML ให้ความหมายพิเศษหรือต้องใส่ quote — ไม่อ่านแบบเดา */
const SPECIAL = [
  [/^["']/, 'ค่าในเครื่องหมายคำพูด'],
  [/^[|>]/, 'block scalar (| หรือ >)'],
  [/^[&*!]/, 'anchor, alias หรือ tag (& * !)'],
  [/^[{[]/, 'flow mapping หรือ flow list ซ้อน ({ } หรือ [ ])'],
  [/^([%@`,\]}]|[-?:](\s|$))/, 'ค่าที่ขึ้นต้นด้วยอักขระพิเศษของ YAML'],
  [/:(\s|$)/, 'ค่าที่มี ": " หรือลงท้ายด้วย ":" (YAML ต้องใส่ quote)'],
]

/** ตัด comment: # ที่ต้นข้อความ หรือที่มีช่องว่างนำหน้า — ตัดได้เลยเพราะไม่รองรับค่าใน quote */
function withoutComment(text) {
  if (text.startsWith('#')) return ''
  const at = text.search(/[ \t]#/)
  return at < 0 ? text : text.slice(0, at)
}

/** บรรทัดที่มีเนื้อหา พร้อมระยะย่อหน้าและเลขบรรทัด */
function contentLines(text) {
  const lines = []
  text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = index + 1
      const lead = raw.match(/^[ \t]*/)[0]
      const content = withoutComment(raw.slice(lead.length)).trimEnd()
      if (!content) return
      if (lead.includes('\t')) unsupported(line, 'การย่อหน้าด้วย tab')
      if (!lead && /^(---|\.\.\.)(\s|$)/.test(content)) unsupported(line, 'หลายเอกสารในไฟล์เดียว (--- หรือ ...)')
      lines.push({ indent: lead.length, content, line })
    })
  return lines
}

function plain(text, line, inFlow) {
  if (!text) unsupported(line, 'ค่าว่างใน flow list')
  for (const [pattern, what] of SPECIAL) if (pattern.test(text)) unsupported(line, what)
  if (inFlow && /[[\]{}]/.test(text)) unsupported(line, 'flow list ซ้อน')
  return text
}

function scalar(raw, line) {
  const text = raw.trim()
  if (!text.startsWith('[')) return plain(text, line, false)
  if (!text.endsWith(']')) unsupported(line, 'flow list หลายบรรทัด')
  const inner = text.slice(1, -1).trim()
  return inner ? inner.split(',').map((item) => plain(item.trim(), line, true)) : []
}

function parseBlock(lines, i, indent) {
  return isItem(lines[i].content) ? parseList(lines, i, indent) : parseMap(lines, i, indent)
}

function parseMap(lines, i, indent) {
  const map = {}
  const keyLines = new Map()
  Object.defineProperty(map, LINES, { value: keyLines })
  while (i < lines.length && lines[i].indent === indent) {
    const { content, line } = lines[i]
    if (isItem(content)) unsupported(line, 'list ที่ย่อหน้าเท่ากับ key ของมัน (ย่อหน้า - เข้าไปอีกระดับ)')
    const match = content.match(KEY)
    if (!match) unsupported(line, `บรรทัดรูปแบบ "${content}" (รองรับ key: ค่า)`)
    const [, key, raw] = match
    if (keyLines.has(key)) stop(line, `key "${key}" ซ้ำ`)
    keyLines.set(key, line)
    i++
    const nested = i < lines.length && lines[i].indent > indent
    if (raw) {
      map[key] = scalar(raw, line)
      if (nested) unsupported(lines[i].line, 'ค่าหลายบรรทัด')
    } else if (nested) {
      ;[map[key], i] = parseBlock(lines, i, lines[i].indent)
    } else {
      map[key] = null
    }
  }
  return [map, i]
}

function parseList(lines, i, indent) {
  const list = []
  while (i < lines.length && lines[i].indent === indent && isItem(lines[i].content)) {
    const { content, line } = lines[i]
    const rest = content.slice(1).trimStart()
    if (!rest) unsupported(line, 'ข้อใน list ที่ค่าอยู่บรรทัดถัดไป')
    if (isItem(rest)) unsupported(line, 'list ซ้อนในบรรทัดเดียว (- -)')
    if (KEY.test(rest)) {
      // key แรกอยู่บรรทัดเดียวกับ - จึงเป็นบรรทัดแรกของ mapping ที่ย่อหน้าเท่ากับตำแหน่งของ key นั้น
      lines[i] = { indent: indent + content.length - rest.length, content: rest, line }
      let item
      ;[item, i] = parseMap(lines, i, lines[i].indent)
      list.push(item)
    } else {
      list.push(scalar(rest, line))
      i++
      if (i < lines.length && lines[i].indent > indent) unsupported(lines[i].line, 'ค่าหลายบรรทัด')
    }
  }
  return [list, i]
}

/** อ่าน YAML ตามรูปแบบข้างบน — รูปแบบอื่นหยุดด้วย SetupError พร้อมเลขบรรทัด */
export function parseYaml(text) {
  const lines = contentLines(text)
  if (!lines.length) return null
  const [value, next] = parseBlock(lines, 0, lines[0].indent)
  if (next < lines.length) stop(lines[next].line, 'ย่อหน้าไม่ตรงกับระดับใดก่อนหน้า')
  return value
}

// ---------- GitHub Actions: เฉพาะ key และ action ที่ verify.yml ใช้ ----------
// key อย่าง if, env, shell, needs, strategy เปลี่ยนผลของ CI จึงหยุดแทนการข้ามไปเงียบ ๆ

function asMap(value, line, what) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) stop(line, `${what} ต้องเป็น mapping (key: ค่า)`)
  return value
}

function asText(value, line, what) {
  if (typeof value !== 'string') stop(line, `${what} ต้องเป็นค่าบรรทัดเดียว`)
  return value
}

function onlyKeys(map, allowed, where) {
  for (const key of Object.keys(map)) if (!allowed.includes(key)) unsupported(lineOf(map, key), `key "${key}" (${where})`)
}

function readStep(value, line, jobId, jobCwd) {
  const where = `ขั้นของ job ${jobId}`
  const step = asMap(value, line, where)
  const first = step[LINES].values().next().value
  onlyKeys(step, ['name', 'uses', 'with', 'run', 'working-directory'], where)
  const text = (key) => asText(step[key], lineOf(step, key), key)
  const name = 'name' in step ? text('name') : null
  if (('run' in step) === ('uses' in step)) stop(first, `${where} ต้องมี run หรือ uses อย่างใดอย่างหนึ่ง`)

  if ('run' in step) {
    if ('with' in step) unsupported(lineOf(step, 'with'), 'with ในขั้น run')
    const run = text('run')
    return { kind: 'run', name: name ?? `Run ${run}`, run, cwd: 'working-directory' in step ? text('working-directory') : jobCwd }
  }
  const uses = text('uses')
  if ('working-directory' in step) unsupported(lineOf(step, 'working-directory'), 'working-directory ในขั้น uses')
  if (/^actions\/checkout@/.test(uses)) {
    if ('with' in step) unsupported(lineOf(step, 'with'), 'with ของ actions/checkout')
    return { kind: 'checkout', name: name ?? uses }
  }
  if (/^actions\/setup-node@/.test(uses)) {
    const options = asMap(step.with ?? null, lineOf(step, 'with') ?? first, 'with ของ actions/setup-node (ต้องมี node-version)')
    onlyKeys(options, ['node-version', 'cache', 'cache-dependency-path'], 'with ของ actions/setup-node')
    const version = asText(options['node-version'], lineOf(options, 'node-version') ?? lineOf(step, 'with'), 'node-version ของ actions/setup-node')
    if (!/^\d+$/.test(version)) unsupported(lineOf(options, 'node-version'), `node-version "${version}" (รองรับเฉพาะเลข major เช่น 24)`)
    return { kind: 'node', name: name ?? uses, version }
  }
  return unsupported(lineOf(step, 'uses'), `action ${uses} (รองรับ actions/checkout และ actions/setup-node)`)
}

function readJob(id, value, line) {
  const where = `job ${id}`
  const job = asMap(value, line, where)
  onlyKeys(job, ['name', 'runs-on', 'defaults', 'steps'], where)
  let cwd = '.'
  if ('defaults' in job) {
    const defaults = asMap(job.defaults, lineOf(job, 'defaults'), `defaults ของ ${where}`)
    onlyKeys(defaults, ['run'], `defaults ของ ${where}`)
    const run = asMap(defaults.run, lineOf(defaults, 'run'), `defaults.run ของ ${where}`)
    onlyKeys(run, ['working-directory'], `defaults.run ของ ${where}`)
    cwd = asText(run['working-directory'], lineOf(run, 'working-directory') ?? lineOf(defaults, 'run'), `defaults.run.working-directory ของ ${where}`)
  }
  if (!Array.isArray(job.steps) || !job.steps.length) stop(lineOf(job, 'steps') ?? line, `steps ของ ${where} ต้องเป็น list ที่มีอย่างน้อย 1 ขั้น`)
  return {
    id,
    runsOn: 'runs-on' in job ? asText(job['runs-on'], lineOf(job, 'runs-on'), 'runs-on') : null,
    steps: job.steps.map((step) => readStep(step, lineOf(job, 'steps'), id, cwd)),
  }
}

/** job ทั้งหมดตามลำดับในไฟล์ — key หรือ action ที่ไม่รองรับหยุดก่อนรัน */
export function readWorkflow(text) {
  const root = asMap(parseYaml(text), 1, 'workflow')
  onlyKeys(root, ['name', 'on', 'jobs'], 'workflow')
  const jobs = asMap(root.jobs ?? null, lineOf(root, 'jobs') ?? 1, 'jobs')
  return Object.keys(jobs).map((id) => readJob(id, jobs[id], lineOf(jobs, id)))
}

// ---------- สำเนาไฟล์ที่จะ commit ----------

function git(cwd, args, allowFail = false) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.error) throw new SetupError(`เรียก git ไม่ได้: ${result.error.message}`)
  if (result.status !== 0 && !allowFail) throw new SetupError(`git ${args.join(' ')} ไม่ผ่าน: ${result.stderr.trim()}`)
  return result.stdout
}

const CR_EOL = /^(crlf|mixed)$/

/**
 * คัดลอกไฟล์จาก `git ls-files -co --exclude-standard` (สิ่งที่ `git add -A` จะ commit) ไปที่ dest แบบที่ CI บน Linux เห็น:
 * CRLF เป็น LF เมื่อ core.autocrlf เป็น true/input, ไม่มี attribute, ในเครื่องเป็น crlf/mixed และใน index ยังไม่มี CRLF
 * (git ไม่แปลงไฟล์ที่ commit แบบมี CRLF ไว้แล้ว) — text/binary และ line ending ใช้ค่าที่ git บอกผ่าน --eol
 */
export function exportFiles(repo, dest) {
  const autocrlf = git(repo, ['config', '--get', 'core.autocrlf'], true).trim().toLowerCase()
  const normalizes = ['true', 'yes', 'on', '1', 'input'].includes(autocrlf)
  mkdirSync(dest, { recursive: true })
  const seen = new Set()
  let files = 0
  let converted = 0
  for (const record of git(repo, ['ls-files', '-z', '--eol', '-co', '--exclude-standard']).split('\0')) {
    if (!record) continue
    const tab = record.indexOf('\t')
    const eol = tab < 0 ? null : record.slice(0, tab).match(/^i\/(\S*)\s+w\/(\S*)\s+attr\/(.*?)\s*$/)
    if (!eol) throw new SetupError(`อ่านผลของ git ls-files --eol ไม่ได้: ${JSON.stringify(record)}`)
    const path = record.slice(tab + 1)
    const source = join(repo, path)
    // ชื่อซ้ำ (merge ค้าง), ลบในเครื่องแล้วแต่ยังไม่ stage, หรือเป็นโฟลเดอร์ (submodule, repo ซ้อน)
    if (seen.has(path) || !existsSync(source) || !statSync(source).isFile()) continue
    seen.add(path)
    const [, index, worktree, attr] = eol
    if (attr && attr !== '-text') {
      throw new SetupError(`ยังไม่รองรับ .gitattributes ที่ตั้ง text/eol (${path}: ${attr}) — ถ้าจำเป็นให้เพิ่มใน scripts/ci-local.mjs พร้อม test`)
    }
    const target = join(dest, path)
    mkdirSync(dirname(target), { recursive: true })
    if (normalizes && !attr && CR_EOL.test(worktree) && !CR_EOL.test(index)) {
      writeFileSync(target, readFileSync(source, 'latin1').replaceAll('\r\n', '\n'), 'latin1')
      converted++
    } else {
      copyFileSync(source, target)
    }
    files++
  }
  return { files, converted }
}

// ---------- รัน job ----------

/** bash แบบที่ GitHub ใช้กับขั้น run บน Linux; บน Windows ใช้ bash ของ Git for Windows เพราะ bash ใน PATH อาจไม่มีหรือเป็น WSL */
function findBash(repo) {
  if (process.platform !== 'win32') return 'bash'
  const root = resolve(git(repo, ['--exec-path']).trim(), '..', '..', '..')
  const bash = ['bin', 'usr/bin'].map((folder) => join(root, folder, 'bash.exe')).find((path) => existsSync(path))
  if (!bash) throw new SetupError(`ไม่พบ bash ของ Git for Windows ใน ${root} — CI รันขั้น run ด้วย bash จึงต้องใช้ bash เหมือนกัน`)
  return bash
}

/** ใส่โฟลเดอร์ไว้หน้า PATH (Windows ใช้ชื่อ Path ได้ จึงหา key แบบไม่สนตัวพิมพ์) */
function withPath(env, folder) {
  const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH'
  return { ...env, [key]: env[key] ? `${folder}${delimiter}${env[key]}` : folder }
}

/** รันขั้นของ job ในโฟลเดอร์ว่างของตัวเอง และหยุดที่ขั้นแรกที่ไม่ผ่านแบบ GitHub */
function runJob(job, { tree, workspace, bash, env }) {
  mkdirSync(workspace)
  let stepEnv = env
  for (const [index, step] of job.steps.entries()) {
    const failed = (reason) => ({ ok: false, step: step.name, reason })
    if (step.kind === 'checkout') {
      console.log(`▸ ${step.name} — คัดลอกสำเนาไฟล์ที่จะ commit`)
      cpSync(tree, workspace, { recursive: true })
    } else if (step.kind === 'node') {
      const local = process.versions.node
      console.log(`▸ ${step.name} — Node ในเครื่อง v${local}, CI ใช้ node-version ${step.version}`)
      if (local.split('.')[0] !== step.version) return failed(`Node ในเครื่อง v${local} ไม่ตรงกับ node-version ${step.version} ของ CI`)
      stepEnv = withPath(stepEnv, dirname(process.execPath))
    } else {
      console.log(`▸ ${step.name}${step.cwd === '.' ? '' : ` [${step.cwd}]`}\n  $ ${step.run}`)
      const cwd = resolve(workspace, step.cwd)
      if (!existsSync(cwd)) return failed(`ไม่มีโฟลเดอร์ ${step.cwd}`)
      const script = `${workspace}-step-${index + 1}.sh`
      writeFileSync(script, `${step.run}\n`)
      const result = spawnSync(bash, ['-e', script.replaceAll('\\', '/')], { cwd, env: stepEnv, stdio: ['ignore', 'inherit', 'inherit'] })
      if (result.error) return failed(`เรียก bash ไม่ได้: ${result.error.message}`)
      if (result.status !== 0) return failed(result.status === null ? `หยุดด้วย ${result.signal}` : `exit ${result.status}`)
    }
  }
  return { ok: true }
}

/** รัน job ที่ระบุ (ไม่ระบุ = ทุก job) แล้วคืน exit code */
export function main(args) {
  let work = null
  try {
    const repo = git(dirname(fileURLToPath(import.meta.url)), ['rev-parse', '--show-toplevel']).trim()
    const bash = findBash(repo)
    work = mkdtempSync(join(tmpdir(), 'ci-local-'))
    const tree = join(work, 'tree')
    const { files, converted } = exportFiles(repo, tree)
    const workflow = join(tree, WORKFLOW)
    if (!existsSync(workflow)) throw new SetupError(`${WORKFLOW} ไม่อยู่ในไฟล์ที่ git จะ commit`)
    let jobs
    try {
      jobs = readWorkflow(readFileSync(workflow, 'utf8'))
    } catch (error) {
      if (error instanceof SetupError) error.message = `${WORKFLOW} ${error.message}`
      throw error
    }
    const unknown = args.filter((id) => !jobs.some((job) => job.id === id))
    if (unknown.length) throw new SetupError(`ไม่มี job ${unknown.join(', ')} ใน ${WORKFLOW} — มี: ${jobs.map((job) => job.id).join(', ')}`)
    const selected = jobs.filter((job) => !args.length || args.includes(job.id))
    const env = { ...process.env, CI: 'true', TZ: 'UTC' }

    console.log(`ci-local: สำเนาไฟล์ที่จะ commit ${files} ไฟล์ (แปลง CRLF เป็น LF ${converted} ไฟล์) · ขั้น run ใช้ bash -e (${bash}) · TZ=UTC · CI=true`)
    const results = selected.map((job, index) => {
      console.log(`\n━━ job ${job.id}${job.runsOn ? ` (บน GitHub: ${job.runsOn})` : ''} ━━`)
      return { id: job.id, ...runJob(job, { tree, workspace: join(work, `job-${index + 1}`), bash, env }) }
    })
    console.log('\n━━ สรุป ━━')
    for (const { id, ok, step, reason } of results) console.log(ok ? `  ผ่าน: ${id}` : `  ไม่ผ่าน: ${id} — ขั้น "${step}" ${reason}`)
    const failed = results.filter((result) => !result.ok).length
    console.log(failed ? `ไม่ผ่าน ${failed} จาก ${results.length} job` : `ผ่านทุก job (${results.length} job)`)
    return failed ? 1 : 0
  } catch (error) {
    console.error(`ci-local: ${error instanceof SetupError ? error.message : error.stack}`)
    return 2
  } finally {
    if (work) {
      try {
        rmSync(work, { recursive: true, force: true, maxRetries: 5 })
      } catch (error) {
        console.error(`ci-local: ลบโฟลเดอร์ชั่วคราว ${work} ไม่ได้ (${error.message}) — ลบเองได้`)
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2))
}
