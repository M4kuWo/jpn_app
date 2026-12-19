import { useEffect, useMemo, useState } from 'react'
import { type Point, samplePath } from '../domain/strokes'
import { loadStrokes } from './strokes'

// Stroke order from KanjiVG: strokes drawn one after another, with stroke
// numbers, or stepped through by hand. Without motion (system setting) the
// animation is skipped and all strokes show at once.

export const useStrokes = (char: string) => {
  const [paths, setPaths] = useState<string[] | null | undefined>(undefined) // undefined = loading
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setError(null)
    if (!char) {
      setPaths(null) // nothing to load
      return
    }
    setPaths(undefined)
    let current = true // ignore an answer for a character no longer shown
    loadStrokes(char)
      .then((p) => current && setPaths(p))
      .catch((e: unknown) => current && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      current = false
    }
  }, [char])
  return { paths, error }
}

export const BoxGrid = () => (
  <g className="box-grid" aria-hidden="true">
    <line x1="54.5" y1="0" x2="54.5" y2="109" />
    <line x1="0" y1="54.5" x2="109" y2="54.5" />
  </g>
)

export const KanjivgCredit = () => (
  <p className="muted small-print">
    Stroke order:{' '}
    <a href="https://kanjivg.tagaini.net" target="_blank" rel="noreferrer">KanjiVG</a>, © Ulrich Apel,{' '}
    <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>.
  </p>
)

export const StrokeOrder = ({ char }: { char: string }) => {
  const { paths, error } = useStrokes(char)
  const [run, setRun] = useState(0) // bumping it restarts the animation
  const [step, setStep] = useState<number | null>(null) // null = animate all
  const starts = useMemo(() => (paths ?? []).map((d): Point => samplePath(d)[0] ?? [0, 0]), [paths])

  if (error) return <p className="muted">Stroke order couldn't load: {error}</p>
  if (paths === undefined) return <p className="muted">Loading stroke order…</p>
  if (paths === null) return <p className="muted">No stroke-order data for this character (run <code>npm run strokes:build</code>).</p>

  const shown = step === null ? paths.length : step
  return (
    <div className="stroke-order">
      <svg
        key={run}
        viewBox="0 0 109 109"
        className={`stroke-svg${step === null ? ' animate' : ''}`}
        role="img"
        aria-label={`Stroke order of ${char}: ${paths.length} strokes`}
      >
        <BoxGrid />
        {paths.map((d, i) => (
          <path
            key={i}
            d={d}
            pathLength={1}
            className={i < shown ? (step !== null && i === shown - 1 ? 'stroke current' : 'stroke') : 'stroke ghost'}
            style={{ animationDelay: `${i * 0.6}s` }}
          />
        ))}
        {paths.map((_, i) =>
          i < shown ? (
            <text key={i} x={starts[i]![0] - 4} y={starts[i]![1] - 2} className="stroke-number" style={{ animationDelay: `${i * 0.6}s` }}>
              {i + 1}
            </text>
          ) : null,
        )}
      </svg>
      <div className="row center">
        <button
          className="secondary"
          onClick={() => {
            setStep(null)
            setRun((r) => r + 1)
          }}
        >
          ▶ Play
        </button>
        <button className="secondary" onClick={() => setStep((s) => (s === null || s >= paths.length ? 1 : s + 1))}>
          Next stroke
        </button>
        <span className="muted">
          {step === null ? `${paths.length} strokes` : `Stroke ${step} of ${paths.length}`}
        </span>
      </div>
    </div>
  )
}
