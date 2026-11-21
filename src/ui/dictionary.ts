import { useSyncExternalStore } from 'react'
import { findEntry as findPlaceholderEntry, placeholderDictionary } from '../content/placeholderDictionary'
import { searchDictionary } from '../domain/dictionarySearch'
import { type EntriesByKey, entrySpelled } from '../domain/reading'
import type { Kanji, VocabEntry } from '../domain/types'
import {
  createDictionaryDb,
  deleteDictionary,
  type DictionaryStatus,
  entriesForKeys,
  type FetchFile,
  getKanji,
  getKanjiList,
  getStoredEntry,
  importDictionary,
  importKanjidic,
  readStatus,
  searchStoredDictionary,
  similarSounding,
  wordsWithKanji,
} from '../storage/dictionaryStore'

// The running app's dictionary: JMdict when it has been built
// (`npm run dict:build`) and imported, otherwise the small placeholder set.

export const dictionaryDb = createDictionaryDb()

// A missing file (dictionary not built) is null; a network failure throws,
// so an interrupted import can resume later instead of looking "missing".
const fetchFile: FetchFile = async (name) => {
  const res = await fetch(`${import.meta.env.BASE_URL}dict/${name}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
  // Dev servers answer unknown paths with the app's HTML page.
  if (!res.headers.get('content-type')?.includes('json')) return null
  return res.json()
}

// ---- Status shared by every screen ----

export type DictionaryState = DictionaryStatus | { state: 'checking' } | { state: 'error'; message: string; previous: DictionaryStatus }

let current: DictionaryState = { state: 'checking' }
const listeners = new Set<() => void>()
const setState = (next: DictionaryState) => {
  current = next
  listeners.forEach((l) => l())
}

export const useDictionaryState = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )

let running: Promise<void> | null = null

// Reads what's already on the device without downloading anything (app start).
export const loadDictionaryState = async () => {
  if (!running) setState(await readStatus(dictionaryDb))
}

// Brings the device copy up to date with the built files. Safe to call
// often: only one import runs at a time, and a finished one is a no-op.
export const ensureDictionary = () => {
  running ??= (async () => {
    const stored = await readStatus(dictionaryDb)
    setState(stored)
    try {
      await importDictionary(dictionaryDb, fetchFile, setState)
      // Kanji are one small file; words still work if this part fails.
      await importKanjidic(dictionaryDb, fetchFile)
      setState(await readStatus(dictionaryDb))
    } catch (e) {
      setState({ state: 'error', message: e instanceof Error ? e.message : String(e), previous: await readStatus(dictionaryDb) })
    } finally {
      running = null
    }
  })()
  return running
}

export const removeDictionary = async () => {
  await running
  await deleteDictionary(dictionaryDb)
  setState({ state: 'missing' })
}

// The status that has data in it (an error keeps the data already imported).
const usable = (s: DictionaryState): DictionaryStatus | null => {
  const status = s.state === 'error' ? s.previous : s
  if (status.state === 'ready') return status
  if (status.state === 'importing' && status.chunksDone > 0) return status
  return null
}

export const hasRealDictionary = (s: DictionaryState) => usable(s) !== null

// Search JMdict once any of it is on the device (common words come first);
// otherwise the placeholder set.
export const searchEntries = async (query: string): Promise<VocabEntry[]> => {
  const status = usable(current)
  if (status && status.state !== 'missing') return searchStoredDictionary(dictionaryDb, status.meta, query)
  return searchDictionary(placeholderDictionary, query)
}

// Any entry by id: placeholder ids ('vocab-…') saved before JMdict existed
// still resolve, so older saved words and reviews keep working.
export const findEntry = async (id: string): Promise<VocabEntry | undefined> =>
  findPlaceholderEntry(id) ?? getStoredEntry(dictionaryDb, id)

// Entries spelled like each key, for the reading helper (JMdict once any
// of it is on the device, otherwise the placeholder set).
export const lookupSpellings = async (keys: string[]): Promise<EntriesByKey> => {
  if (usable(current)) return entriesForKeys(dictionaryDb, keys)
  const found: EntriesByKey = new Map()
  for (const key of keys) {
    const matches = placeholderDictionary.filter((e) => entrySpelled(e, key))
    if (matches.length) found.set(key, matches)
  }
  return found
}

export const findEntries = async (ids: string[]): Promise<Map<string, VocabEntry>> => {
  const found = await Promise.all(ids.map(findEntry))
  return new Map(found.filter((e): e is VocabEntry => e !== undefined).map((e) => [e.id, e]))
}

// ---- Kanji (KANJIDIC2) ----

export const findKanji = (char: string): Promise<Kanji | undefined> => getKanji(dictionaryDb, char)

export const findKanjiList = (chars: string[]): Promise<Kanji[]> => getKanjiList(dictionaryDb, chars)

export const findWordsWithKanji = (char: string): Promise<VocabEntry[]> => wordsWithKanji(dictionaryDb, char)

export const findSimilarSounding = (reading: string): Promise<VocabEntry[]> => similarSounding(dictionaryDb, reading)
