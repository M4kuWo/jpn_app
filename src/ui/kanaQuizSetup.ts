import { allKana, basicChart, type KanaScript } from '../domain/kana'
import type { QuizFocus, QuizItem } from '../domain/kanaQuiz'
import type { KanaQuestionType } from '../domain/types'

// What the learner picks on the quiz setup screen.
export type ScriptChoice = KanaScript | 'both'

export type QuizSetup = {
  script: ScriptChoice
  rows: string[] // basic chart row keys ('a', 'k', ...) plus 'dakuten' and 'combo'
  types: KanaQuestionType[]
  length: number
  focus: QuizFocus
}

export const basicRowKeys = basicChart.map((r) => r.row)

export const defaultSetup: QuizSetup = {
  script: 'hiragana',
  rows: ['a', 'k', 's'],
  types: ['kanaToRomaji', 'romajiToKana'],
  length: 10,
  focus: 'all',
}

export const questionTypeLabels: Record<KanaQuestionType, string> = {
  kanaToRomaji: 'See kana, pick romaji',
  romajiToKana: 'See romaji, pick kana',
  typeRomaji: 'See kana, type romaji',
  listening: 'Hear it, pick kana',
  writeKana: 'See romaji, write kana',
}

export const itemsFor = (setup: Pick<QuizSetup, 'script' | 'rows'>): QuizItem[] => {
  const scripts: KanaScript[] = setup.script === 'both' ? ['hiragana', 'katakana'] : [setup.script]
  const rows = new Set(setup.rows)
  const kana = allKana.filter((k) =>
    k.group === 'basic' ? rows.has(k.row) : rows.has(k.group),
  )
  return scripts.flatMap((script) => kana.map((k) => ({ kanaId: k.id, script })))
}

// The last setup is remembered on this device (a convenience only: if
// storage is unavailable the defaults are used).
const storageKey = 'kanaQuizSetup'

export const loadSetup = (): QuizSetup => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Partial<QuizSetup> | null
    if (!saved) return defaultSetup
    const merged = { ...defaultSetup, ...saved }
    return Array.isArray(merged.rows) && Array.isArray(merged.types) ? merged : defaultSetup
  } catch {
    return defaultSetup
  }
}

export const saveSetup = (setup: QuizSetup) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(setup))
  } catch {
    // Private mode or storage blocked: nothing to do.
  }
}
