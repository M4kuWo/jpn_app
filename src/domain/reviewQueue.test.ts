import { describe, expect, it } from 'vitest'
import { applyReview, getDueReviews, missingReviewStates } from './reviewQueue'
import { ladderScheduler } from './scheduler'
import type { ReviewState } from './types'

const now = new Date('2026-10-13T09:00:00Z')
const later = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000)

describe('single review queue', () => {
  it('keeps one row per item and skill when a word is saved and then added to a deck', () => {
    // Saved from the café lesson, practising meaning + listening
    let states: ReviewState[] = missingReviewStates(
      [], 'learner-1', ['vocab-coffee'], ['meaning', 'listening'], ladderScheduler, now,
    )
    // Later added to a deck that practises meaning + production
    states = [
      ...states,
      ...missingReviewStates(
        states, 'learner-1', ['vocab-coffee'], ['meaning', 'production'], ladderScheduler, now,
      ),
    ]
    expect(states.map((s) => s.skill).sort()).toEqual(['listening', 'meaning', 'production'])
  })

  it('does not merge rows of different learners', () => {
    const first = missingReviewStates([], 'learner-1', ['vocab-coffee'], ['meaning'], ladderScheduler, now)
    const second = missingReviewStates(first, 'learner-2', ['vocab-coffee'], ['meaning'], ladderScheduler, now)
    expect(second).toHaveLength(1)
  })

  it('returns only due rows, oldest first, optionally filtered like a deck', () => {
    const states = missingReviewStates(
      [], 'learner-1', ['vocab-a', 'vocab-b', 'vocab-c'], ['meaning'], ladderScheduler, now,
    )
    const [a, b, c] = states as [ReviewState, ReviewState, ReviewState]
    const mixed = [
      { ...a, due: later(2).toISOString() },
      { ...b, due: later(-1).toISOString() },
      { ...c, due: now.toISOString() },
    ]
    expect(getDueReviews(mixed, now).map((s) => s.itemId)).toEqual(['vocab-b', 'vocab-c'])
    expect(getDueReviews(mixed, now, { itemIds: ['vocab-c'] }).map((s) => s.itemId)).toEqual(['vocab-c'])
  })

  it('applies an answer: moves the due date and produces a log entry', () => {
    const [state] = missingReviewStates([], 'learner-1', ['vocab-coffee'], ['meaning'], ladderScheduler, now)
    const { state: updated, log } = applyReview(state!, 'good', ladderScheduler, now)
    expect(updated.due).toBe(later(1).toISOString())
    expect(log).toEqual({
      learnerId: 'learner-1', itemId: 'vocab-coffee', skill: 'meaning',
      reviewedAt: now.toISOString(), grade: 'good',
    })
    expect(getDueReviews([updated], now)).toHaveLength(0)
    expect(getDueReviews([updated], later(1))).toHaveLength(1)
  })

  it('refuses to apply a different scheduler to existing state', () => {
    const [state] = missingReviewStates([], 'learner-1', ['vocab-coffee'], ['meaning'], ladderScheduler, now)
    const other = { ...ladderScheduler, id: 'fsrs-v1' }
    expect(() => applyReview(state!, 'good', other, now)).toThrow(/ladder-v1/)
  })
})
