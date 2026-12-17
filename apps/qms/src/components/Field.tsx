import type { ReactNode } from 'react'

interface FieldProps {
  label: string
  /** id ของช่องกรอก ถ้าไม่มี (เช่น กลุ่มปุ่มเลือก) ป้ายจะเป็นข้อความธรรมดา */
  htmlFor?: string
  optional?: boolean
  hint?: ReactNode
  error?: string
  children: ReactNode
}

/** ป้าย + ช่อง + ข้อความเตือน; ช่องที่ผิดมี data-invalid ไว้ให้เลื่อนไปหา */
export function Field({ label, htmlFor, optional, hint, error, children }: FieldProps) {
  const text = (
    <>
      {label}
      {optional && <span className="muted"> · ไม่บังคับ</span>}
    </>
  )
  return (
    <div className="field" data-invalid={error ? 'true' : undefined}>
      {htmlFor ? (
        <label className="field-label" htmlFor={htmlFor}>
          {text}
        </label>
      ) : (
        <span className="field-label">{text}</span>
      )}
      {children}
      {hint && <p className="field-hint">{hint}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  )
}
