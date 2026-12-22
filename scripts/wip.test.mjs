// test ของ scripts/wip.mjs บน git repo จำลองที่มี worktree จริง: ทุกข้อมีเคสที่ต้องเจอและเคสที่ต้องเงียบ
// รัน: node --test scripts/wip.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { STALE_DAYS, survey } from './wip.mjs'

const SCRIPT = fileURLToPath(new URL('./wip.mjs', import.meta.url))
const NOW = Date.now()
const daysAgo = (n) => new Date(NOW - n * 24 * 60 * 60 * 1000 - 60_000)
const temps = []
after(() => temps.forEach((path) => rmSync(path, { recursive: true, force: true, maxRetries: 3 })))

/** ชื่อโฟลเดอร์มีช่องว่างเหมือน repo จริง */
function temp() {
  const path = mkdtempSync(join(tmpdir(), 'wip test '))
  temps.push(path)
  return path
}

function git(cwd, args, date) {
  const env = date ? { ...process.env, GIT_AUTHOR_DATE: date.toISOString(), GIT_COMMITTER_DATE: date.toISOString() } : process.env
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

function write(root, path, content = 'x', changed = null) {
  const file = join(root, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
  if (changed) utimesSync(file, changed, changed)
}

function commit(root, files, date) {
  for (const [path, content] of Object.entries(files)) write(root, path, content)
  git(root, ['add', '-A'])
  git(root, ['commit', '-q', '--allow-empty', '-m', 'test'], date)
}

/** repo ที่มี main หนึ่ง commit */
function repo(files = {}) {
  const root = join(temp(), 'main')
  mkdirSync(root)
  git(root, ['init', '-q', '-b', 'main'])
  for (const [key, value] of [['user.name', 'test'], ['user.email', 'test@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git(root, ['config', key, value])
  commit(root, { 'README.md': 'x', ...files })
  return root
}

/** worktree ใหม่บน branch ใหม่ */
function tree(root, branch, from = 'main') {
  const path = join(dirname(root), branch)
  git(root, ['worktree', 'add', '-q', '-b', branch, path, from])
  return path
}

const spec = (status) => `# Task: x\n\nStatus: ${status}\n\n## Acceptance criteria\n\n- [ ] AC1 x\n`
const problems = (root) => survey(root, NOW).problems

describe('งานซ้ำข้าม worktree', () => {
  test('เรื่องเดียวกันคนละวันใน 2 worktree', () => {
    const root = repo()
    write(root, 'docs/tasks/2026-10-29-openloops-12-demo-data.md', spec('กำลังทำ'))
    write(tree(root, 'other'), 'docs/tasks/2026-11-04-openloops-12-demo-data.md', spec('กำลังทำ'))
    const found = problems(root)
    assert.equal(found.length, 1)
    assert.match(found[0], /^เรื่องเดียวกันมี 2 ไฟล์:/)
    assert.match(found[0], /2026-10-29-openloops-12-demo-data\.md \(main, กำลังทำ, ยังไม่ commit\)/)
    assert.match(found[0], /2026-11-04-openloops-12-demo-data\.md \(other, กำลังทำ, ยังไม่ commit\)/)
  })

  test('เลขเดียวกันแต่คนละเรื่อง รวมเลขที่อยู่ใน main แล้ว', () => {
    const root = repo({ 'docs/tasks/2026-10-01-openloops-10-simple.md': spec('เสร็จ') })
    const other = tree(root, 'other')
    write(root, 'docs/tasks/2026-11-01-qms-3-capa.md', spec('กำลังทำ'))
    write(other, 'docs/tasks/2026-11-02-qms-3-audit.md', spec('กำลังทำ'))
    write(other, 'docs/tasks/2026-11-02-openloops-10-sync.md', spec('กำลังทำ'))
    const found = problems(root).join('\n')
    assert.match(found, /เลข qms-3 ถูกใช้ซ้ำ/)
    assert.match(found, /เลข openloops-10 ถูกใช้ซ้ำ:\n.*simple\.md \(อยู่ใน main แล้ว\)\n.*sync\.md \(other/)
  })

  test('ไฟล์เดียวกันที่ติดมากับ branch, เลขต่างกัน และเลขมาตรฐานในชื่อ ไม่ใช่งานซ้ำ', () => {
    const root = repo()
    const first = tree(root, 'first')
    commit(first, { 'docs/tasks/2026-11-01-qms-1-ncr.md': spec('เสร็จ'), 'docs/tasks/2026-11-01-iso-9001-map.md': spec('เสร็จ') })
    const second = tree(root, 'second', 'first')
    commit(second, { 'docs/tasks/2026-11-02-qms-2-overview.md': spec('เสร็จ'), 'docs/tasks/2026-11-02-iso-9001-audit.md': spec('เสร็จ') })
    assert.deepEqual(problems(root), [])
  })

  test('ชื่อซ้ำที่อยู่ใน main ทั้งคู่ไม่ใช่งานค้าง', () => {
    const root = repo({ 'docs/tasks/2026-10-01-a-1-x.md': spec('เสร็จ'), 'docs/tasks/2026-10-02-a-1-x.md': spec('เสร็จ') })
    assert.deepEqual(problems(root), [])
  })
})

describe('ปิด spec แล้วแต่ยังไม่ commit', () => {
  test('ทั้ง spec ใหม่และ spec เดิมที่แก้ค้าง', () => {
    const root = repo({ 'docs/tasks/2026-10-01-old.md': spec('กำลังทำ') })
    write(root, 'docs/tasks/2026-10-01-old.md', spec('เสร็จ'))
    write(root, 'docs/tasks/2026-11-01-ทดสอบ.md', spec('เสร็จ–รอคนตรวจ'))
    assert.deepEqual(problems(root), ['main:\n     - ปิด spec แล้วแต่ยังไม่ commit: old, ทดสอบ'])
  })

  test('กำลังทำอยู่ หรือ commit แล้ว ไม่ต้องดู', () => {
    const root = repo()
    write(root, 'docs/tasks/2026-11-01-doing.md', spec('กำลังทำ'))
    commit(tree(root, 'other'), { 'docs/tasks/2026-11-01-closed.md': spec('เสร็จ') })
    assert.deepEqual(problems(root), [])
  })
})

describe('ระหว่างรวม main เข้ามาใน branch', () => {
  /** worktree ที่กำลังรวม main ซึ่งเพิ่งมี spec ใหม่ที่ปิดแล้ว */
  function merging() {
    const root = repo()
    const other = tree(root, 'other')
    commit(other, { 'a.js': '1' })
    commit(root, { 'docs/tasks/2026-11-01-from-main.md': spec('เสร็จ') })
    git(other, ['merge', '-q', '--no-commit', '--no-ff', 'main'])
    return { root, other }
  }

  test('spec ที่มากับ main และเหมือนใน main ทุกตัวอักษร ไม่ใช่งานค้าง', () => {
    const { root } = merging()
    assert.deepEqual(problems(root), [])
    assert.deepEqual(survey(root, NOW).trees[1].specs, [])
  })

  test('spec ที่มากับ main แต่แก้เพิ่มต้องเจอ', () => {
    const { root, other } = merging()
    write(other, 'docs/tasks/2026-11-01-from-main.md', `${spec('เสร็จ')}\nแก้เพิ่ม\n`)
    assert.deepEqual(problems(root), ['other:\n     - ปิด spec แล้วแต่ยังไม่ commit: from-main'])
  })
})

describe('ไฟล์ที่ไม่ได้ commit นาน', () => {
  test(`ครบ ${STALE_DAYS} วันต้องเจอ แม้ในโฟลเดอร์เดียวกันมีไฟล์ที่เพิ่งแก้`, () => {
    const root = repo()
    const other = tree(root, 'other')
    write(other, 'apps/a/src/old.js', 'x', daysAgo(30))
    write(other, 'apps/a/src/seven.js', 'x', daysAgo(STALE_DAYS))
    write(other, 'apps/a/src/fresh.js')
    const found = problems(root)
    assert.equal(found.length, 1)
    assert.match(found[0], /^other:\n {5}- 2 ไฟล์ไม่ได้ commit ตั้งแต่ \d{4}-\d{2}-\d{2} \(30 วัน\): apps\/a$/)
  })

  test('ยังไม่ครบ, ค่าตั้งของเครื่องมือใน .claude/ และไฟล์ที่ถูกลบ ไม่ต้องดู', () => {
    const root = repo({ 'gone.txt': 'x' })
    write(root, 'new.js', 'x', daysAgo(STALE_DAYS - 1))
    write(root, '.claude/settings.local.json', '{}', daysAgo(90))
    rmSync(join(root, 'gone.txt'))
    assert.deepEqual(problems(root), [])
    assert.deepEqual(survey(root, NOW).trees[0].files.map(({ path }) => path).sort(), ['gone.txt', 'new.js'])
  })

  test('ไฟล์ที่ย้ายนับครั้งเดียวด้วยชื่อใหม่ และไม่กินไฟล์ถัดไป', () => {
    const root = repo({ 'a.txt': 'เนื้อหาเดิมยาวพอให้ git รู้ว่าเป็นไฟล์เดียวกัน\n'.repeat(5) })
    renameSync(join(root, 'a.txt'), join(root, 'b.txt'))
    git(root, ['add', '-A'])
    write(root, 'c.txt')
    assert.deepEqual(survey(root, NOW).trees[0].files.map(({ path }) => path).sort(), ['b.txt', 'c.txt'])
  })
})

describe('commit ที่ไม่ได้ push', () => {
  function withRemote() {
    const root = repo()
    const remote = join(dirname(root), 'remote.git')
    git(dirname(root), ['init', '-q', '--bare', remote])
    git(root, ['remote', 'add', 'origin', remote])
    git(root, ['push', '-q', 'origin', 'main'])
    return root
  }

  test('commit เก่าที่อยู่แค่ในเครื่อง', () => {
    const root = withRemote()
    const other = tree(root, 'other')
    commit(other, { 'a.js': '1' }, daysAgo(20))
    commit(other, { 'a.js': '2' }, daysAgo(12))
    const found = problems(root)
    assert.equal(found.length, 1)
    assert.match(found[0], /^other:\n {5}- 2 commit ไม่อยู่บน remote ล่าสุด \d{4}-\d{2}-\d{2} \(12 วัน\)$/)
  })

  test('push แล้ว, เพิ่ง commit หรือ repo ไม่มี remote ไม่ต้องดู', () => {
    const root = withRemote()
    const pushed = tree(root, 'pushed')
    commit(pushed, { 'a.js': '1' }, daysAgo(20))
    git(pushed, ['push', '-q', 'origin', 'pushed'])
    commit(tree(root, 'fresh'), { 'a.js': '1' })
    assert.deepEqual(problems(root), [])

    const alone = repo()
    commit(tree(alone, 'other'), { 'a.js': '1' }, daysAgo(20))
    assert.deepEqual(problems(alone), [])
  })
})

describe('อ่านอย่างเดียว', () => {
  test('ไม่เขียน index ของ worktree แม้เวลาแก้ไฟล์ไม่ตรงกับที่ git จำไว้', () => {
    const root = repo()
    const other = tree(root, 'other')
    utimesSync(join(other, 'README.md'), daysAgo(3), daysAgo(3))
    const index = join(git(other, ['rev-parse', '--absolute-git-dir']).trim(), 'index')
    const before = readFileSync(index)
    survey(root, NOW)
    assert.deepEqual(readFileSync(index), before)
    git(other, ['status']) // git status ปกติเขียน index ในสภาพนี้ แปลว่าเคสนี้วัดได้จริง
    assert.notDeepEqual(readFileSync(index), before)
  })

  test('ข้าม worktree ที่โฟลเดอร์ถูกลบไปแล้ว', () => {
    const root = repo()
    rmSync(tree(root, 'gone'), { recursive: true, force: true })
    assert.deepEqual(survey(root, NOW).trees.map(({ branch }) => branch), ['main'])
  })
})

describe('คำสั่ง', () => {
  const run = (path) => spawnSync(process.execPath, [SCRIPT, path], { encoding: 'utf8' })

  test('exit 0 เมื่อไม่มีอะไรต้องดู และ 1 เมื่อมี', () => {
    const root = repo()
    const clean = run(root)
    assert.equal(clean.status, 0, clean.stderr)
    assert.match(clean.stdout, /ไม่มีงานค้าง[\s\S]*ไม่มีอะไรต้องดู/)

    write(root, 'docs/tasks/2026-11-01-closed.md', spec('เสร็จ'))
    const found = run(root)
    assert.equal(found.status, 1, found.stderr)
    assert.match(found.stdout, /spec 2026-11-01-closed\.md — เสร็จ, ยังไม่อยู่ใน main, ยังไม่ commit/)
    assert.match(found.stdout, /ต้องดู 1 ข้อ\n1\. main:/)
  })

  test('exit 2 เมื่อไม่ใช่ git repo หรือไม่มี branch หลัก', () => {
    assert.equal(run(temp()).status, 2)
    const root = repo()
    git(root, ['branch', '-m', 'trunk'])
    const result = run(root)
    assert.equal(result.status, 2)
    assert.match(result.stderr, /ไม่พบ branch main หรือ master/)
  })
})
