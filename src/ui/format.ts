import type { Backup } from '../storage/backup'

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

// "10 min", "5 h", "3 d": shown on grade buttons so the schedule is visible.
export const formatInterval = (ms: number) => {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h`
  return `${Math.round(hours / 24)} d`
}

export const describeBackup = (backup: Backup) =>
  [
    plural(backup.savedItems.length, 'saved word'),
    plural(backup.notes.length, 'note'),
    plural(backup.decks.length, 'deck'),
    plural(backup.reviewStates.length, 'review card'),
    plural(backup.reviewLogs.length, 'past answer'),
    plural(backup.kanaQuizAttempts.length, 'kana quiz answer'),
    plural(backup.learnerCards.length, 'own card'),
  ].join(', ')

// jpn-app-backup-2026-10-30.json (local date, so it matches the user's calendar)
export const backupFileName = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `jpn-app-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}
