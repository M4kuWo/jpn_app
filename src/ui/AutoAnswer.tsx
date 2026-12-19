import { useEffect, useRef, useState } from 'react'
import { toKana } from 'wanakana'
import { answerKindFor, answerValue, checkTyped, typesKana } from '../domain/answers'
import type { StudyItem } from '../domain/decks'
import type { Skill } from '../domain/types'

export type AnswerResult = {
  correct: boolean
  ms: number
  picked?: StudyItem
  typed?: string
  wrote?: { mistakes: number; hinted: number } // written answers (WriteAnswer)
}

// ---- Multiple choice ----

export const ChoiceOptions = ({
  item,
  skill,
  options,
  result,
  onAnswer,
}: {
  item: StudyItem
  skill: Skill
  options: StudyItem[]
  result: AnswerResult | null
  onAnswer: (r: AnswerResult) => void
}) => {
  const shownAt = useRef(Date.now())
  const kind = answerKindFor(skill)
  const pick = (option: StudyItem) => {
    if (!result) onAnswer({ correct: option.id === item.id, ms: Date.now() - shownAt.current, picked: option })
  }

  // Keys 1-4 pick an option.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (!result && n >= 1 && n <= options.length) pick(options[n - 1]!)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="options">
      {options.map((option, i) => {
        const state = result && option.id === item.id ? 'correct' : result && result.picked?.id === option.id ? 'wrong' : ''
        const label = answerValue(option, kind) ?? ''
        return (
          <button
            key={option.id}
            className={`option ${state}${kind === 'meaning' ? ' text' : ''}`}
            disabled={!!result}
            onClick={() => pick(option)}
            aria-label={`${i + 1}: ${label}${state ? ` (${state})` : ''}`}
          >
            {state === 'correct' && <span className="mark" aria-hidden="true">✓</span>}
            {state === 'wrong' && <span className="mark" aria-hidden="true">✕</span>}
            <span className={kind === 'meaning' ? undefined : 'learn'} lang={kind === 'meaning' ? undefined : 'ja'}>
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---- Typed ----

export const TypedAnswer = ({
  item,
  skill,
  result,
  onAnswer,
}: {
  item: StudyItem
  skill: Skill
  result: AnswerResult | null
  onAnswer: (r: AnswerResult) => void
}) => {
  const shownAt = useRef(Date.now())
  const [value, setValue] = useState('')
  const kana = typesKana(skill)
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        if (result || !value.trim()) return
        onAnswer({ correct: checkTyped(item, skill, value), ms: Date.now() - shownAt.current, typed: value.trim() })
      }}
    >
      <input
        aria-label={kana ? 'Answer in kana (type romaji)' : 'Answer in English'}
        placeholder={kana ? 'type romaji, e.g. taberu' : 'type the meaning'}
        value={value}
        // Romaji turns into kana while typing; IMEMode keeps a final "n"
        // until the next letter shows whether it's ん or な/に/….
        onChange={(e) => setValue(kana ? toKana(e.target.value, { IMEMode: true }) : e.target.value)}
        readOnly={!!result}
        autoFocus
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        lang={kana ? 'ja' : undefined}
        className={result ? (result.correct ? 'input-correct' : 'input-wrong') : kana ? 'learn' : undefined}
      />
      {!result && <button type="submit" disabled={!value.trim()}>Check</button>}
    </form>
  )
}
