import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import type { SentenceSpan } from '../domain/morphology'
import {
  computeCoverage,
  type Coverage,
  furiganaParts,
  groupWords,
  hasKanji,
  knownShare,
  lookupKeys,
  type ReadingWord,
  resolveEntries,
  type Resolution,
  statusFinder,
  type WordStatus,
} from '../domain/reading'
import type { ItemContext, ReadingText } from '../domain/types'
import {
  contextsForItem,
  deleteText,
  knownItemIds,
  listTexts,
  markKnown,
  saveText,
  saveWordWithSentence,
  titleFor,
  unmarkKnown,
} from '../storage/readingStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'
import { ContentBadge } from './ContentBadge'
import { ensureDictionary, hasRealDictionary, lookupSpellings, useDictionaryState } from './dictionary'
import { DictionaryCredit } from './DictionaryCredit'
import { analyse, checkTokenizer, downloadAndStart, useTokenizerState } from './tokenizer'

// Reading helper (T4): paste Japanese, tap any word to look it up, save it
// with its sentence, and see how much of the text you already know.

const maxLength = 20_000 // characters; keeps analysis and lookups quick on a phone

type Word = ReadingWord & { index: number; sentence: number; resolution: Resolution }
type Analysis = { sentences: (SentenceSpan & { words: Word[] })[]; paragraphs: number[][] }

type Furigana = 'off' | 'unknown' | 'all'
const furiganaKey = 'reader-furigana'
const loadFurigana = (): Furigana => {
  try {
    const v = localStorage.getItem(furiganaKey)
    return v === 'off' || v === 'all' ? v : 'unknown'
  } catch {
    return 'unknown'
  }
}
const storeFurigana = (v: Furigana) => {
  try {
    localStorage.setItem(furiganaKey, v)
  } catch {
    // Private mode: the choice just isn't remembered.
  }
}

const statusText: Record<WordStatus, string> = { known: 'Known', learning: 'Learning', new: 'New' }

const buildAnalysis = async (text: string): Promise<Analysis> => {
  const analysed = analyse(text)
  const entries = await lookupSpellings(lookupKeys(analysed.flatMap((s) => s.tokens)))
  let index = 0
  const sentences = analysed.map((s, sentence) => ({
    ...s,
    words: groupWords(s.tokens, entries).map((w) => ({ ...w, index: index++, sentence, resolution: resolveEntries(w, entries) })),
  }))
  // A new paragraph wherever the original text had a line break.
  const paragraphs: number[][] = []
  sentences.forEach((s, i) => {
    const gap = i === 0 ? '' : text.slice(sentences[i - 1]!.end, s.start)
    if (i === 0 || gap.includes('\n')) paragraphs.push([i])
    else paragraphs[paragraphs.length - 1]!.push(i)
  })
  return { sentences, paragraphs }
}

// Punctuation that must not start a line (。、」 …) stays with the word
// before it; each word is its own button, so the browser can't apply its
// own Japanese line-break rules across them.
const closers = /^[。、，．・：；！？!?,.)\]）〕」』】〉》ー…]+$/
const withClosers = (words: Word[]): Word[][] => {
  const groups: Word[][] = []
  for (const w of words) {
    const last = groups[groups.length - 1]
    if (last && w.kind === 'other' && closers.test(w.surface)) last.push(w)
    else groups.push([w])
  }
  return groups
}

// ---- Setting up the analyser ----

const SetupPanel = () => {
  const state = useTokenizerState()
  const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1)
  switch (state.state) {
    case 'ready':
      return null
    case 'checking':
    case 'starting':
      return <p className="muted">Getting the reading helper ready…</p>
    case 'notBuilt':
      return (
        <p className="chip warning">
          The word-splitting dictionary isn't on this server yet. Run <code>npm run tokenizer:build</code> once.
        </p>
      )
    case 'needsDownload': {
      const size = state.meta.files.reduce((sum, f) => sum + f.gzBytes, 0)
      return (
        <div className="panel">
          <h3>Set up the reading helper</h3>
          <p className="muted">
            To split Japanese text into words, this device needs a word-splitting dictionary (IPADIC): a{' '}
            {mb(size)} MB download, once. It stays on this device and works offline.
            {state.filesDone > 0 && ' A previous download stopped part way; it continues where it left off.'}
          </p>
          <button
            onClick={() => {
              void downloadAndStart()
              void ensureDictionary()
            }}
          >
            Download ({mb(size)} MB)
          </button>
        </div>
      )
    }
    case 'downloading':
      return (
        <div className="panel">
          <p className="muted">
            Downloading… {mb(state.bytesDone)} of {state.bytesTotal ? mb(state.bytesTotal) : '?'} MB
          </p>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={state.bytesTotal} aria-valuenow={state.bytesDone}>
            <div style={{ width: `${state.bytesTotal ? (state.bytesDone / state.bytesTotal) * 100 : 0}%` }} />
          </div>
        </div>
      )
    case 'error':
      return (
        <p className="chip warning">
          The reading helper couldn't start: {state.message}{' '}
          <button className="link" onClick={() => void checkTokenizer()}>Try again</button>
        </p>
      )
  }
}

// ---- Coverage ----

const CoveragePanel = ({ coverage }: { coverage: Coverage }) => {
  const share = knownShare(coverage.running)
  const total = coverage.running.known + coverage.running.learning + coverage.running.new
  const uniqueTotal = coverage.unique.known + coverage.unique.learning + coverage.unique.new
  const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`
  return (
    <div className="panel coverage">
      <h3>
        {share === null ? 'No dictionary words found yet' : `You know ${share}% of the words in this text`}
      </h3>
      {total > 0 && (
        <>
          <div className="coverage-bar" aria-hidden="true">
            <span className="cov-known" style={{ width: pct(coverage.running.known) }} />
            <span className="cov-learning" style={{ width: pct(coverage.running.learning) }} />
            <span className="cov-new" style={{ width: pct(coverage.running.new) }} />
          </div>
          <p className="muted small-print">
            Of {total} words (not counting particles and punctuation): {coverage.running.known} known,{' '}
            {coverage.running.learning} learning, {coverage.running.new} new. Different words: {uniqueTotal} (
            {coverage.unique.known} known, {coverage.unique.learning} learning, {coverage.unique.new} new).
            {coverage.notFound > 0 && ` ${coverage.notFound} not in the dictionary (often names).`} “Known” means a
            meaning or reading card you'll next see in 21+ days, or a word you marked as known.
          </p>
        </>
      )}
    </div>
  )
}

// ---- One word, tapped ----

const WordPanel = ({
  word,
  sentence,
  textId,
  itemId,
  status,
  onChoose,
  onChanged,
  onOpenEntry,
  onClose,
}: {
  word: Word
  sentence: SentenceSpan
  textId: string
  itemId: string | undefined
  status: WordStatus | undefined
  onChoose: (entryId: string) => void
  onChanged: () => void
  onOpenEntry: (id: string) => void
  onClose: () => void
}) => {
  const entry = word.resolution.entries.find((e) => e.id === itemId)
  const [saved, setSaved] = useState(false)
  const [contexts, setContexts] = useState<ItemContext[]>([])
  const [marked, setMarked] = useState(false)

  const reload = useCallback(async () => {
    if (!itemId) return
    setSaved((await appDb.savedItems.get([localLearnerId, itemId])) !== undefined)
    setContexts(await contextsForItem(appDb, localLearnerId, itemId))
    setMarked((await appDb.knownWords.get([localLearnerId, itemId])) !== undefined)
  }, [itemId])

  useEffect(() => {
    void reload()
  }, [reload])

  const hasSentence = contexts.some((c) => c.sentence === sentence.text)
  const showLemma = word.lemma !== word.surface

  return (
    <div className="panel word-panel" role="region" aria-label={`Word: ${word.surface}`}>
      <div className="word-panel-head">
        <div>
          <p className="headword learn" lang="ja">{word.surface}</p>
          {word.reading && hasKanji(word.surface) && (
            <p className="reading" lang="ja">{word.reading}</p>
          )}
          {showLemma && (
            <p className="muted">
              Dictionary form: <span lang="ja">{word.lemma}</span>
            </p>
          )}
        </div>
        <button className="link" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <p className="muted small-print">
        Word split, dictionary form and reading are automatic (a program guessed them) and can be wrong.
      </p>

      {word.resolution.via?.fallback === 'potential' && (
        <p className="muted">
          This looks like the “can do” (potential) form of <span lang="ja">{word.resolution.via.key}</span>, so that
          verb is shown.
        </p>
      )}

      {!entry && (
        <p className="muted">
          Not found in the dictionary. Names and very new words often aren't in it.
        </p>
      )}

      {entry && (
        <>
          <div className="row center-items">
            <span className="learn" lang="ja">
              {(entry.writings.length ? entry.writings.slice(0, 2).map((w) => w.text) : [entry.readings[0]?.kana]).join('・')}
            </span>
            {entry.writings.length > 0 && (
              <span className="reading" lang="ja">{entry.readings.slice(0, 2).map((r) => r.kana).join('・')}</span>
            )}
            {status && <span className={`chip status-${status}`}>{statusText[status]}</span>}
          </div>
          <ol className="senses compact">
            {entry.senses.slice(0, 3).map((s, i) => (
              <li key={i}>
                {s.glosses.join('; ')} <span className="muted">({s.partOfSpeech.join(', ')})</span>
              </li>
            ))}
          </ol>
          {entry.senses.length > 3 && <p className="muted">+{entry.senses.length - 3} more meanings on the full page.</p>}
          {!word.resolution.readingMatched && (
            <p className="muted">The automatic reading didn't match this entry, so check it's the right word.</p>
          )}
          <div className="badge-line"><ContentBadge meta={entry.meta} /></div>

          {word.resolution.entries.length > 1 && (
            <label className="field">
              <span className="muted">Other dictionary words spelled like this ({word.resolution.entries.length - 1})</span>
              <select value={entry.id} onChange={(e) => onChoose(e.target.value)}>
                {word.resolution.entries.map((e) => (
                  <option key={e.id} value={e.id}>
                    {(e.writings[0]?.text ?? e.readings[0]?.kana) + ' ' + (e.writings.length ? e.readings[0]?.kana ?? '' : '')} ·{' '}
                    {e.senses[0]?.glosses.slice(0, 2).join('; ')}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="row">
            {hasSentence ? (
              <span className="chip">✓ Saved with this sentence</span>
            ) : (
              <button
                onClick={async () => {
                  const now = new Date()
                  await saveWordWithSentence(
                    appDb,
                    {
                      id: newId(),
                      learnerId: localLearnerId,
                      itemId: entry.id,
                      sentence: sentence.text,
                      highlight: { start: word.start - sentence.start, end: word.end - sentence.start },
                      textId,
                      addedAt: now.toISOString(),
                    },
                    scheduler,
                    now,
                  )
                  await reload()
                  onChanged()
                }}
              >
                {saved ? 'Add this sentence' : 'Save with this sentence'}
              </button>
            )}
            <button
              className="secondary"
              onClick={async () => {
                if (marked) await unmarkKnown(appDb, localLearnerId, entry.id)
                else await markKnown(appDb, localLearnerId, entry.id, new Date())
                await reload()
                onChanged()
              }}
            >
              {marked ? 'Unmark known' : 'I know this'}
            </button>
            <button className="link" onClick={() => onOpenEntry(entry.id)}>Full entry →</button>
          </div>
          {saved && !hasSentence && <p className="muted">Already in your reviews; this adds the sentence to it.</p>}
          {contexts.length > 0 && (
            <p className="muted small-print">
              Your sentences for this word: {contexts.length}. They show on its page and on the back of its review cards.
            </p>
          )}
        </>
      )}
    </div>
  )
}

// ---- The text, word by word ----

const WordButton = ({
  word,
  status,
  selected,
  furigana,
  onSelect,
}: {
  word: Word
  status: WordStatus | undefined
  selected: boolean
  furigana: Furigana
  onSelect: () => void
}) => {
  if (word.kind === 'other') return <span lang="ja">{word.surface}</span>
  const showRuby = furigana === 'all' || (furigana === 'unknown' && word.kind === 'content' && status !== 'known')
  const found = word.resolution.entries.length > 0
  const mark = word.kind !== 'content' ? 'grammar' : !found ? 'missing' : (status ?? 'new')
  return (
    <button
      className={`rw rw-${mark}${selected ? ' selected' : ''}`}
      lang="ja"
      aria-pressed={selected}
      aria-label={`${word.surface}${word.kind === 'content' ? `, ${found ? statusText[status ?? 'new'] : 'not in dictionary'}` : ''}`}
      onClick={onSelect}
    >
      {word.tokens.map((t, i) => (
        <Fragment key={i}>
          {furiganaParts(t.surface, showRuby ? t.reading : undefined).map((p, j) =>
            p.rt ? (
              <ruby key={j}>
                {p.text}
                <rt>{p.rt}</rt>
              </ruby>
            ) : (
              <Fragment key={j}>{p.text}</Fragment>
            ),
          )}
        </Fragment>
      ))}
    </button>
  )
}

const ReadingView = ({
  text,
  onBack,
  onOpenEntry,
}: {
  text: ReadingText
  onBack: () => void
  onOpenEntry: (id: string) => void
}) => {
  const dictState = useDictionaryState()
  const realDictionary = hasRealDictionary(dictState)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [choices, setChoices] = useState<Map<number, string>>(new Map())
  const [statusOf, setStatusOf] = useState<((id: string) => WordStatus) | null>(null)
  const [furigana, setFurigana] = useState<Furigana>(loadFurigana)

  useEffect(() => {
    setAnalysis(null)
    buildAnalysis(text.text)
      .then(setAnalysis)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
    // Re-run when the dictionary becomes available, so lookups use JMdict.
  }, [text.text, realDictionary])

  const refreshStatus = useCallback(async () => {
    const [states, logs, known] = await Promise.all([
      appDb.reviewStates.where('learnerId').equals(localLearnerId).toArray(),
      appDb.reviewLogs.where('learnerId').equals(localLearnerId).toArray(),
      knownItemIds(appDb, localLearnerId),
    ])
    const finder = statusFinder(states, logs, known)
    setStatusOf(() => finder)
  }, [])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const words = useMemo(() => analysis?.sentences.flatMap((s) => s.words) ?? [], [analysis])
  const itemIdOf = useCallback(
    (w: Word) => choices.get(w.index) ?? w.resolution.entries[0]?.id,
    [choices],
  )
  const coverage = useMemo(
    () => (statusOf ? computeCoverage(words.map((word) => ({ word, itemId: itemIdOf(word) })), statusOf) : null),
    [words, statusOf, itemIdOf],
  )

  const statusFor = (w: Word) => {
    const id = itemIdOf(w)
    return id && statusOf ? statusOf(id) : undefined
  }

  const chosen = selected === null ? undefined : words[selected]

  return (
    <section>
      <button className="link" onClick={onBack}>← Your texts</button>
      <h2 className="small reader-title" lang="ja">{text.title || 'Untitled text'}</h2>
      {!realDictionary && (
        <p className="chip warning">
          The full dictionary isn't set up on this device yet, so only the small placeholder word list is used.
        </p>
      )}
      {error && <p className="chip warning">Couldn't analyse this text: {error}</p>}
      {!analysis && !error && <p className="muted">Reading the text…</p>}

      {analysis && coverage && <CoveragePanel coverage={coverage} />}

      {analysis && (
        <>
          <div className="row center-items reader-controls">
            <span className="muted">Furigana:</span>
            <div className="segmented" role="group" aria-label="Furigana">
              {(['off', 'unknown', 'all'] as const).map((f) => (
                <button
                  key={f}
                  aria-pressed={furigana === f}
                  onClick={() => {
                    setFurigana(f)
                    storeFurigana(f)
                  }}
                >
                  {f === 'off' ? 'Off' : f === 'unknown' ? 'Words not known' : 'All'}
                </button>
              ))}
            </div>
          </div>
          <p className="muted small-print legend-text">
            Tap any word. <span className="rw rw-new">Solid underline</span> = new,{' '}
            <span className="rw rw-learning">dashed</span> = learning, no line = known,{' '}
            <span className="rw rw-missing">dotted</span> = not in the dictionary. Furigana readings are automatic and
            may be wrong.
          </p>

          <div className="reader-text">
            {analysis.paragraphs.map((p, pi) => (
              <Fragment key={pi}>
                <p className="reader-paragraph" lang="ja">
                  {p.map((si) => (
                    <Fragment key={si}>
                      {withClosers(analysis.sentences[si]!.words).map((group) => (
                        <span key={group[0]!.index} className={group.length > 1 ? 'nobr' : undefined}>
                          {group.map((w) => (
                            <WordButton
                              key={w.index}
                              word={w}
                              status={statusFor(w)}
                              selected={selected === w.index}
                              furigana={furigana}
                              onSelect={() => setSelected(selected === w.index ? null : w.index)}
                            />
                          ))}
                        </span>
                      ))}
                    </Fragment>
                  ))}
                </p>
                {chosen && p.includes(chosen.sentence) && (
                  <WordPanel
                    key={`${chosen.index}-${itemIdOf(chosen) ?? ''}`}
                    word={chosen}
                    sentence={analysis.sentences[chosen.sentence]!}
                    textId={text.id}
                    itemId={itemIdOf(chosen)}
                    status={statusFor(chosen)}
                    onChoose={(id) => setChoices((c) => new Map(c).set(chosen.index, id))}
                    onChanged={() => void refreshStatus()}
                    onOpenEntry={onOpenEntry}
                    onClose={() => setSelected(null)}
                  />
                )}
              </Fragment>
            ))}
          </div>
          <p className="muted small-print">
            Words split by Lindera with the IPADIC dictionary (details in Settings → Sources).
          </p>
          <DictionaryCredit state={dictState} />
        </>
      )}
    </section>
  )
}

// ---- Texts ----

export const ReaderScreen = ({
  textId,
  onOpenText,
  onOpenEntry,
}: {
  textId?: string
  onOpenText: (textId: string | undefined) => void
  onOpenEntry: (id: string) => void
}) => {
  const tokenizer = useTokenizerState()
  const [texts, setTexts] = useState<ReadingText[] | null>(null)
  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  const reload = useCallback(async () => setTexts(await listTexts(appDb, localLearnerId)), [])

  useEffect(() => {
    void checkTokenizer()
    void reload()
  }, [reload])

  // Once the learner has set the reading helper up, keep the dictionary
  // import going too (it resumes where it stopped).
  useEffect(() => {
    if (tokenizer.state === 'ready') void ensureDictionary()
  }, [tokenizer.state])

  const open = texts?.find((t) => t.id === textId)
  if (textId && texts && !open) return <p>Text not found. <button className="link" onClick={() => onOpenText(undefined)}>Back</button></p>
  if (open && tokenizer.state === 'ready') {
    return <ReadingView text={open} onBack={() => onOpenText(undefined)} onOpenEntry={onOpenEntry} />
  }

  const ready = tokenizer.state === 'ready'
  const tooLong = draft.length > maxLength

  return (
    <section>
      <h2>Reading helper</h2>
      <p className="muted">
        Paste Japanese text: tap any word to look it up, save it with its sentence, and see how much you already
        know. Texts stay on this device (and in your backup).
      </p>
      <SetupPanel />

      <div className="panel">
        <label className="visually-hidden" htmlFor="reader-input">Japanese text</label>
        <textarea
          id="reader-input"
          lang="ja"
          rows={6}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="例：今日は雨が降っています。"
        />
        {tooLong && <p className="chip warning">That's over {maxLength.toLocaleString()} characters; please paste a shorter part.</p>}
        <button
          className="wide"
          disabled={!ready || !draft.trim() || tooLong}
          onClick={async () => {
            const now = new Date().toISOString()
            const text: ReadingText = {
              id: newId(),
              origin: 'learner',
              learnerId: localLearnerId,
              title: titleFor(draft),
              text: draft.trim(),
              createdAt: now,
              openedAt: now,
            }
            await saveText(appDb, text)
            setDraft('')
            await reload()
            onOpenText(text.id)
          }}
        >
          Read
        </button>
      </div>

      {texts && texts.length > 0 && (
        <section>
          <h3>Your texts</h3>
          <ul className="results">
            {texts.map((t) => (
              <li key={t.id} className="text-row">
                <button
                  className="result"
                  disabled={!ready}
                  onClick={async () => {
                    await saveText(appDb, { ...t, openedAt: new Date().toISOString() })
                    await reload()
                    onOpenText(t.id)
                  }}
                >
                  <span lang="ja">{t.title || 'Untitled text'}</span>
                  <span className="muted small-print">{[...t.text].length} characters</span>
                </button>
                {confirmDelete === t.id ? (
                  <span className="row">
                    <button
                      className="danger"
                      onClick={async () => {
                        await deleteText(appDb, localLearnerId, t.id)
                        setConfirmDelete(null)
                        await reload()
                      }}
                    >
                      Delete
                    </button>
                    <button className="secondary" onClick={() => setConfirmDelete(null)}>Keep</button>
                  </span>
                ) : (
                  <button className="link danger-link" onClick={() => setConfirmDelete(t.id)} aria-label={`Delete ${t.title}`}>
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
          {confirmDelete && (
            <p className="muted">Deleting a text keeps the words and sentences you saved from it.</p>
          )}
        </section>
      )}
    </section>
  )
}
