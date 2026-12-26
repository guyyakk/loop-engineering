/** ความสามารถของเครื่องที่เกมใช้ถ้ามี: จอไม่ดับระหว่างแข่ง และการสั่น */
let wanted = false
let asking = false
let lock: WakeLockSentinel | null = null

export function keepAwake(on: boolean): void {
  wanted = on
  if (!on) {
    void lock?.release().catch(() => undefined)
    lock = null
    return
  }
  if (lock || asking || !('wakeLock' in navigator) || document.hidden) return
  asking = true
  navigator.wakeLock.request('screen').then((got) => {
    asking = false
    if (!wanted) return void got.release().catch(() => undefined)
    lock = got
    got.addEventListener('release', () => {
      if (lock === got) lock = null
    })
  }).catch(() => {
    // เบราว์เซอร์ไม่ให้ จอก็แค่ดับตามปกติ
    asking = false
  })
}

export function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // บางหน้าฝังไม่ให้สั่น
  }
}

export function setupDevice(): void {
  // เบราว์เซอร์ปล่อยจอทุกครั้งที่สลับแอป กลับมาแล้วต้องขอใหม่
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && wanted) keepAwake(true)
  })
  // กดค้างบนปุ่มเกมไม่ให้เมนูของเบราว์เซอร์โผล่
  document.addEventListener('contextmenu', (e) => {
    if ((e.target as Element | null)?.closest('#hud, #pad, #view')) e.preventDefault()
  })
}
