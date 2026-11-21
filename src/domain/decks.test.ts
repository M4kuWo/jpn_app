import { describe, expect, it } from 'vitest'
import { answerFields, cardStudyItem, defaultLayout, deckLabel, layoutProblems, promptFor, vocabStudyItem } from './decks'
import type { Deck, LearnerCard, VocabEntry } from './types'

const card = (fields: Record<string, string>, extra: Partial<LearnerCard> = {}): LearnerCard => ({
  id: 'card-1', kind: 'learnerCard', origin: 'learner', learnerId: 'l', homeDeckId: 'd',
  fields, tags: [], createdAt: '', updatedAt: '', ...extra,
})

describe('layouts', () => {
  it('the default layout is valid', () => {
    expect(layoutProblems(defaultLayout)).toEqual([])
  })

  it('reports unusable layouts in plain words', () => {
    expect(
      layoutProblems({
        fields: [{ name: 'A', role: 'meaning' }, { name: 'A' }, { name: ' ', role: 'meaning' }],
        front: [],
        back: ['B'],
      }),
    ).toEqual([
      'Every field needs a name.',
      'Field names must be different.',
      'Show at least one field on the front.',
      '"B" is shown on a card side but isn\'t a field.',
      'Only one field can be the meaning.',
    ])
  })
})

describe('study items', () => {
  it('a learner card shows its own layout and is labelled as the learner\'s', () => {
    const item = cardStudyItem(card({ Japanese: 'ピカチュウ', Reading: '', Meaning: 'Pikachu', Notes: 'electric' }), defaultLayout)
    expect(item.front).toEqual([{ name: 'Japanese', value: 'ピカチュウ', japanese: true, source: null }])
    expect(item.back.map((f) => f.name)).toEqual(['Meaning', 'Notes']) // empty Reading left out
    expect(item.label).toEqual({ text: 'Your own card', tone: 'info' })
    expect(item.speak).toBe('ピカチュウ') // kana-only, safe to read aloud
  })

  it('never reads a kanji spelling aloud without a reading', () => {
    expect(cardStudyItem(card({ Japanese: '雷', Meaning: 'thunder' }), defaultLayout).speak).toBeUndefined()
    expect(cardStudyItem(card({ Japanese: '雷', Reading: 'かみなり' }), defaultLayout).speak).toBe('かみなり')
  })

  it('decks made on request say so, and fields name their source', () => {
    const deck: Deck = {
      id: 'd', learnerId: 'l', name: 'Pokémon', itemIds: [], skills: ['meaning'],
      madeOnRequest: { by: 'Claude', date: '2026-11-21' },
    }
    const item = cardStudyItem(
      card(
        { Japanese: 'ピカチュウ', Meaning: 'Pikachu' },
        { sources: { Meaning: { kind: 'aiWritten', generatedBy: { tool: 'Claude', date: '2026-11-21' } } } },
      ),
      defaultLayout,
      deck,
    )
    expect(item.label.text).toBe('Made by Claude on request; check against the source')
    expect(deckLabel(deck)).toBe(item.label.text)
    expect(item.back[0]!.source).toBe('written by Claude, check it')
  })

  it('dictionary words become the same kind of study item', () => {
    const entry: VocabEntry = {
      id: 'jmdict-1', kind: 'vocab', writings: [{ text: '水', common: true }], readings: [{ kana: 'みず' }],
      senses: [{ glosses: ['water'], partOfSpeech: [], register: [] }], kanjiIds: [], exampleIds: [],
      meta: { origin: 'openData', source: 'JMdict', license: 'CC BY-SA 4.0', sourceVersion: 'x', sourceUrl: 'u' },
    }
    const item = vocabStudyItem(entry)
    expect(item).toMatchObject({ japanese: '水', reading: 'みず', meaning: 'water', speak: 'みず' })
    expect(item.label.text).toMatch(/^From JMdict/)
  })
})

describe('prompts per skill', () => {
  const pika = cardStudyItem(card({ Japanese: 'ピカチュウ', Meaning: 'Pikachu' }), defaultLayout)
  const thunder = cardStudyItem(card({ Japanese: '雷', Reading: 'かみなり', Meaning: 'thunder' }), defaultLayout)

  it('asks each skill its own way when the card has the fields', () => {
    expect(promptFor(thunder, 'reading').question).toBe('How is this read?')
    expect(promptFor(thunder, 'production').show).toEqual([{ name: 'Meaning', value: 'thunder', japanese: false }])
    expect(promptFor(thunder, 'listening').audio).toBe('かみなり')
    expect(promptFor(thunder, 'meaning').show.map((f) => f.value)).toEqual(['雷'])
  })

  it('falls back to the card front when a skill can\'t be asked', () => {
    expect(promptFor(pika, 'reading')).toEqual({ question: 'Do you remember the other side?', show: pika.front, fallback: true })
    const kanjiOnly = cardStudyItem(card({ Japanese: '雷', Meaning: 'thunder' }), defaultLayout)
    expect(promptFor(kanjiOnly, 'listening').audio).toBeUndefined() // never TTS a kanji spelling blind
  })

  it('the answer shows every field once, minus what the prompt showed', () => {
    expect(answerFields(thunder).map((f) => f.name)).toEqual(['Japanese', 'Reading', 'Meaning'])
    expect(answerFields(thunder, promptFor(thunder, 'meaning')).map((f) => f.name)).toEqual(['Reading', 'Meaning'])
  })

  it('dictionary prompts use the main meaning; the answer has them all', () => {
    const entry: VocabEntry = {
      id: 'jmdict-1', kind: 'vocab', writings: [{ text: '水', common: true }], readings: [{ kana: 'みず' }],
      senses: [
        { glosses: ['water'], partOfSpeech: [], register: [] },
        { glosses: ['fluid', 'liquid'], partOfSpeech: [], register: [] },
      ],
      kanjiIds: [], exampleIds: [],
      meta: { origin: 'openData', source: 'JMdict', license: 'CC BY-SA 4.0', sourceVersion: 'x', sourceUrl: 'u' },
    }
    const item = vocabStudyItem(entry)
    expect(promptFor(item, 'production').show[0]!.value).toBe('water')
    expect(answerFields(item).find((f) => f.name === 'Meanings')!.value).toBe('water; fluid, liquid')
  })
})
