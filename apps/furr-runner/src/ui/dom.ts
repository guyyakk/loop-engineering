export const el = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id)
  if (!found) throw new Error(`ไม่มี #${id} ในหน้าเว็บ`)
  return found as T
}
export const part = <T extends HTMLElement = HTMLElement>(root: ParentNode, css: string): T => {
  const found = root.querySelector<T>(css)
  if (!found) throw new Error(`ไม่มี ${css} ในหน้าเว็บ`)
  return found
}
export const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`
export const ICON = {
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  on: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9c1.500 1.800 1.500 4.200 0 6M20 6c3 3.500 3 8.500 0 12"/>'),
  off: svg('<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>'),
  /** ร้านมีกันสาด */
  shop: svg('<path d="M3 9.500l2-6h14l2 6M5 12v9h14v-9M10 21v-5h4v5M3 9.500a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>'),
  friends: svg('<path d="M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M2.500 20c.300-4 3-6 6.500-6s6.200 2 6.500 6M16 4.500a3.300 3.300 0 0 1 0 6.200M18 14.500c2 .800 3.300 2.600 3.500 5.500"/>'),
  none: '<svg class="art" viewBox="-30 -30 60 60" aria-hidden="true"><path d="M0-17a17 17 0 1 0 .1 0M-12-12L12 12" stroke="#b7a9a4" stroke-width="4"/></svg>',
}
export const money = (n: number): string => n.toLocaleString('en-US')
/** ชุดปุ่มแท็บเป็น radio จะได้เลือกด้วยลูกศรได้ */
export const tabs = (name: string, list: readonly (readonly [string, string])[]): string =>
  list.map(([id, text]) => `<input type="radio" name="${name}" id="${name}-${id}" value="${id}"><label for="${name}-${id}">${text}</label>`).join('')
