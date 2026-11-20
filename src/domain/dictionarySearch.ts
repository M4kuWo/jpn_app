import { isJapanese, isRomaji, toHiragana, toRomaji } from 'wanakana'
import type { VocabEntry } from './types'

// Search Japanese spelling, kana reading, romaji, or English meaning.
// Pure function over an in-memory list; fine for the small MVP dictionary.

// Kana that end in an "o" sound. After them, う and お sound the same when
// long (こうひい vs こおひい), so we fold both to お for matching only.
const oRowKana = 'おこごそぞとどのほぼぽもよょろを'
const oRowLongU = new RegExp(`([${oRowKana}])う`, 'g')

const vowelKana: Record<string, string> = { a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お' }

// WanaKana spells out ー in katakana but keeps it in hiragana (こーひー), so
// replace any remaining ー with the vowel of the kana before it.
const expandLongMarks = (text: string) =>
  text.replace(/(.)ー/g, (_, prev: string) => prev + (vowelKana[toRomaji(prev).slice(-1)] ?? 'ー'))

// Comparison key: hiragana, no spaces, long vowels spelled out, long "o" folded.
// コーヒー, こーひー, koohii and kouhii all become こおひい.
export const matchKey = (text: string) =>
  expandLongMarks(toHiragana(text.replace(/\s+/g, ''))).replace(oRowLongU, '$1お')

// Lower is better: 0 exact, 1 prefix or whole word, 2 contains, null no match.
const scoreText = (candidate: string, query: string): number | null => {
  if (candidate === query) return 0
  if (candidate.startsWith(query)) return 1
  if (candidate.includes(query)) return 2
  return null
}

const best = (scores: (number | null)[]) => {
  const found = scores.filter((s): s is number => s !== null)
  return found.length ? Math.min(...found) : null
}

const scoreJapanese = (entry: VocabEntry, key: string) =>
  best([
    ...entry.writings.map((w) => scoreText(matchKey(w.text), key)),
    ...entry.readings.map((r) => scoreText(matchKey(r.kana), key)),
  ])

// A whole-word hit ("give" in "please give me") counts like a prefix match.
// Bracketed notes don't count when comparing: "water (esp. cool or cold)"
// is an exact match for "water".
const withoutNotes = (gloss: string) => gloss.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()

const words = (text: string) => text.split(/[^a-z0-9']+/).filter(Boolean)

// 0 exact, 1 whole word(s) ("water level"), 2 start of a word ("waters"),
// 3 anywhere ("saltwater"), 3.5 only inside a bracketed note ("freezing
// (e.g. water)"), null no match.
const scoreGloss = (gloss: string, query: string) => {
  const g = gloss.toLowerCase()
  if (withoutNotes(g) === query || g === query) return 0
  const gWords = words(withoutNotes(g))
  const qWords = words(query)
  const startsAt = (i: number, exactLast: boolean) =>
    qWords.every((w, j) => (j === qWords.length - 1 && !exactLast ? gWords[i + j]?.startsWith(w) : gWords[i + j] === w))
  if (gWords.some((_, i) => startsAt(i, true))) return 1
  if (gWords.some((_, i) => startsAt(i, false))) return 2
  if (withoutNotes(g).includes(query)) return 3
  if (g.includes(query)) return 3.5
  return null
}

// A match in the first meaning counts more than one in a later meaning.
const laterSensePenalty = 0.5

const scoreEntryEnglish = (entry: VocabEntry, query: string) =>
  best(
    entry.senses.flatMap((sense, i) =>
      sense.glosses.map((gloss) => {
        const score = scoreGloss(gloss, query)
        return score === null ? null : score + (i > 0 ? laterSensePenalty : 0)
      }),
    ),
  )

export type PreparedQuery = {
  query: string // trimmed, lower case
  key: string // matchKey of the query
  tryJapanese: boolean
  tryEnglish: boolean
}

export const prepareQuery = (rawQuery: string): PreparedQuery | null => {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return null
  // Romaji like "mizu" is also tried as kana; English like "water" isn't valid kana.
  const key = matchKey(query)
  return { query, key, tryJapanese: isJapanese(key), tryEnglish: isRomaji(query) }
}

export const scoreEntry = (entry: VocabEntry, q: PreparedQuery): number | null =>
  best([q.tryJapanese ? scoreJapanese(entry, q.key) : null, q.tryEnglish ? scoreEntryEnglish(entry, q.query) : null])

// Without a frequency rank, a common writing counts like an unranked common word.
const rankOf = (entry: VocabEntry) => entry.frequencyRank ?? (entry.writings[0]?.common ? 49 : 100)

const headwordLength = (entry: VocabEntry) => (entry.writings[0] ?? { text: entry.readings[0]?.kana ?? '' }).text.length

// Best match first, then more common words, then shorter words.
export const rankEntries = (entries: VocabEntry[], q: PreparedQuery): VocabEntry[] =>
  entries
    .map((entry) => ({ entry, score: scoreEntry(entry, q) }))
    .filter((hit): hit is { entry: VocabEntry; score: number } => hit.score !== null)
    .sort(
      (a, b) =>
        a.score - b.score ||
        rankOf(a.entry) - rankOf(b.entry) ||
        headwordLength(a.entry) - headwordLength(b.entry),
    )
    .map((hit) => hit.entry)

// In-memory search over a small list (the placeholder set).
export const searchDictionary = (entries: VocabEntry[], rawQuery: string): VocabEntry[] => {
  const q = prepareQuery(rawQuery)
  return q ? rankEntries(entries, q) : []
}
