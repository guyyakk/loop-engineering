import '@fontsource/ibm-plex-sans-thai/thai-400.css'
import '@fontsource/ibm-plex-sans-thai/thai-500.css'
import '@fontsource/ibm-plex-sans-thai/latin-400.css'
import '@fontsource/ibm-plex-sans-thai/latin-500.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { QuickApp } from './QuickApp'
import { requestPersistentStorage } from './db'
import { QUICK_WINDOW, hideWindow, onQuickCapture, windowLabel } from './desktop'

// แอป Windows มีหน้าต่างจดงานด่วนแยก ใช้หน้าเว็บเดียวกันแต่แสดงแค่ส่วนจดงาน
const quick = windowLabel() === QUICK_WINDOW

function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>{quick ? <QuickApp onHide={() => void hideWindow()} onShow={onQuickCapture} /> : <App />}</StrictMode>,
  )
  if (!quick) void requestPersistentStorage()
}

// เฉพาะตอนพัฒนา: /?seed=demo โหลดข้อมูลตัวอย่าง (build จริงตัดส่วนนี้ทิ้งทั้งก้อน)
if (import.meta.env.DEV) {
  void import('./devSeed').then((m) => m.applySeedFromUrl()).finally(start)
} else {
  start()
}
