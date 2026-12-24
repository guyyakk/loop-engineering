import { it } from 'vitest'
import { checkBalance } from './simulate'

it('rice: ทุกตัวเข้าเส้น และทุกตัวมีโอกาสชนะโดยไม่มีตัวไหนชนะเกินครึ่ง', () => checkBalance('rice'), 30_000)
