import { describe, expect, it } from 'vitest'
import { ladderScheduler } from '../domain/scheduler'
import { daysLater, freshDb, learner, now } from './testHelpers'
import { backupFormat, exportLearnerData, importLearnerData, parseBackup } from './backup'
import { loadDueReviews, putNote, recordReview, saveDeck, saveItem } from './learnerStore'
import { recordKanaAttempt } from './kanaQuizStore'
import type { AppDb } from './db'

// Builds a learner with one of everything.
const seed = async (db: AppDb) => {
  await db.learners.put(learner)
  await saveItem(db, {
    learnerId: learner.id, itemId: 'vocab-coffee', savedAt: now.toISOString(), tags: ['café'],
  }, ladderScheduler, now)
  await putNote(db, {
    id: 'note-1', learnerId: learner.id, itemId: 'vocab-coffee',
    kind: 'note', text: 'ordered this in Kyoto', updatedAt: now.toISOString(),
  })
  await saveDeck(db, {
    id: 'deck-1', learnerId: learner.id, name: 'Café', itemIds: ['vocab-coffee'], skills: ['meaning'],
  }, ladderScheduler, now)
  await recordReview(db, { learnerId: learner.id, itemId: 'vocab-coffee', skill: 'meaning' }, 'good', ladderScheduler, now)
  await recordKanaAttempt(db, {
    learnerId: learner.id, kanaId: 'kana-shi', script: 'katakana', questionType: 'kanaToRomaji',
    correct: false, chosenKanaId: 'kana-tsu', responseMs: 1800, answeredAt: now.toISOString(),
  })
}

describe('backup', () => {
  it('round-trips through JSON into a different device unchanged', async () => {
    const phone = freshDb()
    await seed(phone)
    const exported = await exportLearnerData(phone, learner.id, now)
    const file = JSON.stringify(exported)

    const laptop = freshDb()
    await importLearnerData(laptop, file)
    const reExported = await exportLearnerData(laptop, learner.id, now)

    expect(reExported).toEqual(exported)
    expect(exported.reviewLogs).toHaveLength(1)
    expect(exported.reviewLogs[0]).not.toHaveProperty('id')
    expect(exported.kanaQuizAttempts).toHaveLength(1)
    expect(exported.kanaQuizAttempts[0]).not.toHaveProperty('id')
    // The schedule survives too: the reviewed card is not due today but is tomorrow
    expect((await loadDueReviews(laptop, learner.id, now)).map((s) => s.skill)).toEqual(['listening'])
    expect(await loadDueReviews(laptop, learner.id, daysLater(1))).toHaveLength(2)
  })

  it('import replaces that learner\'s data and leaves other learners alone', async () => {
    const db = freshDb()
    await seed(db)
    const backup = await exportLearnerData(db, learner.id, now)
    await saveItem(db, {
      learnerId: learner.id, itemId: 'vocab-tea', savedAt: now.toISOString(), tags: [],
    }, ladderScheduler, now)
    await saveItem(db, {
      learnerId: 'learner-2', itemId: 'vocab-tea', savedAt: now.toISOString(), tags: [],
    }, ladderScheduler, now)

    await importLearnerData(db, backup)

    const items = await db.savedItems.toArray()
    expect(items.map((i) => `${i.learnerId}:${i.itemId}`).sort())
      .toEqual(['learner-1:vocab-coffee', 'learner-2:vocab-tea'])
  })

  it('rejects files that are not valid backups, without changing anything', async () => {
    const db = freshDb()
    await seed(db)
    const good = await exportLearnerData(db, learner.id, now)
    const before = await db.savedItems.count()

    const bad: [unknown, RegExp][] = [
      ['not json at all', /JSON/],
      [{ ...good, format: 'something-else' }, /not a backup from this app/],
      [{ ...good, version: 99 }, /unsupported version/],
      [{ ...good, notes: 'oops' }, /"notes" must be a list/],
      [{ ...good, decks: [{ id: 'd', learnerId: learner.id }] }, /missing text field "name"/],
      [{ ...good, savedItems: [{ ...good.savedItems[0], learnerId: 'someone-else' }] }, /different learner/],
    ]
    for (const [input, message] of bad) {
      await expect(importLearnerData(db, input)).rejects.toThrow(message)
    }
    expect(await db.savedItems.count()).toBe(before)
  })

  it('still imports version 1 files (before kana quiz history) without changing them', async () => {
    const db = freshDb()
    await seed(db)
    const { kanaQuizAttempts: _, ...rest } = await exportLearnerData(db, learner.id, now)
    const v1 = { ...rest, version: 1 }
    const v1Copy = structuredClone(v1)

    const restored = await importLearnerData(freshDb(), v1)
    expect(restored.version).toBe(2)
    expect(restored.kanaQuizAttempts).toEqual([])
    expect(v1).toEqual(v1Copy)
  })

  it('import replaces kana quiz history too', async () => {
    const db = freshDb()
    await seed(db)
    const backup = await exportLearnerData(db, learner.id, now)
    await recordKanaAttempt(db, { ...backup.kanaQuizAttempts[0]!, correct: true })
    await importLearnerData(db, backup)
    expect(await db.kanaQuizAttempts.count()).toBe(1)
  })

  it('parseBackup accepts what export produces', async () => {
    const db = freshDb()
    await seed(db)
    const backup = await exportLearnerData(db, learner.id, now)
    expect(parseBackup(JSON.stringify(backup)).format).toBe(backupFormat)
  })
})
