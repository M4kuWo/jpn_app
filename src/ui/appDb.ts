import { createFsrsScheduler } from '../domain/fsrsScheduler'
import { ladderScheduler, type Scheduler } from '../domain/scheduler'
import type { Learner, SchedulingChoice } from '../domain/types'
import { createDb, requestPersistentStorage } from '../storage/db'
import { moveAllToScheduler } from '../storage/learnerStore'

// The one database the running app uses (tests create their own).
export const appDb = createDb()

// The active scheduler. `export let` is a live binding: modules that import
// it see the new value after activateScheduler.
export let scheduler: Scheduler = ladderScheduler

// Switches the active scheduler and moves every review card to it by
// replaying the answer history (a no-op when nothing needs moving).
export const activateScheduler = async (choice: SchedulingChoice | undefined, learnerId: string) => {
  scheduler = choice === 'fsrs' ? await createFsrsScheduler() : ladderScheduler
  return moveAllToScheduler(appDb, learnerId, scheduler)
}

// Until onboarding exists, everyone on this device is one local learner.
export const localLearnerId = 'local'

const defaultLearner: Learner = {
  id: localLearnerId,
  goal: 'travel',
  level: 'beginner-1',
  dailyReviewTarget: 20,
  display: { script: 'kanjiFurigana', romaji: false },
}

export const ensureLocalLearner = async () => {
  const existing = await appDb.learners.get(localLearnerId)
  if (!existing) await appDb.learners.put(defaultLearner)
  void requestPersistentStorage()
}

// crypto.randomUUID only exists on HTTPS or localhost. Opening the dev server
// from a phone over Wi-Fi is plain HTTP, so fall back to a random string.
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
