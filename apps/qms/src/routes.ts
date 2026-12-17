import type { ListTab } from './domain/ncr'

// หน้าของแอปอยู่ใน hash ของ URL: กดย้อนกลับของ browser ได้ และส่งลิงก์ NCR ให้กันในเครื่องเดียวกันได้

export type Route =
  | { page: 'list'; tab: ListTab }
  | { page: 'new' }
  | { page: 'detail'; no: string }
  | { page: 'edit'; no: string }
  | { page: 'data' }
  /** month เป็นข้อความจากที่อยู่ ยังไม่ได้ตรวจ — ใช้ resolveMonth() ก่อนใช้ */
  | { page: 'overview'; month: string | null }

export const TAB_HASH: Record<ListTab, string> = { open: '#', dispositioned: '#dispositioned', closed: '#closed', all: '#all' }

export const detailHash = (no: string) => `#ncr/${no}`

export const overviewHash = (month?: string) => (month ? `#overview/${month}` : '#overview')

export function parseRoute(hash: string): Route {
  let path: string
  try {
    path = decodeURIComponent(hash.replace(/^#\/?/, ''))
  } catch {
    return { page: 'list', tab: 'open' }
  }
  if (path === 'dispositioned' || path === 'closed' || path === 'all') return { page: 'list', tab: path }
  if (path === 'new') return { page: 'new' }
  if (path === 'data') return { page: 'data' }
  const overview = path.match(/^overview(?:\/([^/]*))?$/)
  if (overview) return { page: 'overview', month: overview[1] || null }
  const match = path.match(/^ncr\/([^/]+)(\/edit)?$/)
  if (match) return match[2] ? { page: 'edit', no: match[1] } : { page: 'detail', no: match[1] }
  return { page: 'list', tab: 'open' }
}
