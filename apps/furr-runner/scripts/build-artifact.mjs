// รวมผลของ vite build เป็นไฟล์เดียว dist/furr-runner.html
// ดับเบิลคลิกเล่นได้เลยไม่ต้องมี server หรืออินเทอร์เน็ต และใช้เผยแพร่เป็นหน้าเว็บหน้าเดียวได้
import { readFileSync, writeFileSync } from 'node:fs'

const dist = new URL('../dist/', import.meta.url)
const read = (path) => readFileSync(new URL(path, dist), 'utf8')
// ปิดแท็ก script ก่อนเวลาไม่ได้ แม้ข้อความนั้นอยู่ในโค้ด
const safe = (js) => js.replace(/<(?=\/script|!--)/gi, '\\x3c')

const credit = '<!-- three.js: MIT, Copyright three.js authors (threejs.org/license) | Mitr font: SIL OFL 1.1, Copyright 2015 Cadson Demak -->'
const html = read('index.html')
  .replace('<head>', () => `<head>\n    ${credit}`)
  .replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g, (_, path) => `<style>\n${read(path)}\n</style>`)
  .replace(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/g, (_, path) => `<script type="module">\n${safe(read(path))}\n</script>`)
  .replace(/href="\.\/icon\.svg"/, () => `href="data:image/svg+xml,${encodeURIComponent(read('icon.svg'))}"`)

const left = html.match(/(?:src|href)="\.?\/[^"]*"|url\(\.?\/[^)]*\)/)
if (left) throw new Error(`ยังมีไฟล์แยกที่ไม่ได้รวม: ${left[0]}`)
writeFileSync(new URL('furr-runner.html', dist), html)
console.log(`dist/furr-runner.html ${(html.length / 1024).toFixed(0)} kB`)
