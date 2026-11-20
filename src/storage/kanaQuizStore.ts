import type { KanaQuizAttempt } from '../domain/types'
import type { AppDb } from './db'

// Kana quiz history: append one row per answer; read all of a learner's rows
// to compute stats (a few thousand small rows at most, fine to load whole).

// Returns the new row's id (auto-numbered, so always set).
export const recordKanaAttempt = (db: AppDb, attempt: KanaQuizAttempt) =>
  db.kanaQuizAttempts.add(attempt) as Promise<number>

// The learner marked a wrong typed answer as a typo: the stored row is
// changed to correct, and flagged so the change stays visible.
export const overrideKanaAttempt = (db: AppDb, id: number) =>
  db.kanaQuizAttempts.update(id, { correct: true, overridden: true })

export const loadKanaAttempts = async (db: AppDb, learnerId: string): Promise<KanaQuizAttempt[]> =>
  (await db.kanaQuizAttempts.where('learnerId').equals(learnerId).sortBy('id')).map(
    ({ id: _id, ...a }) => a,
  )

// Deletion control for the learner's practice history.
export const clearKanaAttempts = (db: AppDb, learnerId: string) =>
  db.kanaQuizAttempts.where('learnerId').equals(learnerId).delete()
