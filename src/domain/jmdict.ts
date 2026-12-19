// JMdict data as the app stores it, and conversion to the app's VocabEntry.
// Content kind 2 (open data): shown as published, credited, never labelled
// reviewed (docs/conventions/content.md). Built by scripts/build-dictionary.ts.

import { kanjiIn } from './kanjidic'
import type { ContentMeta, SourceTag, VocabEntry } from './types'

export const jmdictChunkSize = 10_000

// Compact on-disk form (short keys keep the files small).
export type CompactEntry = {
  i: number // JMdict ent_seq: stable across JMdict releases
  k: ([text: string, common: 0 | 1] | [text: string, common: 0 | 1, info: string[]])[]
  r: (
    | [kana: string, common: 0 | 1, appliesTo: string[] | null]
    | [kana: string, common: 0 | 1, appliesTo: string[] | null, info: string[]]
  )[]
  s: {
    p: string[] // part-of-speech tag codes
    g: string[] // glosses
    m?: string[] // misc tag codes
    f?: string[] // field tag codes
    d?: string[] // dialect tag codes
    n?: string // sense note (s_inf)
    x?: string[] // cross-references
    a?: string[] // only for these writings/readings
  }[]
  rank: number // lower = more common (see build script)
  jk: string[] // Japanese search keys (matchKey of every writing and reading)
}

// What the app stores in IndexedDB: the entry plus English search words and
// the kanji in its writings, computed during import (cheap, so not shipped).
export type StoredEntry = CompactEntry & { ek: string[]; kc: string[] }

export type DictionaryMeta = {
  source: 'JMdict'
  version: string // "JMdict created" date, e.g. '2026-11-20'
  license: string
  copyright: string
  sourceUrl: string
  licenseUrl: string
  entryCount: number
  chunks: string[] // file names in public/dict/
  tagTexts: Record<string, string> // tag code → the source's own description
}

// Lower-case words in a gloss: "to eat (something)" → ['to', 'eat', 'something'].
export const englishWords = (gloss: string): string[] =>
  gloss.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 0)

// Words too frequent in glosses to be useful for finding an entry (each is
// in thousands of JMdict glosses). They still count when ranking results.
export const stopWords = new Set([
  'a', 'an', 'the', 'of', 'to', 'in', 'and', 'or', 'for', 'with', 'on', 'at', 'by', 'from', 'as',
  'be', 'etc', 'e', 'g', 'esp', "one's", 'one', 'up',
])

export const searchWords = (glosses: string[]): string[] =>
  [...new Set(glosses.flatMap(englishWords))].filter((w) => !stopWords.has(w))

export const toStoredEntry = (c: CompactEntry): StoredEntry => ({
  ...c,
  ek: searchWords(c.s.flatMap((s) => s.g)),
  kc: [...new Set(c.k.flatMap(([text]) => kanjiIn(text)))],
})

export const jmdictId = (seq: number) => `jmdict-${seq}`
export const isJmdictId = (id: string) => /^jmdict-\d+$/.test(id)

export const jmdictMeta = (meta: DictionaryMeta): ContentMeta => ({
  origin: 'openData',
  source: meta.source,
  license: meta.license,
  sourceVersion: meta.version,
  sourceUrl: meta.sourceUrl,
})

export const toVocabEntry = (c: CompactEntry, meta: DictionaryMeta): VocabEntry => {
  const text = (codeValue: string) => meta.tagTexts[codeValue] ?? codeValue
  const tags = (kind: SourceTag['kind'], codes: string[] | undefined): SourceTag[] =>
    (codes ?? []).map((tagCode) => ({ kind, code: tagCode, text: text(tagCode) }))
  return {
    id: jmdictId(c.i),
    kind: 'vocab',
    writings: c.k.map(([w, common, info]) => ({ text: w, common: common === 1, ...(info && { info: info.map(text) }) })),
    readings: c.r.map(([kana, common, appliesTo, info]) => ({
      kana,
      common: common === 1,
      ...(appliesTo && { appliesTo }),
      ...(info && { info: info.map(text) }),
    })),
    senses: c.s.map((s) => {
      const sourceTags = [...tags('misc', s.m), ...tags('field', s.f), ...tags('dialect', s.d)]
      return {
        glosses: s.g,
        partOfSpeech: s.p.map(text),
        register: [], // our reviewed labels only; JMdict's tags stay in sourceTags
        ...(sourceTags.length && { sourceTags }),
        ...(s.n && { sourceNote: s.n }),
        ...(s.x && { seeAlso: s.x }),
        ...(s.a && { appliesTo: s.a }),
      }
    }),
    kanjiIds: [...new Set(c.k.flatMap(([text]) => kanjiIn(text)))].map((ch) => `kanji-${ch}`),
    exampleIds: [],
    frequencyRank: c.rank,
    meta: jmdictMeta(meta),
  }
}

// The spelling to show for a word: its first writing, unless JMdict tags the
// main sense "usually written using kana alone" (uk), as for コーヒー (珈琲)
// or りんご (林檎); then its first reading. Applies the source's own tag.
export const usualSpelling = (entry: VocabEntry): string => {
  const kanaUsually = entry.senses[0]?.sourceTags?.some((t) => t.kind === 'misc' && t.code === 'uk')
  return (kanaUsually ? entry.readings[0]?.kana : entry.writings[0]?.text) ?? entry.readings[0]?.kana ?? ''
}
