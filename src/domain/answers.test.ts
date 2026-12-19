import { describe, expect, it } from 'vitest'
import {
  answerKindFor,
  autoGrade,
  autoMode,
  broadPos,
  buildChoices,
  canAutoGrade,
  type Candidate,
  checkTyped,
  conflicts,
  isWritable,
  writableChars,
  writtenGrade,
  normalizeEnglish,
  pickedFacts,
} from './answers'
import type { StudyItem } from './decks'

// Deterministic random numbers (mulberry32) so tests are repeatable.
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// Study items as the review builds them; meanings are test data, not taught content.
const item = (id: string, japanese: string, reading: string | undefined, meanings: string[], pos?: string): StudyItem => ({
  id,
  japanese,
  reading,
  meaning: meanings[0],
  meanings,
  ...(pos && { partOfSpeech: [pos] }),
  front: [{ name: 'Japanese', value: japanese, japanese: true }],
  back: [{ name: 'Meaning', value: meanings.join(', '), japanese: false }],
  speak: reading,
  label: { text: 'test', tone: 'info' },
})

// Part-of-speech texts as JMdict words them.
const ichidan = 'Ichidan verb'
const godan = (end: string) => `Godan verb with '${end}' ending`
const taberu = item('w1', '食べる', 'たべる', ['to eat', 'to live on'], ichidan)
const nomu = item('w2', '飲む', 'のむ', ['to drink'], godan('mu'))
const kau = item('w3', '買う', 'かう', ['to buy'], godan('u'))
const kau2 = item('w4', '飼う', 'かう', ['to keep (a pet)'], godan('u')) // homophone of 買う
const kuu = item('w5', '食う', 'くう', ['to eat'], godan('u')) // same meaning as 食べる
const mizu = item('w6', '水', 'みず', ['water'], 'noun (common) (futsuumeishi)')
const pika = item('card-1', 'ピカチュウ', undefined, ['Pikachu'])

describe('what each skill asks for', () => {
  it('maps skills to answer kinds', () => {
    expect(answerKindFor('meaning')).toBe('meaning')
    expect(answerKindFor('listening')).toBe('meaning')
    expect(answerKindFor('reading')).toBe('reading')
    expect(answerKindFor('production')).toBe('japanese')
  })

  it('only auto-grades when the skill can be asked its own way', () => {
    expect(canAutoGrade(taberu, 'reading')).toBe(true)
    expect(canAutoGrade(pika, 'reading')).toBe(false) // no reading → flip fallback
  })
})

describe('typed answers', () => {
  it('meanings: any listed meaning, ignoring "to", case, punctuation and notes', () => {
    expect(normalizeEnglish('To eat (something)!')).toBe('eat')
    expect(checkTyped(taberu, 'meaning', 'eat')).toBe(true)
    expect(checkTyped(taberu, 'meaning', 'Live on')).toBe(true)
    expect(checkTyped(taberu, 'meaning', 'drink')).toBe(false)
  })

  it('readings: romaji, hiragana or katakana', () => {
    for (const typed of ['taberu', 'たべる', 'タベル', ' TABERU ']) expect(checkTyped(taberu, 'reading', typed)).toBe(true)
    expect(checkTyped(taberu, 'reading', 'tabero')).toBe(false)
  })

  it('production: the reading in any kana, or the exact writing', () => {
    expect(checkTyped(taberu, 'production', 'taberu')).toBe(true)
    expect(checkTyped(taberu, 'production', '食べる')).toBe(true)
    expect(checkTyped(pika, 'production', 'pikachuu')).toBe(true)
    expect(checkTyped(pika, 'production', 'pikachu')).toBe(false) // short u is a different word
  })

  it('an empty answer is never right', () => {
    expect(checkTyped(taberu, 'meaning', '   ')).toBe(false)
  })
})

describe('no second correct answer', () => {
  it('meaning questions exclude options that share a meaning', () => {
    expect(conflicts(taberu, kuu, 'meaning')).toBe(true)
    expect(conflicts(taberu, nomu, 'meaning')).toBe(false)
  })

  it('reading and production questions exclude homophones', () => {
    expect(conflicts(kau, kau2, 'reading')).toBe(true)
    expect(conflicts(kau, kau2, 'production')).toBe(true)
  })

  it('listening questions exclude homophones too', () => {
    expect(conflicts(kau, kau2, 'listening')).toBe(true)
    expect(conflicts(kau, kau2, 'meaning')).toBe(false) // shown in writing, they differ
  })

  it('production questions exclude words with the same meaning', () => {
    expect(conflicts(taberu, kuu, 'production')).toBe(true)
  })
})

describe('building choices', () => {
  const candidates: Candidate[] = [
    { item: kuu, reason: 'kanji' }, // conflicts for meaning
    { item: nomu, reason: 'deck' },
    { item: kau, reason: 'deck' },
    { item: kau2, reason: 'sound' },
    { item: mizu, reason: 'pos' },
  ]

  it('4 distinct options, exactly one right, never a conflicting one', () => {
    for (let seed = 0; seed < 20; seed++) {
      const options = buildChoices(taberu, 'meaning', candidates, seeded(seed))!
      expect(options).toHaveLength(4)
      expect(new Set(options.map((o) => o.meaning)).size).toBe(4)
      expect(options.filter((o) => checkTyped(taberu, 'meaning', o.meaning!))).toEqual([taberu])
      expect(options).not.toContain(kuu)
    }
  })

  it('mixes reasons and prefers the same part of speech', () => {
    const many: Candidate[] = [
      { item: mizu, reason: 'deck' },
      { item: nomu, reason: 'deck' },
      { item: kau, reason: 'sound' },
      { item: kau2, reason: 'kanji' },
    ]
    for (let seed = 0; seed < 10; seed++) {
      const options = buildChoices(taberu, 'meaning', many, seeded(seed))!
      expect(options).toContain(nomu) // the verb wins over the noun within "deck"
      expect(options).not.toContain(mizu)
    }
  })

  it('never puts two homophones together where they would both look right', () => {
    for (let seed = 0; seed < 20; seed++) {
      const options = buildChoices(mizu, 'reading', candidates, seeded(seed))
      if (options) expect(options.filter((o) => o.reading === 'かう').length).toBeLessThanOrEqual(1)
    }
  })

  it('returns null when there aren\'t enough safe options', () => {
    expect(buildChoices(pika, 'meaning', [{ item: kuu, reason: 'deck' }], seeded(1))).toBeNull()
  })
})

describe('broad part of speech', () => {
  it('groups JMdict\'s fine-grained classes', () => {
    expect(broadPos(ichidan)).toBe('verb')
    expect(broadPos(godan('mu'))).toBe('verb')
    expect(broadPos('noun or participle which takes the aux. verb suru')).toBe('noun')
    expect(broadPos('adverb (fukushi)')).toBe('adverb')
    expect(broadPos('adjectival nouns or quasi-adjectives (keiyodoshi)')).toBe('adjective')
    expect(broadPos('adjective (keiyoushi)')).toBe('adjective')
  })
})

describe('grading and modes', () => {
  it('wrong → again, right → good, right but slow → hard', () => {
    expect(autoGrade(false, 1000, 'choice')).toBe('again')
    expect(autoGrade(true, 3000, 'choice')).toBe('good')
    expect(autoGrade(true, 9000, 'choice')).toBe('hard')
    expect(autoGrade(true, 9000, 'typed')).toBe('good')
  })

  it('auto mode: choice for new or failed items, typing once remembered', () => {
    expect(autoMode(undefined)).toBe('choice')
    expect(autoMode({ step: -1 })).toBe('choice')
    expect(autoMode({ step: 0 })).toBe('typed')
  })

  it('explains a wrong pick with the picked item\'s own data', () => {
    expect(pickedFacts(nomu)).toBe('飲む · のむ · to drink')
  })
})

describe('written answers', () => {
  it('writes kana and kanji, shows long-vowel marks and Latin as they are', () => {
    expect(writableChars('コーヒー')).toEqual(['コ', 'ヒ'])
    expect(writableChars('食べる')).toEqual(['食', 'べ', 'る'])
    expect(writableChars('人々')).toEqual(['人', '々'])
    expect(isWritable('A')).toBe(false)
  })
  it('grades by strokes: clean = good, misses = hard, hints = again', () => {
    expect(writtenGrade({ mistakes: 0, hinted: 0 })).toBe('good')
    expect(writtenGrade({ mistakes: 2, hinted: 0 })).toBe('hard')
    expect(writtenGrade({ mistakes: 3, hinted: 1 })).toBe('again')
  })
})
