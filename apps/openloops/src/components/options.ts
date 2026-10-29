import { formatMinutes } from '../domain/dates'
import { ENERGY_LABEL, HORIZON_LABEL, type Energy, type Horizon } from '../domain/loop'
import type { ChipOption } from './Chips'

export const HORIZON_OPTIONS: ChipOption<Horizon>[] = (['today', 'week', 'month', 'later'] as const).map((h) => ({
  value: h,
  label: HORIZON_LABEL[h],
}))

export const ESTIMATE_OPTIONS: ChipOption<number | null>[] = [
  { value: null, label: 'ไม่ระบุ' },
  { value: 15, label: '15 นาที' },
  { value: 30, label: '30 นาที' },
  { value: 60, label: '1 ชม.' },
  { value: 120, label: '2 ชม.' },
  { value: 240, label: '4 ชม.' },
]

export const ENERGY_OPTIONS: ChipOption<Energy | null>[] = [
  { value: null, label: 'ไม่ระบุ' },
  { value: 'deep', label: ENERGY_LABEL.deep },
  { value: 'shallow', label: ENERGY_LABEL.shallow },
]

const hours = (h: number[]) => h.map((x) => ({ value: x * 60, label: formatMinutes(x * 60) }))

export const MEETINGS: ChipOption<number>[] = [{ value: 0, label: 'ไม่มี' }, ...hours([0.5, 1, 1.5, 2, 3, 4])]
export const WORK_HOURS: ChipOption<number>[] = hours([6, 7, 8, 9, 10])
export const BUFFERS: ChipOption<number>[] = [{ value: 0, label: 'ไม่เผื่อ' }, ...hours([0.5, 1, 1.5, 2])]
