import { describe, expect, it } from 'vitest'
import { CAPA_TAB_HASH, capaHash, detailHash, overviewHash, parseRoute } from './routes'

describe('parseRoute', () => {
  it('reads list tabs, forms, NCR pages and the data page', () => {
    expect(parseRoute('')).toEqual({ page: 'list', tab: 'open' })
    expect(parseRoute('#')).toEqual({ page: 'list', tab: 'open' })
    expect(parseRoute('#dispositioned')).toEqual({ page: 'list', tab: 'dispositioned' })
    expect(parseRoute('#all')).toEqual({ page: 'list', tab: 'all' })
    expect(parseRoute('#new')).toEqual({ page: 'new' })
    expect(parseRoute('#data')).toEqual({ page: 'data' })
    expect(parseRoute(detailHash('NCR-2026-0001'))).toEqual({ page: 'detail', no: 'NCR-2026-0001' })
    expect(parseRoute('#ncr/NCR-2026-0001/edit')).toEqual({ page: 'edit', no: 'NCR-2026-0001' })
  })

  it('reads the overview with or without a month', () => {
    expect(parseRoute(overviewHash())).toEqual({ page: 'overview', month: null })
    expect(parseRoute(overviewHash('2026-11'))).toEqual({ page: 'overview', month: '2026-11' })
    expect(parseRoute('#overview/')).toEqual({ page: 'overview', month: null })
    // ตรวจรูปแบบเดือนทีหลังด้วย resolveMonth() ที่รู้ว่าวันนี้วันอะไร
    expect(parseRoute('#overview/2026-13')).toEqual({ page: 'overview', month: '2026-13' })
  })

  it('reads the CAPA tabs and CAPA pages', () => {
    expect(parseRoute(CAPA_TAB_HASH.active)).toEqual({ page: 'capas', tab: 'active' })
    expect(parseRoute(CAPA_TAB_HASH.closed)).toEqual({ page: 'capas', tab: 'closed' })
    expect(parseRoute(CAPA_TAB_HASH.all)).toEqual({ page: 'capas', tab: 'all' })
    expect(parseRoute(capaHash('CAPA-2026-0001'))).toEqual({ page: 'capa', no: 'CAPA-2026-0001' })
    expect(parseRoute('#capa/CAPA-2026-0001/x')).toEqual({ page: 'list', tab: 'open' })
  })

  it('falls back to the list for unknown or broken hashes', () => {
    expect(parseRoute('#nothing')).toEqual({ page: 'list', tab: 'open' })
    expect(parseRoute('#ncr/%E0%A4%A')).toEqual({ page: 'list', tab: 'open' })
  })
})
