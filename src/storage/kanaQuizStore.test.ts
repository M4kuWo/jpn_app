// testHelpers first: it installs the in-memory IndexedDB before Dexie loads.
import { freshDb, learner, now } from './testHelpers'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import type { KanaQuizAttempt } from '../domain/types'
import { createDb } from './db'
import { clearKanaAttempts, loadKanaAttempts, overrideKanaAttempt, recordKanaAttempt } from './kanaQuizStore'

const attempt = (extra: Partial<KanaQuizAttempt> = {}): KanaQuizAttempt => ({
  learnerId: learner.id,
  kanaId: 'kana-shi',
  script: 'hiragana',
  questionType: 'typeRomaji',
  correct: false,
  typed: 'shu',
  responseMs: 2400,
  answeredAt: now.toISOString(),
  ...extra,
})

describe('kana quiz history', () => {
  it('records and loads a learner\'s answers in order', async () => {
    const db = freshDb()
    await recordKanaAttempt(db, attempt())
    await recordKanaAttempt(db, attempt({ correct: true, typed: 'shi' }))
    await recordKanaAttempt(db, attempt({ learnerId: 'learner-2' }))
    const mine = await loadKanaAttempts(db, learner.id)
    expect(mine.map((a) => a.typed)).toEqual(['shu', 'shi'])
    expect(mine[0]).not.toHaveProperty('id')
  })

  it('a typo override marks the answer correct and flags it', async () => {
    const db = freshDb()
    const id = await recordKanaAttempt(db, attempt())
    await overrideKanaAttempt(db, id)
    const [a] = await loadKanaAttempts(db, learner.id)
    expect(a).toMatchObject({ correct: true, overridden: true, typed: 'shu' })
  })

  it('clearing deletes only that learner\'s history', async () => {
    const db = freshDb()
    await recordKanaAttempt(db, attempt())
    await recordKanaAttempt(db, attempt({ learnerId: 'learner-2' }))
    await clearKanaAttempts(db, learner.id)
    expect(await loadKanaAttempts(db, learner.id)).toEqual([])
    expect(await loadKanaAttempts(db, 'learner-2')).toHaveLength(1)
  })

  it('upgrading a version 1 database keeps existing data', async () => {
    const name = `upgrade-test-${Date.now()}`
    const old = new Dexie(name)
    old.version(1).stores({
      learners: 'id',
      savedItems: '[learnerId+itemId], learnerId',
      notes: 'id, learnerId, [learnerId+itemId]',
      decks: 'id, learnerId',
      reviewStates: '[learnerId+itemId+skill], learnerId, [learnerId+due]',
      reviewLogs: '++id, learnerId, [learnerId+itemId]',
    })
    await old.table('learners').put(learner)
    old.close()

    const db = createDb(name)
    expect(await db.learners.get(learner.id)).toEqual(learner)
    await recordKanaAttempt(db, attempt())
    expect(await loadKanaAttempts(db, learner.id)).toHaveLength(1)
  })
})
