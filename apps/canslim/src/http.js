// เรียก JSON ผ่าน HTTP: timeout, ลองใหม่เมื่อ 429/5xx/เชื่อมต่อไม่ได้, User-Agent ตามที่ส่งมา

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * GET แล้วคืน JSON — ไม่สำเร็จโยน HttpError (status 0 = เชื่อมต่อไม่ได้)
 * ข้อความ error ของ Yahoo (chart.error.description) ถูกใส่ในข้อความด้วย
 */
export async function getJson(
  url,
  { userAgent, timeoutMs = 20_000, retries = 1, retryDelayMs = 2_000, wait = sleep } = {},
) {
  if (!userAgent) throw new HttpError(0, 'ต้องระบุ User-Agent')
  for (let attempt = 0; ; attempt++) {
    let response
    try {
      response = await fetch(url, {
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      if (attempt < retries) {
        await wait(retryDelayMs)
        continue
      }
      throw new HttpError(0, `เชื่อมต่อไม่ได้: ${error.cause?.code ?? error.message}`)
    }
    if (response.ok) {
      try {
        return await response.json()
      } catch {
        throw new HttpError(response.status, 'คำตอบไม่ใช่ JSON')
      }
    }
    let body = null
    try {
      body = await response.json()
    } catch {
      // หน้า error ที่ไม่ใช่ JSON
    }
    if ((response.status === 429 || response.status >= 500) && attempt < retries) {
      await wait(retryDelayMs)
      continue
    }
    const description = body?.chart?.error?.description
    throw new HttpError(response.status, description ? `${description} (HTTP ${response.status})` : `HTTP ${response.status}`)
  }
}
