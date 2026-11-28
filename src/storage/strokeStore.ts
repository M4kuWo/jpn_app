import { chunkOf, type StrokeChunk, type StrokesMeta } from '../domain/strokes'
import type { DictionaryDb } from './dictionaryStore'

// KanjiVG stroke paths for one character. Each stroke file (~100 KB) is
// fetched the first time one of its characters is shown and kept in the
// dictionary database, so stroke order keeps working offline. A newer
// KanjiVG release on the server replaces kept files as they are used.

export type StrokeSource = {
  meta: () => Promise<StrokesMeta | null> // null: not built, or offline
  chunk: (name: string) => Promise<StrokeChunk | null>
}

export const strokesFor = async (db: DictionaryDb, source: StrokeSource, char: string): Promise<string[] | null> => {
  const name = chunkOf(char)
  const kept = await db.strokeChunks.get(name)
  const meta = await source.meta().catch(() => null)
  if (kept && (!meta || meta.release === kept.release)) return kept.data[char] ?? null
  if (!meta || !meta.chunks.includes(name)) return kept?.data[char] ?? null
  const data = await source.chunk(name)
  if (!data) return kept?.data[char] ?? null
  await db.strokeChunks.put({ name, release: meta.release, data })
  return data[char] ?? null
}

export const deleteStrokes = (db: DictionaryDb) => db.strokeChunks.clear()
