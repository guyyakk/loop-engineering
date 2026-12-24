/// <reference types="vitest/config" />
import { defineConfig } from 'vite'

export default defineConfig({
  // path แบบ relative เพื่อวาง dist ไว้ที่โฟลเดอร์ไหนก็เปิดได้
  base: './',
  // ฟอนต์ฝังใน css เพื่อให้ build:artifact รวมเป็นไฟล์เดียวได้; three ทำให้ไฟล์ใหญ่เกินเกณฑ์เตือนปกติ
  build: { assetsInlineLimit: 200_000, chunkSizeWarningLimit: 1200 },
  // คนละพอร์ตกับแอปอื่นใน repo เปิดพร้อมกันได้
  server: { port: 5176, strictPort: true },
  preview: { port: 4176, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
