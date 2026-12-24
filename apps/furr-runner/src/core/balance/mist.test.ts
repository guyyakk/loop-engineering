import { it } from 'vitest'
import { checkBalance } from './simulate'

it('mist: ทุกตัวเข้าเส้น และทุกตัวมีโอกาสชนะโดยไม่มีตัวไหนชนะเกินครึ่ง', () => checkBalance('mist'), 30_000)
