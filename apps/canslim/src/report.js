// รายงานผลเป็นข้อความ (terminal) และหน้า HTML ที่มีกราฟ SVG ในตัว ไม่โหลดไฟล์ภายนอก
import { LABELS, LETTERS } from './canslim.js'

export const DISCLAIMER =
  'เครื่องมือกรองหุ้นเพื่อการเรียนรู้สูตร CANSLIM เท่านั้น ไม่ใช่คำแนะนำการลงทุน ไม่รับประกันกำไร — ตัดสินใจและรับความเสี่ยงเอง'

const MARK = { pass: '✓', fail: '✗', unknown: '?' }

export const PATTERN_LABELS = {
  breakout: 'ทะลุ pivot พร้อมวอลุ่ม',
  'weak-breakout': 'ทะลุแต่วอลุ่มไม่พอ',
  stopped: 'ทะลุแล้วโดน stop loss',
  forming: 'มีฐาน รอทะลุ pivot',
  none: 'ไม่พบฐาน cup with handle',
}

const money = (value) => (value === undefined || value === null ? '-' : value.toFixed(2))

function patternLine(pattern) {
  const label = PATTERN_LABELS[pattern.status]
  if (pattern.status === 'none') return `${label}: ${pattern.reason}`
  const parts = [
    label,
    `pivot ${money(pattern.pivot)}`,
    `โซนซื้อ ${money(pattern.buyZone[0])}–${money(pattern.buyZone[1])}`,
    `stop ${money(pattern.stop)} (เพดาน 8% ${money(pattern.stopMax)})`,
  ]
  if (pattern.volumeRatio !== undefined && pattern.volumeRatio !== null) {
    parts.push(`วอลุ่ม ${pattern.volumeRatio.toFixed(2)} เท่าของเฉลี่ย`)
  }
  if (pattern.extended && pattern.status !== 'stopped') parts.push('ราคาเลยโซนซื้อแล้ว อย่าไล่ราคา')
  return parts.join(' · ')
}

export function textReport(result) {
  const lines = [
    ...(result.asOf ? [`ข้อมูลราคาถึง ${result.asOf}`] : []),
    `ตลาด (M): ${MARK[result.market.status]} ${result.market.detail}`,
    '',
  ]
  const width = Math.max(6, ...result.stocks.map((stock) => stock.symbol.length))
  lines.push(`${'หุ้น'.padEnd(width)}  ${LETTERS.join(' ')}  ผล`)
  for (const stock of result.stocks) {
    const marks = LETTERS.map((letter) => MARK[stock.checks[letter].status]).join(' ')
    const overall = stock.verdict.pass
      ? `ผ่านทุกข้อที่วัดได้${stock.verdict.unknown.length ? ` (ไม่ทราบ ${stock.verdict.unknown.join(',')})` : ''}`
      : `ไม่ผ่าน ${stock.verdict.failed.join(',')}`
    lines.push(`${stock.symbol.padEnd(width)}  ${marks}  ${overall}`)
    lines.push(`${''.padEnd(width)}  กราฟ: ${patternLine(stock.pattern)}`)
  }
  for (const item of result.skipped ?? []) lines.push(`ดึงไม่ได้: ${item.symbol} — ${item.reason}`)
  for (const note of result.notes ?? []) lines.push(`หมายเหตุ: ${note}`)
  lines.push('', `✓ ผ่าน  ✗ ไม่ผ่าน  ? ไม่มีข้อมูล`, ...(result.note ? [result.note] : []), DISCLAIMER)
  return lines.join('\n')
}

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

/** กราฟราคาปิด + วอลุ่ม + เส้น pivot/stop/โซนซื้อ ของ maxBars วันล่าสุด */
export function chartSvg(bars, pattern, { width = 760, height = 280, maxBars = 160 } = {}) {
  const offset = Math.max(0, bars.length - maxBars)
  const shown = bars.slice(offset)
  const priceTop = 10
  const priceHeight = height - 90
  const volumeTop = height - 70
  const volumeHeight = 50
  const left = 8
  const right = width - 70
  const levels = [...shown.map((bar) => bar.high), ...shown.map((bar) => bar.low)]
  if (pattern.status !== 'none') levels.push(pattern.buyZone[1], pattern.stopMax)
  const max = Math.max(...levels)
  const min = Math.min(...levels)
  const span = max - min || 1
  const x = (i) => left + ((right - left) * (i - offset)) / Math.max(1, shown.length - 1)
  const y = (price) => priceTop + (priceHeight * (max - price)) / span
  const maxVolume = Math.max(...shown.map((bar) => bar.volume)) || 1
  const barWidth = Math.max(1, (right - left) / shown.length - 1)

  const parts = [
    `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="กราฟราคาและวอลุ่ม">`,
    `<rect width="${width}" height="${height}" fill="#fff"/>`,
  ]
  shown.forEach((bar, k) => {
    const i = offset + k
    const h = (volumeHeight * bar.volume) / maxVolume
    const up = k === 0 || bar.close >= shown[k - 1].close
    const strong = pattern.breakoutIndex === i
    parts.push(
      `<rect x="${(x(i) - barWidth / 2).toFixed(1)}" y="${(volumeTop + volumeHeight - h).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${h.toFixed(1)}" fill="${strong ? '#1565c0' : up ? '#a5d6a7' : '#ef9a9a'}"/>`,
    )
  })
  if (pattern.status !== 'none') {
    const zoneTop = y(pattern.buyZone[1])
    const zoneBottom = y(pattern.buyZone[0])
    parts.push(
      `<rect x="${left}" y="${zoneTop.toFixed(1)}" width="${right - left}" height="${(zoneBottom - zoneTop).toFixed(1)}" fill="#c8e6c9" opacity="0.5"/>`,
    )
    const line = (price, color, label) =>
      `<line x1="${left}" x2="${right}" y1="${y(price).toFixed(1)}" y2="${y(price).toFixed(1)}" stroke="${color}" stroke-dasharray="6 4"/>` +
      `<text x="${right + 4}" y="${(y(price) + 4).toFixed(1)}" font-size="11" fill="${color}">${label} ${money(price)}</text>`
    parts.push(line(pattern.pivot, '#2e7d32', 'pivot'), line(pattern.stop, '#c62828', 'stop'))
  }
  const path = shown.map((bar, k) => `${k === 0 ? 'M' : 'L'}${x(offset + k).toFixed(1)},${y(bar.close).toFixed(1)}`).join('')
  parts.push(`<path d="${path}" fill="none" stroke="#263238" stroke-width="1.5"/>`)
  if (pattern.status !== 'none') {
    const marks = [
      [pattern.leftLip, 'ขอบซ้าย'],
      [pattern.bottom, 'ก้นถ้วย'],
      [pattern.rightLip, 'ขอบขวา'],
    ]
    for (const [point, label] of marks) {
      if (point.index < offset) continue
      parts.push(
        `<circle cx="${x(point.index).toFixed(1)}" cy="${y(point.price).toFixed(1)}" r="3.5" fill="#6a1b9a"/>`,
        `<text x="${x(point.index).toFixed(1)}" y="${(y(point.price) + (label === 'ก้นถ้วย' ? 16 : -8)).toFixed(1)}" font-size="11" text-anchor="middle" fill="#6a1b9a">${label}</text>`,
      )
    }
  }
  parts.push(
    `<text x="${left}" y="${height - 4}" font-size="11" fill="#607d8b">${escape(shown[0].date)}</text>`,
    `<text x="${right}" y="${height - 4}" font-size="11" text-anchor="end" fill="#607d8b">${escape(shown.at(-1).date)}</text>`,
    '</svg>',
  )
  return parts.join('')
}

function skippedList(result) {
  const items = [
    ...(result.skipped ?? []).map((item) => `ดึงไม่ได้: ${item.symbol} — ${item.reason}`),
    ...(result.notes ?? []),
  ]
  return items.length ? `<ul class="notes">${items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>` : ''
}

export function htmlReport(result, { title = 'CANSLIM prelim' } = {}) {
  const head = LETTERS.map((letter) => `<th title="${escape(LABELS[letter])}">${letter}</th>`).join('')
  const rows = result.stocks
    .map((stock) => {
      const cells = LETTERS.map((letter) => {
        const check = stock.checks[letter]
        return `<td class="${check.status}" title="${escape(check.detail)}">${MARK[check.status]}</td>`
      }).join('')
      return `<tr><td><a href="#${escape(stock.symbol)}">${escape(stock.symbol)}</a></td>${cells}<td>${escape(PATTERN_LABELS[stock.pattern.status])}</td><td>${money(stock.pattern.pivot)}</td><td>${money(stock.pattern.stop)}</td></tr>`
    })
    .join('\n')

  const sections = result.stocks
    .map((stock) => {
      const details = LETTERS.map(
        (letter) =>
          `<li class="${stock.checks[letter].status}"><b>${letter}</b> ${MARK[stock.checks[letter].status]} ${escape(LABELS[letter])} — ${escape(stock.checks[letter].detail)}</li>`,
      ).join('')
      return `<section id="${escape(stock.symbol)}">
<h2>${escape(stock.symbol)} <small>${escape(stock.name)}</small></h2>
<p class="pattern">${escape(patternLine(stock.pattern))}</p>
${chartSvg(stock.bars, stock.pattern)}
<ul class="checks">${details}</ul>
${stock.notes.length ? `<ul class="notes">${stock.notes.map((note) => `<li>${escape(note)}</li>`).join('')}</ul>` : ''}
</section>`
    })
    .join('\n')

  return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
body { font-family: system-ui, "Noto Sans Thai", sans-serif; margin: 0 auto; max-width: 860px; padding: 16px; color: #263238; }
.disclaimer { background: #fff3e0; border-left: 4px solid #ef6c00; padding: 8px 12px; }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { border-bottom: 1px solid #eceff1; padding: 6px; text-align: center; }
td:first-child, td:nth-child(9) { text-align: left; }
.pass { color: #2e7d32; } .fail { color: #c62828; } .unknown { color: #78909c; }
section { margin-top: 32px; } svg { width: 100%; height: auto; border: 1px solid #eceff1; }
.checks { list-style: none; padding: 0; font-size: 14px; } .pattern { font-weight: 600; }
.notes { font-size: 13px; color: #607d8b; }
</style>
</head>
<body>
<h1>${escape(title)}</h1>
<p class="disclaimer">${escape(DISCLAIMER)}${result.note ? `<br>${escape(result.note)}` : ''}</p>
${result.asOf ? `<p>ข้อมูลราคาถึง ${escape(result.asOf)}</p>` : ''}
<p>ตลาด (M): <span class="${result.market.status}">${MARK[result.market.status]}</span> ${escape(result.market.detail)}</p>
<table>
<thead><tr><th>หุ้น</th>${head}<th>กราฟ</th><th>pivot</th><th>stop 7%</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>
<p>✓ ผ่าน ✗ ไม่ผ่าน ? ไม่มีข้อมูล — กดชื่อหุ้นเพื่อดูค่าที่วัดได้ของแต่ละข้อและกราฟ</p>
${skippedList(result)}
${sections}
</body>
</html>
`
}
