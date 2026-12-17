/** วันเวลา build แบบ ISO ใส่โดย vite.config.ts — null ตอน `npm run dev` และ test */
declare const __BUILT_AT__: string | null

interface ImportMetaEnv {
  /** commit ที่ build — workflow "Deploy QMS" ใส่ให้ (build ในเครื่องไม่มี) */
  readonly VITE_COMMIT?: string
}
