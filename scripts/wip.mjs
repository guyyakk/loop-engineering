// งานค้างในเครื่องนี้ของทุก git worktree: ไฟล์ที่ยังไม่ commit, commit ที่ยังไม่ push และ spec ที่ยังไม่อยู่ใน main
// รันก่อนเปิด spec ใหม่ เพื่อไม่ให้ทำงานที่มีคนทำอยู่แล้วใน worktree อื่น — อ่านอย่างเดียว ใช้แค่ Node กับ git
// รัน: node scripts/wip.mjs [โฟลเดอร์ repo]   (ไม่ใส่ = repo ที่ไฟล์นี้อยู่)
// exit 0 = ไม่มีอะไรต้องดู, 1 = มี (สรุปอยู่ท้ายผล), 2 = รันไม่ได้
import { spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { SPEC_NAME, SPEC_STATUSES, readSpec } from './check-docs.mjs'

/** ไม่ได้ commit หรือ push เกินกี่วันถึงนับว่าค้าง */
export const STALE_DAYS = 7

const DAY = 24 * 60 * 60 * 1000
const [, DONE, WAITING] = SPEC_STATUSES
const TASKS = 'docs/tasks/'

/** worktree อื่นอาจมี session ทำงานอยู่ จึงห้าม git เขียน index เพื่อ refresh ระหว่างอ่าน (--no-optional-locks) */
function git(cwd, ...args) {
  const result = spawnSync('git', ['--no-optional-locks', ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.error) throw new Error(`เรียก git ไม่ได้: ${result.error.message}`)
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} ไม่ผ่านใน ${cwd}: ${result.stderr.trim()}`)
  return result.stdout
}

function baseBranch(repo) {
  const branches = git(repo, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/main', 'refs/heads/master').split(/\s+/)
  const base = ['main', 'master'].find((name) => branches.includes(name))
  if (!base) throw new Error('ไม่พบ branch main หรือ master')
  return base
}

/** worktree ทั้งหมดที่โฟลเดอร์ยังอยู่ อันแรกคือโฟลเดอร์หลัก */
function worktreesOf(repo) {
  return git(repo, 'worktree', 'list', '--porcelain')
    .trim()
    .split(/\r?\n\r?\n/)
    .filter((block) => !/^(bare|prunable)\b/m.test(block))
    .map((block) => ({
      path: block.match(/^worktree (.*)$/m)[1],
      branch: block.match(/^branch refs\/heads\/(.*)$/m)?.[1] ?? '(ไม่ได้อยู่บน branch)',
    }))
}

/** ไฟล์ที่ยังไม่ commit พร้อมเวลาแก้ล่าสุด (null = ไฟล์ที่ถูกลบ) ไม่รวม .claude/ ซึ่งเป็นค่าตั้งของเครื่องมือ */
function uncommittedOf(tree) {
  const records = git(tree, 'status', '--porcelain', '-z', '-uall').split('\0')
  const files = []
  for (let i = 0; i < records.length; i++) {
    if (!records[i]) continue
    const path = records[i].slice(3)
    if (/[RC]/.test(records[i].slice(0, 2))) i++ // ไฟล์ที่ย้าย: record ถัดไปคือชื่อเดิม
    if (path.startsWith('.claude/')) continue
    files.push({ path, changed: statSync(join(tree, path), { throwIfNoEntry: false })?.mtimeMs ?? null })
  }
  return files
}

/** commit ที่ไม่อยู่บน remote ใดเลย (repo ที่ไม่มี remote ไม่มีที่ให้ push จึงไม่นับ) */
function localCommitsOf(tree) {
  if (!git(tree, 'remote').trim()) return { count: 0, last: null }
  const count = Number(git(tree, 'rev-list', '--count', 'HEAD', '--not', '--remotes'))
  return { count, last: count ? Number(git(tree, 'log', '-1', '--format=%ct')) * 1000 : null }
}

/** spec ที่ไฟล์ยังไม่อยู่ใน main หรือแก้ค้างอยู่ */
function specsOf(tree, base, inBase, uncommitted) {
  const pending = new Set(uncommitted.map((file) => file.path))
  // ระหว่างรวม main เข้ามา git นับ spec ของ main เป็นไฟล์ที่ยังไม่ commit ทั้งที่เหมือนใน main ทุกตัวอักษร
  const differs = new Set(git(tree, 'diff', '--name-only', '-z', base, '--', TASKS).split('\0'))
  let names = []
  try {
    names = readdirSync(join(tree, TASKS))
  } catch {
    // worktree ที่ไม่มีโฟลเดอร์ spec
  }
  return names
    .filter((name) => SPEC_NAME.test(name))
    .map((name) => ({ name, isNew: !inBase.has(name), committed: !pending.has(TASKS + name) }))
    .filter((spec) => spec.isNew || (!spec.committed && differs.has(TASKS + spec.name)))
    .map((spec) => ({ ...spec, status: readSpec(join(tree, TASKS, spec.name)).status }))
}

const dateOf = (name) => name.slice(0, 10)
const topicOf = (name) => name.slice(11, -'.md'.length)

/** เลขลำดับใน epic ("openloops-12-demo-data" → "openloops-12") ห้ามซ้ำกัน; spec ที่ไม่มีเลขใช้ทั้งชื่อ */
const keyOf = (name) => topicOf(name).match(/^.+?-\d{1,3}[a-z]?(?=-)/)?.[0] ?? topicOf(name)

/**
 * spec คนละไฟล์ที่เป็นเรื่องเดียวกันหรือใช้เลขเดียวกัน โดยมีอย่างน้อยหนึ่งไฟล์ที่ยังไม่อยู่ใน main
 * ไฟล์ชื่อเดียวกันในหลาย worktree คือไฟล์เดียวที่ติดมากับ branch จึงไม่นับ
 */
function clashes(trees, inBase, base) {
  const files = new Map([...inBase].filter((name) => SPEC_NAME.test(name)).map((name) => [name, { isNew: false, where: [`อยู่ใน ${base} แล้ว`] }]))
  for (const tree of trees) {
    for (const spec of tree.specs.filter((spec) => spec.isNew)) {
      if (!files.has(spec.name)) files.set(spec.name, { isNew: true, where: [] })
      files.get(spec.name).where.push(`${tree.branch}, ${spec.status ?? 'ไม่มี Status'}${spec.committed ? '' : ', ยังไม่ commit'}`)
    }
  }
  const groups = Map.groupBy([...files], ([name]) => keyOf(name))
  return [...groups]
    .filter(([, group]) => group.length > 1 && group.some(([, file]) => file.isNew))
    .map(([key, group]) => {
      const same = new Set(group.map(([name]) => topicOf(name))).size === 1
      const list = group.map(([name, { where }]) => `\n     - ${name} (${where.join(' / ')})`).join('')
      return `${same ? `เรื่องเดียวกันมี ${group.length} ไฟล์` : `เลข ${key} ถูกใช้ซ้ำ`}:${list}`
    })
}

const pad = (n) => String(n).padStart(2, '0')
function day(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** โฟลเดอร์ที่ไฟล์อยู่ (ลึกสุด 2 ชั้น) ให้พอรู้ว่าเป็นงานอะไร */
function areas(files) {
  const names = [...new Set(files.map(({ path }) => path.split('/').slice(0, path.split('/').length > 2 ? 2 : 1).join('/')))]
  return names.slice(0, 4).join(', ') + (names.length > 4 ? ` และอีก ${names.length - 4} ที่` : '')
}

/** สำรวจทุก worktree: รายละเอียดแต่ละที่ และรายการที่ต้องดู */
export function survey(repo, now = Date.now()) {
  const base = baseBranch(repo)
  const inBase = new Set(git(repo, 'ls-tree', '-z', '--name-only', base, TASKS).split('\0').filter(Boolean).map((path) => path.slice(TASKS.length)))
  const age = (ms) => Math.floor((now - ms) / DAY)
  const trees = worktreesOf(repo).map((tree) => {
    const files = uncommittedOf(tree.path)
    return { ...tree, files, commits: localCommitsOf(tree.path), specs: specsOf(tree.path, base, inBase, files) }
  })

  const problems = clashes(trees, inBase, base)
  for (const { branch, files, commits, specs } of trees) {
    const found = []
    const closed = specs.filter((spec) => !spec.committed && (spec.status === DONE || spec.status === WAITING))
    if (closed.length) found.push(`ปิด spec แล้วแต่ยังไม่ commit: ${closed.map((spec) => topicOf(spec.name)).join(', ')}`)
    const stale = files.filter(({ changed }) => changed !== null && age(changed) >= STALE_DAYS)
    if (stale.length) {
      const oldest = Math.min(...stale.map(({ changed }) => changed))
      found.push(`${stale.length} ไฟล์ไม่ได้ commit ตั้งแต่ ${day(oldest)} (${age(oldest)} วัน): ${areas(stale)}`)
    }
    if (commits.count && age(commits.last) >= STALE_DAYS) {
      found.push(`${commits.count} commit ไม่อยู่บน remote ล่าสุด ${day(commits.last)} (${age(commits.last)} วัน)`)
    }
    if (found.length) problems.push(`${branch}:${found.map((text) => `\n     - ${text}`).join('')}`)
  }
  return { base, trees, problems }
}

function describeTree({ path, branch, files, commits, specs }, base) {
  const lines = [`${branch}  ${path}`]
  if (files.length) {
    const times = files.map(({ changed }) => changed).filter((changed) => changed !== null)
    const [first, last] = [day(Math.min(...times)), day(Math.max(...times))]
    lines.push(`   ยังไม่ commit ${files.length} ไฟล์${times.length ? ` แก้ ${first === last ? last : `${first} ถึง ${last}`}` : ''} — ${areas(files)}`)
  }
  if (commits.count) lines.push(`   ${commits.count} commit ไม่อยู่บน remote`)
  for (const spec of specs) {
    lines.push(`   spec ${spec.name} — ${spec.status ?? 'ไม่มี Status'}${spec.isNew ? `, ยังไม่อยู่ใน ${base}` : ''}${spec.committed ? '' : ', ยังไม่ commit'}`)
  }
  if (lines.length === 1) lines.push('   ไม่มีงานค้าง')
  return lines.join('\n')
}

export function main(args) {
  try {
    const { base, trees, problems } = survey(resolve(args[0] ?? fileURLToPath(new URL('..', import.meta.url))))
    console.log(trees.map((tree) => describeTree(tree, base)).join('\n'))
    console.log(problems.length ? `\nต้องดู ${problems.length} ข้อ` : '\nไม่มีอะไรต้องดู')
    problems.forEach((problem, i) => console.log(`${i + 1}. ${problem}`))
    return problems.length ? 1 : 0
  } catch (error) {
    console.error(`รันไม่ได้: ${error.message}`)
    return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2))
}
