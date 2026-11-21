import { toHiragana } from 'wanakana'

// Morphological analysis ("splitting text into words") for the reading
// helper. The analyser is Lindera with the IPADIC dictionary (see
// scripts/build-tokenizer.ts); this module only turns its output into plain
// tokens with character positions. Grouping tokens into the words a learner
// looks up is in reading.ts.
//
// Content kind (content.md): readings and dictionary forms here are guessed
// by a program, so the UI labels them "automatic, may be wrong" (今日, 人).

// The dictionary's files, in the order loadDictionaryFromBytes takes them.
export const tokenizerFileNames = [
  'metadata.json',
  'dict.trie',
  'dict.valsidx',
  'dict.vals',
  'dict.wordsidx',
  'dict.words',
  'matrix.mtx',
  'char_def.bin',
  'unk.bin',
] as const

export type TokenizerFileName = (typeof tokenizerFileNames)[number]

// public/tokenizer/tokenizer-meta.json, written by the build script.
export type TokenizerMeta = {
  version: string // e.g. 'lindera-ipadic-6.2.0'
  source: string // download URL of the release
  sha256: string
  data: string // the dictionary it was built from: 'mecab-ipadic-2.7.0-20070801'
  files: { name: TokenizerFileName; file: string; bytes: number; gzBytes: number }[]
}

// What Lindera returns per token (plain objects). IPADIC `details`:
// part of speech, three subcategories, conjugation type, conjugation form,
// dictionary form, reading (katakana), pronunciation. Unknown words have
// '*' in most fields.
export type RawToken = { surface: string; isUnknown: boolean; details: string[] }

export type MorphToken = {
  surface: string
  start: number // character offsets in the analysed text (UTF-16, as JS strings)
  end: number
  pos: string // 名詞, 動詞, 形容詞, 助詞, 助動詞, 記号, …
  pos1: string // first subcategory: 自立, 非自立, サ変接続, 接続助詞, …
  conjugationType?: string // 五段・カ行促音便, 一段, …
  conjugationForm?: string // 連用形, 基本形, …
  baseForm: string // dictionary form (the surface when the analyser has none)
  reading?: string // hiragana; absent when the analyser doesn't know it
  unknown: boolean // not in the analyser's dictionary (names, new words)
}

const field = (value: string | undefined) => (value && value !== '*' ? value : undefined)

// Kana only (hiragana, katakana, ー). Used to tell kana words from kanji ones.
export const isKana = (text: string) => /^[ぁ-ゟ゠-ヿ]+$/.test(text)

// Positions come from finding each surface in the text in order, because
// Lindera reports byte offsets and drops whitespace between tokens.
export const toMorphTokens = (text: string, raw: RawToken[], offset = 0): MorphToken[] => {
  let cursor = 0
  return raw.map((t) => {
    const found = text.indexOf(t.surface, cursor)
    const start = found >= 0 ? found : cursor
    cursor = start + t.surface.length
    const d = t.details
    const reading = field(d[7])
    return {
      surface: t.surface,
      start: start + offset,
      end: cursor + offset,
      pos: d[0] ?? '',
      pos1: d[1] ?? '',
      conjugationType: field(d[4]),
      conjugationForm: field(d[5]),
      baseForm: field(d[6]) ?? t.surface,
      // Kana-only unknown words (ピカチュウ) read as written.
      reading: reading ? toHiragana(reading) : isKana(t.surface) ? toHiragana(t.surface) : undefined,
      unknown: t.isUnknown,
    }
  })
}

// Sentences with their offsets: ends after 。！？!? (plus closing brackets
// such as 」) or a line break. Blank stretches are dropped.
export type SentenceSpan = { text: string; start: number; end: number }

export const splitSentences = (text: string): SentenceSpan[] => {
  const spans: SentenceSpan[] = []
  const pattern = /[^。！？!?\n]*(?:[。！？!?]+[」』）)】"'’”]*|\n|$)/g
  for (const m of text.matchAll(pattern)) {
    const raw = m[0]
    if (!raw) continue
    const lead = raw.length - raw.trimStart().length
    const trimmed = raw.trim()
    if (!trimmed) continue
    const start = m.index + lead
    spans.push({ text: trimmed, start, end: start + trimmed.length })
  }
  return spans
}

export type AnalysedSentence = SentenceSpan & { tokens: MorphToken[] }

// Splits into sentences, then each sentence into tokens (positions are in
// the whole text). `tokenize` is the analyser: Lindera in the app, the
// same or a fixture in tests.
export const analyseText = (text: string, tokenize: (sentence: string) => RawToken[]): AnalysedSentence[] =>
  splitSentences(text).map((s) => ({ ...s, tokens: toMorphTokens(s.text, tokenize(s.text), s.start) }))
