import { useCallback, useEffect, useRef, useState } from 'react'
import { kanaLookalikeSource } from '../content/kanaLookalikes'
import { basicChart, isAcceptedRomaji, type Kana, kanaChar } from '../domain/kana'
import {
  buildQuiz,
  computeKanaStats,
  type KanaQuestion,
  type QuizItem,
} from '../domain/kanaQuiz'
import type { KanaQuestionType } from '../domain/types'
import { loadKanaAttempts, overrideKanaAttempt, recordKanaAttempt } from '../storage/kanaQuizStore'
import { appDb, localLearnerId } from './appDb'
import {
  basicRowKeys,
  itemsFor,
  loadSetup,
  type QuizSetup,
  questionTypeLabels,
  saveSetup,
  type ScriptChoice,
} from './kanaQuizSetup'
import { canSpeak, hasJapaneseVoice, slowRate, speakJapanese } from './speech'
import { playAnswer, playCue } from './sounds'
import { useStrokes } from './StrokeOrder'
import { WritingPad, type WritingResult } from './WritingPad'

export type AnswerRecord = {
  question: KanaQuestion
  correct: boolean
  chosen?: Kana
  typed?: string
  wrote?: WritingResult // writing questions: misses and hints
  attemptId: number
  overridden?: boolean
}

// ---- Setup ----

const rowLabel = (row: string) => basicChart.find((r) => r.row === row)?.cells.find(Boolean)?.hiragana ?? row

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

const allTypes: KanaQuestionType[] = ['kanaToRomaji', 'romajiToKana', 'typeRomaji', 'listening', 'writeKana']

const Setup = ({ onStart }: { onStart: (setup: QuizSetup) => void }) => {
  const [setup, setSetup] = useState<QuizSetup>(loadSetup)
  const update = (change: Partial<QuizSetup>) => setSetup((s) => ({ ...s, ...change }))
  const count = itemsFor(setup).length
  const speechOk = canSpeak()

  return (
    <section>
      <div className="panel">
        <h3>Script</h3>
        <div className="segmented" role="group" aria-label="Script">
          {([['hiragana', 'Hiragana'], ['katakana', 'Katakana'], ['both', 'Both']] as [ScriptChoice, string][]).map(
            ([value, label]) => (
              <button key={value} aria-pressed={setup.script === value} onClick={() => update({ script: value })}>
                {label}
              </button>
            ),
          )}
        </div>
      </div>

      <div className="panel">
        <h3>Kana</h3>
        <div className="segmented" role="group" aria-label="Rows">
          {basicRowKeys.map((row) => (
            <button
              key={row}
              aria-pressed={setup.rows.includes(row)}
              aria-label={`${rowLabel(row)} row`}
              onClick={() => update({ rows: toggle(setup.rows, row) })}
            >
              <span className="learn" lang="ja">{rowLabel(row)}</span>
            </button>
          ))}
        </div>
        <div className="segmented" style={{ marginTop: 8 }}>
          <button aria-pressed={setup.rows.includes('dakuten')} onClick={() => update({ rows: toggle(setup.rows, 'dakuten') })}>
            <span className="learn" lang="ja">が ぱ</span> Dakuten
          </button>
          <button aria-pressed={setup.rows.includes('combo')} onClick={() => update({ rows: toggle(setup.rows, 'combo') })}>
            <span className="learn" lang="ja">きゃ</span> Combinations
          </button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="link" onClick={() => update({ rows: [...basicRowKeys] })}>All basic</button>
          <button className="link" onClick={() => update({ rows: [...basicRowKeys, 'dakuten', 'combo'] })}>Everything</button>
          <button className="link" onClick={() => update({ rows: [] })}>None</button>
        </div>
      </div>

      <div className="panel">
        <h3>Questions</h3>
        <div className="segmented" role="group" aria-label="Question types">
          {allTypes.map((type) => (
            <button
              key={type}
              aria-pressed={setup.types.includes(type)}
              disabled={type === 'listening' && !speechOk}
              onClick={() => update({ types: toggle(setup.types, type) })}
            >
              {questionTypeLabels[type]}
            </button>
          ))}
        </div>
        {!speechOk && <p className="muted">Listening needs text-to-speech, which this browser doesn't have.</p>}
        {setup.types.length > 1 && <p className="muted">Each question uses one of these, mixed.</p>}
      </div>

      <div className="panel">
        <h3>Length and focus</h3>
        <div className="segmented" role="group" aria-label="Length">
          {[10, 20, 40].map((n) => (
            <button key={n} aria-pressed={setup.length === n} onClick={() => update({ length: n })}>
              {n} questions
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Focus" style={{ marginTop: 8 }}>
          <button aria-pressed={setup.focus === 'all'} onClick={() => update({ focus: 'all' })}>
            Every kana evenly
          </button>
          <button aria-pressed={setup.focus === 'weak'} onClick={() => update({ focus: 'weak' })}>
            Weak kana more often
          </button>
        </div>
      </div>

      <button
        className="wide"
        disabled={count === 0 || setup.types.length === 0}
        onClick={() => {
          saveSetup(setup)
          onStart(setup)
        }}
      >
        Start · {count} kana
      </button>
      <p className="muted small-print">
        Look-alike options are computed from {kanaLookalikeSource.name} stroke data ({kanaLookalikeSource.copyright},{' '}
        {kanaLookalikeSource.license}).
      </p>
    </section>
  )
}

// ---- One question ----

const promptText: Record<KanaQuestionType, string> = {
  kanaToRomaji: 'How is this read?',
  romajiToKana: 'Which kana is this?',
  typeRomaji: 'Type the romaji',
  listening: 'Which kana did you hear?',
  writeKana: 'Write this kana',
}

const autoAdvanceMs = 700

const Run = ({
  questions,
  onFinish,
}: {
  questions: KanaQuestion[]
  onFinish: (answers: AnswerRecord[]) => void
}) => {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<AnswerRecord[]>([])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const shownAt = useRef(Date.now())
  const timer = useRef<number | undefined>(undefined)
  const [voiceMissing, setVoiceMissing] = useState(false)

  const question = questions[index]!
  const current = answers[index] // set once this question is answered
  const script = question.item.script
  const show = (k: Kana) => kanaChar(k, script)
  // Writing questions need the kana's stroke data; without it they are
  // asked as "pick the kana" instead (the question carries options too).
  const strokes = useStrokes(question.type === 'writeKana' ? show(question.answer) : '')
  const writing = question.type === 'writeKana' && !!strokes.paths

  useEffect(() => {
    shownAt.current = Date.now()
    setTyped('')
    if (question.type === 'listening') speakJapanese(question.answer.hiragana)
  }, [question])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    if (!canSpeak()) return
    const check = () => setVoiceMissing(!hasJapaneseVoice())
    check()
    speechSynthesis.addEventListener('voiceschanged', check)
    return () => speechSynthesis.removeEventListener('voiceschanged', check)
  }, [])

  const next = useCallback(() => {
    window.clearTimeout(timer.current)
    if (index + 1 >= questions.length) onFinish(answers)
    else setIndex(index + 1)
  }, [index, questions.length, answers, onFinish])

  const answer = async (choice: { chosen?: Kana; typed?: string; wrote?: WritingResult }) => {
    if (current || busy) return
    setBusy(true)
    // A written kana counts as right when every stroke was right first time.
    const correct = choice.chosen
      ? choice.chosen.id === question.answer.id
      : choice.wrote
        ? choice.wrote.mistakes === 0
        : isAcceptedRomaji(question.answer, choice.typed ?? '')
    playAnswer(correct)
    try {
      const attemptId = await recordKanaAttempt(appDb, {
        learnerId: localLearnerId,
        kanaId: question.answer.id,
        script,
        questionType: question.type,
        correct,
        ...(choice.chosen && { chosenKanaId: choice.chosen.id }),
        ...(choice.typed !== undefined && { typed: choice.typed }),
        responseMs: Date.now() - shownAt.current,
        answeredAt: new Date().toISOString(),
      })
      const record: AnswerRecord = { question, correct, ...choice, attemptId }
      setAnswers((list) => [...list, record])
    } finally {
      setBusy(false)
    }
  }

  // Right answers move on by themselves; wrong ones wait so they can be read.
  useEffect(() => {
    if (current?.correct && !current.overridden) {
      timer.current = window.setTimeout(next, autoAdvanceMs)
    }
  }, [current, next])

  const markTypo = async () => {
    if (!current) return
    await overrideKanaAttempt(appDb, current.attemptId)
    setAnswers((list) => list.map((a, i) => (i === index ? { ...a, correct: true, overridden: true } : a)))
  }

  // Keyboard: 1-4 picks an option, Enter goes on after a wrong answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (current && e.key === 'Enter') {
        e.preventDefault()
        next()
        return
      }
      const n = Number(e.key)
      if (!current && !writing && n >= 1 && n <= question.options.length) void answer({ chosen: question.options[n - 1] })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const score = answers.filter((a) => a.correct).length
  const target = question.answer

  return (
    <section>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <p className="muted" style={{ margin: 0 }}>
          Question {index + 1} of {questions.length} · {score} right
        </p>
        <button
          className="link"
          onClick={() => {
            window.clearTimeout(timer.current)
            onFinish(answers)
          }}
        >
          End quiz
        </button>
      </div>
      <div className="progress" aria-hidden="true">
        <div style={{ width: `${(answers.length / questions.length) * 100}%` }} />
      </div>
      {voiceMissing && question.type === 'listening' && (
        <p className="chip warning">
          No Japanese voice found. On Android: Settings → Text-to-speech → install Japanese.
        </p>
      )}

      <div className="panel quiz-card">
        <p className="muted">{promptText[question.type]}</p>
        {(question.type === 'kanaToRomaji' || question.type === 'typeRomaji') && (
          <p className="quiz-prompt learn" lang="ja">{show(target)}</p>
        )}
        {(question.type === 'romajiToKana' || question.type === 'writeKana') && (
          <p className="quiz-prompt roma">{target.romaji}</p>
        )}
        {question.type === 'writeKana' && <p className="muted">{script === 'hiragana' ? 'Hiragana' : 'Katakana'}</p>}
        {question.type === 'listening' && (
          <div className="row center quiz-prompt-audio">
            <button onClick={() => speakJapanese(target.hiragana)}>▶ Play</button>
            <button className="secondary" onClick={() => speakJapanese(target.hiragana, slowRate)}>▶ Slower</button>
          </div>
        )}
        {question.type === 'listening' && <span className="chip">Synthetic voice</span>}
      </div>

      {question.type === 'writeKana' && strokes.paths === undefined && !strokes.error ? (
        <p className="muted">Loading…</p>
      ) : writing ? (
        <WritingPad
          key={index}
          char={show(target)}
          paths={strokes.paths!}
          mode="guided"
          onDone={(r) => void answer({ wrote: r })}
        />
      ) : question.type === 'typeRomaji' ? (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            if (current) next()
            else if (typed.trim()) void answer({ typed })
          }}
        >
          <input
            aria-label="Romaji"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            readOnly={!!current}
            autoFocus
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            className={current ? (current.correct ? 'input-correct' : 'input-wrong') : undefined}
          />
          {!current && <button type="submit" disabled={!typed.trim() || busy}>Check</button>}
        </form>
      ) : (
        <div className="options">
          {question.options.map((option, i) => {
            const isAnswer = option.id === target.id
            const isChosen = current?.chosen?.id === option.id
            const state = current && isAnswer ? 'correct' : current && isChosen ? 'wrong' : ''
            const label = question.type === 'kanaToRomaji' ? option.romaji : show(option)
            return (
              <button
                key={option.id}
                className={`option ${state}`}
                disabled={!!current || busy}
                onClick={() => void answer({ chosen: option })}
                aria-label={`${i + 1}: ${label}${state ? ` (${state})` : ''}`}
              >
                {state === 'correct' && <span className="mark" aria-hidden="true">✓</span>}
                {state === 'wrong' && <span className="mark" aria-hidden="true">✕</span>}
                <span
                  className={question.type === 'kanaToRomaji' ? 'roma' : 'learn'}
                  lang={question.type === 'kanaToRomaji' ? undefined : 'ja'}
                >
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {current && (
        <div className={`panel feedback ${current.correct ? 'correct' : 'wrong'}`} role="status">
          {current.correct ? (
            <p>
              <strong>✓ {current.overridden ? 'Counted as right.' : 'Right!'}</strong>{' '}
              <span className="learn" lang="ja">{show(target)}</span> is “{target.romaji}”.
            </p>
          ) : (
            <>
              <p>
                <strong>✕ Not quite.</strong> <span className="learn" lang="ja">{show(target)}</span> is “{target.romaji}”.
              </p>
              {current.chosen && (
                <p>
                  You picked <span className="learn" lang="ja">{show(current.chosen)}</span>, which is “
                  {current.chosen.romaji}”.
                </p>
              )}
              {current.typed !== undefined && <p>You typed “{current.typed}”.</p>}
              {current.wrote && (
                <p>
                  {current.wrote.mistakes} stroke{current.wrote.mistakes === 1 ? ' was' : 's were'} missed on the way
                  {current.wrote.hinted > 0 ? ` and ${current.wrote.hinted} shown as a hint` : ''}.
                </p>
              )}
            </>
          )}
          <div className="row">
            {canSpeak() && (
              <button className="secondary" onClick={() => speakJapanese(target.hiragana)}>▶ Hear it</button>
            )}
            {!current.correct && current.typed !== undefined && (
              <button className="secondary" onClick={() => void markTypo()}>It was a typo, count it</button>
            )}
            {(!current.correct || current.overridden) && <button onClick={next}>Next</button>}
          </div>
        </div>
      )}
    </section>
  )
}

// ---- Results ----

const Results = ({
  answers,
  onRetryMissed,
  onNew,
  onStats,
}: {
  answers: AnswerRecord[]
  onRetryMissed: (items: QuizItem[]) => void
  onNew: () => void
  onStats: () => void
}) => {
  const missed = answers.filter((a) => !a.correct)
  const right = answers.length - missed.length
  // Each missed kana once, even if it was missed twice.
  const missedItems = [...new Map(missed.map((a) => [`${a.question.item.script}:${a.question.item.kanaId}`, a.question.item])).values()]

  return (
    <section className="panel center-text">
      <h2 className="small">{answers.length === 0 ? 'Quiz ended' : `${right} of ${answers.length} right`}</h2>
      {missed.length > 0 ? (
        <>
          <p className="muted">To practise:</p>
          <ul className="missed">
            {missed.map((a, i) => (
              <li key={i}>
                <span className="learn" lang="ja">{kanaChar(a.question.answer, a.question.item.script)}</span>{' '}
                {a.question.answer.romaji}
                {a.chosen && (
                  <span className="muted">
                    {' '}· you picked{' '}
                    {a.question.type === 'kanaToRomaji' ? (
                      `“${a.chosen.romaji}”`
                    ) : (
                      <span className="learn" lang="ja">{kanaChar(a.chosen, a.question.item.script)}</span>
                    )}
                  </span>
                )}
                {a.typed !== undefined && <span className="muted"> · you typed “{a.typed}”</span>}
              </li>
            ))}
          </ul>
          <button className="wide" onClick={() => onRetryMissed(missedItems)}>Practise these again</button>
        </>
      ) : (
        answers.length > 0 && <p className="muted">Every answer right.</p>
      )}
      <div className="row center" style={{ marginTop: 12 }}>
        <button className="secondary" onClick={onNew}>New quiz</button>
        <button className="secondary" onClick={onStats}>See stats</button>
      </div>
    </section>
  )
}

// ---- Screen ----

type Phase =
  | { name: 'setup' }
  | { name: 'loading' }
  | { name: 'running'; questions: KanaQuestion[]; runId: number }
  | { name: 'results'; answers: AnswerRecord[] }

// `start` lets another screen (Stats) open a quiz straight away.
export const KanaQuizScreen = ({
  start,
  onStats,
}: {
  start?: { setup: QuizSetup; items?: QuizItem[] }
  onStats: () => void
}) => {
  const [phase, setPhase] = useState<Phase>(start ? { name: 'loading' } : { name: 'setup' })

  const begin = useCallback(async (setup: QuizSetup, items = itemsFor(setup)) => {
    setPhase({ name: 'loading' })
    const stats = computeKanaStats(await loadKanaAttempts(appDb, localLearnerId))
    const questions = buildQuiz({ items, types: setup.types, length: setup.length, focus: setup.focus }, stats, Math.random)
    setPhase(questions.length ? { name: 'running', questions, runId: Date.now() } : { name: 'setup' })
  }, [])

  useEffect(() => {
    if (start) void begin(start.setup, start.items)
  }, [start, begin])

  switch (phase.name) {
    case 'setup':
      return <Setup onStart={(setup) => void begin(setup)} />
    case 'loading':
      return <p className="muted">Preparing quiz…</p>
    case 'running':
      return (
        <Run
          key={phase.runId}
          questions={phase.questions}
          onFinish={(answers) => {
            if (answers.length > 0) playCue('complete')
            setPhase({ name: 'results', answers })
          }}
        />
      )
    case 'results':
      return (
        <Results
          answers={phase.answers}
          onRetryMissed={(items) => {
            const setup = loadSetup()
            // Each missed kana at least twice, in random order.
            void begin({ ...setup, focus: 'all', length: Math.max(items.length * 2, 4) }, items)
          }}
          onNew={() => setPhase({ name: 'setup' })}
          onStats={onStats}
        />
      )
  }
}
