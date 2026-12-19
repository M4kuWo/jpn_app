import { describe, expect, it } from 'vitest'
import { type DeckPack, parseDeckPack, starterPacks } from './deckPack'
import type { CompactEntry } from './jmdict'

const entry = (i: number, rank: number, pos: string[], common = true): CompactEntry => ({
  i,
  k: [[`w${i}`, common ? 1 : 0]],
  r: [[`r${i}`, common ? 1 : 0, null]],
  s: [{ p: pos, g: ['x'] }],
  rank,
  jk: [],
})

const base: DeckPack = {
  format: 'jpn-app-deck-pack',
  version: 1,
  id: 'p1',
  name: 'Food',
  skills: ['meaning'],
  origin: 'madeOnRequest',
  madeOnRequest: { by: 'Claude', date: '2026-12-06' },
  words: ['jmdict-1'],
}

describe('deck packs', () => {
  it('accepts a valid pack', () => {
    expect(parseDeckPack(base).name).toBe('Food')
  })

  it('rejects packs that would hide where content came from', () => {
    expect(() => parseDeckPack({ ...base, madeOnRequest: undefined })).toThrow(/who made/)
    expect(() => parseDeckPack({ ...base, origin: 'openData' })).toThrow(/selection rule/)
    const layout = { fields: [{ name: 'Japanese' }, { name: 'English' }], front: ['Japanese'], back: ['English'] }
    // A card field without a recorded source is refused.
    expect(() =>
      parseDeckPack({ ...base, layout, cards: [{ fields: { Japanese: 'ピカチュウ', English: 'Pikachu' }, sources: { Japanese: { kind: 'learner' } } }] }),
    ).toThrow(/source/)
    expect(() => parseDeckPack({ ...base, words: ['水'] })).toThrow(/bad words/)
  })

  it('builds ready-made decks by rule, in frequency order, common words only', () => {
    const entries = [
      entry(3, 30, ['adj-i']),
      entry(1, 10, ['v5r']),
      entry(2, 20, ['n', 'adj-na']),
      entry(4, 5, ['adj-i'], false), // not common: never picked
      entry(5, 40, ['n']),
    ]
    const packs = starterPacks(entries, '2026-11-20')
    const byName = Object.fromEntries(packs.map((p) => [p.name, p.words]))
    expect(byName['Most common words']).toEqual(['jmdict-1', 'jmdict-2', 'jmdict-3', 'jmdict-5'])
    expect(byName['Common verbs']).toEqual(['jmdict-1'])
    expect(byName['Common い-adjectives']).toEqual(['jmdict-3'])
    expect(byName['Common な-adjectives']).toEqual(['jmdict-2'])
    for (const p of packs) expect(() => parseDeckPack(p)).not.toThrow()
  })
})
