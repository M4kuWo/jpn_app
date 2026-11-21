import { describe, expect, it } from 'vitest'
import fixture from './fixtures/ipadic-tokens.json'
import { analyseText, type RawToken, splitSentences, toMorphTokens } from './morphology'
import {
  computeCoverage,
  furiganaParts,
  type EntriesByKey,
  groupWords,
  knownShare,
  lookupKeys,
  resolveEntries,
  statusFinder,
  stemReading,
} from './reading'
import type { ReviewLog, ReviewState, VocabEntry } from './types'

// Tokens are real Lindera 6.2.0 + IPADIC output for these sentences,
// captured once into the fixture (project log, T4). Entries below are test
// stand-ins shaped like JMdict entries, not app content.
const raw = fixture as Record<string, RawToken[]>
const tokensOf = (sentence: string) => toMorphTokens(sentence, raw[sentence]!)

const vocab = (id: string, writings: string[], readings: string[], rank?: number, pos: string[] = []): VocabEntry => ({
  id,
  kind: 'vocab',
  writings: writings.map((text) => ({ text, common: true })),
  readings: readings.map((kana) => ({ kana })),
  senses: [{ glosses: [id], partOfSpeech: pos, register: [] }],
  kanjiIds: [],
  exampleIds: [],
  frequencyRank: rank,
  meta: { origin: 'learner', source: 'test', reviewStatus: 'placeholder' },
})

const dictionary = [
  vocab('benkyou', ['勉強'], ['べんきょう'], 5),
  vocab('nomu', ['飲む'], ['のむ'], 3),
  vocab('iku', ['行く', '往く'], ['いく', 'ゆく'], 2),
  vocab('shizuka', ['静か'], ['しずか'], 9),
  vocab('keitai', ['携帯'], ['けいたい'], 20),
  vocab('denwa', ['電話'], ['でんわ'], 4),
  vocab('keitaidenwa', ['携帯電話'], ['けいたいでんわ'], 30),
  vocab('hito', ['人'], ['ひと'], 1),
  vocab('jin', ['人'], ['じん'], 7),
  vocab('nin', ['人'], ['にん'], 8),
  vocab('kawaii', ['可愛い'], ['かわいい'], 6),
  vocab('pikachu', [], ['ピカチュウ']),
  // JMdict's own part-of-speech texts; the first one mentions "particle".
  vocab('ha-leaf', ['葉'], ['は'], 2, ["noun (common) (futsuumeishi)", "nouns which may take the genitive case particle 'no'"]),
  vocab('ha-topic', [], ['は'], 49, ['particle']),
  vocab('no-field', ['野'], ['の'], 4, ['noun (common) (futsuumeishi)']),
  vocab('no-particle', ['乃'], ['の'], 49, ['particle']),
  vocab('au', ['会う'], ['あう'], 3, ["Godan verb with 'u' ending"]),
]

// What the dictionary store returns for these keys (same spelling rule).
const entriesFor = (keys: string[]): EntriesByKey =>
  new Map(
    keys.map((k) => [
      k,
      dictionary.filter((e) => e.writings.some((w) => w.text === k) || e.readings.some((r) => r.kana === k)),
    ]),
  )

const wordsOf = (sentence: string) => {
  const tokens = tokensOf(sentence)
  return groupWords(tokens, entriesFor(lookupKeys(tokens)))
}

describe('sentences and tokens', () => {
  it('splits sentences after 。！？ and line breaks, keeping closing brackets', () => {
    const text = '「行こう。」と言った。\n  元気？ はい'
    expect(splitSentences(text).map((s) => s.text)).toEqual(['「行こう。」', 'と言った。', '元気？', 'はい'])
    const third = splitSentences(text)[2]!
    expect(text.slice(third.start, third.end)).toBe('元気？')
  })

  it('gives each token its position in the whole text', () => {
    const text = 'お茶を飲みたくない。 ピカチュウは可愛い！'
    const sentences = analyseText(text, (s) => raw[s]!)
    const all = sentences.flatMap((s) => s.tokens)
    for (const t of all) expect(text.slice(t.start, t.end)).toBe(t.surface)
    expect(all.find((t) => t.surface === 'ピカチュウ')).toMatchObject({ unknown: true, reading: 'ぴかちゅう', baseForm: 'ピカチュウ' })
  })

  it('reads the stem of a conjugated word: 行っ (イッ) → い', () => {
    expect(stemReading(tokensOf('東京に行った。')[2]!)).toBe('い')
    expect(stemReading(tokensOf('お茶を飲みたくない。')[2]!)).toBe('の')
  })
})

describe('grouping words', () => {
  it('keeps conjugation with its verb', () => {
    const words = wordsOf('お茶を飲みたくない。')
    expect(words.map((w) => w.surface)).toEqual(['お茶', 'を', '飲みたくない', '。'])
    expect(words[2]).toMatchObject({ lemma: '飲む', reading: 'のみたくない', kind: 'content' })
    expect(words.map((w) => w.kind)).toEqual(['content', 'grammar', 'content', 'other'])
  })

  it('joins a する noun with する and its endings: 勉強していました → 勉強する', () => {
    const word = wordsOf('昨日、友達と日本語を勉強していました。').find((w) => w.surface.startsWith('勉強'))!
    expect(word.surface).toBe('勉強していました')
    expect(word.lemma).toBe('勉強する')
    expect(word.lookups.map((l) => l.key)).toEqual(['勉強する', '勉強'])
  })

  it('joins nouns only when the dictionary lists the compound', () => {
    expect(wordsOf('携帯電話を買いたい。')[0]).toMatchObject({ surface: '携帯電話', lemma: '携帯電話' })
    // 電車 + で: で is a particle, never joined.
    expect(wordsOf('電車で学校に行きます。').map((w) => w.surface)).toEqual(['電車', 'で', '学校', 'に', '行きます', '。'])
  })

  it('takes な with a な-adjective and ください after the て-form', () => {
    expect(wordsOf('今日は静かな日です。').map((w) => w.surface)).toContain('静かな')
    expect(wordsOf('かわいい猫を見てください。').map((w) => w.surface)).toContain('見てください')
  })

  it('treats digits as non-words', () => {
    expect(wordsOf('3人で食べました。')[0]).toMatchObject({ surface: '3', kind: 'other' })
  })
})

describe('finding entries', () => {
  it('prefers the entry whose reading matches the analyser', () => {
    const tokens = tokensOf('3人で食べました。')
    const entries = entriesFor(lookupKeys(tokens))
    const nin = groupWords(tokens, entries).find((w) => w.surface === '人')!
    const r = resolveEntries(nin, entries)
    expect(r.entries.map((e) => e.id)).toEqual(['nin', 'hito', 'jin'])
    expect(r.readingMatched).toBe(true)
  })

  it('matches conjugated words by stem reading', () => {
    const tokens = tokensOf('東京に行った。')
    const entries = entriesFor(lookupKeys(tokens))
    const itta = groupWords(tokens, entries).find((w) => w.surface === '行った')!
    expect(resolveEntries(itta, entries).entries[0]!.id).toBe('iku')
  })

  it('finds kana words and unknown names by reading', () => {
    const tokens = tokensOf('ピカチュウは可愛い！')
    const entries = entriesFor(lookupKeys(tokens))
    const words = groupWords(tokens, entries)
    expect(resolveEntries(words[0]!, entries).entries.map((e) => e.id)).toEqual(['pikachu'])
    expect(resolveEntries(words[2]!, entries).entries.map((e) => e.id)).toEqual(['kawaii'])
  })

  it('falls back to the noun for a する verb', () => {
    const tokens = tokensOf('昨日、友達と日本語を勉強していました。')
    const entries = entriesFor(lookupKeys(tokens))
    const word = groupWords(tokens, entries).find((w) => w.lemma === '勉強する')!
    expect(resolveEntries(word, entries).entries.map((e) => e.id)).toEqual(['benkyou'])
  })
})

describe('part of speech and fallbacks', () => {
  const resolve = (sentence: string, surface: string) => {
    const tokens = tokensOf(sentence)
    const entries = entriesFor(lookupKeys(tokens))
    return resolveEntries(groupWords(tokens, entries).find((w) => w.surface === surface)!, entries)
  }

  it('gives particles the particle entry, even when a noun is more common', () => {
    expect(resolve('ピカチュウは可愛い！', 'は').entries.map((e) => e.id)).toEqual(['ha-topic', 'ha-leaf'])
  })

  it('treats nominalising の as grammar with the particle entry', () => {
    const tokens = tokensOf('音楽を聞くのが好きだ。')
    const no = groupWords(tokens, entriesFor(lookupKeys(tokens))).find((w) => w.surface === 'の')!
    expect(no.kind).toBe('grammar')
    expect(resolve('音楽を聞くのが好きだ。', 'の').entries[0]!.id).toBe('no-particle')
  })

  it('finds a potential verb through its plain form: 会えなかった → 会う', () => {
    const r = resolve('友達に会えなかった。', '会えなかった')
    expect(r.entries.map((e) => e.id)).toEqual(['au'])
    expect(r.via).toEqual({ key: '会う', fallback: 'potential' })
    expect(r.readingMatched).toBe(true) // あ (from 会え) starts あう
  })

  it('never uses the potential fallback when the verb itself is found', () => {
    expect(resolve('東京に行った。', '行った').via).toBeUndefined()
  })
})

describe('coverage', () => {
  const state = (itemId: string, skill: ReviewState['skill'], due: string): ReviewState => ({
    learnerId: 'l', itemId, skill, due, schedulerId: 'ladder', schedulerData: {},
  })
  const log = (itemId: string, skill: ReviewLog['skill'], reviewedAt: string): ReviewLog => ({
    learnerId: 'l', itemId, skill, reviewedAt, grade: 'good',
  })

  it('knows mature meaning/reading cards and words marked known', () => {
    const status = statusFinder(
      [
        state('a', 'meaning', '2026-12-30T00:00:00Z'), // 29 days after the answer: mature
        state('b', 'meaning', '2026-12-05T00:00:00Z'), // 4 days: learning
        state('c', 'listening', '2027-02-01T00:00:00Z'), // mature, but listening only
      ],
      [log('a', 'meaning', '2026-12-01T00:00:00Z'), log('b', 'meaning', '2026-12-01T00:00:00Z'), log('c', 'listening', '2026-12-01T00:00:00Z')],
      new Set(['d']),
    )
    expect(['a', 'b', 'c', 'd', 'e'].map(status)).toEqual(['known', 'learning', 'learning', 'known', 'new'])
  })

  it('counts content words only, running and unique', () => {
    const words = wordsOf('日本人の人が来る。')
    const ids: Record<string, string> = { 日本人: 'x', 人: 'hito', 来る: 'kuru' }
    const coverage = computeCoverage(
      [...words, ...words].map((word) => ({ word, itemId: ids[word.surface] })),
      (id) => (id === 'hito' ? 'known' : 'new'),
    )
    expect(coverage.running).toEqual({ known: 2, learning: 0, new: 4 })
    expect(coverage.unique).toEqual({ known: 1, learning: 0, new: 2 })
    expect(knownShare(coverage.running)).toBe(33)
    expect(knownShare({ known: 0, learning: 0, new: 0 })).toBeNull()
  })
})

describe('furigana', () => {
  it('puts readings over the kanji only', () => {
    expect(furiganaParts('飲み', 'のみ')).toEqual([{ text: '飲', rt: 'の' }, { text: 'み' }])
    expect(furiganaParts('お茶', 'おちゃ')).toEqual([{ text: 'お' }, { text: '茶', rt: 'ちゃ' }])
    expect(furiganaParts('日本語', 'にほんご')).toEqual([{ text: '日本語', rt: 'にほんご' }])
    expect(furiganaParts('ピカチュウ', 'ぴかちゅう')).toEqual([{ text: 'ピカチュウ' }])
    expect(furiganaParts('猫', undefined)).toEqual([{ text: '猫' }])
  })
})
