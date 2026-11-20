import { describe, expect, it } from 'vitest'
import { placeholderDictionary } from '../content/placeholderDictionary'
import { matchKey, searchDictionary } from './dictionarySearch'
import type { VocabEntry } from './types'

const ids = (query: string) => searchDictionary(placeholderDictionary, query).map((e) => e.id)

describe('dictionary search', () => {
  it('finds by kanji spelling', () => {
    expect(ids('水')[0]).toBe('vocab-water')
  })

  it('finds by kana reading, in hiragana or katakana', () => {
    expect(ids('みず')[0]).toBe('vocab-water')
    expect(ids('きっさ')[0]).toBe('vocab-kissaten')
    expect(ids('こーひー')[0]).toBe('vocab-coffee')
  })

  it('finds by romaji, including different long-vowel spellings', () => {
    expect(ids('mizu')[0]).toBe('vocab-water')
    expect(ids('koohii')[0]).toBe('vocab-coffee')
    expect(ids('kouhii')[0]).toBe('vocab-coffee')
    expect(ids('ko-hi-')[0]).toBe('vocab-coffee')
  })

  it('finds by English meaning, exact matches first', () => {
    expect(ids('water')).toEqual(['vocab-water'])
    expect(ids('tea')[0]).toBe('vocab-tea')
    expect(ids('please')).toEqual(expect.arrayContaining(['vocab-kudasai', 'vocab-onegaishimasu']))
  })

  it('matches whole words inside longer meanings', () => {
    expect(ids('give')).toEqual(['vocab-kudasai'])
  })

  it('ranks exact (ignoring bracketed notes) > whole word > word start > anywhere > later meaning', () => {
    const entry = (id: string, senses: string[][]): VocabEntry => ({
      id, kind: 'vocab', writings: [], readings: [{ kana: 'あ' }], kanjiIds: [], exampleIds: [],
      senses: senses.map((glosses) => ({ glosses, partOfSpeech: [], register: [] })),
      meta: { origin: 'authored', source: 'test', reviewStatus: 'placeholder' },
    })
    const list = [
      entry('only-in-note', [['freezing (e.g. water)']]),
      entry('anywhere', [['saltwater']]),
      entry('later-sense', [['circulation'], ['water']]),
      entry('word-start', [['waters']]),
      entry('whole-word', [['water level']]),
      entry('exact-with-note', [['water (esp. cool or cold)']]),
    ]
    expect(searchDictionary(list, 'water').map((e) => e.id)).toEqual([
      'exact-with-note', 'later-sense', 'whole-word', 'word-start', 'anywhere', 'only-in-note',
    ])
  })

  it('returns nothing for an empty or unmatched query', () => {
    expect(ids('   ')).toEqual([])
    expect(ids('zzzz')).toEqual([])
  })

  it('folds long o-vowels only for matching', () => {
    expect(matchKey('コーヒー')).toBe(matchKey('koohii'))
    expect(matchKey('みず')).toBe('みず')
  })
})
