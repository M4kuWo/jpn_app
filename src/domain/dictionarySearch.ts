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
const scoreGloss = (gloss: string, query: string) => {
  const g = gloss.toLowerCase()
  if (g === query) return 0
  if (g.startsWith(query) || g.split(/[^a-z']+/).includes(query)) return 1
  if (g.includes(query)) return 2
  return null
}

const scoreEnglish = (entry: VocabEntry, query: string) =>
  best(entry.senses.flatMap((sense) => sense.glosses.map((gloss) => scoreGloss(gloss, query))))

export const searchDictionary = (entries: VocabEntry[], rawQuery: string): VocabEntry[] => {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return []

  // Romaji like "mizu" is also tried as kana; English like "water" isn't valid kana.
  const key = matchKey(query)
  const tryJapanese = isJapanese(key)
  const tryEnglish = isRomaji(query)

  return entries
    .map((entry) => ({
      entry,
      score: best([
        tryJapanese ? scoreJapanese(entry, key) : null,
        tryEnglish ? scoreEnglish(entry, query) : null,
      ]),
    }))
    .filter((hit): hit is { entry: VocabEntry; score: number } => hit.score !== null)
    .sort(
      (a, b) =>
        a.score - b.score ||
        Number(b.entry.writings[0]?.common ?? false) - Number(a.entry.writings[0]?.common ?? false) ||
        (a.entry.writings[0]?.text.length ?? 0) - (b.entry.writings[0]?.text.length ?? 0),
    )
    .map((hit) => hit.entry)
}
