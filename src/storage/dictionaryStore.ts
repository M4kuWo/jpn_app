import Dexie, { type EntityTable } from 'dexie'
import {
  type CompactEntry,
  type DictionaryMeta,
  englishWords,
  isJmdictId,
  stopWords,
  type StoredEntry,
  toStoredEntry,
  toVocabEntry,
} from '../domain/jmdict'
import { matchKey, type PreparedQuery, prepareQuery, rankEntries } from '../domain/dictionarySearch'
import { type CompactKanji, type KanjidicMeta, toKanji } from '../domain/kanjidic'
import type { TokenizerMeta } from '../domain/morphology'
import type { StrokeChunk } from '../domain/strokes'
import { entrySpelled, type EntriesByKey } from '../domain/reading'
import type { Kanji, VocabEntry } from '../domain/types'

// App content (not learner data): the JMdict dictionary, imported from the
// files built by `npm run dict:build`. Kept in its own database so learner
// data and backups never mix with it, and it can be deleted and re-imported
// at any time.

// Bump when the stored form of entries changes: copies made with an older
// format are imported again. 2 (2026-11-21): kanji index `kc`.
export const importFormat = 2

type MetaRow =
  | { key: 'jmdict'; meta: DictionaryMeta; chunksDone: number; format?: number }
  | { key: 'kanjidic2'; meta: KanjidicMeta }
  | { key: 'tokenizer'; meta: TokenizerMeta; filesDone: string[] }

// One file of the reading helper's word-splitting dictionary, still gzipped
// (about 10 MB in all instead of 47 MB).
export type TokenizerFile = { name: string; version: string; gz: Uint8Array }

// One KanjiVG stroke file (characters grouped by code point), kept after
// first use so stroke order works offline.
export type StrokeChunkRow = { name: string; release: string; data: StrokeChunk }

export type DictionaryDb = Dexie & {
  entries: EntityTable<StoredEntry, 'i'>
  kanji: EntityTable<CompactKanji, 'c'>
  meta: EntityTable<MetaRow, 'key'>
  tokenizerFiles: EntityTable<TokenizerFile, 'name'>
  strokeChunks: EntityTable<StrokeChunkRow, 'name'>
}

const jmdictRow = async (db: DictionaryDb) => {
  const row = await db.meta.get('jmdict')
  return row?.key === 'jmdict' ? row : undefined
}

export const createDictionaryDb = (name = 'jpn-app-dictionary'): DictionaryDb => {
  const db = new Dexie(name) as DictionaryDb
  // i = JMdict sequence number; *jk / *ek / *kc are multi-entry indexes (one
  // index row per key): kana keys, English words, kanji in the writings.
  db.version(1).stores({ entries: 'i, *jk, *ek', meta: 'key' })
  db.version(2).stores({ entries: 'i, *jk, *ek, *kc', kanji: 'c', meta: 'key' })
  // 2026-11-21 (T4): the reading helper's tokenizer dictionary. Only adds a table.
  db.version(3).stores({ tokenizerFiles: 'name' })
  // 2026-11-21 (T5): KanjiVG stroke files, fetched as characters are opened.
  db.version(4).stores({ strokeChunks: 'name' })
  return db
}

// Reads one built file (`jmdict-meta.json` or a chunk). Returns null when the
// dictionary hasn't been built: the app then uses the placeholder set.
export type FetchFile = (name: string) => Promise<unknown | null>

export type DictionaryStatus =
  | { state: 'missing' }
  | { state: 'importing'; meta: DictionaryMeta; chunksDone: number }
  | { state: 'ready'; meta: DictionaryMeta }

export const readStatus = async (db: DictionaryDb): Promise<DictionaryStatus> => {
  const row = await jmdictRow(db)
  if (!row) return { state: 'missing' }
  return row.chunksDone >= row.meta.chunks.length
    ? { state: 'ready', meta: row.meta }
    : { state: 'importing', meta: row.meta, chunksDone: row.chunksDone }
}

// Brings the local copy up to the version of the built files. Resumes where
// it stopped (each chunk is one transaction), and starts over when the
// files are a different JMdict version. Without built files, keeps
// whatever is already stored.
export const importDictionary = async (
  db: DictionaryDb,
  fetchFile: FetchFile,
  onProgress: (status: DictionaryStatus) => void = () => {},
): Promise<DictionaryStatus> => {
  const meta = (await fetchFile('jmdict-meta.json')) as DictionaryMeta | null
  if (!meta) return readStatus(db)

  let row = await jmdictRow(db)
  if (
    !row ||
    row.format !== importFormat ||
    row.meta.version !== meta.version ||
    row.meta.chunks.join() !== meta.chunks.join()
  ) {
    const fresh: MetaRow & { key: 'jmdict' } = { key: 'jmdict', meta, chunksDone: 0, format: importFormat }
    await db.transaction('rw', db.entries, db.meta, async () => {
      await db.entries.clear()
      await db.meta.put(fresh)
    })
    row = fresh
  }
  for (let i = row!.chunksDone; i < meta.chunks.length; i++) {
    onProgress({ state: 'importing', meta, chunksDone: i })
    const chunk = (await fetchFile(meta.chunks[i]!)) as CompactEntry[] | null
    if (!chunk) throw new Error(`Dictionary file ${meta.chunks[i]} is missing; rebuild with npm run dict:build`)
    await db.transaction('rw', db.entries, db.meta, async () => {
      await db.entries.bulkPut(chunk.map(toStoredEntry))
      const progress: MetaRow = { key: 'jmdict', meta, chunksDone: i + 1, format: importFormat }
      await db.meta.put(progress)
    })
  }
  const status = await readStatus(db)
  onProgress(status)
  return status
}

const candidateLimit = 3000

// Entries that could match: Japanese keys and English words starting with
// the query. Exact keys sort first in the index, so they're never cut off
// by the limit. Final order comes from the same scoring as the small
// placeholder search.
const candidates = async (db: DictionaryDb, q: PreparedQuery): Promise<StoredEntry[]> => {
  const found = new Map<number, StoredEntry>()
  const add = (list: StoredEntry[]) => list.forEach((e) => found.set(e.i, e))
  if (q.tryJapanese) add(await db.entries.where('jk').startsWith(q.key).limit(candidateLimit).toArray())
  if (q.tryEnglish) {
    const words = englishWords(q.query).filter((w) => !stopWords.has(w))
    // The longest word narrows best; the full query is checked when scoring.
    const word = [...words].sort((a, b) => b.length - a.length)[0]
    if (word) add(await db.entries.where('ek').startsWith(word).limit(candidateLimit).toArray())
  }
  return [...found.values()]
}

export const searchStoredDictionary = async (
  db: DictionaryDb,
  meta: DictionaryMeta,
  rawQuery: string,
  limit = 50,
): Promise<VocabEntry[]> => {
  const q = prepareQuery(rawQuery)
  if (!q) return []
  const entries = (await candidates(db, q)).map((c) => toVocabEntry(c, meta))
  return rankEntries(entries, q).slice(0, limit)
}

export const getStoredEntry = async (db: DictionaryDb, id: string): Promise<VocabEntry | undefined> => {
  if (!isJmdictId(id)) return undefined
  const [entry, row] = await Promise.all([db.entries.get(Number(id.slice('jmdict-'.length))), jmdictRow(db)])
  return entry && row ? toVocabEntry(entry, row.meta) : undefined
}

// Words written with a kanji, most common first.
export const wordsWithKanji = async (db: DictionaryDb, char: string, limit = 30): Promise<VocabEntry[]> => {
  const row = await jmdictRow(db)
  if (!row) return []
  const entries = await db.entries.where('kc').equals(char).toArray()
  return entries
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .slice(0, limit)
    .map((e) => toVocabEntry(e, row.meta))
}

// Dictionary ids whose writing (or, for kana-only words, reading) is
// exactly `writing`, and whose readings include `reading` if one is given.
// Used to link imported rows to the one dictionary item for that word.
export const exactEntryIds = async (db: DictionaryDb, writing: string, reading?: string): Promise<string[]> => {
  const w = writing.trim()
  if (!w) return []
  const entries = await db.entries.where('jk').equals(matchKey(w)).toArray()
  const r = reading?.trim() ? matchKey(reading) : undefined
  return [...new Map(entries.map((e) => [e.i, e])).values()]
    .filter((e) => e.k.some(([t]) => t === w) || (e.k.length === 0 && e.r.some(([kana]) => kana === w)))
    .filter((e) => r === undefined || e.r.some(([kana]) => matchKey(kana) === r))
    .map((e) => `jmdict-${e.i}`)
}

// Entries spelled exactly like each key (writing, or reading for kana
// keys), for the reading helper: one indexed query for a whole text.
export const entriesForKeys = async (db: DictionaryDb, keys: string[]): Promise<EntriesByKey> => {
  const result: EntriesByKey = new Map()
  const row = await jmdictRow(db)
  if (!row || keys.length === 0) return result
  const byMatch = new Map<string, string[]>()
  for (const key of keys) byMatch.set(matchKey(key), [...(byMatch.get(matchKey(key)) ?? []), key])
  const stored = await db.entries.where('jk').anyOf([...byMatch.keys()]).toArray()
  const unique = [...new Map(stored.map((e) => [e.i, e])).values()].map((e) => toVocabEntry(e, row.meta))
  for (const entry of unique) {
    const matchKeys = new Set([...entry.writings.map((w) => matchKey(w.text)), ...entry.readings.map((r) => matchKey(r.kana))])
    for (const mk of matchKeys) {
      for (const key of byMatch.get(mk) ?? []) {
        if (entrySpelled(entry, key)) result.set(key, [...(result.get(key) ?? []), entry])
      }
    }
  }
  return result
}

// Common words that sound alike: same first two kana and a similar
// length (for multiple-choice options).
export const similarSounding = async (db: DictionaryDb, reading: string, limit = 20): Promise<VocabEntry[]> => {
  const row = await jmdictRow(db)
  if (!row) return []
  const key = matchKey(reading)
  const prefix = [...key].slice(0, 2).join('')
  if (!prefix) return []
  const entries = await db.entries.where('jk').startsWith(prefix).limit(2000).toArray()
  const length = [...key].length
  return [...new Map(entries.map((e) => [e.i, e])).values()]
    .filter((e) => e.rank < 100 && e.jk.some((k) => k.startsWith(prefix) && Math.abs([...k].length - length) <= 1))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((e) => toVocabEntry(e, row.meta))
}

// ---- KANJIDIC2 ----

const kanjidicRow = async (db: DictionaryDb) => {
  const row = await db.meta.get('kanjidic2')
  return row?.key === 'kanjidic2' ? row : undefined
}

// Small (one file), so it's replaced in one transaction when the version changes.
export const importKanjidic = async (db: DictionaryDb, fetchFile: FetchFile): Promise<KanjidicMeta | null> => {
  const meta = (await fetchFile('kanjidic2-meta.json')) as KanjidicMeta | null
  if (!meta) return (await kanjidicRow(db))?.meta ?? null
  const row = await kanjidicRow(db)
  if (row?.meta.version === meta.version && row.meta.file === meta.file) return meta
  const kanji = (await fetchFile(meta.file)) as CompactKanji[] | null
  if (!kanji) throw new Error(`Kanji file ${meta.file} is missing; rebuild with npm run dict:build`)
  await db.transaction('rw', db.kanji, db.meta, async () => {
    await db.kanji.clear()
    await db.kanji.bulkPut(kanji)
    const done: MetaRow = { key: 'kanjidic2', meta }
    await db.meta.put(done)
  })
  return meta
}

export const getKanji = async (db: DictionaryDb, char: string): Promise<Kanji | undefined> => {
  const [k, row] = await Promise.all([db.kanji.get(char), kanjidicRow(db)])
  return k && row ? toKanji(k, row.meta) : undefined
}

export const getKanjiList = async (db: DictionaryDb, chars: string[]): Promise<Kanji[]> => {
  const row = await kanjidicRow(db)
  if (!row) return []
  const found = await db.kanji.bulkGet(chars)
  return found.filter((k): k is CompactKanji => k !== undefined).map((k) => toKanji(k, row.meta))
}

// Removes the local copy (e.g. to free space); it can be imported again.
// The tokenizer has its own removal (tokenizerStore.ts).
export const deleteDictionary = (db: DictionaryDb) =>
  db.transaction('rw', db.entries, db.kanji, db.meta, async () => {
    await db.entries.clear()
    await db.kanji.clear()
    await db.meta.bulkDelete(['jmdict', 'kanjidic2'])
  })
