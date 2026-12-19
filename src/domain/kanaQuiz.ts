// Kana quiz engine: picks which kana to ask, builds each question, chooses
// wrong options ("distractors") and computes per-kana stats. Pure functions;
// randomness comes in as `rng` so tests are repeatable.
//
// Quiz content rules (docs/conventions/content.md): a multiple-choice
// question never offers a second correct answer. For kana that means:
// - じ/ぢ share "ji", ず/づ share "zu", お/を share "o": these never appear
//   as options together where they'd both be right (see `conflicts`).
// - A prompt that can only point at one kana: "ji" asks for じ, never ぢ;
//   listening never asks for ぢ, づ or を (they sound like じ, ず, お).

import { kanaLookalikes } from '../content/kanaLookalikes'
import { allKana, type Kana, type KanaGroup, type KanaScript } from './kana'
import type { KanaQuestionType, KanaQuizAttempt } from './types'

export type Rng = () => number // returns [0, 1), like Math.random

export type QuizItem = { kanaId: string; script: KanaScript }

export const itemKey = (item: QuizItem) => `${item.script}:${item.kanaId}`

export type KanaQuestion = {
  type: KanaQuestionType
  item: QuizItem
  answer: Kana
  options: Kana[] // multiple choice only, answer included, shuffled; [] for typed
}

const kanaById = new Map(allKana.map((k) => [k.id, k]))
const kanaByHiragana = new Map(allKana.map((k) => [k.hiragana, k]))
const chartOrder = new Map(allKana.map((k, i) => [k.id, i]))

export const getKana = (id: string): Kana => {
  const kana = kanaById.get(id)
  if (!kana) throw new Error(`Unknown kana id "${id}"`)
  return kana
}

// ---- Which kana may be asked in which way ----

const intersects = (a: string[], b: string[]) => a.some((x) => b.includes(x))

// Kana that would also be a right answer to `answer` in this question type.
const conflicts = (type: KanaQuestionType, answer: Kana, option: Kana): boolean => {
  if (option.id === answer.id) return false
  switch (type) {
    case 'kanaToRomaji':
      // Options show display romaji: no option may spell a right answer.
      return answer.accepted.includes(option.romaji) || option.romaji === answer.romaji
    case 'romajiToKana':
    case 'writeKana':
      // The prompt is the answer's display romaji.
      return option.accepted.includes(answer.romaji)
    case 'listening':
      // Same sound ⇔ some shared spelling.
      return intersects(option.accepted, answer.accepted)
    case 'typeRomaji':
      return false
  }
}

// A kana can be asked if, among all kana the prompt could mean, it comes
// first in chart order (so "ji" means じ, and the "o" sound means お).
export const isAskable = (type: KanaQuestionType, kana: Kana): boolean => {
  if (type === 'kanaToRomaji' || type === 'typeRomaji') return true
  // Writing practises one character at a time: combinations (きゃ) are left out.
  if (type === 'writeKana' && [...kana.hiragana].length !== 1) return false
  const order = chartOrder.get(kana.id)!
  return !allKana.some((other) => conflicts(type, kana, other) && chartOrder.get(other.id)! < order)
}

// ---- Similar kana, for distractors ----

const dakuten = '゙'
const handakuten = '゚'

// が → か, ぎゃ → きゃ, ぱ → は.
const stripMarks = (hira: string) =>
  hira.normalize('NFD').replace(/[゙゚]/g, '').normalize('NFC')

// The mark-variant of a kana if it exists: か + ゛ → が.
const withMark = (hira: string, mark: string): Kana | undefined => {
  const [first = '', ...rest] = [...stripMarks(hira)]
  return kanaByHiragana.get(`${first}${mark}`.normalize('NFC') + rest.join(''))
}

const markVariants = (kana: Kana): Kana[] =>
  [withMark(kana.hiragana, ''), withMark(kana.hiragana, dakuten), withMark(kana.hiragana, handakuten)]
    .filter((k): k is Kana => k !== undefined && k.id !== kana.id)

// Similarity at or above this counts as a look-alike. Chosen by eye from the
// generated table: ン/ソ (a well-known pair) score 0.74, while kana with no
// real look-alike (い, へ, ハ) top out around 0.6.
export const lookalikeThreshold = 0.72

const baseLookalikes = (plainId: string, script: KanaScript): Kana[] =>
  (kanaLookalikes[script][plainId] ?? [])
    .filter(([, score]) => score >= lookalikeThreshold)
    .map(([id]) => getKana(id))

// Kana that look like this one, most confusable first. Similarity data only
// covers the 46 basic shapes; marks and combinations follow from rules.
export const shapeNeighbours = (kana: Kana, script: KanaScript): Kana[] => {
  const plain = kanaByHiragana.get(stripMarks(kana.hiragana))
  const out: Kana[] = []
  const add = (k: Kana | undefined) => {
    if (k && k.id !== kana.id && !out.some((o) => o.id === k.id)) out.push(k)
  }
  if (kana.group === 'combo') {
    const [base = '', small = ''] = [...kana.hiragana.normalize('NFD').replace(/[゙゚]/g, '')]
    const marks = kana.hiragana.normalize('NFD').match(/[゙゚]/)?.[0] ?? ''
    // Same base, other small kana: きゃ → きゅ, きょ
    for (const s of ['ゃ', 'ゅ', 'ょ']) add(kanaByHiragana.get(`${base}${marks}${s}`.normalize('NFC')))
    // Look-alike bases with the same small kana and marks
    const plainBase = kanaByHiragana.get(base)
    if (plainBase) {
      for (const look of baseLookalikes(plainBase.id, script)) {
        add(kanaByHiragana.get(`${look.hiragana}${marks}${small}`.normalize('NFC')))
      }
    }
    for (const v of markVariants(kana)) add(v)
    return out
  }
  if (kana.group === 'dakuten') {
    // Missing or wrong mark is the main confusion: が ↔ か, ば ↔ ぱ.
    for (const v of markVariants(kana)) add(v)
    const mark = kana.hiragana.normalize('NFD').slice(1)
    if (plain) for (const look of baseLookalikes(plain.id, script)) add(withMark(look.hiragana, mark))
    return out
  }
  for (const look of baseLookalikes(kana.id, script)) add(look)
  for (const v of markVariants(kana)) add(v)
  return out
}

const vowelOf = (kana: Kana) => kana.romaji.slice(-1)

// Kana that sound related: same consonant row, or same vowel in the same group.
export const soundNeighbours = (kana: Kana): Kana[] =>
  allKana.filter(
    (k) =>
      k.id !== kana.id &&
      k.group === kana.group &&
      (k.row === kana.row || (vowelOf(k) === vowelOf(kana) && kana.romaji !== 'n')),
  )

// ---- Randomness helpers ----

export const shuffle = <T>(list: T[], rng: Rng): T[] => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// ---- Distractors ----

// 0 = new or weak, 1 = learning, 2 = strong. Stronger items get closer
// look-alikes, so the quiz stays challenging (docs/tools-track.md).
export type Strength = 0 | 1 | 2

// Picks `count` wrong options, plausible for different reasons: shape
// (look-alikes) and sound (same row or vowel), topped up at random.
// `pool` is the kana the learner is practising; if that's too small, other
// kana of the same groups are used.
export const pickDistractors = (
  type: KanaQuestionType,
  answer: Kana,
  script: KanaScript,
  pool: Kana[],
  strength: Strength,
  rng: Rng,
  count = 3,
): Kana[] => {
  const chosen: Kana[] = []
  const ok = (k: Kana) =>
    k.id !== answer.id &&
    !conflicts(type, answer, k) &&
    // No two options may be the same as each other either (じ and ぢ both "ji").
    !chosen.some((c) => c.id === k.id || conflicts(type, c, k) || conflicts(type, k, c))
  const take = (candidates: Kana[], n: number) => {
    for (const k of candidates) {
      if (chosen.length >= count || n <= 0) return
      if (ok(k)) {
        chosen.push(k)
        n--
      }
    }
  }
  const inPool = new Set(pool.map((k) => k.id))
  const groups = new Set<KanaGroup>([answer.group, ...pool.map((k) => k.group)])
  const fallback = allKana.filter((k) => groups.has(k.group))

  // Look-alikes are taken closest-first for strong items, shuffled otherwise.
  const shapes = shapeNeighbours(answer, script).filter((k) => inPool.has(k.id))
  const shapeOrder = strength === 2 ? shapes : shuffle(shapes, rng)
  const sounds = shuffle(soundNeighbours(answer).filter((k) => inPool.has(k.id)), rng)

  const shapeCount = [1, 2, 2][strength]!
  take(shapeOrder, shapeCount)
  take(sounds, 1)
  if (strength === 2) take(shapeOrder, count)
  take(shuffle(pool, rng), count)
  // Small selection (e.g. "practise weak kana"): look-alikes from outside it
  // beat random kana.
  take(shapeNeighbours(answer, script).filter((k) => groups.has(k.group)), count)
  take(shuffle(fallback, rng), count)
  return chosen
}

// ---- Stats ----

export type KanaStats = {
  attempts: number
  correct: number
  recent: boolean[] // last 10 results, oldest first
  avgCorrectMs: number | null
  lastAnsweredAt: string | null
  confusedWith: { kanaId: string; count: number }[] // most frequent first
}

const recentWindow = 10

// Typed wrong answers count as a confusion when they spell another kana.
const kanaForTyped = (typed: string | undefined): Kana | undefined => {
  if (!typed) return undefined
  const t = typed.trim().toLowerCase()
  return allKana.find((k) => k.romaji === t) ?? allKana.find((k) => k.accepted.includes(t))
}

export const computeKanaStats = (attempts: KanaQuizAttempt[]): Map<string, KanaStats> => {
  const sorted = [...attempts].sort((a, b) => a.answeredAt.localeCompare(b.answeredAt))
  const stats = new Map<string, KanaStats>()
  const confusion = new Map<string, Map<string, number>>()
  const correctMs = new Map<string, number[]>()
  for (const a of sorted) {
    const key = itemKey(a)
    const s = stats.get(key) ?? {
      attempts: 0,
      correct: 0,
      recent: [],
      avgCorrectMs: null,
      lastAnsweredAt: null,
      confusedWith: [],
    }
    s.attempts++
    if (a.correct) {
      s.correct++
      correctMs.set(key, [...(correctMs.get(key) ?? []), a.responseMs])
    } else {
      const other = a.chosenKanaId ?? kanaForTyped(a.typed)?.id
      if (other && other !== a.kanaId) {
        const m = confusion.get(key) ?? new Map<string, number>()
        m.set(other, (m.get(other) ?? 0) + 1)
        confusion.set(key, m)
      }
    }
    s.recent = [...s.recent, a.correct].slice(-recentWindow)
    s.lastAnsweredAt = a.answeredAt
    stats.set(key, s)
  }
  for (const [key, s] of stats) {
    const ms = correctMs.get(key)
    s.avgCorrectMs = ms ? Math.round(ms.reduce((x, y) => x + y, 0) / ms.length) : null
    s.confusedWith = [...(confusion.get(key) ?? new Map<string, number>())]
      .map(([kanaId, count]) => ({ kanaId, count }))
      .sort((a, b) => b.count - a.count)
  }
  return stats
}

// Recent accuracy with one imaginary right and one wrong answer added, so a
// single lucky or unlucky answer doesn't dominate (unseen kana = 0.5).
export const recentAccuracy = (s: KanaStats | undefined): number => {
  if (!s) return 0.5
  const right = s.recent.filter(Boolean).length
  return (right + 1) / (s.recent.length + 2)
}

export const strengthOf = (s: KanaStats | undefined): Strength => {
  if (!s || s.recent.length < 3) return 0
  const acc = recentAccuracy(s)
  if (acc < 0.6) return 0
  return acc < 0.85 ? 1 : 2
}

// Higher = practise sooner. Unseen kana count as fairly weak.
export const weakness = (s: KanaStats | undefined): number => 1 - recentAccuracy(s)

// ---- Building a quiz ----

export type QuizFocus = 'all' | 'weak'

export type QuizSettings = {
  items: QuizItem[] // the kana being practised
  types: KanaQuestionType[] // allowed question types; one is picked per question
  length: number
  focus: QuizFocus
}

// Which kana to ask, in order.
// 'all': every selected kana once in random order (repeating if the quiz is
//   longer than the selection).
// 'weak': weighted towards kana with low recent accuracy; never the same kana
//   twice in a row.
export const chooseQuizItems = (
  settings: QuizSettings,
  stats: Map<string, KanaStats>,
  rng: Rng,
): QuizItem[] => {
  const { items, length, focus } = settings
  if (items.length === 0) return []
  const out: QuizItem[] = []
  if (focus === 'all') {
    while (out.length < length) out.push(...shuffle(items, rng))
    return out.slice(0, length)
  }
  // Weight grows steeply with weakness so weak kana dominate, but strong
  // kana still come up now and then.
  const weights = items.map((i) => 0.05 + weakness(stats.get(itemKey(i))) ** 2)
  while (out.length < length) {
    const prev = out[out.length - 1]
    const candidates = items
      .map((item, i) => ({ item, w: weights[i]! }))
      .filter(({ item }) => items.length === 1 || !prev || itemKey(item) !== itemKey(prev))
    const total = candidates.reduce((sum, c) => sum + c.w, 0)
    let r = rng() * total
    const pick = candidates.find((c) => (r -= c.w) < 0) ?? candidates[candidates.length - 1]!
    out.push(pick.item)
  }
  return out
}

export const buildQuestion = (
  item: QuizItem,
  types: KanaQuestionType[],
  pool: Kana[],
  stats: Map<string, KanaStats>,
  rng: Rng,
): KanaQuestion => {
  const answer = getKana(item.kanaId)
  const allowed = types.filter((t) => isAskable(t, answer))
  // Every kana can be asked kana → romaji, so there is always a fallback.
  const type = allowed.length > 0 ? allowed[Math.floor(rng() * allowed.length)]! : 'kanaToRomaji'
  if (type === 'typeRomaji') return { type, item, answer, options: [] }
  const distractors = pickDistractors(
    type, answer, item.script, pool, strengthOf(stats.get(itemKey(item))), rng,
  )
  return { type, item, answer, options: shuffle([answer, ...distractors], rng) }
}

export const buildQuiz = (
  settings: QuizSettings,
  stats: Map<string, KanaStats>,
  rng: Rng,
): KanaQuestion[] => {
  const pool = [...new Set(settings.items.map((i) => i.kanaId))].map(getKana)
  return chooseQuizItems(settings, stats, rng).map((item) =>
    buildQuestion(item, settings.types, pool, stats, rng),
  )
}
