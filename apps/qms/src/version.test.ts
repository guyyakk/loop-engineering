import { describe, expect, it } from 'vitest'
import { APP_VERSION, versionLabel } from './version'

describe('versionLabel', () => {
  it('says dev before the app is built', () => {
    expect(versionLabel(null)).toBe('dev')
    expect(versionLabel(null, 'a1b2c3d4e5f6')).toBe('dev')
    expect(APP_VERSION).toBe('dev')
  })

  it('shows the first 7 characters of the commit and the build time in Thai time', () => {
    expect(versionLabel('2026-12-17T07:05:00.000Z', 'a1b2c3d4e5f6a7b8')).toBe('a1b2c3d · 17 ธ.ค. 69 14:05')
  })

  it('moves to the next day by Thai time, whatever time zone the runner uses', () => {
    expect(versionLabel('2026-12-17T18:30:00.000Z', 'a1b2c3d')).toBe('a1b2c3d · 18 ธ.ค. 69 01:30')
  })

  it('says the build was made locally when there is no commit', () => {
    expect(versionLabel('2026-12-17T07:05:00.000Z')).toBe('build ในเครื่อง · 17 ธ.ค. 69 14:05')
  })
})
