// Decks and learner cards: layouts, labels, and one "study item" view that
// lets the review screen show dictionary words and learner cards the same way.

import { contentLabel, type ContentLabel } from './contentLabel'
import type { CardLayout, Deck, FieldRole, FieldSource, LearnerCard, Skill, VocabEntry } from './types'
import { usualSpelling } from './jmdict'

export const defaultLayout: CardLayout = {
  fields: [
    { name: 'Japanese', role: 'japanese' },
    { name: 'Reading', role: 'reading' },
    { name: 'Meaning', role: 'meaning' },
    { name: 'Notes' },
  ],
  front: ['Japanese'],
  back: ['Reading', 'Meaning', 'Notes'],
}

export const isLearnerCardId = (id: string) => id.startsWith('card-')

// A deck is a filter on the one review queue: its items, in its skills. (A
// word in a meaning deck and a production deck has both review cards; each
// deck only studies its own skill.)
export const deckFilter = (deck: Pick<Deck, 'itemIds' | 'skills'>) => ({ itemIds: deck.itemIds, skills: deck.skills })

export const layoutOf = (deck: Pick<Deck, 'layout'> | undefined): CardLayout => deck?.layout ?? defaultLayout

// Problems that would make a layout unusable, as readable messages.
export const layoutProblems = (layout: CardLayout): string[] => {
  const problems: string[] = []
  const names = layout.fields.map((f) => f.name.trim())
  if (names.some((n) => !n)) problems.push('Every field needs a name.')
  if (new Set(names).size !== names.length) problems.push('Field names must be different.')
  if (layout.front.length === 0) problems.push('Show at least one field on the front.')
  for (const n of [...layout.front, ...layout.back]) {
    if (!names.includes(n)) problems.push(`"${n}" is shown on a card side but isn't a field.`)
  }
  for (const role of ['japanese', 'reading', 'meaning'] as FieldRole[]) {
    if (layout.fields.filter((f) => f.role === role).length > 1) problems.push(`Only one field can be the ${role}.`)
  }
  return problems
}

const valueFor = (card: LearnerCard, layout: CardLayout, role: FieldRole) => {
  const field = layout.fields.find((f) => f.role === role)
  const value = field ? card.fields[field.name]?.trim() : undefined
  return value || undefined
}

// ---- Labels ----

export const fieldSourceText = (source: FieldSource | undefined): string | null => {
  if (!source || source.kind === 'learner') return null
  switch (source.kind) {
    case 'copied':
      return `copied from ${source.source}${source.license ? ` (${source.license})` : ''}`
    case 'aiWritten':
      return `written by ${source.generatedBy.tool}, check it`
    case 'imported':
      return `imported from ${source.from}`
  }
}

export const deckLabel = (deck: Deck): string | null =>
  deck.madeOnRequest
    ? `Made by ${deck.madeOnRequest.by} on request; check against the source`
    : deck.fromPack?.rule
      ? `Ready-made deck: ${deck.fromPack.rule}`
      : null

// ---- One view for the review screen ----

export type StudyField = { name: string; value: string; japanese: boolean; source?: string | null }

export type StudyItem = {
  id: string
  japanese?: string // headword
  reading?: string // kana
  meaning?: string // the main meaning (prompts use this)
  meanings: string[] // every accepted meaning (typed answers, "same meaning" checks)
  partOfSpeech?: string[] // dictionary words: part-of-speech of the main sense
  front: StudyField[] // the card's front as laid out (for flip cards)
  back: StudyField[]
  speak?: string // what TTS should read: the kana reading when known
  label: ContentLabel
}

const isJapaneseText = (text: string) => /[぀-ヿ㐀-鿿]/.test(text)

export const vocabStudyItem = (entry: VocabEntry): StudyItem => {
  const japanese = usualSpelling(entry) || undefined
  const reading = entry.readings[0]?.kana
  // Prompts use the main meaning; the answer shows all of them.
  const mainMeaning = entry.senses[0]?.glosses.join(', ')
  const allMeanings = entry.senses.map((s) => s.glosses.join(', ')).join('; ')
  return {
    id: entry.id,
    japanese,
    reading,
    meaning: mainMeaning,
    meanings: entry.senses.flatMap((s) => s.glosses),
    partOfSpeech: entry.senses[0]?.partOfSpeech,
    front: [
      ...(japanese ? [{ name: 'Japanese', value: japanese, japanese: true }] : []),
      ...(reading && reading !== japanese ? [{ name: 'Reading', value: reading, japanese: true }] : []),
    ],
    back: [{ name: entry.senses.length > 1 ? 'Meanings' : 'Meaning', value: allMeanings, japanese: false }],
    speak: reading,
    label: contentLabel(entry.meta),
  }
}

export const cardStudyItem = (card: LearnerCard, layout: CardLayout, deck?: Deck): StudyItem => {
  const side = (names: string[]): StudyField[] =>
    names
      .map((name) => ({ name, value: card.fields[name]?.trim() ?? '' }))
      .filter((f) => f.value)
      .map((f) => ({ ...f, japanese: isJapaneseText(f.value), source: fieldSourceText(card.sources?.[f.name]) }))
  const japanese = valueFor(card, layout, 'japanese')
  const reading = valueFor(card, layout, 'reading')
  const meaning = valueFor(card, layout, 'meaning')
  const madeLabel = deck && deckLabel(deck)
  return {
    id: card.id,
    japanese,
    reading,
    meaning,
    // "Pikachu; electric mouse" or "Pikachu, Pika" both count as two answers.
    meanings: meaning ? meaning.split(/[;,]/).map((m) => m.trim()).filter(Boolean) : [],
    front: side(layout.front),
    back: side(layout.back),
    // Kana is read reliably; a kanji spelling might be read wrongly by TTS.
    speak: reading ?? (japanese && !/[㐀-鿿]/.test(japanese) ? japanese : undefined),
    label: madeLabel ? { text: madeLabel, tone: 'warning' } : { text: 'Your own card', tone: 'info' },
  }
}

// A one-line summary for lists: "ピカチュウ · Pikachu".
export const cardSummary = (card: LearnerCard, layout: CardLayout) => {
  const first = layout.front.map((n) => card.fields[n]).find((v) => v?.trim())
  const second = layout.back.map((n) => card.fields[n]).find((v) => v?.trim())
  return { title: first ?? '(empty card)', detail: second ?? '' }
}

// ---- What a review shows before the answer, per skill ----

// `fallback`: the skill couldn't be asked its own way; the card's front is
// shown instead and the learner grades themselves.
export type Prompt = { question: string; show: StudyField[]; audio?: string; fallback?: true }

// Each skill asks in its own way when the item has what it needs; otherwise
// (e.g. a card without a reading) it falls back to the card's front, so a
// question is never blank or unanswerable.
export const promptFor = (item: StudyItem, skill: Skill): Prompt => {
  switch (skill) {
    case 'listening':
      if (item.speak) return { question: 'What did you hear?', show: [], audio: item.speak }
      break
    case 'reading':
      if (item.japanese && item.reading && item.reading !== item.japanese) {
        return { question: 'How is this read?', show: [{ name: 'Japanese', value: item.japanese, japanese: true }] }
      }
      break
    case 'production':
      if (item.meaning && item.japanese) {
        return { question: 'How do you say this in Japanese?', show: [{ name: 'Meaning', value: item.meaning, japanese: false }] }
      }
      break
    case 'meaning':
      if (item.meaning) return { question: 'What does this mean?', show: item.front }
      break
  }
  return { question: 'Do you remember the other side?', show: item.front, fallback: true }
}

// Everything on the card, front then back, each field once, leaving out
// what the prompt already showed.
export const answerFields = (item: StudyItem, prompt?: Prompt): StudyField[] => {
  const seen = new Set<string>(prompt?.show.map((f) => f.value) ?? [])
  const names = new Set<string>()
  return [...item.front, ...item.back].filter((f) => {
    if (names.has(f.name) || seen.has(f.value)) return false
    names.add(f.name)
    return true
  })
}
