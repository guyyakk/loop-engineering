// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeBackup } from '../domain/backup'
import { demoData } from '../domain/demo'
import { DataPage } from './DataPage'

afterEach(cleanup)

const now = new Date(2026, 11, 3, 9)

function setup(props: Partial<ComponentProps<typeof DataPage>> = {}) {
  const handlers = {
    onExportCsv: vi.fn(),
    onBackup: vi.fn(async () => {}),
    onImport: vi.fn(async () => {}),
    onResetDemo: vi.fn(async () => {}),
  }
  render(<DataPage ncrCount={3} lastBackupAt={null} demo={false} photosReady {...handlers} {...props} />)
  return { ...handlers, user: userEvent.setup() }
}

const demo = demoData(now)
const backupFile = () =>
  new File([JSON.stringify(makeBackup(demo.ncrs, demo.photos, demo.lists, now))], 'qms-backup-2026-12-03.json', { type: 'application/json' })

describe('DataPage', () => {
  it('checks the whole file and asks before replacing the data on this device', async () => {
    const { onImport, user } = setup()
    await user.upload(screen.getByLabelText('เลือกไฟล์สำรอง'), backupFile())
    expect(await screen.findByText(`NCR ${demo.ncrs.length} ใบ (ค้าง 8) รูป 2 รูป`, { exact: false })).toBeTruthy()
    expect(screen.getByText('ข้อมูลในเครื่องนี้ (NCR 3 ใบ) จะถูกแทนที่ทั้งหมด')).toBeTruthy()
    expect(onImport).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'แทนที่ข้อมูลในเครื่องนี้' }))
    expect(onImport).toHaveBeenCalledTimes(1)
    expect(onImport.mock.calls[0]).toHaveLength(1)
    expect(await screen.findByText(`นำเข้าแล้ว: NCR ${demo.ncrs.length} ใบ`)).toBeTruthy()
  })

  it('refuses a broken file without touching the data', async () => {
    const { onImport, user } = setup()
    await user.upload(screen.getByLabelText('เลือกไฟล์สำรอง'), new File(['{"app":"qms"'], 'bad.json', { type: 'application/json' }))
    expect(await screen.findByText('ไม่ใช่ไฟล์ JSON — เลือกไฟล์ที่ได้จาก "สำรองข้อมูล" ของแอปนี้')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /แทนที่ข้อมูล/ })).toBeNull()
    expect(onImport).not.toHaveBeenCalled()
  })

  it('exports and backs up from one tap each', async () => {
    const { onExportCsv, onBackup, user } = setup()
    await user.click(screen.getByRole('button', { name: 'ดาวน์โหลด CSV (3 ใบ)' }))
    expect(onExportCsv).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'ดาวน์โหลดไฟล์สำรอง' }))
    expect(onBackup).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('ดาวน์โหลดไฟล์สำรองแล้ว เก็บไฟล์ไว้นอกเครื่องนี้')).toBeTruthy()
  })

  it('waits for photos before backing up and has nothing to export when empty', () => {
    setup({ ncrCount: 0, photosReady: false })
    expect((screen.getByRole('button', { name: 'ดาวน์โหลด CSV (0 ใบ)' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'กำลังเตรียมรูป…' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('links to the separate demo database and back', () => {
    setup()
    expect(screen.getByRole('link', { name: 'เปิดโหมดตัวอย่าง' }).getAttribute('href')).toBe('?demo#')
    cleanup()
    setup({ demo: true })
    expect(screen.getByRole('button', { name: 'เริ่มข้อมูลตัวอย่างใหม่' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'กลับไปข้อมูลจริง' }).getAttribute('href')).toBe('/#')
  })
})
