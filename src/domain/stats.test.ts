import { describe, expect, it } from 'vitest'
import { computeStats, dayKey } from './stats'
import type { ReviewLog, ReviewState } from './types'

// Local-time dates so day boundaries match the learner's calendar.
const at = (day: number, hour = 10) => new Date(2026, 10, day, hour)
const now = at(21)

const state = (itemId: string, due: Date, skill: ReviewState['skill'] = 'meaning'): ReviewState => ({
  learnerId: 'l', itemId, skill, due: due.toISOString(), schedulerId: 'x', schedulerData: null,
})
const log = (itemId: string, when: Date, grade: ReviewLog['grade'], skill: ReviewLog['skill'] = 'meaning'): ReviewLog => ({
  learnerId: 'l', itemId, skill, reviewedAt: when.toISOString(), grade,
})

const states = [
  state('new', at(21, 9)), // never answered
  state('learning', at(24)), // last answer day 20 → 4-day interval
  state('mature', at(13 + 30)), // last answer day 13 → 30-day interval
  state('learning', at(25), 'listening'),
]
const logs = [
  log('mature', at(1), 'good'),
  log('mature', at(13), 'good'),
  log('learning', at(19), 'again'),
  log('learning', at(20), 'good'),
  log('learning', at(21, 8), 'good', 'listening'),
]

describe('stats', () => {
  const stats = computeStats(states, logs, now)

  it('sorts cards into new, learning and mature (21+ days)', () => {
    expect(stats.cards).toEqual({ new: 1, learning: 2, mature: 1 })
  })

  it('counts due cards and today\'s answers', () => {
    expect(stats.dueNow).toBe(1)
    expect(stats.reviewedToday).toBe(1)
  })

  it('recall only counts answers to cards seen before, in the last 30 days', () => {
    // mature day 13 (good) and learning day 20 (good); the first answers don't count.
    expect(stats.recall30).toEqual({ right: 2, total: 2 })
  })

  it('heatmap: 12 weeks of days ending today, with counts', () => {
    expect(stats.heatmap).toHaveLength(84)
    expect(stats.heatmap.at(-1)).toEqual({ day: dayKey(now), count: 1 })
    expect(stats.heatmap.find((d) => d.day === dayKey(at(19)))?.count).toBe(1)
    expect(stats.heatmap.reduce((n, d) => n + d.count, 0)).toBe(5)
  })

  it('forecast: due today (including overdue) and each of the next 6 days', () => {
    expect(stats.forecast.map((d) => d.count)).toEqual([1, 0, 0, 1, 1, 0, 0])
  })

  it('filters by a deck\'s items and skills', () => {
    const deck = computeStats(states, logs, now, { itemIds: ['learning'], skills: ['meaning'] })
    expect(deck.cards).toEqual({ new: 0, learning: 1, mature: 0 })
    expect(deck.reviewedToday).toBe(0)
  })

  it('no answers yet means no recall figure rather than 0%', () => {
    expect(computeStats([state('a', now)], [], now).recall30).toBeNull()
  })
})
