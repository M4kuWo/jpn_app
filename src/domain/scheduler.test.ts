import { describe, expect, it } from 'vitest'
import { ladderDays, ladderScheduler, retryMinutes } from './scheduler'

const now = new Date('2026-10-13T09:00:00Z')
const dayMs = 24 * 60 * 60 * 1000
const daysAfter = (from: Date, to: Date) => (to.getTime() - from.getTime()) / dayMs

describe('ladderScheduler', () => {
  it('makes a new item due immediately', () => {
    expect(ladderScheduler.initial(now).due).toEqual(now)
  })

  it('grows the interval with each "good" answer', () => {
    let data = ladderScheduler.initial(now).data
    const intervals: number[] = []
    for (let i = 0; i < 4; i++) {
      const result = ladderScheduler.next(data, 'good', now)
      intervals.push(daysAfter(now, result.due))
      data = result.data
    }
    expect(intervals).toEqual([1, 3, 7, 16])
  })

  it('skips a step on "easy" and repeats the interval on "hard"', () => {
    const first = ladderScheduler.next(ladderScheduler.initial(now).data, 'good', now) // 1 day
    expect(daysAfter(now, ladderScheduler.next(first.data, 'easy', now).due)).toBe(7)
    expect(daysAfter(now, ladderScheduler.next(first.data, 'hard', now).due)).toBe(1)
  })

  it('resets on "again": short retry, then starts the ladder over', () => {
    let data = ladderScheduler.initial(now).data
    for (let i = 0; i < 3; i++) data = ladderScheduler.next(data, 'good', now).data // at 7 days
    const failed = ladderScheduler.next(data, 'again', now)
    expect(failed.due.getTime() - now.getTime()).toBe(retryMinutes * 60 * 1000)
    expect(daysAfter(now, ladderScheduler.next(failed.data, 'good', now).due)).toBe(1)
  })

  it('stops growing at the last rung', () => {
    let data = ladderScheduler.initial(now).data
    for (let i = 0; i < 20; i++) data = ladderScheduler.next(data, 'easy', now).data
    const last = ladderDays[ladderDays.length - 1]
    expect(daysAfter(now, ladderScheduler.next(data, 'good', now).due)).toBe(last)
  })
})
