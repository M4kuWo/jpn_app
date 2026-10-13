import type { Grade } from './types'

// The rest of the app only talks to this interface, so the simple scheduler
// below can be swapped for a stronger one (e.g. FSRS) without other changes.
export type Scheduler = {
  id: string
  initial: (now: Date) => { due: Date; data: unknown }
  next: (data: unknown, grade: Grade, now: Date) => { due: Date; data: unknown }
}

const minuteMs = 60 * 1000
const dayMs = 24 * 60 * minuteMs

// Days to wait after each successful step. Deliberately simple and readable.
export const ladderDays = [1, 3, 7, 16, 35, 75, 150]

// After "again", show the card once more later in the same session.
export const retryMinutes = 10

// step = index into ladderDays of the last interval used; -1 = new or just failed.
type LadderData = { step: number }

const readStep = (data: unknown): number => {
  const step = (data as LadderData | undefined)?.step
  return typeof step === 'number' ? step : -1
}

const clampStep = (step: number) => Math.min(Math.max(step, 0), ladderDays.length - 1)

const stepDelta: Record<Exclude<Grade, 'again'>, number> = {
  hard: 0, // repeat the same interval
  good: 1,
  easy: 2,
}

export const ladderScheduler: Scheduler = {
  id: 'ladder-v1',

  // A newly added item is due straight away.
  initial: (now) => ({ due: now, data: { step: -1 } satisfies LadderData }),

  next: (data, grade, now) => {
    if (grade === 'again') {
      return {
        due: new Date(now.getTime() + retryMinutes * minuteMs),
        data: { step: -1 } satisfies LadderData,
      }
    }
    const step = clampStep(readStep(data) + stepDelta[grade])
    return {
      due: new Date(now.getTime() + (ladderDays[step] ?? 1) * dayMs),
      data: { step } satisfies LadderData,
    }
  },
}
