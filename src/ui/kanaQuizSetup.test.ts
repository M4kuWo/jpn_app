import { describe, expect, it } from 'vitest'
import { itemsFor } from './kanaQuizSetup'

describe('quiz setup → kana', () => {
  it('basic rows pick only those rows', () => {
    const items = itemsFor({ script: 'hiragana', rows: ['a', 'k'] })
    expect(items).toHaveLength(10)
    expect(items.every((i) => i.script === 'hiragana')).toBe(true)
  })

  it('dakuten and combinations are whole groups; "both" doubles the set', () => {
    expect(itemsFor({ script: 'katakana', rows: ['dakuten'] })).toHaveLength(25)
    expect(itemsFor({ script: 'both', rows: ['combo'] })).toHaveLength(66)
  })

  it('nothing selected means nothing to ask', () => {
    expect(itemsFor({ script: 'both', rows: [] })).toEqual([])
  })
})
