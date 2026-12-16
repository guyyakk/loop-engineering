// test ของ scripts/ci-local.mjs: อ่าน YAML, export ไฟล์ที่จะ commit และรัน job บน git repo จำลอง
// รัน: node --test scripts/ci-local.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { SetupError, WORKFLOW, exportFiles, parseYaml, readWorkflow } from './ci-local.mjs'

const SCRIPT = fileURLToPath(new URL('./ci-local.mjs', import.meta.url))
const temps = []
after(() => temps.forEach((path) => rmSync(path, { recursive: true, force: true })))

function temp() {
  const path = mkdtempSync(join(tmpdir(), 'ci-local-test-'))
  temps.push(path)
  return path
}

function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
}

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
}

/** git repo จำลอง: ไฟล์ใน tracked ถูก add เข้า index ส่วน untracked เขียนไว้เฉย ๆ */
function repo({ tracked = {}, untracked = {}, autocrlf = 'false' } = {}) {
  const root = temp()
  git(root, 'init', '-q')
  git(root, 'config', 'core.autocrlf', autocrlf)
  write(root, tracked)
  if (Object.keys(tracked).length) git(root, 'add', '--', ...Object.keys(tracked))
  write(root, untracked)
  return root
}

/** ไฟล์ทั้งหมดในโฟลเดอร์เป็น path แบบ / เรียงตามชื่อ */
function filesIn(root) {
  return readdirSync(root, { recursive: true })
    .filter((path) => statSync(join(root, path)).isFile())
    .map((path) => path.split(sep).join('/'))
    .sort()
}

const read = (root, path) => readFileSync(join(root, path), 'utf8')

function rejects(text, pattern) {
  assert.throws(
    () => readWorkflow(text),
    (error) => {
      assert.ok(error instanceof SetupError, error.stack)
      assert.match(error.message, pattern)
      return true
    },
  )
}

/** workflow ที่มี job a และขั้นตามบรรทัดที่ให้ — บรรทัดแรกของขั้นคือบรรทัด 4 */
const steps = (...lines) => ['jobs:', '  a:', '    steps:', ...lines].join('\n')

describe('อ่าน YAML', () => {
  test('รูปแบบที่ verify.yml ใช้: comment, mapping, list ของ mapping, flow list และ defaults ของ job แบบ qms', () => {
    const text = [
      'name: Verify',
      '# comment ทั้งบรรทัด',
      'on:',
      '  pull_request:',
      '    branches: [main]',
      '  push:',
      '    branches: [main, dev]',
      '',
      'jobs:',
      '  verify:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '',
      '      # --- comment ที่ย่อหน้า ---',
      '      - uses: actions/setup-node@v4',
      '        with:',
      '          node-version: 24',
      '          cache-dependency-path: apps/x/package-lock.json',
      '      - name: Install',
      '        working-directory: apps/x',
      '        run: npm ci # comment ท้ายค่า',
      '  qms:',
      '    defaults:',
      '      run:',
      '        working-directory: apps/qms',
      '    steps:',
      '      - run: echo a#b',
    ].join('\r\n')
    assert.deepEqual(parseYaml(text), {
      name: 'Verify',
      on: { pull_request: { branches: ['main'] }, push: { branches: ['main', 'dev'] } },
      jobs: {
        verify: {
          'runs-on': 'ubuntu-latest',
          steps: [
            { uses: 'actions/checkout@v4' },
            { uses: 'actions/setup-node@v4', with: { 'node-version': '24', 'cache-dependency-path': 'apps/x/package-lock.json' } },
            { name: 'Install', 'working-directory': 'apps/x', run: 'npm ci' },
          ],
        },
        qms: { defaults: { run: { 'working-directory': 'apps/qms' } }, steps: [{ run: 'echo a#b' }] },
      },
    })
  })

  test('working-directory: ของขั้นก่อน แล้วจึง defaults ของ job; ไม่มีทั้งสองคือ root', () => {
    const jobs = readWorkflow(
      [
        'jobs:',
        '  qms:',
        '    defaults:',
        '      run:',
        '        working-directory: apps/qms',
        '    steps:',
        '      - run: npm ci',
        '      - working-directory: docs',
        '        run: ls',
        '  docs:',
        '    steps:',
        '      - run: node scripts/check-docs.mjs',
      ].join('\n'),
    )
    assert.deepEqual(
      jobs.map(({ id, steps }) => [id, steps.map(({ cwd }) => cwd)]),
      [
        ['qms', ['apps/qms', 'docs']],
        ['docs', ['.']],
      ],
    )
  })

  test('verify.yml จริงอ่านได้และทุก job มีขั้น run — ถ้าไม่ผ่าน แปลว่า verify.yml ใช้รูปแบบที่ ci-local ยังไม่รองรับ', () => {
    const jobs = readWorkflow(readFileSync(new URL(`../${WORKFLOW}`, import.meta.url), 'utf8'))
    assert.ok(jobs.length > 0)
    for (const job of jobs) assert.ok(job.steps.some((step) => step.kind === 'run'), `job ${job.id} ไม่มีขั้น run`)
  })

  test('รูปแบบ YAML ที่ยังไม่รองรับหยุดพร้อมเลขบรรทัด แทนการอ่านแบบเดา', () => {
    rejects(steps('      - run: |', '          npm ci'), /^บรรทัด 4: ยังไม่รองรับ block scalar/)
    rejects(steps('      - run: "npm ci"'), /^บรรทัด 4: ยังไม่รองรับ ค่าในเครื่องหมายคำพูด/)
    rejects(steps('\t    - run: npm ci'), /^บรรทัด 4: ยังไม่รองรับ การย่อหน้าด้วย tab/)
    rejects(steps('      - run: &x npm ci'), /^บรรทัด 4: ยังไม่รองรับ anchor/)
    rejects(steps('      - uses: actions/setup-node@v4', '        with: {node-version: 24}'), /^บรรทัด 5: ยังไม่รองรับ flow mapping/)
    rejects(steps('    - run: npm ci'), /^บรรทัด 4: ยังไม่รองรับ list ที่ย่อหน้าเท่ากับ key/)
    rejects(steps('      - run: npm', '          ci'), /^บรรทัด 5: ยังไม่รองรับ ค่าหลายบรรทัด/)
    rejects(steps('      - run: echo a: b'), /^บรรทัด 4: ยังไม่รองรับ ค่าที่มี ": "/)
    rejects(['---', 'jobs:'].join('\n'), /^บรรทัด 1: ยังไม่รองรับ หลายเอกสาร/)
    rejects(steps('      - run: a', '    steps:', '      - run: b'), /^บรรทัด 5: key "steps" ซ้ำ/)
  })

  test('key, action และค่าของ action ที่ยังไม่รองรับหยุดพร้อมเลขบรรทัด แทนการข้ามไปเงียบ ๆ', () => {
    rejects(steps('      - run: npm ci', '        if: always()'), /^บรรทัด 5: ยังไม่รองรับ key "if"/)
    rejects(steps('      - run: npm ci', '        shell: pwsh'), /^บรรทัด 5: ยังไม่รองรับ key "shell"/)
    rejects(['jobs:', '  a:', '    needs: b', '    steps:', '      - run: x'].join('\n'), /^บรรทัด 3: ยังไม่รองรับ key "needs"/)
    rejects(['env:', '  A: b', 'jobs:', '  a:', '    steps:', '      - run: x'].join('\n'), /^บรรทัด 1: ยังไม่รองรับ key "env"/)
    rejects(
      ['jobs:', '  a:', '    defaults:', '      run:', '        shell: bash', '    steps:', '      - run: x'].join('\n'),
      /^บรรทัด 5: ยังไม่รองรับ key "shell"/,
    )
    rejects(steps('      - uses: actions/cache@v4'), /^บรรทัด 4: ยังไม่รองรับ action actions\/cache@v4/)
    rejects(steps('      - uses: actions/checkout@v4', '        with:', '          fetch-depth: 0'), /^บรรทัด 5: ยังไม่รองรับ with ของ actions\/checkout/)
    rejects(steps('      - uses: actions/setup-node@v4', '        with:', '          node-version: 24.x'), /^บรรทัด 6: ยังไม่รองรับ node-version "24\.x"/)
    rejects(steps('      - name: ไม่มีคำสั่ง'), /^บรรทัด 4: ขั้นของ job a ต้องมี run หรือ uses/)
    rejects(steps('      - run: x', '        uses: actions/checkout@v4'), /^บรรทัด 4: ขั้นของ job a ต้องมี run หรือ uses/)
    rejects('jobs:', /^บรรทัด 1: jobs ต้องเป็น mapping/)
  })
})

describe('export ไฟล์ที่จะ commit', () => {
  test('มีไฟล์ tracked และ untracked ที่ไม่ถูก ignore; ไม่มีไฟล์ที่ ignore หรือลบในเครื่องแล้ว', () => {
    const root = repo({
      tracked: { '.gitignore': 'ignored.txt\nbuild/\n', 'a.txt': 'a\n', 'gone.txt': 'g\n', 'sub/b.txt': 'b\n' },
      untracked: { 'new.txt': 'n\n', 'ignored.txt': 'i\n', 'build/out.js': 'o\n', 'ไทย/ชื่อไทย.md': 'ท\n' },
    })
    rmSync(join(root, 'gone.txt'))
    const dest = temp()
    assert.deepEqual(exportFiles(root, dest), { files: 5, converted: 0 })
    assert.deepEqual(filesIn(dest), ['.gitignore', 'a.txt', 'new.txt', 'sub/b.txt', 'ไทย/ชื่อไทย.md'])
  })

  test('core.autocrlf=true: CRLF เป็น LF แบบที่ git เก็บ แต่ไม่แตะ binary และไฟล์ที่ commit แบบ CRLF ไว้แล้ว', () => {
    const root = repo({ tracked: { 'kept-crlf.txt': 'k\r\nk\r\n' } }) // add ตอน autocrlf=false จึงเก็บ CRLF ใน index
    git(root, 'config', 'core.autocrlf', 'true')
    write(root, { 'tracked.txt': 'a\r\nb\r\n' })
    git(root, 'add', 'tracked.txt')
    write(root, { 'untracked.md': 'u\r\nv\r\n', 'mixed.txt': 'm\r\nn\n', 'image.bin': Buffer.from([0, 13, 10, 255]) })
    const dest = temp()
    assert.deepEqual(exportFiles(root, dest), { files: 5, converted: 3 })
    assert.equal(read(dest, 'tracked.txt'), 'a\nb\n')
    assert.equal(read(dest, 'untracked.md'), 'u\nv\n')
    assert.equal(read(dest, 'mixed.txt'), 'm\nn\n')
    assert.equal(read(dest, 'kept-crlf.txt'), 'k\r\nk\r\n')
    assert.deepEqual([...readFileSync(join(dest, 'image.bin'))], [0, 13, 10, 255])
  })

  test('core.autocrlf=false: คัดลอกตามที่อยู่ในเครื่อง', () => {
    const root = repo({ untracked: { 'crlf.txt': 'a\r\nb\r\n' } })
    const dest = temp()
    assert.deepEqual(exportFiles(root, dest), { files: 1, converted: 0 })
    assert.equal(read(dest, 'crlf.txt'), 'a\r\nb\r\n')
  })

  test('.gitattributes: -text คัดลอกตรง ๆ ส่วน text หรือ eol ยังไม่รองรับ', () => {
    const root = repo({ autocrlf: 'true', untracked: { '.gitattributes': '*.dat -text\n', 'raw.dat': 'r\r\n' } })
    const dest = temp()
    assert.deepEqual(exportFiles(root, dest), { files: 2, converted: 0 })
    assert.equal(read(dest, 'raw.dat'), 'r\r\n')
    write(root, { '.gitattributes': '*.dat -text\n*.txt text eol=lf\n', 'eol.txt': 'e\r\n' })
    assert.throws(
      () => exportFiles(root, temp()),
      (error) => error instanceof SetupError && /eol\.txt: text eol=lf/.test(error.message),
    )
  })
})

describe('รัน job บน git repo จำลอง', () => {
  const NODE = process.versions.node.split('.')[0]
  const FLOW = [
    'name: Verify',
    'on:',
    '  push:',
    '    branches: [main]',
    'jobs:',
    '  ok:',
    '    runs-on: ubuntu-latest',
    '    defaults:',
    '      run:',
    '        working-directory: app',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    `          node-version: ${NODE}`,
    '          cache: npm',
    '      - name: Env like GitHub',
    '        run: test "$TZ" = UTC && test "$CI" = true && node --version',
    '      - name: Job default folder',
    '        run: test -f in-app.txt && touch made-by-ok.txt',
    '      - name: Step folder',
    '        working-directory: .',
    '        run: test -f root.txt && test -f app/made-by-ok.txt',
    '  isolated:',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: Fresh copy per job',
    '        run: test -f root.txt && test ! -e app/made-by-ok.txt',
    '  bad:',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: Fail here',
    '        run: exit 3',
    '      - name: After failure',
    "        run: printf 'RAN-%s' AFTER",
    '  old-node:',
    '    steps:',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 1',
    "      - run: printf 'RAN-%s' OLD",
    '  no-folder:',
    '    steps:',
    '      - name: Missing folder',
    '        working-directory: nowhere',
    "        run: printf 'RAN-%s' NOWHERE",
  ].join('\n')

  /** repo จำลองที่มี scripts/ci-local.mjs และ verify.yml แล้วรันแบบที่ผู้ใช้รัน */
  function ciLocal(workflow, args = []) {
    const root = repo({ untracked: { [WORKFLOW]: workflow, 'root.txt': 'r\n', 'app/in-app.txt': 'a\n' } })
    mkdirSync(join(root, 'scripts'))
    copyFileSync(SCRIPT, join(root, 'scripts', 'ci-local.mjs'))
    const result = spawnSync(process.execPath, ['scripts/ci-local.mjs', ...args], { cwd: root, encoding: 'utf8' })
    return { code: result.status, out: result.stdout, all: result.stdout + result.stderr }
  }

  test('สรุปต่อ job และ exit 1 เมื่อมี job ไม่ผ่าน; ขั้นหลังขั้นที่ไม่ผ่านไม่รัน; แต่ละ job ได้สำเนาใหม่', () => {
    const { code, out, all } = ciLocal(FLOW)
    assert.equal(code, 1, all)
    assert.match(out, /^ {2}ผ่าน: ok$/m)
    assert.match(out, /^ {2}ผ่าน: isolated$/m)
    assert.match(out, /^ {2}ไม่ผ่าน: bad — ขั้น "Fail here" exit 3$/m)
    assert.match(out, /^ {2}ไม่ผ่าน: old-node — ขั้น "actions\/setup-node@v4" Node ในเครื่อง v\S+ ไม่ตรงกับ node-version 1 ของ CI$/m)
    assert.match(out, /^ {2}ไม่ผ่าน: no-folder — ขั้น "Missing folder" ไม่มีโฟลเดอร์ nowhere$/m)
    assert.match(out, /^ไม่ผ่าน 3 จาก 5 job$/m)
    assert.doesNotMatch(all, /RAN-[A-Z]/)
  })

  test('ใส่ชื่อ job เพื่อรันเฉพาะ job นั้น และ exit 0 เมื่อผ่านทุก job', () => {
    const { code, out, all } = ciLocal(FLOW, ['isolated', 'ok'])
    assert.equal(code, 0, all)
    assert.match(out, /^ผ่านทุก job \(2 job\)$/m)
    assert.doesNotMatch(out, /━━ job (bad|old-node|no-folder)/)
  })

  test('ไม่มี job ชื่อนั้น หรือ verify.yml ใช้รูปแบบที่ไม่รองรับ: exit 2 โดยไม่รัน job ใด', () => {
    const unknown = ciLocal(FLOW, ['nope'])
    assert.equal(unknown.code, 2, unknown.all)
    assert.match(unknown.all, /ไม่มี job nope ใน \.github\/workflows\/verify\.yml — มี: ok, isolated, bad, old-node, no-folder/)
    const unsupported = ciLocal(steps('      - run: |', '          echo hi'))
    assert.equal(unsupported.code, 2, unsupported.all)
    assert.match(unsupported.all, /\.github\/workflows\/verify\.yml บรรทัด 4: ยังไม่รองรับ block scalar/)
    assert.doesNotMatch(unknown.all + unsupported.all, /━━ job/)
  })
})
