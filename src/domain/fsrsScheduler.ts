// FSRS ("Free Spaced Repetition Scheduler", the algorithm Anki offers) via
// ts-fsrs (MIT; its srs-kit dependency is BSD-3-Clause). It predicts when
// you're about to forget each card from your own answers, instead of
// following fixed steps.
//
// Uses ts-fsrs 6's DefaultScheduler (FSRS-7 by default). Its card holds
// Date fields; stored data must survive JSON backups, so dates are kept as
// ISO strings and turned back into Dates before each review (the library
// rejects strings: "Expected valid Date fields", found while probing).

import { DefaultScheduler, Rating } from 'ts-fsrs'
import type { Scheduler } from './scheduler'
import type { Grade } from './types'

export const fsrsSchedulerId = 'fsrs-v1'

const ratings: Record<Grade, typeof Rating.Again | typeof Rating.Hard | typeof Rating.Good | typeof Rating.Easy> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

type StoredCard = Record<string, unknown> & { dueAt: string; lastReviewAt: string | null }

const toStored = (card: Record<string, unknown>): StoredCard => {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(card)) out[k] = v instanceof Date ? v.toISOString() : v
  return out as StoredCard
}

const fromStored = (data: StoredCard) => ({
  ...data,
  dueAt: new Date(data.dueAt),
  lastReviewAt: data.lastReviewAt ? new Date(data.lastReviewAt) : null,
})

// Async because ts-fsrs builds its scheduler asynchronously; the app
// creates it once at startup.
export const createFsrsScheduler = async (): Promise<Scheduler> => {
  const fsrs = await DefaultScheduler()
  return {
    id: fsrsSchedulerId,
    initial: (now) => {
      const card = fsrs.newCard({ now }) as unknown as Record<string, unknown>
      return { due: now, data: toStored(card) }
    },
    next: (data, grade, now) => {
      const card = fromStored(data as StoredCard)
      const { card: next } = fsrs.review({ card: card as never, now, grade: ratings[grade] })
      const stored = toStored(next as unknown as Record<string, unknown>)
      return { due: new Date(stored.dueAt), data: stored }
    },
  }
}
