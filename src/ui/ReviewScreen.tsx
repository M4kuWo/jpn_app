import { useCallback, useEffect, useState } from 'react'
import type { Grade, ReviewState, VocabEntry } from '../domain/types'
import { loadDueReviews, recordReview } from '../storage/learnerStore'
import { appDb, localLearnerId, scheduler } from './appDb'
import { ContentBadge } from './ContentBadge'
import { findEntries } from './dictionary'
import { formatInterval } from './format'
import { canSpeak, hasJapaneseVoice, speakJapanese } from './speech'

const grades: { grade: Grade; label: string; key: string }[] = [
  { grade: 'again', label: 'Again', key: '1' },
  { grade: 'hard', label: 'Hard', key: '2' },
  { grade: 'good', label: 'Good', key: '3' },
  { grade: 'easy', label: 'Easy', key: '4' },
]

const promptText: Record<ReviewState['skill'], string> = {
  meaning: 'What does this mean?',
  reading: 'How is this read?',
  listening: 'What did you hear?',
  production: 'How do you say this in Japanese?',
}

const headword = (entry: VocabEntry) => entry.writings[0]?.text ?? entry.readings[0]?.kana ?? ''
const reading = (entry: VocabEntry) => entry.readings[0]?.kana ?? ''

const Headword = ({ entry, showReading }: { entry: VocabEntry; showReading: boolean }) => (
  <div className="card-word">
    {showReading && reading(entry) !== headword(entry) && (
      <p className="reading" lang="ja">{reading(entry)}</p>
    )}
    <p className="headword big learn" lang="ja">{headword(entry)}</p>
  </div>
)

const Meaning = ({ entry }: { entry: VocabEntry }) => (
  <div className="card-meaning">
    <p className="gloss">{entry.senses.map((s) => s.glosses.join(', ')).join('; ')}</p>
    {entry.senses[0]?.usageNote && <p className="usage">{entry.senses[0].usageNote}</p>}
  </div>
)

const AudioButtons = ({ entry }: { entry: VocabEntry }) => {
  if (!canSpeak()) return <p className="muted">Audio isn't available in this browser.</p>
  return (
    <div className="row center">
      <button onClick={() => speakJapanese(reading(entry))}>▶ Play</button>
      <button className="secondary" onClick={() => speakJapanese(reading(entry), 0.6)}>▶ Slower</button>
      <span className="chip">Synthetic voice · unreviewed</span>
    </div>
  )
}

// What shows before the answer is revealed, per skill.
const Front = ({ card, entry }: { card: ReviewState; entry: VocabEntry }) => {
  switch (card.skill) {
    case 'meaning':
      return <Headword entry={entry} showReading />
    case 'reading':
      return <Headword entry={entry} showReading={false} />
    case 'listening':
      return <AudioButtons entry={entry} />
    case 'production':
      return <Meaning entry={entry} />
  }
}

export const ReviewScreen = ({ onReviewed }: { onReviewed: () => void }) => {
  const [queue, setQueue] = useState<ReviewState[] | null>(null)
  const [entries, setEntries] = useState<Map<string, VocabEntry>>(new Map())
  const [waiting, setWaiting] = useState(0) // due cards whose entry isn't on this device
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [doneCount, setDoneCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [voiceMissing, setVoiceMissing] = useState(false)

  // One session = up to the learner's daily target, so a backlog never shows
  // up as one discouraging wall of cards.
  const load = useCallback(async () => {
    const learner = await appDb.learners.get(localLearnerId)
    const due = await loadDueReviews(appDb, localLearnerId, new Date())
    // Cards whose entry isn't on this device (e.g. dictionary still
    // importing) wait for a later session rather than showing blank.
    const found = await findEntries([...new Set(due.map((card) => card.itemId))])
    setEntries(found)
    setWaiting(due.filter((card) => !found.has(card.itemId)).length)
    setQueue(due.filter((card) => found.has(card.itemId)).slice(0, learner?.dailyReviewTarget ?? 20))
    setIndex(0)
    setRevealed(false)
  }, [])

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
  const entry = card && entries.get(card.itemId)

  // Listening cards play once automatically.
  useEffect(() => {
    if (card?.skill === 'listening' && entry) speakJapanese(reading(entry))
  }, [card, entry])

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

  // Desktop shortcuts: Space/Enter reveals, 1-4 grades.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        setRevealed(true)
      } else if (revealed) {
        const match = grades.find((g) => g.key === e.key)
        if (match) void grade(match.grade)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed, grade])

  if (!queue) return <p className="muted">Loading reviews…</p>

  if (!card || !entry) {
    return (
      <section className="panel center-text">
        <h2 className="small">{doneCount > 0 ? 'Session done' : 'Nothing due'}</h2>
        <p className="muted">
          {doneCount > 0
            ? `You reviewed ${doneCount} card${doneCount === 1 ? '' : 's'}. Cards marked “Again” come back in about 10 minutes.`
            : waiting > 0
              ? ''
              : 'Save words from the dictionary and they will show up here.'}
        </p>
        {waiting > 0 && (
          <p className="chip warning">
            {waiting} due card{waiting === 1 ? ' is' : 's are'} waiting for the dictionary to be set up on this
            device. Open the Dictionary tab to start it.
          </p>
        )}
        <button className="secondary" onClick={() => void load()}>Check again</button>
      </section>
    )
  }

  const now = new Date()

  return (
    <section>
      <p className="muted">
        Card {index + 1} of {queue.length} · {card.skill}
      </p>
      {voiceMissing && card.skill === 'listening' && (
        <p className="chip warning">
          No Japanese voice found. On Android: Settings → Text-to-speech → install Japanese.
        </p>
      )}

      <div className="panel review-card">
        <p className="muted">{promptText[card.skill]}</p>
        <Front card={card} entry={entry} />

        {revealed ? (
          <div className="answer">
            {card.skill !== 'meaning' && card.skill !== 'reading' && <Headword entry={entry} showReading />}
            {card.skill === 'reading' && <p className="reading big learn" lang="ja">{reading(entry)}</p>}
            {card.skill !== 'production' && <Meaning entry={entry} />}
            {card.skill !== 'listening' && <AudioButtons entry={entry} />}
            <ContentBadge meta={entry.meta} />
          </div>
        ) : (
          <button className="wide" onClick={() => setRevealed(true)}>Show answer</button>
        )}
      </div>

      {revealed && (
        <div className="grades">
          {grades.map(({ grade: g, label, key }) => {
            const next = scheduler.next(card.schedulerData, g, now)
            return (
              <button key={g} className={`grade ${g}`} disabled={busy} onClick={() => void grade(g)}>
                {label}
                <small>{formatInterval(next.due.getTime() - now.getTime())} · {key}</small>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
