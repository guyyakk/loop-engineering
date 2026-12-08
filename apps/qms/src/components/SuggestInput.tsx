import type { ReactNode } from 'react'
import { Field } from './Field'

interface SuggestInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  /** ค่าที่เคยใช้ กดแล้วใส่ในช่องให้ */
  suggestions: string[]
  error?: string
  optional?: boolean
  hint?: ReactNode
  inputMode?: 'text' | 'decimal'
}

/** ช่องพิมพ์ที่มีปุ่มค่าที่เคยใช้อยู่ใต้ช่อง — พิมพ์ครั้งเดียว ครั้งต่อไปกดเลือก */
export function SuggestInput({ id, label, value, onChange, suggestions, error, optional, hint, inputMode }: SuggestInputProps) {
  return (
    <Field label={label} htmlFor={id} optional={optional} hint={hint} error={error}>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        inputMode={inputMode}
        autoComplete="off"
        enterKeyHint="next"
      />
      {suggestions.length > 0 && (
        <div className="chips suggest" role="group" aria-label={`${label}ที่เคยใช้`}>
          {suggestions.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={s === value.trim()} onClick={() => onChange(s)}>
              {s}
            </button>
          ))}
        </div>
      )}
    </Field>
  )
}
