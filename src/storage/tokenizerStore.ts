import type { TokenizerFileName, TokenizerMeta } from '../domain/morphology'
import type { DictionaryDb } from './dictionaryStore'

// The reading helper's word-splitting dictionary (IPADIC for Lindera, built
// by `npm run tokenizer:build`). App content, so it lives in the dictionary
// database, kept gzipped. Downloaded file by file: an interrupted download
// resumes, and a new version replaces the old one.

export type TokenizerStatus =
  | { state: 'missing' }
  | { state: 'partial'; meta: TokenizerMeta; filesDone: number }
  | { state: 'ready'; meta: TokenizerMeta }

const tokenizerRow = async (db: DictionaryDb) => {
  const row = await db.meta.get('tokenizer')
  return row?.key === 'tokenizer' ? row : undefined
}

export const readTokenizerStatus = async (db: DictionaryDb): Promise<TokenizerStatus> => {
  const row = await tokenizerRow(db)
  if (!row) return { state: 'missing' }
  return row.filesDone.length >= row.meta.files.length
    ? { state: 'ready', meta: row.meta }
    : { state: 'partial', meta: row.meta, filesDone: row.filesDone.length }
}

export type TokenizerSource = {
  meta: () => Promise<TokenizerMeta | null> // null: not built on this server
  file: (file: string) => Promise<Uint8Array> // throws on network errors
}

export const downloadTokenizer = async (
  db: DictionaryDb,
  source: TokenizerSource,
  onProgress: (bytesDone: number, bytesTotal: number) => void = () => {},
): Promise<TokenizerStatus> => {
  const meta = await source.meta()
  if (!meta) return readTokenizerStatus(db)
  let row = await tokenizerRow(db)
  if (!row || row.meta.version !== meta.version) {
    const fresh = { key: 'tokenizer' as const, meta, filesDone: [] as string[] }
    await db.transaction('rw', db.tokenizerFiles, db.meta, async () => {
      await db.tokenizerFiles.clear()
      await db.meta.put(fresh)
    })
    row = fresh
  }
  const total = meta.files.reduce((sum, f) => sum + f.gzBytes, 0)
  const done = new Set(row.filesDone)
  let bytes = meta.files.filter((f) => done.has(f.name)).reduce((sum, f) => sum + f.gzBytes, 0)
  onProgress(bytes, total)
  for (const f of meta.files) {
    if (done.has(f.name)) continue
    const gz = await source.file(f.file)
    if (gz.length !== f.gzBytes) throw new Error(`${f.file} is ${gz.length} bytes, expected ${f.gzBytes}; rebuild with npm run tokenizer:build`)
    done.add(f.name)
    await db.transaction('rw', db.tokenizerFiles, db.meta, async () => {
      await db.tokenizerFiles.put({ name: f.name, version: meta.version, gz })
      const progress = { key: 'tokenizer' as const, meta, filesDone: [...done] }
      await db.meta.put(progress)
    })
    bytes += f.gzBytes
    onProgress(bytes, total)
  }
  return readTokenizerStatus(db)
}

// The stored files, still gzipped, by name.
export const loadTokenizerFiles = async (db: DictionaryDb): Promise<Map<TokenizerFileName, Uint8Array>> => {
  const status = await readTokenizerStatus(db)
  if (status.state !== 'ready') throw new Error('The reading helper dictionary is not set up yet')
  const files = await db.tokenizerFiles.toArray()
  const map = new Map(files.filter((f) => f.version === status.meta.version).map((f) => [f.name as TokenizerFileName, f.gz]))
  for (const f of status.meta.files) if (!map.has(f.name)) throw new Error(`Tokenizer file ${f.name} is missing`)
  return map
}

export const deleteTokenizer = (db: DictionaryDb) =>
  db.transaction('rw', db.tokenizerFiles, db.meta, async () => {
    await db.tokenizerFiles.clear()
    await db.meta.delete('tokenizer')
  })
