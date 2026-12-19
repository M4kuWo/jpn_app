import { useCallback, useEffect, useRef, useState } from 'react'
import { autoGrade, autoMode, buildChoices, canAutoGrade, pickedFacts, writableChars, writtenGrade } from '../domain/answers'
import { answerFields, deckFilter, promptFor, type StudyField, type StudyItem } from '../domain/decks'
import type { Deck, Grade, ReviewState } from '../domain/types'
import { loadDueReviews, recordReview } from '../storage/learnerStore'
import { appDb, localLearnerId, scheduler } from './appDb'
import { type AnswerResult, ChoiceOptions, TypedAnswer } from './AutoAnswer'
import { gatherCandidates } from './choiceCandidates'
import { ContextReminder } from './ContextSentences'
import { formatInterval } from './format'
import { canSpeak, hasJapaneseVoice, slowRate, speakJapanese } from './speech'
import { loadStudyItems } from './studyItems'
import { EmptyState } from './EmptyState'
import { playAnswer, playCue } from './sounds'
import { WriteAnswer } from './WriteAnswer'

const grades: { grade: Grade; label: string; key: string }[] = [
  { grade: 'again', label: 'Again', key: '1' },
  { grade: 'hard', label: 'Hard', key: '2' },
  { grade: 'good', label: 'Good', key: '3' },
  { grade: 'easy', label: 'Easy', key: '4' },
]
const gradeLabel = (g: Grade) => grades.find((x) => x.grade === g)!.label

const Fields = ({ fields, big = false }: { fields: StudyField[]; big?: boolean }) => (
  <div className={`study-fields${big ? ' big' : ''}`}>
    {fields.map((f, i) => (
      <div key={f.name} className={`study-field${i === 0 ? ' first' : ''}`}>
        {!big && <span className="field-name">{f.name}</span>}
        <span className={f.japanese ? 'learn' : undefined} lang={f.japanese ? 'ja' : undefined}>
          {f.value}
        </span>
        {f.source && <span className="field-source">{f.source}</span>}
      </div>
    ))}
  </div>
)

const AudioButtons = ({ text }: { text: string }) => {
  if (!canSpeak()) return <p className="muted">Audio isn't available in this browser.</p>
  return (
    <div className="row center">
      <button onClick={() => speakJapanese(text)}>▶ Play</button>
      <button className="secondary" onClick={() => speakJapanese(text, slowRate)}>▶ Slower</button>
      <span className="chip">Synthetic voice · unreviewed</span>
    </div>
  )
}

type Mode = 'flip' | 'choice' | 'typed' | 'write'

// A "say it in Japanese" card can be written when its Japanese has at least
// one kana or kanji.
const canWrite = (item: StudyItem, skill: ReviewState['skill']) =>
  skill === 'production' && !!item.japanese && writableChars(item.japanese).length > 0

// How this card is answered: the deck's answer mode when the card can be
// auto-graded for this skill, otherwise flip and grade yourself.
const chooseMode = async (
  card: ReviewState,
  item: StudyItem,
  deck: Deck | undefined,
  deckItems: StudyItem[],
): Promise<{ mode: Mode; options: StudyItem[] | null }> => {
  const setting = deck?.answerMode ?? 'flip'
  if (setting === 'flip' || !canAutoGrade(item, card.skill)) return { mode: 'flip', options: null }
  if ((setting === 'write' || setting === 'mixed') && canWrite(item, card.skill)) {
    // mixed: writing for about a third of the cards that can be written.
    if (setting === 'write' || Math.random() < 1 / 3) return { mode: 'write', options: null }
  }
  const wanted =
    setting === 'auto'
      ? autoMode(card.schedulerData)
      : setting === 'mixed'
        ? Math.random() < 0.5 ? 'choice' : 'typed'
        : setting === 'write'
          ? 'typed' // cards that can't be written are typed
          : setting
  if (wanted === 'typed') return { mode: 'typed', options: null }
  const options = buildChoices(item, card.skill, await gatherCandidates(item, deckItems), Math.random)
  if (options) return { mode: 'choice', options }
  // Not enough safe options (e.g. a small deck of own cards).
  return setting === 'choice' ? { mode: 'flip', options: null } : { mode: 'typed', options: null }
}

// `deck` limits the session to one deck's items (a filter on the one queue)
// and decides how answers are given.
export const ReviewScreen = ({
  deck,
  onReviewed,
  onBack,
}: {
  deck?: Deck
  onReviewed: () => void
  onBack?: () => void
}) => {
  const [queue, setQueue] = useState<ReviewState[] | null>(null)
  const [items, setItems] = useState<Map<string, StudyItem>>(new Map())
  const [deckItems, setDeckItems] = useState<StudyItem[]>([])
  const [waiting, setWaiting] = useState(0) // due cards whose item isn't on this device
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [doneCount, setDoneCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [voiceMissing, setVoiceMissing] = useState(false)
  const [mode, setMode] = useState<{ mode: Mode; options: StudyItem[] | null } | null>(null)
  const [result, setResult] = useState<AnswerResult | null>(null)
  const answered = (r: AnswerResult) => {
    playAnswer(r.correct)
    setResult(r)
  }
  const [gradeMyself, setGradeMyself] = useState(false)
  const feedbackRef = useRef<HTMLDivElement>(null)

  // One session = up to the learner's daily target, so a backlog never shows
  // up as one discouraging wall of cards.
  const load = useCallback(async () => {
    const learner = await appDb.learners.get(localLearnerId)
    const due = await loadDueReviews(appDb, localLearnerId, new Date(), deck ? deckFilter(deck) : undefined)
    const found = await loadStudyItems(due.map((card) => card.itemId))
    setItems(found)
    if (deck && (deck.answerMode ?? 'flip') !== 'flip') setDeckItems([...(await loadStudyItems(deck.itemIds)).values()])
    setWaiting(due.filter((card) => !found.has(card.itemId)).length)
    setQueue(due.filter((card) => found.has(card.itemId)).slice(0, learner?.dailyReviewTarget ?? 20))
    setIndex(0)
    setRevealed(false)
  }, [deck])

  useEffect(() => {
    void load()
  }, [load])

  // Voices load asynchronously in Chrome; check again when they arrive.
  useEffect(() => {
    if (!canSpeak()) return
    const check = () => setVoiceMissing(!hasJapaneseVoice())
    check()
    speechSynthesis.addEventListener('voiceschanged', check)
    return () => speechSynthesis.removeEventListener('voiceschanged', check)
  }, [])

  const card = queue?.[index]
  const item = card && items.get(card.itemId)
  const prompt = card && item ? promptFor(item, card.skill) : undefined

  // Decide how each new card is answered.
  useEffect(() => {
    setMode(null)
    setResult(null)
    setGradeMyself(false)
    if (!card || !item) return
    let cancelled = false
    void chooseMode(card, item, deck, deckItems).then((m) => !cancelled && setMode(m))
    return () => {
      cancelled = true
    }
  }, [card, item, deck, deckItems])

  // Listening cards play once automatically.
  useEffect(() => {
    if (prompt?.audio) speakJapanese(prompt.audio)
  }, [card, prompt?.audio])

  const grade = useCallback(
    async (g: Grade) => {
      if (!card || busy) return
      setBusy(true)
      try {
        await recordReview(appDb, card, g, scheduler, new Date())
        setDoneCount((n) => n + 1)
        setIndex((i) => i + 1)
        setRevealed(false)
        onReviewed()
      } finally {
        setBusy(false)
      }
    },
    [card, busy, onReviewed],
  )

  // On a phone the feedback and Next button land below the fold: bring them in.
  useEffect(() => {
    // Next frame, after the answer has rendered; instant, because a smooth
    // scroll got cut short by the re-render in testing.
    if (result) requestAnimationFrame(() => feedbackRef.current?.scrollIntoView({ block: 'end' }))
  }, [result])

  const autoMode_ = mode?.mode === 'choice' || mode?.mode === 'typed' ? mode.mode : null
  const suggested: Grade | null = !result
    ? null
    : result.wrote
      ? writtenGrade(result.wrote)
      : autoMode_
        ? autoGrade(result.correct, result.ms, autoMode_)
        : null
  const showAnswer = revealed || result !== null

  // Keys: flip cards: Space/Enter reveals, 1-4 grades. Auto-graded: Enter
  // goes on with the suggested grade (1-4 are the options before answering).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (mode?.mode === 'flip') {
        if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
          e.preventDefault()
          setRevealed(true)
        } else if (revealed) {
          const match = grades.find((g) => g.key === e.key)
          if (match) void grade(match.grade)
        }
      } else if (suggested && e.key === 'Enter' && !gradeMyself) {
        e.preventDefault()
        void grade(suggested)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, revealed, suggested, gradeMyself, grade])

  const header = (
    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
      {onBack ? <button className="link" onClick={onBack}>← Back</button> : <span />}
      {deck && <span className="muted">{deck.name}</span>}
    </div>
  )

  // A short fanfare when a session with at least one card ends.
  const finished = queue !== null && !card && doneCount > 0
  useEffect(() => {
    if (finished) playCue('complete')
  }, [finished])

  if (!queue) return <p className="muted">Loading reviews…</p>

  if (!card || !item || !prompt) {
    return (
      <section>
        {header}
        <div className="panel">
          <EmptyState
            glyph={doneCount > 0 ? '✓' : '休'}
            tone={doneCount > 0 ? 'done' : 'calm'}
            title={doneCount > 0 ? 'Session done' : 'Nothing due'}
            actions={[{ label: 'Check again', onClick: () => void load(), secondary: true }]}
          >
            {doneCount > 0 ? (
              <p>
                You reviewed {doneCount} card{doneCount === 1 ? '' : 's'}. Cards marked “Again” come back in about 10
                minutes.
              </p>
            ) : waiting > 0 ? null : deck ? (
              <p>Nothing in this deck is due right now.</p>
            ) : (
              <p>Save words from the dictionary or add cards to a deck, and they show up here when they’re due.</p>
            )}
            {waiting > 0 && (
              <p className="chip warning">
                {waiting} due card{waiting === 1 ? ' is' : 's are'} waiting for the dictionary to be set up on this
                device. Open the Dictionary tab to start it.
              </p>
            )}
          </EmptyState>
        </div>
      </section>
    )
  }

  const now = new Date()
  const intervalFor = (g: Grade) => formatInterval(scheduler.next(card.schedulerData, g, now).due.getTime() - now.getTime())

  return (
    <section>
      {header}
      <p className="muted">
        Card {index + 1} of {queue.length} · {card.skill}
      </p>
      {voiceMissing && prompt.audio && (
        <p className="chip warning">
          No Japanese voice found. On Android: Settings → Text-to-speech → install Japanese.
        </p>
      )}

      <div className="panel review-card">
        <p className="muted">{prompt.question}</p>
        {prompt.audio ? <AudioButtons text={prompt.audio} /> : <Fields fields={prompt.show} big />}

        {showAnswer ? (
          <div className="answer">
            <Fields fields={answerFields(item, prompt)} />
            <ContextReminder key={card.itemId} itemId={card.itemId} />
            {item.speak && !prompt.audio && <AudioButtons text={item.speak} />}
            <p className={`chip ${item.label.tone === 'warning' ? 'warning' : 'info'}`}>{item.label.text}</p>
          </div>
        ) : (
          mode?.mode === 'flip' && <button className="wide" onClick={() => setRevealed(true)}>Show answer</button>
        )}
      </div>

      {mode === null && <p className="muted">Preparing…</p>}
      {mode?.mode === 'choice' && mode.options && (
        <ChoiceOptions item={item} skill={card.skill} options={mode.options} result={result} onAnswer={answered} />
      )}
      {mode?.mode === 'write' && item.japanese && !result && (
        <WriteAnswer
          key={card.itemId + card.skill}
          text={item.japanese}
          onDone={(w) => answered({ correct: w.hinted === 0, ms: w.ms, wrote: w })}
        />
      )}
      {mode?.mode === 'typed' && <TypedAnswer item={item} skill={card.skill} result={result} onAnswer={answered} />}

      {result && suggested && (
        <div ref={feedbackRef} className={`panel feedback ${result.correct ? 'correct' : 'wrong'}`} role="status">
          <p>
            <strong>{result.correct ? '✓ Right' : '✕ Not quite'}</strong>
            {result.correct && suggested === 'hard' && (result.wrote ? ' (some strokes missed, so graded Hard)' : ' (took a while, so graded Hard)')}
            {result.wrote && !result.correct && ' (a stroke had to be shown)'}
          </p>
          {result.picked && !result.correct && (
            <p>
              You picked: <span lang="ja">{pickedFacts(result.picked)}</span>
            </p>
          )}
          {result.typed !== undefined && !result.correct && (
            <p>
              You typed “<span lang="ja">{result.typed}</span>”.
            </p>
          )}
          {gradeMyself ? null : (
            <div className="row">
              <button onClick={() => void grade(suggested)} disabled={busy}>
                Next · {gradeLabel(suggested)}, again in {intervalFor(suggested)}
              </button>
              {result.typed !== undefined && !result.correct && (
                <button className="secondary" onClick={() => setResult({ ...result, correct: true })}>
                  It was a typo, count it
                </button>
              )}
              <button className="link" onClick={() => setGradeMyself(true)}>Grade it myself</button>
            </div>
          )}
        </div>
      )}

      {((mode?.mode === 'flip' && revealed) || gradeMyself) && (
        <div className="grades">
          {grades.map(({ grade: g, label, key }) => (
            <button key={g} className={`grade ${g}`} disabled={busy} onClick={() => void grade(g)}>
              {label}
              <small>{intervalFor(g)} · {key}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
