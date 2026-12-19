import { useState } from 'react'
import { isWritable } from '../domain/answers'
import { useStrokes } from './StrokeOrder'
import { WritingPad, type WritingResult } from './WritingPad'

// Answer a "say it in Japanese" card by writing the word, one character at
// a time, each checked stroke by stroke (guided: a stroke is shown after two
// misses). Characters without stroke data, and ー or punctuation, are filled
// in for you.

export type WrittenAnswer = { mistakes: number; hinted: number; ms: number }

export const WriteAnswer = ({ text, onDone }: { text: string; onDone: (answer: WrittenAnswer) => void }) => {
  const chars = [...text]
  const [position, setPosition] = useState(() => firstWritable(chars, 0))
  const [total, setTotal] = useState({ mistakes: 0, hinted: 0 })
  const [startedAt] = useState(() => Date.now())
  const char = chars[position] ?? ''
  const { paths } = useStrokes(char)

  const advance = (r: WritingResult | null) => {
    const sum = r ? { mistakes: total.mistakes + r.mistakes, hinted: total.hinted + r.hinted } : total
    setTotal(sum)
    const next = firstWritable(chars, position + 1)
    if (next >= chars.length) onDone({ ...sum, ms: Date.now() - startedAt })
    else setPosition(next)
  }

  if (position >= chars.length) return null
  return (
    <div className="write-answer">
      <p className="written-so-far" lang="ja" aria-label="Written so far">
        {chars.map((c, i) => (
          <span key={i} className={i < position || !isWritable(c) ? 'learn' : i === position ? 'slot current' : 'slot'}>
            {i < position || !isWritable(c) ? c : '　'}
          </span>
        ))}
      </p>
      {paths === undefined && <p className="muted">Loading…</p>}
      {paths === null && (
        // No stroke data: this character is given, so the word can still be finished.
        <p className="muted">
          No stroke data for the next character. <button className="link" onClick={() => advance(null)}>Fill it in</button>
        </p>
      )}
      {paths && <WritingPad key={position} char={char} paths={paths} mode="guided" onDone={(r) => advance(r)} />}
    </div>
  )
}

const firstWritable = (chars: string[], from: number) => {
  let i = from
  while (i < chars.length && !isWritable(chars[i]!)) i++
  return i
}
