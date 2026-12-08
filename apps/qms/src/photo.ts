/** ด้านยาวสุดของรูปที่เก็บ — พอให้อ่านรอยตำหนิได้ และไฟล์สำรองไม่ใหญ่เกินไป */
const MAX_SIDE = 1600
const QUALITY = 0.8

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('อ่านไฟล์ไม่ได้'))
    reader.readAsDataURL(file)
  })
}

/** ย่อรูปจากกล้องหรือคลังภาพเป็น JPEG แล้วคืนเป็น data URL; ถ้าย่อไม่ได้ใช้ไฟล์เดิม */
export async function photoToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('ไฟล์นี้ไม่ใช่รูปภาพ')
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return await readAsDataUrl(file)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', QUALITY)
  } catch {
    return await readAsDataUrl(file)
  } finally {
    URL.revokeObjectURL(url)
  }
}
