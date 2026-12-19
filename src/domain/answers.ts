// Auto-graded answers for deck study: what each skill expects, checking a
// typed answer, and building multiple-choice options.
//
// Quiz content rules (docs/conventions/content.md): never offer a second
// correct answer (no option may share a meaning with the answer, and no
// homophones where the answer is a sound or spelling), and explain wrong
// picks with data facts only (the picked item's own meaning/reading).

import { matchKey } from './dictionarySearch'
import { promptFor, type StudyItem } from './decks'
import type { Grade, Skill } from './types'

export type Rng = () => number

export type AnswerKind = 'meaning' | 'reading' | 'japanese'

// reading: kanji → reading; production: meaning → Japanese; meaning and
// listening: → meaning.
export const answerKindFor = (skill: Skill): AnswerKind =>
  skill === 'reading' ? 'reading' : skill === 'production' ? 'japanese' : 'meaning'

export const answerValue = (item: StudyItem, kind: AnswerKind): string | undefined =>
  kind === 'meaning' ? item.meaning : kind === 'reading' ? item.reading : item.japanese

// Auto-grading needs the skill's own prompt (not the flip fallback) and an
// answer to compare with.
export const canAutoGrade = (item: StudyItem, skill: Skill) =>
  !promptFor(item, skill).fallback && answerValue(item, answerKindFor(skill)) !== undefined

// ---- Typed answers ----

// "To eat (something)" → "eat". Only for comparing; never shown.
export const normalizeEnglish = (text: string) =>
  text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(to|a|an|the) /, '')

const sameMeaning = (a: string, b: string) => normalizeEnglish(a) === normalizeEnglish(b)

// Japanese answers may be typed in romaji, hiragana or katakana; kanji
// typed with an IME count when they match the writing exactly.
const kanaKey = (text: string) => matchKey(text.trim().toLowerCase())

export const checkTyped = (item: StudyItem, skill: Skill, typed: string): boolean => {
  if (!typed.trim()) return false
  switch (answerKindFor(skill)) {
    case 'meaning':
      return item.meanings.some((m) => sameMeaning(m, typed))
    case 'reading':
      return item.reading !== undefined && kanaKey(typed) === kanaKey(item.reading)
    case 'japanese': {
      if (item.japanese !== undefined && typed.trim() === item.japanese) return true
      const sound = item.reading ?? item.japanese
      return sound !== undefined && kanaKey(typed) === kanaKey(sound)
    }
  }
}

// Japanese answers are typed as kana: the box converts romaji as you type.
export const typesKana = (skill: Skill) => answerKindFor(skill) !== 'meaning'

// ---- Multiple choice ----

// Why a candidate was offered: same deck (topic), shares a kanji (shape),
// similar reading (sound), same part of speech. Options mix reasons so the
// answer can't be found by elimination (docs/tools-track.md).
export type Candidate = { item: StudyItem; reason: 'deck' | 'kanji' | 'sound' | 'pos' }

const soundKey = (item: StudyItem) => {
  const s = item.reading ?? item.japanese
  return s === undefined ? undefined : kanaKey(s)
}

// Would `other` also be a right answer (or look identical) for this question?
export const conflicts = (answer: StudyItem, other: StudyItem, skill: Skill): boolean => {
  if (other.id === answer.id) return true
  const kind = answerKindFor(skill)
  const value = answerValue(other, kind)
  if (value === undefined) return true // nothing to show as an option
  if (value === answerValue(answer, kind)) return true
  const sameSound = soundKey(answer) !== undefined && soundKey(answer) === soundKey(other)
  switch (kind) {
    case 'meaning':
      // Shares any meaning; for listening also a homophone.
      return (
        other.meanings.some((m) => answer.meanings.some((a) => sameMeaning(a, m))) ||
        (skill === 'listening' && sameSound)
      )
    case 'reading':
      return sameSound
    case 'japanese':
      // A homophone or a word with the same meaning would also be right.
      return sameSound || other.meanings.some((m) => answer.meanings.some((a) => sameMeaning(a, m)))
  }
}

export const shuffle = <T>(list: T[], rng: Rng): T[] => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

// JMdict's part-of-speech texts are fine-grained ("Ichidan verb", "Godan
// verb with 'mu' ending"); for "same part of speech" only the broad class
// matters. Checked in this order because "noun or participle which takes
// the aux. verb suru" is a noun, not a verb.
export const broadPos = (pos: string | undefined): string | undefined => {
  if (!pos) return undefined
  const p = pos.toLowerCase()
  if (p.startsWith('noun')) return 'noun'
  if (p.startsWith('adjectival noun')) return 'adjective'
  if (p.includes('verb') && !p.startsWith('adverb')) return 'verb'
  if (p.startsWith('adjective')) return 'adjective'
  if (p.startsWith('adverb')) return 'adverb'
  return p.split(/[ (]/)[0]
}

// Answer + `count` wrong options, shuffled; null when there aren't enough
// safe options (the card is then asked as a flip card instead).
export const buildChoices = (
  answer: StudyItem,
  skill: Skill,
  candidates: Candidate[],
  rng: Rng,
  count = 3,
): StudyItem[] | null => {
  const kind = answerKindFor(skill)
  const chosen: StudyItem[] = []
  const ok = (c: StudyItem) =>
    !conflicts(answer, c, skill) &&
    !chosen.some((o) => o.id === c.id || answerValue(o, kind) === answerValue(c, kind) || conflicts(o, c, skill))
  // Same broad part of speech first within each reason (a verb among verbs).
  const pos = broadPos(answer.partOfSpeech?.[0])
  const byReason = new Map<Candidate['reason'], StudyItem[]>()
  for (const c of shuffle(candidates, rng)) {
    const list = byReason.get(c.reason) ?? []
    list.push(c.item)
    byReason.set(c.reason, list)
  }
  for (const [reason, list] of byReason) {
    byReason.set(
      reason,
      list.sort(
        (a, b) => Number(broadPos(b.partOfSpeech?.[0]) === pos) - Number(broadPos(a.partOfSpeech?.[0]) === pos),
      ),
    )
  }
  // Round-robin over reasons, so options are similar in different ways.
  let progress = true
  while (chosen.length < count && progress) {
    progress = false
    for (const list of shuffle([...byReason.values()], rng)) {
      const next = list.findIndex(ok)
      if (next >= 0) {
        chosen.push(list.splice(next, 1)[0]!)
        progress = true
        if (chosen.length === count) break
      }
    }
  }
  return chosen.length === count ? shuffle([answer, ...chosen], rng) : null
}

// ---- Grading ----

// tools-track: wrong → again, right → good, right but slow → hard.
export const slowAfterMs = { choice: 8_000, typed: 15_000 } as const

export const autoGrade = (correct: boolean, ms: number, mode: 'choice' | 'typed'): Grade =>
  !correct ? 'again' : ms > slowAfterMs[mode] ? 'hard' : 'good'

// Written answers are graded by strokes, not time (writing a word is slow):
// every stroke right first time = Good; finished with misses but no stroke
// shown as a hint = Hard; needed a hint = Again.
export const writtenGrade = (result: { mistakes: number; hinted: number }): Grade =>
  result.hinted > 0 ? 'again' : result.mistakes > 0 ? 'hard' : 'good'

// The characters of a word that can be written stroke by stroke (kana and
// kanji, in order, repeats kept); ー, punctuation and Latin letters are
// shown as they are.
export const isWritable = (ch: string) => /^[\p{Script=Han}ぁ-ゖァ-ヺ々]$/u.test(ch)
export const writableChars = (text: string) => [...text].filter(isWritable)

// "auto" mode: multiple choice while an item is new or just failed, typing
// once it has been remembered. Ladder data: step ≥ 0. FSRS data: state 2
// ("review"; 0 new, 1 learning, 3 relearning after a lapse).
export const autoMode = (schedulerData: unknown): 'choice' | 'typed' => {
  const data = schedulerData as { step?: unknown; state?: unknown } | undefined
  if (typeof data?.step === 'number') return data.step >= 0 ? 'typed' : 'choice'
  if (typeof data?.state === 'number') return data.state === 2 ? 'typed' : 'choice'
  return 'choice'
}

// The data fact shown for a wrong pick: what the picked option actually is.
export const pickedFacts = (picked: StudyItem): string =>
  [picked.japanese, picked.reading !== picked.japanese ? picked.reading : undefined, picked.meaning]
    .filter(Boolean)
    .join(' · ')
