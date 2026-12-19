import { useEffect, useState } from 'react'
import { allKana } from '../domain/kana'
import { kanjiIn } from '../domain/kanjidic'
import type { Kanji } from '../domain/types'
import { appDb, localLearnerId } from './appDb'
import { findEntries, findKanji } from './dictionary'
import { KanjivgCredit, StrokeOrder, useStrokes } from './StrokeOrder'
import { playCue } from './sounds'
import { type WritingMode, WritingPad, type WritingResult } from './WritingPad'

// Writing practice (T5): trace, write with hints, or write from memory,
// checked stroke by stroke against KanjiVG.

// Kana and kanji in a text, each once, in order (punctuation and Latin dropped).
export const practiceCharacters = (text: string) =>
  [...new Set([...text].filter((ch) => /[\p{Script=Han}ぁ-ゖァ-ヺ]/u.test(ch) && ch !== '々'))]

const modes: { mode: WritingMode; label: string; detail: string }[] = [
  { mode: 'trace', label: 'Trace', detail: 'draw over the grey character' },
  { mode: 'guided', label: 'Guided', detail: 'blank box; a stroke is shown after 2 misses' },
  { mode: 'memory', label: 'From memory', detail: 'only the meaning and reading are shown' },
]

const basicKana = allKana.filter((k) => k.group === 'basic')

// What to show when the character itself is hidden (from memory).
const Prompt = ({ char }: { char: string }) => {
  const [kanji, setKanji] = useState<Kanji | null | undefined>(undefined)
  useEffect(() => {
    void findKanji(char).then((k) => setKanji(k ?? null))
  }, [char])
  const kana = allKana.find((k) => k.hiragana === char || k.katakana === char)
  if (kana) {
    return (
      <p className="writing-prompt">
        {kana.hiragana === char ? 'Hiragana' : 'Katakana'} for <strong>{kana.romaji}</strong>
      </p>
    )
  }
  if (kanji === undefined) return <p className="muted">…</p>
  if (!kanji) return <p className="writing-prompt">Kanji (no details on this device yet)</p>
  return (
    <div className="writing-prompt">
      <p><strong>{kanji.meanings.slice(0, 3).join(', ') || 'Kanji'}</strong></p>
      <p className="muted" lang="ja">
        {[...kanji.onReadings.slice(0, 2), ...kanji.kunReadings.slice(0, 2)].join('、')}
      </p>
      {kanji.strokeCount && <p className="muted">{kanji.strokeCount} strokes</p>}
    </div>
  )
}

const Practice = ({
  chars,
  mode,
  onFinish,
}: {
  chars: string[]
  mode: WritingMode
  onFinish: () => void
}) => {
  const [position, setPosition] = useState(0)
  const [attempt, setAttempt] = useState(0) // bumps to redo the same character
  const [results, setResults] = useState<Map<string, WritingResult>>(new Map())
  const [showOrder, setShowOrder] = useState(false)
  const char = chars[position]!
  const { paths, error } = useStrokes(char)
  const result = results.get(`${position}:${attempt}`)
  const last = position === chars.length - 1

  const next = () => {
    setShowOrder(false)
    setAttempt(0)
    if (last) setPosition(chars.length)
    else setPosition((p) => p + 1)
  }

  if (position >= chars.length) {
    // First attempt per character counts; "write it again" is extra practice.
    const perChar = chars.map((c, i) => ({ char: c, first: results.get(`${i}:0`) }))
    return (
      <div className="panel">
        <h3>Done</h3>
        <ul className="writing-summary">
          {perChar.map(({ char: c, first }, i) => (
            <li key={i}>
              <span className="learn" lang="ja">{c}</span>{' '}
              {first ? (first.mistakes === 0 ? '✓ no mistakes' : `${first.mistakes} mistake${first.mistakes === 1 ? '' : 's'}`) : 'skipped'}
            </li>
          ))}
        </ul>
        <button className="wide" onClick={onFinish}>Practise something else</button>
      </div>
    )
  }

  return (
    <div>
      <p className="muted">
        Character {position + 1} of {chars.length}
      </p>
      {mode === 'memory' ? <Prompt char={char} /> : <p className="writing-target learn" lang="ja">{char}</p>}
      {error && <p className="chip warning">Stroke data couldn't load: {error}</p>}
      {paths === undefined && <p className="muted">Loading…</p>}
      {paths === null && (
        <p className="muted">
          No stroke data for <span lang="ja">{char}</span>. <button className="link" onClick={next}>Skip</button>
        </p>
      )}
      {paths && (
        <WritingPad
          key={`${position}:${attempt}`}
          char={char}
          paths={paths}
          mode={mode}
          onDone={(r) => {
            playCue(r.mistakes === 0 ? 'complete' : 'correct')
            setResults((m) => new Map(m).set(`${position}:${attempt}`, r))
          }}
        />
      )}
      {result && (
        <div className="panel center-text">
          <p>
            <strong>
              {result.mistakes === 0 ? '✓ All strokes right first time' : `Done, with ${result.mistakes} miss${result.mistakes === 1 ? '' : 'es'}`}
            </strong>
            {result.hinted > 0 && ` (${result.hinted} stroke${result.hinted === 1 ? '' : 's'} shown as a hint)`}
          </p>
          <div className="row center">
            <button className="secondary" onClick={() => setAttempt((a) => a + 1)}>Write it again</button>
            <button onClick={next}>{last ? 'Finish' : 'Next character'}</button>
          </div>
        </div>
      )}
      {!result && paths && (
        <div className="row center">
          <button className="link" onClick={() => setShowOrder((s) => !s)}>
            {showOrder ? 'Hide stroke order' : 'Show stroke order'}
          </button>
          <button className="link" onClick={next}>Skip</button>
        </div>
      )}
      {showOrder && <StrokeOrder char={char} />}
      <KanjivgCredit />
    </div>
  )
}

export const WritingScreen = ({ initial }: { initial?: string }) => {
  const [text, setText] = useState(initial ?? '')
  const [mode, setMode] = useState<WritingMode>('guided')
  const [session, setSession] = useState<{ chars: string[]; mode: WritingMode } | null>(
    initial ? { chars: practiceCharacters(initial), mode: 'guided' } : null,
  )
  const [savedKanji, setSavedKanji] = useState<string[]>([])

  useEffect(() => {
    void (async () => {
      const saved = await appDb.savedItems.where('learnerId').equals(localLearnerId).toArray()
      const entries = await findEntries(saved.map((s) => s.itemId))
      setSavedKanji([...new Set([...entries.values()].flatMap((e) => kanjiIn(e.writings[0]?.text ?? '')))])
    })()
  }, [])

  if (session) {
    return (
      <section>
        <button className="link" onClick={() => setSession(null)}>← Choose characters</button>
        <h2 className="small">Writing practice · {modes.find((m) => m.mode === session.mode)!.label}</h2>
        <Practice chars={session.chars} mode={session.mode} onFinish={() => setSession(null)} />
      </section>
    )
  }

  const chars = practiceCharacters(text)
  const sets: { label: string; text: string }[] = [
    { label: 'Hiragana', text: basicKana.map((k) => k.hiragana).join('') },
    { label: 'Katakana', text: basicKana.map((k) => k.katakana).join('') },
    ...(savedKanji.length ? [{ label: `Kanji in your saved words (${savedKanji.length})`, text: savedKanji.join('') }] : []),
  ]

  return (
    <section>
      <h2>Writing practice</h2>
      <p className="muted">
        Write kana and kanji with a pen or your finger. Each stroke is checked for order, direction and rough shape as
        you go. With a pen, the pad ignores your palm.
      </p>
      <div className="panel">
        <label className="field">
          <span>Characters to practise</span>
          <input lang="ja" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. 日本語 or あいう" />
        </label>
        <div className="row">
          {sets.map((s) => (
            <button key={s.label} className="secondary" onClick={() => setText(s.text)}>
              {s.label}
            </button>
          ))}
        </div>
        <p className="muted">{chars.length ? `${chars.length} character${chars.length === 1 ? '' : 's'}: ` : 'No kana or kanji yet.'}<span lang="ja">{chars.slice(0, 40).join('')}{chars.length > 40 ? '…' : ''}</span></p>
        <fieldset className="mode-choice">
          <legend>How</legend>
          {modes.map((m) => (
            <label key={m.mode} className="check">
              <input type="radio" name="writing-mode" checked={mode === m.mode} onChange={() => setMode(m.mode)} />
              <span>
                <strong>{m.label}</strong> <span className="muted">· {m.detail}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <button className="wide" disabled={chars.length === 0} onClick={() => setSession({ chars, mode })}>
          Start
        </button>
      </div>
    </section>
  )
}
