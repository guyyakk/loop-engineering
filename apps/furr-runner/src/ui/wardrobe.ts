import type { AnimalId } from '../core/animals'
import { PERKS, SLOTS, type Slot } from '../core/gear'
import { canWear, DYES, owns, TRAILS, WARES, wearing, type DyeId, type Shelf, type Style, type Wallet, type Ware } from '../core/shop'
import { coat } from '../render/animal-model'
import type { Icons } from '../render/booth'
import { trailIcon } from '../render/trails'
import { el, ICON, money, part, tabs } from './dom'

/** แท็บในห้องตัวละคร และของในร้านที่เกี่ยวกับแท็บนั้น */
export type Tab = Slot | 'dye' | 'trail'
const TABS: readonly (readonly [Tab, string])[] = [...SLOTS.map((s) => [s.id, s.name] as const), ['dye', 'สีขน'], ['trail', 'เอฟเฟกต์']]
const SHELVES: readonly (readonly [Shelf, string])[] = [['gear', 'เสื้อผ้า'], ['dye', 'สีขน'], ['trail', 'เอฟเฟกต์วิ่ง']]
export const shelfOf = (tab: Tab): Shelf => (tab === 'dye' || tab === 'trail' ? tab : 'gear')

/** รอยเท้าสามสี: ขน ท้อง ลาย */
function paw(id: AnimalId, dye: DyeId | null): string {
  const { fur, belly, dark } = coat(id, dye)
  const toes = [[-13.5, -3, -24], [-5, -12, -8], [5, -12, 8], [13.5, -3, 24]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="4.4" ry="5.800" transform="rotate(${r} ${x} ${y})"/>`).join('')
  return `<svg class="art" viewBox="-30 -30 60 60" aria-hidden="true"><circle r="24" fill="${fur}" stroke="#2b1d2a" stroke-width="3"/><g fill="${dark}" stroke="none">${toes}</g><path d="M0-1c5 0 11 6 11 11 0 4-3.500 5.500-6 5-2-.400-3-.800-5-.800s-3 .400-5 .800c-2.500.500-6-1-6-5 0-5 6-11 11-11z" fill="${belly}" stroke="none"/></svg>`
}
const tile = (name: string, id: string, value: string, art: string, text: string, label: string): string =>
  `<input type="radio" name="${name}" id="${id}" value="${value}"><label for="${id}" title="${label}"><span class="pic">${art}</span><span>${text}</span></label>`

/** ตู้เสื้อผ้าในห้องตัวละคร และชั้นวางในร้านค้า */
export class Wardrobe {
  constructor(private readonly icons: Icons) {
    el('slots').insertAdjacentHTML('beforeend', tabs('slot', TABS))
    el('shelves').insertAdjacentHTML('beforeend', tabs('shelf', SHELVES))
    const rack = (tab: Tab, tiles: string): string => `<fieldset id="rack-${tab}"><legend id="on-${tab}"></legend>${tiles}<button class="more" type="button" value="${shelfOf(tab)}"><span class="pic">${ICON.shop}</span><span>ดูในร้าน</span></button></fieldset>`
    const image = (src: string): string => `<img src="${src}" alt="">`
    el('gear').innerHTML = SLOTS.map((slot) => rack(slot.id, tile(slot.id, `g-${slot.id}-none`, '', ICON.none, 'ไม่ใส่', `ไม่ใส่${slot.name}`)
      + PERKS.map((p) => tile(slot.id, `g-${slot.id}-${p.id}`, p.id, image(icons.gear[slot.id][p.id]), p.name, `${slot.gear[p.id]} ${p.name} +1`)).join(''))).join('')
      + rack('dye', tile('dye', 'g-dye-none', '', '', 'สีเดิม', 'สีเดิม') + DYES.map((d) => tile('dye', `g-dye-${d.id}`, d.id, paw('cat', d.id), d.name, d.name)).join(''))
      + rack('trail', tile('trail', 'g-trail-none', '', ICON.none, 'ไม่มี', 'ไม่มีเอฟเฟกต์') + TRAILS.map((t) => tile('trail', `g-trail-${t.id}`, t.id, trailIcon(t.id), t.name, t.name)).join(''))
    el('wares').insertAdjacentHTML('beforeend', WARES.map((w) => tile('ware', `w-${w.id}`, w.id, this.picture(w), `<b>${w.name}</b><small></small>`, `${w.name} ${w.note}`)).join(''))
  }

  /** รูปของในร้าน ใช้ในข้อความแจ้งด้วย */
  picture(w: Ware): string {
    return w.shelf === 'gear' ? `<img src="${this.icons.gear[w.slot][w.perk]}" alt="">` : w.shelf === 'dye' ? paw('cat', w.dye) : trailIcon(w.trail)
  }

  closet(wallet: Wallet, style: Style, id: AnimalId, tab: Tab): void {
    el<HTMLInputElement>(`slot-${tab}`).checked = true
    const only = (input: string, have: boolean): void => {
      el<HTMLInputElement>(input).disabled = !have
      part(el('gear'), `label[for="${input}"]`).hidden = !have
    }
    const mark = (at: Tab, value: string | null, name: string): void => {
      el(`rack-${at}`).hidden = at !== tab
      el<HTMLInputElement>(`g-${at}-${value ?? 'none'}`).checked = true
      el(`on-${at}`).textContent = name
    }
    for (const slot of SLOTS) {
      const perk = style.outfit[slot.id]
      for (const p of PERKS) if (p.price) only(`g-${slot.id}-${p.id}`, canWear(wallet, slot.id, p.id))
      mark(slot.id, perk, perk ? `${slot.gear[perk]} (${PERKS.find((p) => p.id === perk)?.name} +1)` : `ไม่ได้ใส่${slot.name}`)
    }
    for (const d of DYES) only(`g-dye-${d.id}`, owns(wallet, `dye-${d.id}`))
    for (const t of TRAILS) only(`g-trail-${t.id}`, owns(wallet, `trail-${t.id}`))
    part(el('gear'), 'label[for="g-dye-none"] .pic').innerHTML = paw(id, null)
    mark('dye', style.dye, DYES.find((d) => d.id === style.dye)?.name ?? 'สีขนเดิม')
    mark('trail', style.trail, TRAILS.find((t) => t.id === style.trail)?.name ?? 'ไม่มีเอฟเฟกต์ตอนวิ่ง')
    el('closet-coins').textContent = money(wallet.coins)
  }

  /** picked = ชิ้นที่เลือกอยู่, style = ชุดจริงที่บันทึกไว้ (ไม่นับที่กำลังลอง) */
  shop(wallet: Wallet, style: Style, shelf: Shelf, picked: Ware | null): void {
    el<HTMLInputElement>(`shelf-${shelf}`).checked = true
    el('purse').textContent = money(wallet.coins)
    for (const w of WARES) {
      const label = part(el('wares'), `label[for="w-${w.id}"]`)
      const have = owns(wallet, w.id)
      const on = have && wearing(style, w)
      label.hidden = w.shelf !== shelf
      const input = el<HTMLInputElement>(`w-${w.id}`)
      input.disabled = w.shelf !== shelf
      input.checked = w === picked
      label.classList.toggle('have', have)
      part(label, 'small').innerHTML = on ? 'ใส่อยู่' : have ? 'มีแล้ว' : `<i class="coin"></i>${money(w.price)}`
    }
    const button = el<HTMLButtonElement>('buy')
    const say = (note: string, action: string, ready = true): void => {
      el('ware-note').textContent = note
      button.innerHTML = action
      button.disabled = !ready
    }
    if (!picked) return say('แตะของเพื่อลองใส่ดูก่อนซื้อ', 'เลือกของที่ชอบ', false)
    const about = `${picked.name}: ${picked.note}`
    if (owns(wallet, picked.id)) return say(about, wearing(style, picked) ? 'ถอดออก' : 'ใส่เลย')
    const short = picked.price - wallet.coins
    if (short > 0) return say(about, `ขาดอีก ${money(short)} เหรียญ`, false)
    say(about, `ซื้อ <i class="coin"></i>${money(picked.price)}`)
  }
}
