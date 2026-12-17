/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** path บน GitHub Pages (https://guyyakk.github.io/loop-engineering/qms/) — `npm run build:pages` */
const PAGES_BASE = '/loop-engineering/qms/'

export default defineConfig(({ command, mode }) => {
  // build ปกติ, dev และ preview อยู่ที่ / เหมือนเดิม — โหมด pages ย้ายทั้งแอปไปใต้ PAGES_BASE
  const base = mode === 'pages' ? PAGES_BASE : '/'
  return {
    base,
    define: {
      // วันเวลา build สำหรับรุ่นของแอปในหน้าข้อมูล — ตอน dev และ test เป็น null จึงแสดง "dev"
      __BUILT_AT__: JSON.stringify(command === 'build' ? new Date().toISOString() : null),
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: ['icon.svg'],
        manifest: {
          name: 'QMS — ระบบบริหารคุณภาพ',
          short_name: 'QMS',
          description: 'บันทึกของเสีย (NCR) และติดตามจนปิด',
          lang: 'th',
          start_url: base,
          scope: base,
          display: 'standalone',
          background_color: '#f6f5f1',
          theme_color: '#0f766e',
          icons: [
            { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        },
      }),
    ],
    // คนละพอร์ตกับ OpenLoops (5173/4173) เปิดพร้อมกันได้ — build สำหรับ Pages ดูที่ 4175 (`npm run preview:pages`)
    server: { port: 5174, strictPort: true },
    preview: { port: 4174, strictPort: true },
    test: {
      environment: 'node',
      include: ['src/**/*.test.{ts,tsx}'],
    },
  }
})
