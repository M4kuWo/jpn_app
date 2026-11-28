import './testHelpers'
import { describe, expect, it } from 'vitest'
import type { StrokeChunk, StrokesMeta } from '../domain/strokes'
import { createDictionaryDb } from './dictionaryStore'
import { strokesFor, type StrokeSource } from './strokeStore'

let n = 0
const freshDictDb = () => createDictionaryDb(`strokes-test-${Date.now()}-${n++}`)

const server = (release: string, offline = { value: false }) => {
  const fetched: string[] = []
  const chunk: StrokeChunk = { 水: [`M0,0 ${release}`], 氷: ['M1,1'] }
  const source: StrokeSource = {
    meta: async () => {
      if (offline.value) throw new Error('offline')
      return { release, sha256: 'x', count: 2, chunks: ['strokes-06c.json'] } satisfies StrokesMeta
    },
    chunk: async (name) => {
      fetched.push(name)
      return name === 'strokes-06c.json' ? chunk : null
    },
  }
  return { source, fetched, offline }
}

describe('stroke store', () => {
  it('fetches a file once and answers from the device afterwards, also offline', async () => {
    const db = freshDictDb()
    const s = server('r1')
    expect(await strokesFor(db, s.source, '水')).toEqual(['M0,0 r1'])
    expect(await strokesFor(db, s.source, '氷')).toEqual(['M1,1'])
    expect(s.fetched).toEqual(['strokes-06c.json'])
    s.offline.value = true
    expect(await strokesFor(db, s.source, '水')).toEqual(['M0,0 r1'])
  })

  it('returns null for characters KanjiVG lacks', async () => {
    const db = freshDictDb()
    expect(await strokesFor(db, server('r1').source, 'Ω')).toBeNull()
    expect(await strokesFor(db, server('r1').source, '鱻')).toBeNull()
  })

  it('replaces a kept file when the server has a newer release', async () => {
    const db = freshDictDb()
    await strokesFor(db, server('r1').source, '水')
    expect(await strokesFor(db, server('r2').source, '水')).toEqual(['M0,0 r2'])
  })
})
