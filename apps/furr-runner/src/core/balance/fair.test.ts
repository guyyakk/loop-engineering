import { it } from 'vitest'
import { checkBalance } from './simulate'

it('fair: ทุกตัวเข้าเส้น และทุกตัวมีโอกาสชนะโดยไม่มีตัวไหนชนะเกินครึ่ง', () => checkBalance('fair'), 30_000)
