import { describe, expect, it } from 'vitest'
import { type CompactEntry, type DictionaryMeta, toVocabEntry, usualSpelling } from './jmdict'

const meta = { version: '2026-11-20', tagTexts: { uk: 'word usually written using kana alone', n: 'noun' } } as unknown as DictionaryMeta

const entry = (misc?: string[]): CompactEntry => ({
  i: 1,
  k: [['林檎', 1]],
  r: [['りんご', 1, null]],
  s: [{ p: ['n'], g: ['apple'], ...(misc && { m: misc }) }],
  rank: 1,
  jk: [],
})

describe('usual spelling', () => {
  it('uses the kana when JMdict tags the word "usually written using kana alone"', () => {
    expect(usualSpelling(toVocabEntry(entry(['uk']), meta))).toBe('りんご')
  })
  it('otherwise the first writing', () => {
    expect(usualSpelling(toVocabEntry(entry(), meta))).toBe('林檎')
  })
})
