import { useState } from 'react'

/** ส่งค่าแล้วรอ ถ้าพังให้บอกในฟอร์มแทนที่จะเงียบ */
export function useSubmit() {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState<string>()
  async function run(task: () => Promise<void>) {
    setSaving(true)
    setFailed(undefined)
    try {
      await task()
    } catch (e) {
      setFailed(e instanceof Error ? `บันทึกไม่สำเร็จ: ${e.message}` : 'บันทึกไม่สำเร็จ')
    } finally {
      setSaving(false)
    }
  }
  return { saving, failed, run }
}
