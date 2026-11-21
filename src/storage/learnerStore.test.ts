import { describe, expect, it } from 'vitest'
import { ladderScheduler } from '../domain/scheduler'
import { daysLater, freshDb, learner, now } from './testHelpers'
import { getNotesForItem, loadDueReviews, putNote, recordReview, saveDeck, saveItem } from './learnerStore'

const coffee = {
  learnerId: learner.id,
  itemId: 'vocab-coffee',
  savedAt: now.toISOString(),
  tags: ['café'],
  sourceContext: { type: 'lesson' as const, refId: 'lesson-cafe', exampleId: 'ex-1' },
}

describe('learner store', () => {
  it('saving an item creates its review cards in the same step', async () => {
    const db = freshDb()
    await saveItem(db, coffee, ladderScheduler, now)
    expect(await db.savedItems.count()).toBe(1)
    const due = await loadDueReviews(db, learner.id, now)
    expect(due.map((s) => s.skill).sort()).toEqual(['listening', 'meaning'])
  })

  it('saving again merges tags and keeps the original source context', async () => {
    const db = freshDb()
    await saveItem(db, coffee, ladderScheduler, now)
    await saveItem(
      db,
      { ...coffee, tags: ['drinks'], sourceContext: { type: 'dictionary', refId: 'search' } },
      ladderScheduler, now,
    )
    const saved = await db.savedItems.get([learner.id, 'vocab-coffee'])
    expect(saved?.tags).toEqual(['café', 'drinks'])
    expect(saved?.sourceContext?.refId).toBe('lesson-cafe')
    expect(await db.reviewStates.count()).toBe(2)
  })

  it('adding a saved item to a deck adds only the missing skills', async () => {
    const db = freshDb()
    await saveItem(db, coffee, ladderScheduler, now)
    await saveDeck(db, {
      id: 'deck-1', learnerId: learner.id, name: 'Café',
      itemIds: ['vocab-coffee'], skills: ['meaning', 'production'],
    }, ladderScheduler, now)
    const skills = (await db.reviewStates.toArray()).map((s) => s.skill).sort()
    expect(skills).toEqual(['listening', 'meaning', 'production'])
  })

  it('recording a review moves the card out of today and logs the answer', async () => {
    const db = freshDb()
    await saveItem(db, coffee, ladderScheduler, now, ['meaning'])
    await recordReview(db, { learnerId: learner.id, itemId: 'vocab-coffee', skill: 'meaning' }, 'good', ladderScheduler, now)
    expect(await loadDueReviews(db, learner.id, now)).toHaveLength(0)
    expect(await loadDueReviews(db, learner.id, daysLater(1))).toHaveLength(1)
    expect(await db.reviewLogs.count()).toBe(1)
  })

  it('a failed review writes nothing', async () => {
    const db = freshDb()
    await expect(
      recordReview(db, { learnerId: learner.id, itemId: 'missing', skill: 'meaning' }, 'good', ladderScheduler, now),
    ).rejects.toThrow(/No review card/)
    expect(await db.reviewLogs.count()).toBe(0)
  })

  it('only returns the requested learner\'s due cards', async () => {
    const db = freshDb()
    await saveItem(db, coffee, ladderScheduler, now)
    await saveItem(db, { ...coffee, learnerId: 'learner-2' }, ladderScheduler, now)
    expect(await loadDueReviews(db, learner.id, now)).toHaveLength(2)
  })

  it('stores learner notes per item', async () => {
    const db = freshDb()
    await putNote(db, {
      id: 'note-1', learnerId: learner.id, itemId: 'vocab-coffee',
      kind: 'mnemonic', text: 'my own memory aid', updatedAt: now.toISOString(),
    })
    expect(await getNotesForItem(db, learner.id, 'vocab-coffee')).toHaveLength(1)
    expect(await getNotesForItem(db, learner.id, 'vocab-tea')).toHaveLength(0)
  })
})

describe('moving review cards to another scheduler', () => {
  it('replays history, after which reviews work under the new scheduler', async () => {
    const { createFsrsScheduler, fsrsSchedulerId } = await import('../domain/fsrsScheduler')
    const { moveAllToScheduler } = await import('./learnerStore')
    const fsrs = await createFsrsScheduler()
    const db = freshDb()
    await saveItem(db, { learnerId: learner.id, itemId: 'vocab-water', savedAt: now.toISOString(), tags: [] }, ladderScheduler, now)
    await recordReview(db, { learnerId: learner.id, itemId: 'vocab-water', skill: 'meaning' }, 'good', ladderScheduler, now)

    expect(await moveAllToScheduler(db, learner.id, fsrs)).toBe(2) // meaning + listening
    expect((await db.reviewStates.toArray()).every((s) => s.schedulerId === fsrsSchedulerId)).toBe(true)
    expect(await moveAllToScheduler(db, learner.id, fsrs)).toBe(0) // nothing left to move

    // Reviewing with the old scheduler would now be refused; the new one works.
    const later = daysLater(30)
    await expect(
      recordReview(db, { learnerId: learner.id, itemId: 'vocab-water', skill: 'meaning' }, 'good', ladderScheduler, later),
    ).rejects.toThrow(/scheduler/)
    await recordReview(db, { learnerId: learner.id, itemId: 'vocab-water', skill: 'meaning' }, 'good', fsrs, later)
    expect(await db.reviewLogs.count()).toBe(2)
  })
})
