// วันที่และเวลาตามเวลาไทย ไม่ว่าเครื่องที่ build หรือเครื่องที่เปิดดูจะตั้งเขตเวลาไว้อย่างไร (GitHub build ด้วยเวลา UTC)
const dayFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit' })
const timeFmt = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' })

/** "a1b2c3d · 17 ธ.ค. 69 14:05" — commit 7 ตัวแรกและวันเวลา build; ยังไม่ได้ build (npm run dev) เป็น "dev" */
export function versionLabel(builtAt: string | null, commit?: string): string {
  if (!builtAt) return 'dev'
  const d = new Date(builtAt)
  return `${commit ? commit.slice(0, 7) : 'build ในเครื่อง'} · ${dayFmt.format(d)} ${timeFmt.format(d)}`
}

/** รุ่นของแอปที่หน้าข้อมูลแสดง */
export const APP_VERSION = versionLabel(__BUILT_AT__, import.meta.env.VITE_COMMIT)
