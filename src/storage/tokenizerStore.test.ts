import './testHelpers'
import { describe, expect, it } from 'vitest'
import type { TokenizerMeta } from '../domain/morphology'
import { createDictionaryDb } from './dictionaryStore'
import { deleteTokenizer, downloadTokenizer, loadTokenizerFiles, readTokenizerStatus, type TokenizerSource } from './tokenizerStore'

let counter = 0
const freshDictDb = () => createDictionaryDb(`test-dict-${Date.now()}-${counter++}`)

// Pretend server files: two small "files" with known sizes.
const server = (version = 'lindera-ipadic-test') => {
  const bytes: Record<string, Uint8Array> = { 'a.gz.bin': new Uint8Array([1, 2, 3]), 'b.gz.bin': new Uint8Array([4, 5]) }
  const meta = {
    version,
    source: 'test',
    sha256: 'x',
    data: 'test',
    files: [
      { name: 'metadata.json', file: 'a.gz.bin', bytes: 10, gzBytes: 3 },
      { name: 'dict.trie', file: 'b.gz.bin', bytes: 10, gzBytes: 2 },
    ],
  } as TokenizerMeta
  const fetched: string[] = []
  let failOn: string | null = null
  const source: TokenizerSource = {
    meta: async () => meta,
    file: async (f) => {
      fetched.push(f)
      if (f === failOn) throw new Error('network down')
      return bytes[f]!
    },
  }
  return { source, fetched, bytes, failOn: (f: string | null) => (failOn = f) }
}

describe('tokenizer store', () => {
  it('downloads every file and reports progress', async () => {
    const db = freshDictDb()
    const s = server()
    const progress: number[] = []
    const status = await downloadTokenizer(db, s.source, (done) => progress.push(done))
    expect(status.state).toBe('ready')
    expect(progress).toEqual([0, 3, 5])
    expect((await loadTokenizerFiles(db)).get('dict.trie')).toEqual(new Uint8Array([4, 5]))
  })

  it('resumes an interrupted download without fetching finished files again', async () => {
    const db = freshDictDb()
    const s = server()
    s.failOn('b.gz.bin')
    await expect(downloadTokenizer(db, s.source)).rejects.toThrow('network down')
    expect(await readTokenizerStatus(db)).toMatchObject({ state: 'partial', filesDone: 1 })
    s.failOn(null)
    s.fetched.length = 0
    await downloadTokenizer(db, s.source)
    expect(s.fetched).toEqual(['b.gz.bin'])
  })

  it('refuses a file whose size does not match the list', async () => {
    const db = freshDictDb()
    const s = server()
    s.bytes['a.gz.bin'] = new Uint8Array([1])
    await expect(downloadTokenizer(db, s.source)).rejects.toThrow(/expected 3/)
  })

  it('replaces an older version, and can be removed on its own', async () => {
    const db = freshDictDb()
    await downloadTokenizer(db, server('v1').source)
    const s2 = server('v2')
    await downloadTokenizer(db, s2.source)
    expect(s2.fetched).toEqual(['a.gz.bin', 'b.gz.bin'])
    expect(await readTokenizerStatus(db)).toMatchObject({ state: 'ready', meta: { version: 'v2' } })
    await deleteTokenizer(db)
    expect(await readTokenizerStatus(db)).toEqual({ state: 'missing' })
    expect(await db.tokenizerFiles.count()).toBe(0)
  })
})
