import { describe, expect, it } from 'vitest'
import { DEFAULT_LISTS, MAX_PEOPLE, addDefectType, rememberPerson, rememberUse } from './lists'

describe('lists', () => {
  it('moves a used name to the front without duplicates', () => {
    expect(rememberPerson(['วิภา', 'สมชาย'], ' สมชาย ')).toEqual(['สมชาย', 'วิภา'])
    expect(rememberPerson(['Somchai'], 'somchai')).toEqual(['somchai'])
    expect(rememberPerson([], '  ')).toEqual([])
    const many = Array.from({ length: MAX_PEOPLE }, (_, i) => `คน ${i}`)
    expect(rememberPerson(many, 'ใหม่')).toHaveLength(MAX_PEOPLE)
  })

  it('adds a new defect type at the end only once', () => {
    expect(addDefectType(['ขนาด'], 'สนิม').at(-1)).toBe('สนิม')
    expect(addDefectType(['ขนาด'], ' ขนาด ')).toEqual(['ขนาด'])
  })

  it('remembers the first person as the latest, the defect type and the stage', () => {
    const next = rememberUse({ ...DEFAULT_LISTS, people: ['มาลี'] }, { people: ['วิภา', 'ประเสริฐ'], defectType: 'สนิม', stage: 'final' })
    expect(next.people).toEqual(['วิภา', 'ประเสริฐ', 'มาลี'])
    expect(next.defectTypes.at(-1)).toBe('สนิม')
    expect(next.lastStage).toBe('final')
    expect(rememberUse(next, { people: [] }).lastStage).toBe('final')
  })
})
