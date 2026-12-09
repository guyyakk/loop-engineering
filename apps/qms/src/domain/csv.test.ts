import { describe, expect, it } from 'vitest'
import { csvFileName, ncrCsv } from './csv'
import { cancelNcr, closeNcr, createNcr, decide, type NcrDraft } from './ncr'

const today = '2026-12-03'
const at = (day: number, hour = 9) => new Date(2026, 11, day, hour)

const draft: NcrDraft = {
  foundOn: '2026-12-01',
  stage: 'incoming',
  origin: 'บจก. สยามสตีล',
  product: 'แผ่นเหล็ก SPCC',
  lot: 'SS-01',
  defectType: 'ขนาดไม่ได้ตามสเปก',
  qty: 40,
  unit: 'แผ่น',
  description: 'หนา 1.32 มม., เกินพิกัด "±0.08"\nวัด 3 จุด',
  containment: '=กักแยก',
  reportedBy: 'มาลี',
}

/** แยก CSV แบบง่ายพอสำหรับ test: รองรับ "..." ที่มี , " และขึ้นบรรทัด */
function parse(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i]
    if (quoted) {
      if (ch === '"' && csv[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' && csv[i + 1] === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      i++
    } else cell += ch
  }
  return rows
}

describe('ncrCsv', () => {
  const closed = closeNcr(
    decide(createNcr(draft, 'NCR-2026-0001', ['p1'], at(1)), { lines: [{ kind: 'return', qty: 30 }, { kind: 'scrap', qty: 10 }], by: 'วิภา', approvedBy: null, note: '' }, at(2)),
    { by: 'วิภา', note: 'ส่งคืนผู้ขายแล้ว' },
    at(3),
  )
  const cancelled = cancelNcr(createNcr({ ...draft, foundOn: '2026-12-02' }, 'NCR-2026-0002', [], at(2)), { by: 'วิภา', reason: 'ซ้ำ' }, at(2, 10))
  const csv = ncrCsv([cancelled, closed], today)
  const rows = parse(csv.slice(1))
  const header = rows[0]
  const col = (row: string[], name: string) => row[header.indexOf(name)]

  it('is UTF-8 with BOM and CRLF line endings so Excel reads Thai correctly', () => {
    expect(csv.startsWith('\uFEFFเลขที่ NCR,สถานะ,วันที่พบ')).toBe(true)
    expect(csv.endsWith('\r\n')).toBe(true)
    // หัว + 2 แถว + ช่องว่างหลัง CRLF ตัวสุดท้าย (การขึ้นบรรทัดในรายละเอียดเป็น LF อยู่ในเซลล์)
    expect(csv.split('\r\n')).toHaveLength(4)
    expect(csvFileName(at(3))).toBe('qms-ncr-2026-12-03.csv')
  })

  it('writes one row per NCR in recording order with readable values', () => {
    expect(rows.map((r) => r[0])).toEqual(['เลขที่ NCR', 'NCR-2026-0001', 'NCR-2026-0002'])
    const row = rows[1]
    expect(col(row, 'สถานะ')).toBe('ปิดแล้ว')
    expect(col(row, 'วันที่พบ')).toBe('2026-12-01')
    expect(col(row, 'พบที่')).toBe('รับเข้า')
    expect(col(row, 'จำนวน')).toBe('40')
    expect(col(row, 'การตัดสิน')).toBe('คืนผู้ขาย 30 แผ่น, ทิ้ง 10 แผ่น')
    expect(col(row, 'คืนผู้ขาย')).toBe('30')
    expect(col(row, 'ทิ้ง')).toBe('10')
    expect(col(row, 'แก้ไข/ทำใหม่')).toBe('')
    expect(col(row, 'วันที่ปิด')).toBe('2026-12-03')
    expect(col(row, 'จำนวนวัน (ถึงวันปิดหรือวันนี้)')).toBe('2')
    expect(col(row, 'จำนวนรูป')).toBe('1')
    expect(col(row, 'บันทึกเมื่อ')).toBe('2026-12-01 09:00')
  })

  it('keeps commas, quotes and line breaks inside one cell', () => {
    expect(col(rows[1], 'รายละเอียด')).toBe('หนา 1.32 มม., เกินพิกัด "±0.08"\nวัด 3 จุด')
  })

  it('stops Excel from treating text as a formula', () => {
    expect(col(rows[1], 'การกักกันเบื้องต้น')).toBe("'=กักแยก")
  })

  it('shows cancellations without counting days', () => {
    const row = rows[2]
    expect(col(row, 'สถานะ')).toBe('ยกเลิก')
    expect(col(row, 'เหตุผลยกเลิก')).toBe('ซ้ำ')
    expect(col(row, 'จำนวนวัน (ถึงวันปิดหรือวันนี้)')).toBe('')
    expect(col(row, 'เกินกำหนด')).toBe('')
  })
})
