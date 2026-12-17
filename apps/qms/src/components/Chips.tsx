import type { ReactNode } from 'react'

export interface ChipOption<T extends string> {
  value: T
  label: string
}

interface ChipsProps<T extends string> {
  label: string
  options: ChipOption<T>[]
  value: T | ''
  onChange: (value: T) => void
  invalid?: boolean
  children?: ReactNode
}

/** กลุ่มปุ่มเลือกแทนการพิมพ์ เลือกได้ทีละค่า */
export function Chips<T extends string>({ label, options, value, onChange, invalid, children }: ChipsProps<T>) {
  return (
    <div className="chips" role="radiogroup" aria-label={label} aria-invalid={invalid || undefined}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className="chip"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
      {children}
    </div>
  )
}
