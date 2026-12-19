import { describe, expect, it } from 'vitest'
import { kanaLookalikes } from '../content/kanaLookalikes'
import { allKana, basicChart, type Kana, kanaChar, type KanaScript } from './kana'
import {
  buildQuiz,
  chooseQuizItems,
  computeKanaStats,
  isAskable,
  itemKey,
  type KanaStats,
  pickDistractors,
  type QuizItem,
  type Rng,
  shapeNeighbours,
  strengthOf,
} from './kanaQuiz'
import type { KanaQuestionType, KanaQuizAttempt } from './types'

// Small deterministic random number generator (mulberry32) for repeatable tests.
const seeded = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const byHira = (h: string) => allKana.find((k) => k.hiragana === h)!
const chars = (list: Kana[], script: KanaScript) => list.map((k) => kanaChar(k, script))
const basic = basicChart.flatMap((r) => r.cells).filter((k): k is Kana => k !== null)

describe('look-alike data (KanjiVG)', () => {
  it('covers every basic kana in both scripts', () => {
    for (const script of ['hiragana', 'katakana'] as const) {
      for (const k of basic) expect(kanaLookalikes[script][k.id]?.length).toBeGreaterThan(0)
    }
  })

  // Sanity check: well-known confusable pairs (listed in docs/tools-track.md)
  // come out of the computation without being entered by hand.
  it.each([
    ['katakana', 'シ', 'ツ'],
    ['katakana', 'ン', 'ソ'],
    ['katakana', 'ク', 'タ'],
    ['hiragana', 'ぬ', 'め'],
    ['hiragana', 'ね', 'れ'],
    ['hiragana', 'わ', 'れ'],
    ['hiragana', 'は', 'ほ'],
    ['hiragana', 'き', 'さ'],
    ['hiragana', 'る', 'ろ'],
  ] as const)('%s %s looks like %s', (script, a, b) => {
    const kana = allKana.find((k) => kanaChar(k, script) === a)!
    expect(chars(shapeNeighbours(kana, script), script).slice(0, 3)).toContain(b)
  })
})

describe('shape neighbours by rule', () => {
  it('dakuten kana are confused with their unmarked and other-marked forms first', () => {
    expect(chars(shapeNeighbours(byHira('ば'), 'hiragana'), 'hiragana').slice(0, 2).sort()).toEqual(
      ['は', 'ぱ'].sort(),
    )
    expect(chars(shapeNeighbours(byHira('が'), 'hiragana'), 'hiragana')[0]).toBe('か')
  })

  it('combinations are confused with the same base and another small kana', () => {
    const list = chars(shapeNeighbours(byHira('きゃ'), 'hiragana'), 'hiragana')
    expect(list).toContain('きゅ')
    expect(list).toContain('きょ')
    expect(list).toContain('ぎゃ')
  })
})

describe('no second correct answer', () => {
  it('"ji" and "zu" prompts only ask for じ and ず', () => {
    expect(isAskable('romajiToKana', byHira('じ'))).toBe(true)
    expect(isAskable('romajiToKana', byHira('ぢ'))).toBe(false)
    expect(isAskable('romajiToKana', byHira('ず'))).toBe(true)
    expect(isAskable('romajiToKana', byHira('づ'))).toBe(false)
    expect(isAskable('romajiToKana', byHira('を'))).toBe(true) // "wo" is unambiguous
  })

  it('listening never asks for kana that sound like an earlier one', () => {
    for (const h of ['ぢ', 'づ', 'を']) expect(isAskable('listening', byHira(h))).toBe(false)
    for (const h of ['じ', 'ず', 'お', 'ん']) expect(isAskable('listening', byHira(h))).toBe(true)
  })

  it('every kana can be asked kana → romaji and typed', () => {
    for (const k of allKana) {
      expect(isAskable('kanaToRomaji', k)).toBe(true)
      expect(isAskable('typeRomaji', k)).toBe(true)
    }
  })

  // Exhaustive: for every kana, many seeds, every choice type, check that
  // exactly one option is right by that question type's own definition.
  const rightAnswer: Record<Exclude<KanaQuestionType, 'typeRomaji'>, (q: Kana, o: Kana) => boolean> = {
    kanaToRomaji: (q, o) => q.accepted.includes(o.romaji),
    romajiToKana: (q, o) => o.accepted.includes(q.romaji),
    listening: (q, o) => o.accepted.some((s) => q.accepted.includes(s)),
    // Fallback options when stroke data is missing: same rule as romaji → kana.
    writeKana: (q, o) => o.accepted.includes(q.romaji),
  }
  it.each(Object.keys(rightAnswer) as (keyof typeof rightAnswer)[])(
    '%s: exactly one right option, four distinct options',
    (type) => {
      for (const answer of allKana.filter((k) => isAskable(type, k))) {
        for (let seed = 0; seed < 8; seed++) {
          const options = [
            answer,
            ...pickDistractors(type, answer, 'hiragana', allKana, (seed % 3) as 0 | 1 | 2, seeded(seed)),
          ]
          expect(options).toHaveLength(4)
          expect(new Set(options.map((o) => o.id)).size).toBe(4)
          expect(new Set(options.map((o) => o.romaji)).size).toBe(4)
          expect(options.filter((o) => rightAnswer[type](answer, o))).toEqual([answer])
        }
      }
    },
  )
})

describe('writing questions', () => {
  it('ask single characters only, and never a duplicate-sound kana second', () => {
    const asked = allKana.filter((k) => isAskable('writeKana', k))
    expect(asked.some((k) => k.hiragana === 'か')).toBe(true)
    expect(asked.some((k) => k.hiragana === 'きゃ')).toBe(false)
    expect(asked.some((k) => k.hiragana === 'ぢ')).toBe(false) // "ji" means じ
  })
})

describe('distractors', () => {
  it('a strong item gets its closest look-alikes', () => {
    const shi = allKana.find((k) => k.katakana === 'シ')!
    const options = pickDistractors('kanaToRomaji', shi, 'katakana', basic, 2, seeded(1))
    expect(chars(options, 'katakana')).toContain('ツ')
  })

  it('prefers the kana being practised', () => {
    const pool = basic.filter((k) => k.row === 'a' || k.row === 'k')
    for (let seed = 0; seed < 10; seed++) {
      const options = pickDistractors('kanaToRomaji', byHira('か'), 'hiragana', pool, 0, seeded(seed))
      for (const o of options) expect(pool).toContain(o)
    }
  })

  it('falls back to look-alikes outside a too-small selection first', () => {
    const pool = [byHira('ぬ'), byHira('い')]
    const options = pickDistractors('kanaToRomaji', byHira('ぬ'), 'hiragana', pool, 0, seeded(3))
    expect(options).toHaveLength(3)
    // い from the pool, then ぬ's two closest look-alikes (め, ね)
    expect(chars(options, 'hiragana').sort()).toEqual(['い', 'ね', 'め'].sort())
  })
})

const attempt = (
  kanaId: string,
  correct: boolean,
  minute: number,
  extra: Partial<KanaQuizAttempt> = {},
): KanaQuizAttempt => ({
  learnerId: 'learner-1',
  kanaId,
  script: 'katakana',
  questionType: 'kanaToRomaji',
  correct,
  responseMs: 2000,
  answeredAt: new Date(Date.UTC(2026, 10, 20, 9, minute)).toISOString(),
  ...extra,
})

describe('stats', () => {
  it('counts attempts, recent results, timing and confusions', () => {
    const stats = computeKanaStats([
      attempt('kana-shi', false, 1, { chosenKanaId: 'kana-tsu' }),
      attempt('kana-shi', true, 2, { responseMs: 1000 }),
      attempt('kana-shi', false, 3, { questionType: 'typeRomaji', typed: 'tsu' }),
      attempt('kana-shi', true, 4, { responseMs: 3000 }),
      attempt('kana-shi', false, 5, { chosenKanaId: 'kana-n' }),
    ])
    const s = stats.get('katakana:kana-shi')!
    expect(s.attempts).toBe(5)
    expect(s.correct).toBe(2)
    expect(s.recent).toEqual([false, true, false, true, false])
    expect(s.avgCorrectMs).toBe(2000)
    expect(s.confusedWith).toEqual([
      { kanaId: 'kana-tsu', count: 2 },
      { kanaId: 'kana-n', count: 1 },
    ])
  })

  it('keeps hiragana and katakana separate', () => {
    const stats = computeKanaStats([
      attempt('kana-shi', true, 1),
      attempt('kana-shi', false, 2, { script: 'hiragana' }),
    ])
    expect(stats.get('katakana:kana-shi')!.correct).toBe(1)
    expect(stats.get('hiragana:kana-shi')!.correct).toBe(0)
  })

  it('strength rises with recent accuracy', () => {
    const run = (results: boolean[]) =>
      computeKanaStats(results.map((r, i) => attempt('kana-a', r, i))).get('katakana:kana-a')
    expect(strengthOf(undefined)).toBe(0)
    expect(strengthOf(run([true, true]))).toBe(0) // too few answers
    expect(strengthOf(run([false, false, true, false]))).toBe(0)
    expect(strengthOf(run([true, true, false, true]))).toBe(1)
    expect(strengthOf(run(Array(8).fill(true)))).toBe(2)
  })
})

describe('building a quiz', () => {
  const items: QuizItem[] = basic.slice(0, 10).map((k) => ({ kanaId: k.id, script: 'hiragana' }))

  it('"all" asks every selected kana once before repeating', () => {
    const order = chooseQuizItems({ items, types: ['kanaToRomaji'], length: 10, focus: 'all' }, new Map(), seeded(4))
    expect(new Set(order.map(itemKey)).size).toBe(10)
  })

  it('"weak" asks weak kana far more often, never twice in a row', () => {
    const weak = items[0]!
    const stats = new Map<string, KanaStats>()
    for (const item of items) {
      const isWeak = item === weak
      stats.set(itemKey(item), {
        attempts: 10,
        correct: isWeak ? 2 : 10,
        recent: Array(10).fill(!isWeak).map((v, i) => (isWeak ? i < 2 : v)),
        avgCorrectMs: 1500,
        lastAnsweredAt: null,
        confusedWith: [],
      })
    }
    const order = chooseQuizItems({ items, types: ['kanaToRomaji'], length: 200, focus: 'weak' }, stats, seeded(5))
    const weakCount = order.filter((i) => itemKey(i) === itemKey(weak)).length
    expect(weakCount).toBeGreaterThan(60) // vs 20 if uniform
    order.forEach((item, i) => {
      if (i > 0) expect(itemKey(item)).not.toBe(itemKey(order[i - 1]!))
    })
  })

  it('builds questions of the allowed types, with options for multiple choice', () => {
    const quiz = buildQuiz(
      { items, types: ['romajiToKana', 'typeRomaji'], length: 20, focus: 'all' },
      new Map(),
      seeded(6),
    )
    expect(quiz).toHaveLength(20)
    for (const q of quiz) {
      expect(['romajiToKana', 'typeRomaji']).toContain(q.type)
      expect(q.options).toHaveLength(q.type === 'typeRomaji' ? 0 : 4)
      if (q.options.length) expect(q.options).toContain(q.answer)
    }
  })

  it('falls back to kana → romaji when no allowed type can ask a kana', () => {
    const quiz = buildQuiz(
      { items: [{ kanaId: 'kana-di', script: 'hiragana' }], types: ['listening'], length: 1, focus: 'all' },
      new Map(),
      seeded(7),
    )
    expect(quiz[0]!.type).toBe('kanaToRomaji')
  })
})
