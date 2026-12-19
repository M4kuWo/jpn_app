import { useEffect, useMemo, useRef, useState } from 'react'
import { toKana } from 'wanakana'
import { type Conjugable, conjugableFrom, conjugate, type FormId, formLabels, formsFor } from '../domain/conjugation'
import { counterPrompt, counters, normalizeReading, numberReadings, type CounterId } from '../domain/numbers'
import { appDb, localLearnerId } from './appDb'
import { findEntries, hasRealDictionary, lookupSpellings, useDictionaryState } from './dictionary'
import { DictionaryCredit } from './DictionaryCredit'
import { EmptyState } from './EmptyState'
import { playAnswer } from './sounds'

// Drills (T5): conjugation, numbers and counters. Answers are typed (romaji
// turns into kana); every form the cited reference lists is accepted. These
// are practice only: they don't schedule anything, so there is no second
// review queue.

type Question = {
  prompt: React.ReactNode
  ask: string // what to type, in words
  accepted: string[] // any of these is right (compared as hiragana)
  answer: string // shown after answering
  note?: string
}

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!

// ---- One question at a time ----

const DrillCard = ({ next, source }: { next: () => Question | null; source: React.ReactNode }) => {
  const [question, setQuestion] = useState<Question | null>(() => next())
  const [value, setValue] = useState('')
  const [result, setResult] = useState<boolean | null>(null)
  const [score, setScore] = useState({ right: 0, total: 0 })
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [question])

  if (!question) {
    return (
      <EmptyState glyph="練" title="Nothing to ask">
        <p>Tick at least one option above.</p>
      </EmptyState>
    )
  }

  const check = () => {
    const typed = normalizeReading(value)
    const ok = question.accepted.some((a) => normalizeReading(a) === typed)
    playAnswer(ok)
    setResult(ok)
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }))
  }
  const advance = () => {
    setQuestion(next())
    setValue('')
    setResult(null)
  }

  return (
    <div>
      <p className="muted">
        {score.total > 0 ? `${score.right} of ${score.total} right` : 'Type the answer; romaji turns into kana.'}
      </p>
      <div className="panel review-card">
        <div className="drill-prompt">{question.prompt}</div>
        <p className="muted">{question.ask}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (result === null) check()
            else advance()
          }}
        >
          <input
            ref={inputRef}
            lang="ja"
            className={result === null ? '' : result ? 'input-correct' : 'input-wrong'}
            value={value}
            readOnly={result !== null}
            autoCapitalize="off"
            autoComplete="off"
            onChange={(e) => setValue(toKana(e.target.value, { IMEMode: true }))}
            aria-label="Your answer"
          />
          {result === null ? (
            <button className="wide" type="submit" disabled={!value.trim()}>Check</button>
          ) : (
            <>
              <p className={`feedback-line ${result ? 'ok' : 'wrong'}`} role="status">
                <strong>{result ? '✓ Right' : '✕ Not quite'}</strong> · <span lang="ja">{question.answer}</span>
              </p>
              {question.note && <p className="muted small-print">{question.note}</p>}
              <button className="wide" type="submit">Next</button>
            </>
          )}
        </form>
      </div>
      {source}
    </div>
  )
}

// ---- Conjugation ----

// Starter words when the learner hasn't saved any verbs or adjectives yet:
// common ones, looked up in JMdict (the list only picks words; every form
// comes from the rules in conjugation.ts).
const starterWords = [
  '行く', '来る', 'する', '食べる', '飲む', '見る', '書く', '読む', '話す', '待つ', '買う', '帰る', '遊ぶ', '泳ぐ',
  '会う', '起きる', '寝る', '分かる', '聞く', '使う', '持つ', '作る', '入る', '出る', '死ぬ',
  '大きい', '小さい', '高い', '安い', '新しい', '古い', 'いい', '暑い', '寒い', '楽しい',
]

const ConjugationDrill = () => {
  const dictState = useDictionaryState()
  const [words, setWords] = useState<{ saved: Conjugable[]; starter: Conjugable[] } | null>(null)
  const [useSaved, setUseSaved] = useState(true)
  const [forms, setForms] = useState<FormId[]>(['polite', 'negative', 'past', 'te'])
  const [round, setRound] = useState(0)

  useEffect(() => {
    void (async () => {
      const saved = await appDb.savedItems.where('learnerId').equals(localLearnerId).toArray()
      const decks = await appDb.decks.where('learnerId').equals(localLearnerId).toArray()
      const ids = [...new Set([...saved.map((s) => s.itemId), ...decks.flatMap((d) => d.itemIds)])]
      const entries = [...(await findEntries(ids)).values()]
      const found = await lookupSpellings(starterWords)
      const starter = starterWords
        .map((w) => (found.get(w) ?? []).map(conjugableFrom).find((c): c is Conjugable => c !== null && (c.writing === w || c.reading === w)))
        .filter((c): c is Conjugable => c !== undefined)
      setWords({ saved: entries.map(conjugableFrom).filter((c): c is Conjugable => c !== null), starter })
    })()
  }, [dictState.state])

  const pool = words ? (useSaved && words.saved.length > 0 ? words.saved : words.starter) : []
  const allForms = Object.keys(formLabels) as FormId[]

  const next = useMemo(
    () => (): Question | null => {
      const options = pool.flatMap((w) => forms.filter((f) => formsFor(w.cls).includes(f)).map((f) => ({ w, f })))
      if (options.length === 0) return null
      const { w, f } = pick(options)
      const out = conjugate(w, f)!
      return {
        prompt: (
          <>
            <p className="drill-word learn" lang="ja">{w.writing}</p>
            {w.writing !== w.reading && <p className="reading" lang="ja">{w.reading}</p>}
          </>
        ),
        ask: `Type the ${formLabels[f].label} form`,
        accepted: [...out.readings, ...out.writings],
        answer: [...new Set(out.writings)].join(' / ') + (out.writings[0] !== out.readings[0] ? ` (${out.readings.join(' / ')})` : ''),
        note: out.readings.length > 1 ? 'More than one form is accepted; the first is the standard one.' : undefined,
      }
    },
    // A new round whenever the settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, forms, round],
  )

  if (!words) return <p className="muted">Loading words…</p>

  return (
    <div>
      {!hasRealDictionary(dictState) && (
        <p className="chip warning">The dictionary isn't set up on this device yet, so only a few placeholder words are available.</p>
      )}
      <div className="panel">
        <label className="check">
          <input type="checkbox" checked={useSaved && words.saved.length > 0} disabled={words.saved.length === 0} onChange={(e) => setUseSaved(e.target.checked)} />
          <span>
            Your saved words and decks ({words.saved.length} verbs and adjectives)
            {words.saved.length === 0 && <span className="muted"> · none yet, so common words are used</span>}
          </span>
        </label>
        <fieldset className="mode-choice">
          <legend>Forms</legend>
          <div className="form-grid">
            {allForms.map((f) => (
              <label key={f} className="check">
                <input
                  type="checkbox"
                  checked={forms.includes(f)}
                  onChange={(e) => {
                    setForms((fs) => (e.target.checked ? [...fs, f] : fs.filter((x) => x !== f)))
                    setRound((r) => r + 1)
                  }}
                />
                <span>{formLabels[f].label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <DrillCard
        key={`${round}-${useSaved}-${pool.length}`}
        next={next}
        source={
          <>
            <p className="muted small-print">
              Forms are made by rules from a cited grammar reference (English Wikipedia’s Japanese conjugation articles),
              applied to dictionary words; not checked by a fluent reviewer.
            </p>
            <DictionaryCredit state={dictState} />
          </>
        }
      />
    </div>
  )
}

// ---- Numbers ----

const numberLevels = [
  { label: '0–10', max: 10 },
  { label: 'up to 100', max: 100 },
  { label: 'up to 10,000', max: 10_000 },
  { label: 'up to 100 million', max: 99_999_999 },
]

const NumberDrill = () => {
  const [level, setLevel] = useState(1)
  const next = useMemo(
    () => (): Question => {
      const max = numberLevels[level]!.max
      // Round numbers are as useful as random ones at larger sizes.
      const n = max > 1000 && Math.random() < 0.4 ? pick([100, 300, 600, 800, 1000, 3000, 8000, 10000]) : Math.floor(Math.random() * (max + 1))
      const readings = numberReadings(n)
      return {
        prompt: <p className="drill-word">{n.toLocaleString('en')}</p>,
        ask: 'Type how it is read',
        accepted: readings,
        answer: readings.join(' / '),
      }
    },
    [level],
  )
  return (
    <div>
      <div className="segmented" role="group" aria-label="Range">
        {numberLevels.map((l, i) => (
          <button key={l.label} aria-pressed={level === i} onClick={() => setLevel(i)}>
            {l.label}
          </button>
        ))}
      </div>
      <DrillCard key={level} next={next} source={<SourceNote />} />
    </div>
  )
}

// ---- Counters ----

const CounterDrill = () => {
  const [chosen, setChosen] = useState<CounterId[]>(['tsu', 'nin', 'ji'])
  const next = useMemo(
    () => (): Question | null => {
      const pool = counters.filter((c) => chosen.includes(c.id))
      if (pool.length === 0) return null
      const c = pick(pool)
      const n = pick(c.numbers)
      const readings = c.readings(n)
      return {
        prompt: <p className="drill-word learn" lang="ja">{counterPrompt(c, n)}</p>,
        ask: `Type the reading (${c.label})`,
        accepted: readings,
        answer: readings.join(' / '),
      }
    },
    [chosen],
  )
  return (
    <div>
      <div className="panel">
        <fieldset className="mode-choice">
          <legend>Counters</legend>
          <div className="form-grid">
            {counters.map((c) => (
              <label key={c.id} className="check">
                <input
                  type="checkbox"
                  checked={chosen.includes(c.id)}
                  onChange={(e) => setChosen((cs) => (e.target.checked ? [...cs, c.id] : cs.filter((x) => x !== c.id)))}
                />
                <span>{c.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="muted small-print">
          Counters such as 本, 匹, 杯, 個, 枚, 冊 and 回 come later: their sound changes aren't confirmed by a source yet.
        </p>
      </div>
      <DrillCard key={chosen.join()} next={next} source={<SourceNote />} />
    </div>
  )
}

const SourceNote = () => (
  <p className="muted small-print">
    Readings follow a cited reference (English Wikipedia’s “Japanese numerals” and “Japanese counter word”, CC BY-SA
    4.0); where it lists more than one reading, each is accepted. Not checked by a fluent reviewer.
  </p>
)

// ---- Screen ----

type Kind = 'conjugation' | 'numbers' | 'counters'

export const DrillScreen = () => {
  const [kind, setKind] = useState<Kind>('conjugation')
  return (
    <section>
      <h2>Drills</h2>
      <div className="segmented mode-switch" role="group" aria-label="Drill">
        {(['conjugation', 'numbers', 'counters'] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'conjugation' ? 'Conjugation' : k === 'numbers' ? 'Numbers' : 'Counters'}
          </button>
        ))}
      </div>
      {kind === 'conjugation' && <ConjugationDrill />}
      {kind === 'numbers' && <NumberDrill />}
      {kind === 'counters' && <CounterDrill />}
    </section>
  )
}
