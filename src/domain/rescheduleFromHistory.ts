// Moving review cards to another scheduler by replaying the learner's real
// answer history (the review log is append-only for exactly this reason).

import type { Scheduler } from './scheduler'
import type { ReviewLog, ReviewState } from './types'

const key = (x: { itemId: string; skill: string }) => `${x.itemId}:${x.skill}`

// Each state gets the target scheduler's data as if every past answer had
// been given under it. Cards never answered keep their due date.
export const rescheduleFromHistory = (states: ReviewState[], logs: ReviewLog[], target: Scheduler): ReviewState[] => {
  const byCard = new Map<string, ReviewLog[]>()
  for (const log of logs) byCard.set(key(log), [...(byCard.get(key(log)) ?? []), log])
  return states.map((state) => {
    const history = (byCard.get(key(state)) ?? []).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))
    if (history.length === 0) {
      return { ...state, schedulerId: target.id, schedulerData: target.initial(new Date(state.due)).data }
    }
    let { data } = target.initial(new Date(history[0]!.reviewedAt))
    let due = new Date(history[0]!.reviewedAt)
    for (const log of history) {
      const next = target.next(data, log.grade, new Date(log.reviewedAt))
      data = next.data
      due = next.due
    }
    return { ...state, schedulerId: target.id, schedulerData: data, due: due.toISOString() }
  })
}
