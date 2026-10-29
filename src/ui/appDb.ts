import { ladderScheduler } from '../domain/scheduler'
import type { Learner } from '../domain/types'
import { createDb, requestPersistentStorage } from '../storage/db'

// The one database the running app uses (tests create their own).
export const appDb = createDb()
export const scheduler = ladderScheduler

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
