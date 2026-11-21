import type {
  Deck,
  ItemContext,
  KanaQuizAttempt,
  KnownWord,
  ReadingText,
  Learner,
  LearnerCard,
  LearnerNote,
  ReviewLog,
  ReviewState,
  SavedItem,
} from '../domain/types'
import type { AppDb } from './db'

// A backup is plain JSON holding one learner's own data: profile, saved items,
// notes, decks, review cards, review history and kana quiz history. App
// content is not included; items are referenced by id.
//
// Version history: 1 (2026-10-30) had no kana quiz history; 2 (2026-11-20)
// adds `kanaQuizAttempts`; 3 (2026-11-21) adds `learnerCards`; 4
// (2026-11-21) adds the reading helper's `readingTexts`, `itemContexts` and
// `knownWords`. Older files still import, with the newer lists empty.

export const backupFormat = 'jpn-app-backup'
export const backupVersion = 4

export type Backup = {
  format: typeof backupFormat
  version: typeof backupVersion
  exportedAt: string
  learner: Learner
  savedItems: SavedItem[]
  notes: LearnerNote[]
  decks: Deck[]
  reviewStates: ReviewState[]
  reviewLogs: ReviewLog[]
  kanaQuizAttempts: KanaQuizAttempt[]
  learnerCards: LearnerCard[]
  readingTexts: ReadingText[]
  itemContexts: ItemContext[]
  knownWords: KnownWord[]
}

export const exportLearnerData = async (
  db: AppDb,
  learnerId: string,
  now: Date,
): Promise<Backup> =>
  db.transaction(
    'r',
    [
      db.learners, db.savedItems, db.notes, db.decks, db.reviewStates, db.reviewLogs, db.kanaQuizAttempts, db.learnerCards,
      db.readingTexts, db.itemContexts, db.knownWords,
    ],
    async () => {
      const learner = await db.learners.get(learnerId)
      if (!learner) throw new Error(`No learner with id "${learnerId}"`)
      const logs = await db.reviewLogs.where('learnerId').equals(learnerId).sortBy('id')
      const attempts = await db.kanaQuizAttempts.where('learnerId').equals(learnerId).sortBy('id')
      return {
        format: backupFormat,
        version: backupVersion,
        exportedAt: now.toISOString(),
        learner,
        savedItems: await db.savedItems.where('learnerId').equals(learnerId).toArray(),
        notes: await db.notes.where('learnerId').equals(learnerId).toArray(),
        decks: await db.decks.where('learnerId').equals(learnerId).toArray(),
        reviewStates: await db.reviewStates.where('learnerId').equals(learnerId).toArray(),
        reviewLogs: logs.map(({ id: _id, ...log }) => log), // ids are local to this device
        kanaQuizAttempts: attempts.map(({ id: _id, ...a }) => a),
        learnerCards: await db.learnerCards.where('learnerId').equals(learnerId).toArray(),
        readingTexts: await db.readingTexts.where('learnerId').equals(learnerId).toArray(),
        itemContexts: await db.itemContexts.where('learnerId').equals(learnerId).toArray(),
        knownWords: await db.knownWords.where('learnerId').equals(learnerId).toArray(),
      }
    },
  )

// ---- Validation: never trust a file just because it parses as JSON ----

const fail = (message: string): never => {
  throw new Error(`Invalid backup: ${message}`)
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const requireStrings = (v: Record<string, unknown>, keys: string[], where: string) => {
  for (const key of keys) {
    if (typeof v[key] !== 'string') fail(`${where} is missing text field "${key}"`)
  }
}

const requireList = (backup: Record<string, unknown>, key: string, stringKeys: string[]) => {
  const list = backup[key]
  if (!Array.isArray(list)) return fail(`"${key}" must be a list`)
  list.forEach((entry, i) => {
    if (!isRecord(entry)) return fail(`${key}[${i}] must be an object`)
    requireStrings(entry, stringKeys, `${key}[${i}]`)
  })
  return list as Record<string, unknown>[]
}

// Checks shape and ownership, not every field. Throws a readable error.
export const parseBackup = (input: unknown): Backup => {
  const raw = typeof input === 'string' ? (JSON.parse(input) as unknown) : input
  if (!isRecord(raw)) return fail('not a JSON object')
  if (raw.format !== backupFormat) fail('this is not a backup from this app')
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3 && raw.version !== backupVersion) {
    fail(`unsupported version ${String(raw.version)}`)
  }
  // Older versions lack the newer lists: upgrade a copy, never the caller's object.
  const version = raw.version as number
  const data =
    version === backupVersion
      ? raw
      : {
          ...raw,
          version: backupVersion,
          kanaQuizAttempts: version === 1 ? [] : raw.kanaQuizAttempts,
          learnerCards: version <= 2 ? [] : raw.learnerCards,
          readingTexts: [],
          itemContexts: [],
          knownWords: [],
        }
  if (!isRecord(data.learner)) return fail('missing learner')
  requireStrings(data.learner, ['id', 'goal', 'level'], 'learner')
  const learnerId = data.learner.id as string

  const lists = [
    requireList(data, 'savedItems', ['learnerId', 'itemId', 'savedAt']),
    requireList(data, 'notes', ['id', 'learnerId', 'itemId', 'kind', 'text']),
    requireList(data, 'decks', ['id', 'learnerId', 'name']),
    requireList(data, 'reviewStates', ['learnerId', 'itemId', 'skill', 'due', 'schedulerId']),
    requireList(data, 'reviewLogs', ['learnerId', 'itemId', 'skill', 'reviewedAt', 'grade']),
    requireList(data, 'kanaQuizAttempts', ['learnerId', 'kanaId', 'script', 'questionType', 'answeredAt']),
    requireList(data, 'learnerCards', ['id', 'learnerId', 'homeDeckId', 'createdAt']),
    requireList(data, 'readingTexts', ['id', 'learnerId', 'text', 'createdAt']),
    requireList(data, 'itemContexts', ['id', 'learnerId', 'itemId', 'sentence']),
    requireList(data, 'knownWords', ['learnerId', 'itemId', 'markedAt']),
  ]
  // Every record must belong to the learner in the file.
  for (const list of lists) {
    if (list.some((entry) => entry.learnerId !== learnerId)) {
      fail('contains records for a different learner')
    }
  }
  return data as Backup
}

// Restores a backup by REPLACING everything stored for that learner. There is
// no merging yet (that comes with sync), so the UI must warn before calling it.
export const importLearnerData = async (db: AppDb, input: unknown): Promise<Backup> => {
  const backup = parseBackup(input)
  const learnerId = backup.learner.id
  await db.transaction(
    'rw',
    [
      db.learners, db.savedItems, db.notes, db.decks, db.reviewStates, db.reviewLogs, db.kanaQuizAttempts, db.learnerCards,
      db.readingTexts, db.itemContexts, db.knownWords,
    ],
    async () => {
      const tables = [
        db.savedItems, db.notes, db.decks, db.reviewStates, db.reviewLogs, db.kanaQuizAttempts, db.learnerCards,
        db.readingTexts, db.itemContexts, db.knownWords,
      ]
      for (const table of tables) {
        await table.where('learnerId').equals(learnerId).delete()
      }
      await db.learners.put(backup.learner)
      await db.savedItems.bulkAdd(backup.savedItems)
      await db.notes.bulkAdd(backup.notes)
      await db.decks.bulkAdd(backup.decks)
      await db.reviewStates.bulkAdd(backup.reviewStates)
      await db.reviewLogs.bulkAdd(backup.reviewLogs)
      await db.kanaQuizAttempts.bulkAdd(backup.kanaQuizAttempts)
      await db.learnerCards.bulkAdd(backup.learnerCards)
      await db.readingTexts.bulkAdd(backup.readingTexts)
      await db.itemContexts.bulkAdd(backup.itemContexts)
      await db.knownWords.bulkAdd(backup.knownWords)
    },
  )
  return backup
}
