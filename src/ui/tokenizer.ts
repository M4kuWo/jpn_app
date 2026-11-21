import { useSyncExternalStore } from 'react'
import { type AnalysedSentence, analyseText, type RawToken, tokenizerFileNames, type TokenizerMeta } from '../domain/morphology'
import {
  deleteTokenizer,
  downloadTokenizer,
  loadTokenizerFiles,
  readTokenizerStatus,
  type TokenizerStatus,
} from '../storage/tokenizerStore'
import { dictionaryDb } from './dictionary'

// The reading helper's analyser: Lindera (WebAssembly, ~1.8 MB) plus the
// IPADIC dictionary (~10 MB download, kept on the device). Nothing here
// loads until the reading helper is used, and the download only starts
// when the learner asks for it (it's sizeable on mobile data).

export type TokenizerState =
  | { state: 'checking' }
  | { state: 'notBuilt' } // the server has no tokenizer files (npm run tokenizer:build)
  | { state: 'needsDownload'; meta: TokenizerMeta; filesDone: number }
  | { state: 'downloading'; bytesDone: number; bytesTotal: number }
  | { state: 'starting' } // unpacking into memory
  | { state: 'ready' }
  | { state: 'error'; message: string }

let current: TokenizerState = { state: 'checking' }
const listeners = new Set<() => void>()
const setState = (next: TokenizerState) => {
  current = next
  listeners.forEach((l) => l())
}

export const useTokenizerState = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current,
  )

const base = `${import.meta.env.BASE_URL}tokenizer/`

const fetchMeta = async (): Promise<TokenizerMeta | null> => {
  const res = await fetch(`${base}tokenizer-meta.json`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Could not load the tokenizer list (${res.status})`)
  // Dev servers answer unknown paths with the app's HTML page.
  if (!res.headers.get('content-type')?.includes('json')) return null
  return res.json() as Promise<TokenizerMeta>
}

const fetchBytes = async (file: string) => {
  const res = await fetch(`${base}${file}`)
  if (!res.ok) throw new Error(`Could not download ${file} (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

const gunzip = async (gz: Uint8Array): Promise<Uint8Array> => {
  // Some servers decompress on the way; gzip data starts with 1f 8b.
  if (gz[0] !== 0x1f || gz[1] !== 0x8b) return gz
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([gz as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const { gunzipSync } = await import('fflate')
  return gunzipSync(gz)
}

type Tokenize = (sentence: string) => RawToken[]
let tokenize: Tokenize | null = null
let starting: Promise<void> | null = null

const toNeeds = (status: TokenizerStatus, meta: TokenizerMeta | null): TokenizerState => {
  if (status.state === 'partial') return { state: 'needsDownload', meta: meta ?? status.meta, filesDone: status.filesDone }
  if (meta) return { state: 'needsDownload', meta, filesDone: 0 }
  return { state: 'notBuilt' }
}

// Builds the analyser from the stored files.
const start = () => {
  starting ??= (async () => {
    setState({ state: 'starting' })
    const [lindera, files] = await Promise.all([import('lindera-wasm'), loadTokenizerFiles(dictionaryDb)])
    await lindera.default()
    const bytes = await Promise.all(tokenizerFileNames.map((name) => gunzip(files.get(name)!)))
    const dictionary = lindera.loadDictionaryFromBytes(...(bytes as [Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array]))
    const builder = new lindera.TokenizerBuilder()
    builder.setDictionaryInstance(dictionary)
    builder.setMode('normal')
    const tokenizer = builder.build()
    tokenize = (sentence) => tokenizer.tokenize(sentence) as RawToken[]
    setState({ state: 'ready' })
  })().catch((e: unknown) => {
    starting = null
    setState({ state: 'error', message: e instanceof Error ? e.message : String(e) })
  })
  return starting
}

// On opening the reading helper: start right away if the dictionary is on
// the device, otherwise say how big the download is (or a newer one is).
export const checkTokenizer = async () => {
  if (tokenize) return setState({ state: 'ready' })
  if (starting) return
  try {
    const status = await readTokenizerStatus(dictionaryDb)
    const meta = await fetchMeta().catch(() => null) // offline: use what's stored
    if (status.state === 'ready' && (!meta || meta.version === status.meta.version)) return void start()
    setState(toNeeds(status, meta))
  } catch (e) {
    setState({ state: 'error', message: e instanceof Error ? e.message : String(e) })
  }
}

export const downloadAndStart = async () => {
  try {
    setState({ state: 'downloading', bytesDone: 0, bytesTotal: 0 })
    const status = await downloadTokenizer(dictionaryDb, { meta: fetchMeta, file: fetchBytes }, (bytesDone, bytesTotal) =>
      setState({ state: 'downloading', bytesDone, bytesTotal }),
    )
    if (status.state !== 'ready') return setState(toNeeds(status, null))
    await start()
  } catch (e) {
    setState({ state: 'error', message: e instanceof Error ? e.message : String(e) })
  }
}

export const analyse = (text: string): AnalysedSentence[] => {
  if (!tokenize) throw new Error('The reading helper is not ready yet')
  return analyseText(text, tokenize)
}

export const readStoredTokenizer = () => readTokenizerStatus(dictionaryDb)

export const removeTokenizer = async () => {
  await deleteTokenizer(dictionaryDb)
  tokenize = null
  starting = null
  setState({ state: 'checking' })
}
