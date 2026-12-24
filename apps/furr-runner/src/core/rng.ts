/** ตัวสุ่มที่ใส่ seed ได้ (mulberry32) เพื่อให้สนามและการแข่งเล่นซ้ำได้เหมือนเดิมใน test */
export interface Rng {
  (): number
  /** สำเนาที่ให้เลขชุดเดียวกันต่อจากจุดนี้ โดยไม่กระทบตัวเดิม */
  fork(): Rng
}

export function makeRng(seed: number): Rng {
  let a = seed >>> 0
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return Object.assign(next, { fork: () => makeRng(a) })
}
