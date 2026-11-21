import { describe, expect, it } from 'vitest'
import type { Backup } from '../storage/backup'
import { backupFileName, describeBackup, formatInterval } from './format'
import { pickJapaneseVoice } from './speech'

describe('formatInterval', () => {
  it('uses minutes, hours or days', () => {
    expect(formatInterval(10 * 60_000)).toBe('10 min')
    expect(formatInterval(5 * 60 * 60_000)).toBe('5 h')
    expect(formatInterval(3 * 24 * 60 * 60_000)).toBe('3 d')
  })
})

describe('describeBackup', () => {
  it('counts each kind of record with correct plurals', () => {
    const backup = {
      savedItems: [{}, {}], notes: [{}], decks: [], reviewStates: [{}, {}, {}], reviewLogs: [{}],
      kanaQuizAttempts: [{}, {}],
      learnerCards: [{}],
    } as unknown as Backup
    expect(describeBackup(backup)).toBe(
      '2 saved words, 1 note, 0 decks, 3 review cards, 1 past answer, 2 kana quiz answers, 1 own card',
    )
  })
})

describe('backupFileName', () => {
  it('uses the local date', () => {
    expect(backupFileName(new Date(2026, 9, 3))).toBe('jpn-app-backup-2026-10-03.json')
  })
})

describe('pickJapaneseVoice', () => {
  it('prefers an on-device Japanese voice, accepts ja_JP spelling, ignores others', () => {
    const voices = [
      { name: 'en', lang: 'en-US', localService: true },
      { name: 'ja-net', lang: 'ja-JP', localService: false },
      { name: 'ja-local', lang: 'ja_JP', localService: true },
    ]
    expect(pickJapaneseVoice(voices)?.name).toBe('ja-local')
    expect(pickJapaneseVoice(voices.slice(0, 2))?.name).toBe('ja-net')
    expect(pickJapaneseVoice(voices.slice(0, 1))).toBeUndefined()
  })
})
