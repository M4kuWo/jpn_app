import { toHiragana } from 'wanakana'
import { isKana, type MorphToken } from './morphology'
import { matureDays } from './stats'
import type { ReviewLog, ReviewState, VocabEntry } from './types'

// Reading helper (T4): turns analyser tokens into the words a learner taps,
// finds their dictionary entries, and measures how much of a text the
// learner already knows. Pure functions; the UI fetches entries for
// `lookupKeys` first, then calls `groupWords` and `resolveEntries`.
//
// Grouping follows IPADIC's part-of-speech tags (as returned by Lindera):
// - Conjugation stays with its word: 飲み|たく|ない → 飲みたくない (飲む);
//   勉強|し|て|い|まし|た → 勉強していました (勉強する).
// - Nouns that JMdict lists as one word are joined: 日本|人 → 日本人. Only
//   when the joined spelling is a dictionary entry, so nothing is invented.

export type WordKind =
  | 'content' // nouns, verbs, adjectives, adverbs, …: counted for coverage
  | 'grammar' // particles and auxiliaries (は, を, です): tappable, not counted
  | 'other' // punctuation, symbols, numbers written in digits

// One dictionary spelling to try, with the reading that should go with it.
export type Lookup = {
  key: string
  reading?: string // hiragana, from the analyser
  readingIsPrefix: boolean // conjugated words only give the reading of the stem
  fallback?: 'potential' // used only when no other spelling finds anything
}

export type ReadingWord = {
  surface: string
  start: number
  end: number
  tokens: MorphToken[]
  lemma: string // dictionary form shown to the learner: 飲む, 勉強する
  reading?: string // hiragana reading of the surface (automatic)
  kind: WordKind
  lookups: Lookup[] // in order of preference
}

const isNounish = (t: MorphToken) => t.pos === '名詞' || t.pos === '接頭詞'
const isDigits = (s: string) => /^[0-9０-９.,．，]+$/.test(s)

// Tokens that conjugate (or carry conjugation) and so take endings.
const takesEndings = (t: MorphToken) => t.pos === '動詞' || t.pos === '形容詞' || t.pos === '助動詞'

// What may follow a conjugating word and still be part of it.
const isEnding = (t: MorphToken) =>
  t.pos === '助動詞' ||
  (t.pos === '動詞' && (t.pos1 === '非自立' || t.pos1 === '接尾')) || // 〜ている, 〜しまう, 〜れる
  (t.pos === '形容詞' && t.pos1 === '非自立') || // 〜てほしい
  (t.pos === '助詞' && t.pos1 === '接続助詞' && ['て', 'で', 'ば', 'ちゃ', 'じゃ'].includes(t.surface))

const joinReading = (tokens: MorphToken[]) =>
  tokens.every((t) => t.reading !== undefined) ? tokens.map((t) => t.reading).join('') : undefined

// Reading of the part of a conjugated word that the dictionary form shares:
// 行っ (イッ) with dictionary form 行く → い. Entry readings must start with it.
export const stemReading = (t: MorphToken): string | undefined => {
  if (!t.reading) return undefined
  if (t.surface === t.baseForm) return t.reading
  let shared = 0
  while (shared < t.surface.length && t.surface[shared] === t.baseForm[shared]) shared++
  const tail = toHiragana(t.surface.slice(shared))
  return t.reading.endsWith(tail) ? t.reading.slice(0, t.reading.length - tail.length) : t.reading
}

// Potential verbs (会える "can meet") are their own verbs in IPADIC but not
// in JMdict. Regular rule for godan verbs: the u-row ending becomes the
// e-row + る (会う → 会える, 読む → 読める), so undo it. Ichidan verbs form
// the potential with られる instead, so this never applies to them; the
// result is only used when nothing else is found.
const eRowToURow: Record<string, string> = {
  え: 'う', け: 'く', げ: 'ぐ', せ: 'す', て: 'つ', ね: 'ぬ', べ: 'ぶ', め: 'む', れ: 'る',
}
export const potentialToPlain = (t: MorphToken): string | undefined => {
  if (t.pos !== '動詞' || t.conjugationType !== '一段') return undefined
  const m = /^(.*[^\u3041-\u309f])([えけげせてねべめれ])る$/.exec(t.baseForm)
  return m ? `${m[1]}${eRowToURow[m[2]!]}` : undefined
}

// Reading of the kanji at the start of a word: 会え (あえ) → あ. The plain
// verb behind a potential form shares only that part (会う = あう).
const kanjiStemReading = (t: MorphToken): string | undefined => {
  const kana = /[\u3041-\u309f\u30a0-\u30ff]+$/.exec(t.surface)?.[0]
  if (!t.reading || !kana) return t.reading
  const tail = toHiragana(kana)
  return t.reading.endsWith(tail) ? t.reading.slice(0, t.reading.length - tail.length) : undefined
}

// Every spelling the UI should look up before grouping (compound
// candidates included), so one batch query covers the whole text.
export const lookupKeys = (tokens: MorphToken[], maxJoin = 4): string[] => {
  const keys = new Set<string>()
  tokens.forEach((t, i) => {
    keys.add(t.baseForm)
    keys.add(t.surface)
    if (t.pos === '名詞' && t.pos1 === 'サ変接続') keys.add(`${t.surface}する`)
    const plain = potentialToPlain(t)
    if (plain) keys.add(plain)
    let joined = t.surface
    for (let j = i + 1; j < Math.min(tokens.length, i + maxJoin); j++) {
      const next = tokens[j]!
      if (!isNounish(tokens[j - 1]!) || !isNounish(next) || next.pos === '接頭詞') break
      joined += next.surface
      keys.add(joined)
    }
  })
  return [...keys].filter((k) => k.trim() !== '')
}

// An entry is spelled `key`: one of its writings, or for kana, one of its
// readings (かわいい finds 可愛い, which is usually written in kana).
export const entrySpelled = (entry: VocabEntry, key: string) =>
  entry.writings.some((w) => w.text === key) ||
  (isKana(key) && entry.readings.some((r) => toHiragana(r.kana) === toHiragana(key)))

export type EntriesByKey = Map<string, VocabEntry[]>

const hasEntry = (entries: EntriesByKey, key: string) =>
  (entries.get(key) ?? []).some((e) => entrySpelled(e, key))

const kindOf = (head: MorphToken, surface: string): WordKind => {
  if (head.pos === '記号' || isDigits(surface)) return 'other'
  if (head.pos === '助詞' || head.pos === '助動詞' || isNominalizer(head)) return 'grammar'
  return 'content'
}

export const groupWords = (tokens: MorphToken[], entries: EntriesByKey, maxJoin = 4): ReadingWord[] => {
  const words: ReadingWord[] = []
  let i = 0
  while (i < tokens.length) {
    const head = tokens[i]!
    let parts: MorphToken[] = [head]
    let lemma = head.baseForm
    let lookups: Lookup[] = []

    // Nouns JMdict lists as one word (longest first).
    let joined = false
    if (isNounish(head)) {
      for (let n = Math.min(maxJoin, tokens.length - i); n >= 2; n--) {
        const run = tokens.slice(i, i + n)
        if (!run.every(isNounish) || run.slice(1).some((t) => t.pos === '接頭詞')) continue
        const text = run.map((t) => t.surface).join('')
        if (hasEntry(entries, text)) {
          parts = run
          lemma = text
          lookups = [{ key: text, reading: joinReading(run), readingIsPrefix: false }]
          joined = true
          break
        }
      }
    }

    const next = tokens[i + parts.length]
    if (!joined && head.pos === '名詞' && head.pos1 === 'サ変接続' && next?.pos === '動詞' && next.baseForm === 'する') {
      // 勉強 + する: one verb, looked up as 勉強する or 勉強 (JMdict lists most as "noun, する verb").
      parts = [head, next]
      lemma = `${head.surface}する`
      const r = head.reading
      lookups = [
        { key: lemma, reading: r && `${r}する`, readingIsPrefix: false },
        { key: head.surface, reading: r, readingIsPrefix: false },
      ]
    } else if (!joined) {
      const conjugates = head.conjugationType !== undefined && head.surface !== head.baseForm
      lookups = [{ key: head.baseForm, reading: stemReading(head), readingIsPrefix: conjugates }]
      if (head.surface !== head.baseForm) lookups.push({ key: head.surface, reading: head.reading, readingIsPrefix: false })
      const plain = potentialToPlain(head)
      if (plain) lookups.push({ key: plain, reading: kanjiStemReading(head), readingIsPrefix: true, fallback: 'potential' })
    }

    // Endings: 〜たくない, 〜ていました, 静か + な.
    const last = parts[parts.length - 1]!
    if (takesEndings(last) || (last === head && head.pos1 === '形容動詞語幹')) {
      let j = i + parts.length
      while (j < tokens.length && isEnding(tokens[j]!) && (takesEndings(last) || tokens[j]!.pos === '助動詞')) {
        parts.push(tokens[j]!)
        j++
      }
    }

    const surface = parts.map((t) => t.surface).join('')
    words.push({
      surface,
      start: parts[0]!.start,
      end: parts[parts.length - 1]!.end,
      tokens: parts,
      lemma,
      reading: joinReading(parts),
      kind: kindOf(head, surface),
      lookups,
    })
    i += parts.length
  }
  return words
}

const readingFits = (entry: VocabEntry, l: Lookup) => {
  if (!l.reading) return true
  const want = toHiragana(l.reading)
  return entry.readings.some((r) => {
    const kana = toHiragana(r.kana)
    return l.readingIsPrefix ? kana.startsWith(want) : kana === want
  })
}

// JMdict part-of-speech texts (start of the text: "noun (common)
// (futsuumeishi)", "Godan verb with 'mu' ending") that fit each IPADIC part
// of speech, so は (particle) finds the particle, not 葉 "leaf". Anchored,
// because some texts mention other parts of speech ("nouns which may take
// the genitive case particle 'no'").
const posWords: Record<string, RegExp> = {
  名詞: /^(noun|pronoun|counter|suffix|prefix|numeric)/,
  動詞: /verb/,
  形容詞: /^adjective \(keiyoushi\)/,
  副詞: /^adverb/,
  助詞: /^(particle|conjunction)$/,
  助動詞: /^(auxiliary|copula)/,
  接続詞: /^conjunction$/,
  感動詞: /^interjection/,
  連体詞: /^pre-noun adjectival/,
  接頭詞: /^prefix/,
}

// の and ん that turn a phrase into a noun (聞くのが好き): IPADIC calls them
// dependent nouns, JMdict lists them as particles.
const isNominalizer = (t: MorphToken) => t.pos === '名詞' && t.pos1 === '非自立' && (t.surface === 'の' || t.surface === 'ん')

const posFits = (entry: VocabEntry, word: ReadingWord) => {
  const head = word.tokens[0]!
  if (head.unknown) return true
  const want = isNominalizer(head)
    ? /^particle$/
    : head.pos === '名詞' && word.tokens.some((t) => t.pos === '動詞')
      ? /verb|^noun/ // a する noun used as a verb
      : posWords[head.pos]
  if (!want) return true
  return entry.senses.some((s) => s.partOfSpeech.some((p) => want.test(p)))
}

const byFrequency = (a: VocabEntry, b: VocabEntry) =>
  (a.frequencyRank ?? Number.MAX_SAFE_INTEGER) - (b.frequencyRank ?? Number.MAX_SAFE_INTEGER)

export type Resolution = {
  entries: VocabEntry[] // best first; the learner can pick another
  readingMatched: boolean // the first entry agrees with the analyser's reading
  via?: { key: string; fallback: 'potential' } // found only through a fallback (会える → 会う)
}

// Dictionary entries for a word, best first: spelling, reading and part
// of speech fit; then spelling and reading; then spelling only (人: ひと
// before じん, にん). Most common first within each group.
export const resolveEntries = (word: ReadingWord, entries: EntriesByKey): Resolution => {
  const tiers: VocabEntry[][] = [[], [], []]
  const collect = (lookups: Lookup[]) => {
    for (const l of lookups) {
      const spelled = (entries.get(l.key) ?? []).filter((e) => entrySpelled(e, l.key))
      for (const e of spelled) {
        const reads = readingFits(e, l)
        tiers[reads && posFits(e, word) ? 0 : reads ? 1 : 2]!.push(e)
      }
    }
  }
  collect(word.lookups.filter((l) => !l.fallback))
  let via: Resolution['via']
  if (tiers.every((t) => t.length === 0)) {
    const fallbacks = word.lookups.filter((l) => l.fallback)
    collect(fallbacks)
    const used = fallbacks[0]
    if (used?.fallback && tiers.some((t) => t.length > 0)) via = { key: used.key, fallback: used.fallback }
  }
  const seen = new Set<string>()
  const ordered = tiers.flatMap((t) => t.sort(byFrequency)).filter((e) => !seen.has(e.id) && seen.add(e.id))
  return { entries: ordered, readingMatched: tiers[0]!.length + tiers[1]!.length > 0, ...(via && { via }) }
}

// ---- Known-word coverage ----

export type WordStatus = 'known' | 'learning' | 'new'

// known: a meaning or reading card is mature (next review 21+ days after
// the last answer, as in the stats), or the learner marked it known;
// learning: it has review cards; new: neither.
export const statusFinder = (
  states: ReviewState[],
  logs: ReviewLog[],
  markedKnown: Set<string>,
): ((itemId: string) => WordStatus) => {
  const lastAnswer = new Map<string, string>()
  for (const log of logs) {
    const k = `${log.itemId}:${log.skill}`
    const prev = lastAnswer.get(k)
    if (!prev || log.reviewedAt > prev) lastAnswer.set(k, log.reviewedAt)
  }
  const inQueue = new Set<string>()
  const mature = new Set<string>()
  for (const s of states) {
    inQueue.add(s.itemId)
    const last = lastAnswer.get(`${s.itemId}:${s.skill}`)
    if (!last || (s.skill !== 'meaning' && s.skill !== 'reading')) continue
    if ((new Date(s.due).getTime() - new Date(last).getTime()) / 86_400_000 >= matureDays) mature.add(s.itemId)
  }
  return (itemId) =>
    mature.has(itemId) || markedKnown.has(itemId) ? 'known' : inQueue.has(itemId) ? 'learning' : 'new'
}

export type Coverage = {
  running: Record<WordStatus, number> // every occurrence of a content word found in the dictionary
  unique: Record<WordStatus, number> // each dictionary item once
  notFound: number // content words with no dictionary entry (names, rare words)
}

export const computeCoverage = (
  words: { word: ReadingWord; itemId?: string }[],
  statusOf: (itemId: string) => WordStatus,
): Coverage => {
  const running = { known: 0, learning: 0, new: 0 }
  const unique = { known: 0, learning: 0, new: 0 }
  const seen = new Set<string>()
  let notFound = 0
  for (const { word, itemId } of words) {
    if (word.kind !== 'content') continue
    if (!itemId) {
      notFound++
      continue
    }
    const status = statusOf(itemId)
    running[status]++
    if (!seen.has(itemId)) {
      seen.add(itemId)
      unique[status]++
    }
  }
  return { running, unique, notFound }
}

// Share known, as a whole percentage (null when nothing counts).
export const knownShare = (counts: Record<WordStatus, number>) => {
  const total = counts.known + counts.learning + counts.new
  return total === 0 ? null : Math.round((counts.known / total) * 100)
}

// ---- Furigana ----

export const hasKanji = (text: string) => /[㐀-鿿豈-﫿々〆]/.test(text)

// Furigana only over the kanji: kana the surface and reading share at the
// start or end stay plain (飲み/のみ → 飲 with の, then み; お茶/おちゃ → お,
// then 茶 with ちゃ). Tokens without kanji or reading get none.
export const furiganaParts = (surface: string, reading: string | undefined): { text: string; rt?: string }[] => {
  if (!reading || !hasKanji(surface)) return [{ text: surface }]
  const s = [...surface]
  const r = [...reading]
  let head = 0
  while (head < s.length && head < r.length && !hasKanji(s[head]!) && toHiragana(s[head]!) === r[head]) head++
  let tail = 0
  while (
    tail < s.length - head &&
    tail < r.length - head &&
    !hasKanji(s[s.length - 1 - tail]!) &&
    toHiragana(s[s.length - 1 - tail]!) === r[r.length - 1 - tail]
  )
    tail++
  const middle = s.slice(head, s.length - tail).join('')
  const rt = r.slice(head, r.length - tail).join('')
  return [
    ...(head ? [{ text: s.slice(0, head).join('') }] : []),
    rt ? { text: middle, rt } : { text: middle },
    ...(tail ? [{ text: s.slice(s.length - tail).join('') }] : []),
  ]
}
