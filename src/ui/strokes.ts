import type { StrokeChunk, StrokesMeta } from '../domain/strokes'
import { strokesFor } from '../storage/strokeStore'
import { dictionaryDb } from './dictionary'

// Stroke paths for the running app (KanjiVG, built by `npm run strokes:build`).

const base = `${import.meta.env.BASE_URL}strokes/`

const fetchJson = async <T,>(name: string): Promise<T | null> => {
  const res = await fetch(`${base}${name}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`)
  // Dev servers answer unknown paths with the app's HTML page.
  if (!res.headers.get('content-type')?.includes('json')) return null
  return res.json() as Promise<T>
}

let metaRequest: Promise<StrokesMeta | null> | null = null
const source = {
  // Asked once per app start; a failure (offline) is retried next time.
  meta: () => {
    metaRequest ??= fetchJson<StrokesMeta>('strokes-meta.json').catch((e: unknown) => {
      metaRequest = null
      throw e
    })
    return metaRequest
  },
  chunk: (name: string) => fetchJson<StrokeChunk>(name),
}

export const loadStrokes = (char: string): Promise<string[] | null> => strokesFor(dictionaryDb, source, char)
