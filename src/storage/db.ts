import Dexie, { type EntityTable } from 'dexie'
import type {
  Deck,
  ItemContext,
  KanaQuizAttempt,
  KnownWord,
  ReadingText,
  Learner,
  LearnerCard,
  LearnerNote,
  ReviewLog,
  ReviewState,
  SavedItem,
} from '../domain/types'

// IndexedDB is the browser's built-in database; Dexie is a thin, typed wrapper
// around it. Everything here is learner-owned data. App content (lessons,
// dictionary) is shipped with the app and stored separately later.

// The log table adds an auto-numbered id; the domain type doesn't need one.
export type StoredReviewLog = ReviewLog & { id?: number }
export type StoredKanaQuizAttempt = KanaQuizAttempt & { id?: number }

export type AppDb = Dexie & {
  learners: EntityTable<Learner, 'id'>
  savedItems: Dexie.Table<SavedItem, [string, string]>
  notes: EntityTable<LearnerNote, 'id'>
  decks: EntityTable<Deck, 'id'>
  reviewStates: Dexie.Table<ReviewState, [string, string, string]>
  reviewLogs: EntityTable<StoredReviewLog, 'id'>
  kanaQuizAttempts: EntityTable<StoredKanaQuizAttempt, 'id'>
  learnerCards: EntityTable<LearnerCard, 'id'>
  readingTexts: EntityTable<ReadingText, 'id'>
  itemContexts: EntityTable<ItemContext, 'id'>
  knownWords: Dexie.Table<KnownWord, [string, string]>
}

export const defaultDbName = 'jpn-app'

// Schema notes: the first entry is the primary key, the rest are indexes.
// [a+b] is a compound key. Never edit a released version; add a new one.
export const createDb = (name = defaultDbName): AppDb => {
  const db = new Dexie(name) as AppDb
  db.version(1).stores({
    learners: 'id',
    savedItems: '[learnerId+itemId], learnerId',
    notes: 'id, learnerId, [learnerId+itemId]',
    decks: 'id, learnerId',
    reviewStates: '[learnerId+itemId+skill], learnerId, [learnerId+due]',
    reviewLogs: '++id, learnerId, [learnerId+itemId]',
  })
  // 2026-11-20: kana quiz practice history (T1b). Only adds a table.
  db.version(2).stores({
    kanaQuizAttempts: '++id, learnerId',
  })
  // 2026-11-21: the learner's own flashcards (T3a). Only adds a table.
  db.version(3).stores({
    learnerCards: 'id, learnerId, homeDeckId',
  })
  // 2026-11-21: reading helper (T4): pasted texts, sentences attached to
  // items, words marked as known. Only adds tables.
  db.version(4).stores({
    readingTexts: 'id, learnerId',
    itemContexts: 'id, learnerId, [learnerId+itemId]',
    knownWords: '[learnerId+itemId], learnerId',
  })
  return db
}

// Asks the browser not to clear our data when the device is low on space.
// Android Chrome usually grants this for installed apps. Returns false where
// unsupported; the app keeps working either way.
export const requestPersistentStorage = async (): Promise<boolean> => {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false
  return navigator.storage.persist()
}
