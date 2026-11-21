import { beforeAll, describe, expect, it } from 'vitest'
import { autoMode } from './answers'
import { createFsrsScheduler, fsrsSchedulerId } from './fsrsScheduler'
import { rescheduleFromHistory } from './rescheduleFromHistory'
import { ladderScheduler, type Scheduler } from './scheduler'
import type { ReviewLog, ReviewState } from './types'

let fsrs: Scheduler
beforeAll(async () => {
  fsrs = await createFsrsScheduler()
})

const t0 = new Date('2026-11-21T09:00:00Z')
const days = (d: Date, from = t0) => (d.getTime() - from.getTime()) / 86_400_000

describe('FSRS scheduler', () => {
  it('a new card is due now; "good" pushes it days out; "again" brings it back within a day', () => {
    const first = fsrs.initial(t0)
    expect(first.due).toEqual(t0)
    const good = fsrs.next(first.data, 'good', t0)
    expect(days(good.due)).toBeGreaterThan(1)
    const again = fsrs.next(good.data, 'again', good.due)
    expect(days(again.due, good.due)).toBeLessThan(1)
  })

  it('easy waits longer than good, good longer than hard', () => {
    const start = fsrs.initial(t0).data
    const after = (g: 'hard' | 'good' | 'easy') => fsrs.next(start, g, t0).due.getTime()
    expect(after('easy')).toBeGreaterThan(after('good'))
    expect(after('good')).toBeGreaterThan(after('hard'))
  })

  it('its data survives a JSON round trip (backups) and keeps working', () => {
    const good = fsrs.next(fsrs.initial(t0).data, 'good', t0)
    const restored = JSON.parse(JSON.stringify(good.data))
    expect(fsrs.next(restored, 'good', good.due).due.getTime()).toBeGreaterThan(good.due.getTime())
  })

  it('automatic answer mode reads FSRS data: typing once in review', () => {
    expect(autoMode(fsrs.initial(t0).data)).toBe('choice')
    expect(autoMode(fsrs.next(fsrs.initial(t0).data, 'good', t0).data)).toBe('typed')
  })
})

describe('switching schedulers by replaying history', () => {
  const state = (itemId: string, due: string): ReviewState => ({
    learnerId: 'l', itemId, skill: 'meaning', due, schedulerId: 'ladder-v1', schedulerData: { step: -1 },
  })
  const log = (itemId: string, reviewedAt: string, grade: ReviewLog['grade']): ReviewLog => ({
    learnerId: 'l', itemId, skill: 'meaning', reviewedAt, grade,
  })

  it('replays each card\'s answers, and keeps unanswered cards\' due dates', () => {
    const states = [state('a', '2026-11-25T09:00:00.000Z'), state('b', '2026-11-30T00:00:00.000Z')]
    const logs = [
      log('a', '2026-11-22T09:00:00.000Z', 'good'), // out of order on purpose
      log('a', '2026-11-21T09:00:00.000Z', 'again'),
    ]
    const [a, b] = rescheduleFromHistory(states, logs, fsrs)
    expect(a!.schedulerId).toBe(fsrsSchedulerId)
    // Same as answering again, then good, under FSRS:
    const s1 = fsrs.next(fsrs.initial(new Date('2026-11-21T09:00:00Z')).data, 'again', new Date('2026-11-21T09:00:00Z'))
    const s2 = fsrs.next(s1.data, 'good', new Date('2026-11-22T09:00:00Z'))
    expect(a!.due).toBe(s2.due.toISOString())
    expect(b).toMatchObject({ schedulerId: fsrsSchedulerId, due: '2026-11-30T00:00:00.000Z' })
  })

  it('works back to the simple ladder too', () => {
    const [a] = rescheduleFromHistory(
      [{ ...state('a', 'x'), schedulerId: fsrsSchedulerId }],
      [log('a', '2026-11-21T09:00:00.000Z', 'good')],
      ladderScheduler,
    )
    expect(a).toMatchObject({ schedulerId: 'ladder-v1', schedulerData: { step: 0 }, due: '2026-11-22T09:00:00.000Z' })
  })
})
