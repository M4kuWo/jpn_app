import { describe, expect, it } from 'vitest'
import { placeholderDictionary } from '../content/placeholderDictionary'
import { matchKey, searchDictionary } from './dictionarySearch'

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

  it('returns nothing for an empty or unmatched query', () => {
    expect(ids('   ')).toEqual([])
    expect(ids('zzzz')).toEqual([])
  })

  it('folds long o-vowels only for matching', () => {
    expect(matchKey('コーヒー')).toBe(matchKey('koohii'))
    expect(matchKey('みず')).toBe('みず')
  })
})
