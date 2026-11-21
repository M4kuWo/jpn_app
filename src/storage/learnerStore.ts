import { applyReview, getDueReviews, missingReviewStates } from '../domain/reviewQueue'
import { rescheduleFromHistory } from '../domain/rescheduleFromHistory'
import type { Scheduler } from '../domain/scheduler'
import type { Deck, Grade, LearnerNote, ReviewState, SavedItem, Skill } from '../domain/types'
import type { AppDb } from './db'

// The operations the UI will call. Each runs in one transaction, so a save and
// its review cards are written together or not at all.

// Skills practised for an item saved outside a deck (e.g. from a lesson).
export const defaultSkills: Skill[] = ['meaning', 'listening']

const addMissingReviewStates = async (
  db: AppDb,
  learnerId: string,
  itemIds: string[],
  skills: Skill[],
  scheduler: Scheduler,
  now: Date,
) => {
  const existing = await db.reviewStates.where('learnerId').equals(learnerId).toArray()
  const added = missingReviewStates(existing, learnerId, itemIds, skills, scheduler, now)
  await db.reviewStates.bulkAdd(added)
}

// Saving again keeps the first source context and merges tags.
export const saveItem = (
  db: AppDb,
  item: SavedItem,
  scheduler: Scheduler,
  now: Date,
  skills: Skill[] = defaultSkills,
) =>
  db.transaction('rw', db.savedItems, db.reviewStates, async () => {
    const previous = await db.savedItems.get([item.learnerId, item.itemId])
    await db.savedItems.put(
      previous
        ? { ...previous, tags: [...new Set([...previous.tags, ...item.tags])] }
        : item,
    )
    await addMissingReviewStates(db, item.learnerId, [item.itemId], skills, scheduler, now)
  })

export const putNote = (db: AppDb, note: LearnerNote) => db.notes.put(note)

export const getNotesForItem = (db: AppDb, learnerId: string, itemId: string) =>
  db.notes.where('[learnerId+itemId]').equals([learnerId, itemId]).toArray()

// Saving a deck makes sure every item has a review card for each deck skill.
// Removing an item from a deck keeps its review history.
export const saveDeck = (db: AppDb, deck: Deck, scheduler: Scheduler, now: Date) =>
  db.transaction('rw', db.decks, db.reviewStates, async () => {
    await db.decks.put(deck)
    await addMissingReviewStates(db, deck.learnerId, deck.itemIds, deck.skills, scheduler, now)
  })

export const loadDueReviews = async (
  db: AppDb,
  learnerId: string,
  now: Date,
  filter?: { itemIds?: string[]; skills?: Skill[] },
): Promise<ReviewState[]> => {
  const due = await db.reviewStates
    .where('[learnerId+due]')
    .between([learnerId, ''], [learnerId, now.toISOString()], true, true)
    .toArray()
  return getDueReviews(due, now, filter)
}

export const recordReview = (
  db: AppDb,
  key: { learnerId: string; itemId: string; skill: Skill },
  grade: Grade,
  scheduler: Scheduler,
  now: Date,
) =>
  db.transaction('rw', db.reviewStates, db.reviewLogs, async () => {
    const state = await db.reviewStates.get([key.learnerId, key.itemId, key.skill])
    if (!state) throw new Error(`No review card for ${key.itemId} (${key.skill})`)
    const result = applyReview(state, grade, scheduler, now)
    await db.reviewStates.put(result.state)
    await db.reviewLogs.add(result.log)
    return result.state
  })

// Makes every review card use `scheduler`, replaying the learner's answer
// history for cards made by another scheduler (after switching in
// Settings, or restoring an older backup). Returns how many changed.
export const moveAllToScheduler = (db: AppDb, learnerId: string, scheduler: Scheduler) =>
  db.transaction('rw', db.reviewStates, db.reviewLogs, async () => {
    const states = await db.reviewStates.where('learnerId').equals(learnerId).toArray()
    const other = states.filter((s) => s.schedulerId !== scheduler.id)
    if (other.length === 0) return 0
    const logs = await db.reviewLogs.where('learnerId').equals(learnerId).toArray()
    await db.reviewStates.bulkPut(rescheduleFromHistory(other, logs, scheduler))
    return other.length
  })
