import type { Scheduler } from '../domain/scheduler'
import type { ItemContext, ReadingText } from '../domain/types'
import type { AppDb } from './db'
import { saveItem } from './learnerStore'

// Reading helper data (T4), all learner-owned: pasted texts, sentences
// attached to dictionary items, and words marked as known.

export const saveText = (db: AppDb, text: ReadingText) => db.readingTexts.put(text)

export const listTexts = async (db: AppDb, learnerId: string): Promise<ReadingText[]> =>
  (await db.readingTexts.where('learnerId').equals(learnerId).toArray()).sort((a, b) =>
    b.openedAt.localeCompare(a.openedAt),
  )

// Deleting a text keeps the sentences already attached to words (they are
// the learner's study material now); they just stop pointing at the text.
export const deleteText = (db: AppDb, learnerId: string, textId: string) =>
  db.transaction('rw', db.readingTexts, db.itemContexts, async () => {
    await db.readingTexts.delete(textId)
    await db.itemContexts
      .where('learnerId')
      .equals(learnerId)
      .filter((c) => c.textId === textId)
      .modify((c) => {
        delete c.textId
      })
  })

// A title for a pasted text: its first line, shortened.
export const titleFor = (text: string) => {
  const first = text.trim().split('\n')[0]?.trim() ?? ''
  return [...first].length > 30 ? `${[...first].slice(0, 30).join('')}…` : first
}

export const contextsForItem = async (db: AppDb, learnerId: string, itemId: string): Promise<ItemContext[]> =>
  (await db.itemContexts.where('[learnerId+itemId]').equals([learnerId, itemId]).toArray()).sort((a, b) =>
    a.addedAt.localeCompare(b.addedAt),
  )

export const deleteContext = (db: AppDb, id: string) => db.itemContexts.delete(id)

// Saves a word met while reading: one item in the review queue (saving
// again only adds the sentence), plus the sentence as its context. The
// same sentence is never attached twice.
export const saveWordWithSentence = (
  db: AppDb,
  context: Omit<ItemContext, 'id' | 'origin'> & { id: string },
  scheduler: Scheduler,
  now: Date,
) =>
  db.transaction('rw', [db.savedItems, db.reviewStates, db.itemContexts], async () => {
    await saveItem(
      db,
      {
        learnerId: context.learnerId,
        itemId: context.itemId,
        savedAt: now.toISOString(),
        tags: [],
        sourceContext: { type: 'reading', refId: context.textId ?? 'reading-helper' },
      },
      scheduler,
      now,
    )
    const existing = await contextsForItem(db, context.learnerId, context.itemId)
    if (existing.some((c) => c.sentence === context.sentence)) return false
    await db.itemContexts.add({ ...context, origin: 'learner' })
    return true
  })

export const markKnown = (db: AppDb, learnerId: string, itemId: string, now: Date) =>
  db.knownWords.put({ learnerId, itemId, markedAt: now.toISOString() })

export const unmarkKnown = (db: AppDb, learnerId: string, itemId: string) =>
  db.knownWords.delete([learnerId, itemId])

export const knownItemIds = async (db: AppDb, learnerId: string): Promise<Set<string>> =>
  new Set((await db.knownWords.where('learnerId').equals(learnerId).toArray()).map((k) => k.itemId))
