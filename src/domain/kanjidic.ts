// KANJIDIC2 kanji data as the app stores it, its parser, and display labels.
// Content kind 2 (open data): shown as published, credited, never labelled
// reviewed (docs/conventions/content.md).
//
// Licence: EDRDG licence (CC BY-SA 4.0), https://www.edrdg.org/edrdg/licence.html.
// Section 8 of that licence lists KANJIDIC2 fields whose copyright stays
// with others (SKIP codes, Pinyin, Four Corner, Morohashi, Spahn/Hadamitzky
// descriptors, Korean readings, De Roo codes). None of those are read here;
// nor are the Vietnamese readings, which are credited to a contributor.
// Field meanings below are quoted from the KANJIDIC2 DTD comments.

import type { ContentMeta, Kanji } from './types'

export type CompactKanji = {
  c: string // the character
  on: string[]
  kun: string[]
  na?: string[] // nanori
  m: string[] // English meanings
  s?: number // stroke count: "the first is considered the accepted count"
  g?: number // grade
  f?: number // frequency rank
  j?: number // former JLPT level
  r?: number // classical radical number
}

export type KanjidicMeta = {
  source: 'KANJIDIC2'
  version: string // date_of_creation
  databaseVersion: string
  license: string
  copyright: string
  sourceUrl: string
  licenseUrl: string
  count: number
  file: string
}

const xmlEntities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => xmlEntities[e]!)

const values = (block: string, pattern: RegExp) => [...block.matchAll(pattern)].map((m) => decode(m[1]!))
const firstNumber = (block: string, pattern: RegExp) => {
  const m = block.match(pattern)
  return m ? Number(m[1]) : undefined
}

export const parseKanjidic = (xml: string): { version: string; databaseVersion: string; kanji: CompactKanji[] } => {
  const version = xml.match(/<date_of_creation>([^<]+)<\/date_of_creation>/)?.[1]
  const databaseVersion = xml.match(/<database_version>([^<]+)<\/database_version>/)?.[1]
  if (!version || !databaseVersion) throw new Error('No KANJIDIC2 header found; is this kanjidic2.xml?')
  const kanji: CompactKanji[] = []
  for (const [, block] of xml.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
    const b = block!
    const k: CompactKanji = {
      c: b.match(/<literal>([^<]+)<\/literal>/)![1]!,
      on: values(b, /<reading r_type="ja_on"[^>]*>([^<]+)<\/reading>/g),
      kun: values(b, /<reading r_type="ja_kun"[^>]*>([^<]+)<\/reading>/g),
      m: values(b, /<meaning>([^<]+)<\/meaning>/g), // English: no m_lang attribute
    }
    const na = values(b, /<nanori>([^<]+)<\/nanori>/g)
    const s = firstNumber(b, /<stroke_count>(\d+)<\/stroke_count>/)
    const g = firstNumber(b, /<grade>(\d+)<\/grade>/)
    const f = firstNumber(b, /<freq>(\d+)<\/freq>/)
    const j = firstNumber(b, /<jlpt>(\d+)<\/jlpt>/)
    const r = firstNumber(b, /<rad_value rad_type="classical">(\d+)<\/rad_value>/)
    if (na.length) k.na = na
    if (s !== undefined) k.s = s
    if (g !== undefined) k.g = g
    if (f !== undefined) k.f = f
    if (j !== undefined) k.j = j
    if (r !== undefined) k.r = r
    kanji.push(k)
  }
  return { version, databaseVersion, kanji }
}

export const kanjiId = (char: string) => `kanji-${char}`

export const kanjidicContentMeta = (meta: KanjidicMeta): ContentMeta => ({
  origin: 'openData',
  source: meta.source,
  license: meta.license,
  sourceVersion: meta.version,
  sourceUrl: meta.sourceUrl,
})

export const toKanji = (k: CompactKanji, meta: KanjidicMeta): Kanji => ({
  id: kanjiId(k.c),
  kind: 'kanji',
  character: k.c,
  onReadings: k.on,
  kunReadings: k.kun,
  ...(k.na && { nameReadings: k.na }),
  meanings: k.m,
  ...(k.s !== undefined && { strokeCount: k.s }),
  ...(k.g !== undefined && { grade: k.g }),
  ...(k.f !== undefined && { frequencyRank: k.f }),
  ...(k.j !== undefined && { oldJlptLevel: k.j }),
  ...(k.r !== undefined && { radicalNumber: k.r }),
  vocabIds: [],
  meta: kanjidicContentMeta(meta),
})

// ---- Labels (wording follows the KANJIDIC2 DTD) ----

export const gradeLabel = (grade: number): string => {
  if (grade >= 1 && grade <= 6) return `Kyōiku kanji: taught in grade ${grade} of Japanese elementary school`
  if (grade === 8) return 'Jōyō kanji: learned in junior high school'
  if (grade === 9) return 'Jinmeiyō kanji: approved for use in names'
  if (grade === 10) return 'Jinmeiyō kanji: a name variant of a Jōyō kanji'
  return `Grade code ${grade}`
}

// The DTD: "The (former) Japanese Language Proficiency test level ... the
// JLPT test levels changed in 2010 ... No official kanji lists are
// available for the new levels."
export const oldJlptLabel = (level: number): string =>
  `Former JLPT level ${level} (old 4-level scale used until 2010; 4 = easiest). There are no official kanji lists for today's N5–N1 levels.`

export const frequencyLabel = (rank: number): string =>
  `Frequency rank ${rank.toLocaleString()} of 2,500 (newspaper survey)`

// Characters in a writing that have kanji entries: 食べ物 → 食, 物.
// 々 (repeat mark) and 〆 are not kanji entries.
export const kanjiIn = (text: string): string[] =>
  [...new Set([...text].filter((ch) => /\p{Script=Han}/u.test(ch) && ch !== '々' && ch !== '〆'))]
