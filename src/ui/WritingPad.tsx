import { useEffect, useMemo, useRef, useState } from 'react'
import { judgeStroke, kanjivgBox, type Point, samplePath, type StrokeFeedback } from '../domain/strokes'
import { BoxGrid } from './StrokeOrder'

// Draw a character stroke by stroke with a pen, finger or mouse; each stroke
// is checked against KanjiVG as soon as it's drawn.
//
// Palm rejection (tools-track "Pen and handwriting"): once a pen has touched
// the pad, touches are ignored until the pad is reset, so a resting palm
// can't draw. Only one pointer draws at a time, and `touch-action: none`
// (CSS) keeps the page from scrolling while drawing.

export type WritingMode = 'trace' | 'guided' | 'memory'

export type WritingResult = { strokes: number; mistakes: number; hinted: number }

const message = (f: StrokeFeedback, index: number): string => {
  if (f.ok) return ''
  switch (f.problem) {
    case 'order':
      return `That looks like stroke ${f.looksLike + 1}. Stroke ${index + 1} comes first.`
    case 'direction':
      return `Right line, but drawn the other way round. Check where stroke ${index + 1} starts.`
    case 'position':
      return `Right kind of stroke, but not in the right place.`
    case 'shape':
      return `That doesn't match stroke ${index + 1}. Try again.`
  }
}

const hintAfter = 2 // misses on one stroke before it's shown

export const WritingPad = ({
  char,
  paths,
  mode,
  onDone,
}: {
  char: string
  paths: string[]
  mode: WritingMode
  onDone: (result: WritingResult) => void
}) => {
  const expected = useMemo(() => paths.map(samplePath), [paths])
  const [index, setIndex] = useState(0)
  const [misses, setMisses] = useState<number[]>(() => paths.map(() => 0))
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null)
  // The learner's own accepted strokes, kept as drawn. (Until 2026-12-06 an
  // accepted stroke was replaced by the KanjiVG model stroke, which looked
  // like a wrong い or く to the learner: KanjiVG's shapes are a reference
  // style, not their handwriting.)
  const [ink, setInk] = useState<Point[][]>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const liveRef = useRef<SVGPolylineElement>(null)
  const drawing = useRef<{ id: number; points: Point[] } | null>(null)
  const penSeen = useRef(false)

  const done = index >= paths.length
  const missesHere = misses[index] ?? 0
  const showHint = !done && (mode === 'trace' || missesHere >= hintAfter)

  useEffect(() => {
    if (done) {
      onDone({
        strokes: paths.length,
        mistakes: misses.reduce((a, b) => a + b, 0),
        hinted: misses.filter((m) => m >= hintAfter).length,
      })
    }
    // Report once, when the last stroke is accepted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const toBoxPoint = (e: React.PointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect()
    return [((e.clientX - rect.left) / rect.width) * kanjivgBox, ((e.clientY - rect.top) / rect.height) * kanjivgBox]
  }

  const drawLive = (points: Point[]) => {
    liveRef.current?.setAttribute('points', points.map((p) => p.join(',')).join(' '))
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (done) return
    if (e.pointerType === 'pen') penSeen.current = true
    if (e.pointerType === 'touch' && penSeen.current) return // a palm while using a pen
    if (drawing.current) return // already drawing with another pointer
    try {
      e.currentTarget.setPointerCapture(e.pointerId) // keep the stroke if it leaves the pad
    } catch {
      // Not capturable (e.g. a pointer that already ended): drawing still works.
    }
    drawing.current = { id: e.pointerId, points: [toBoxPoint(e)] }
    drawLive(drawing.current.points)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drawing.current
    if (!d || d.id !== e.pointerId) return
    // Coalesced events give the full detail of fast pen movements.
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    for (const c of events.length ? events : [e.nativeEvent]) {
      const rect = svgRef.current!.getBoundingClientRect()
      d.points.push([((c.clientX - rect.left) / rect.width) * kanjivgBox, ((c.clientY - rect.top) / rect.height) * kanjivgBox])
    }
    drawLive(d.points)
  }

  const finish = (e: React.PointerEvent, cancelled: boolean) => {
    const d = drawing.current
    if (!d || d.id !== e.pointerId) return
    drawing.current = null
    drawLive([])
    if (cancelled || d.points.length < 2) return
    const result = judgeStroke(d.points, expected, index)
    if (result.ok) {
      setInk((strokes) => [...strokes, d.points])
      setFeedback({ text: `Stroke ${index + 1} ✓`, ok: true })
      setIndex((i) => i + 1)
    } else {
      setMisses((m) => m.map((v, i) => (i === index ? v + 1 : v)))
      setFeedback({ text: message(result, index), ok: false })
    }
  }

  return (
    <div className="writing">
      <svg
        ref={svgRef}
        viewBox="0 0 109 109"
        className="writing-pad"
        role="img"
        aria-label={`Writing area for ${char}. Draw stroke ${Math.min(index + 1, paths.length)} of ${paths.length}.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
      >
        <BoxGrid />
        {mode === 'trace' && paths.map((d, i) => (i >= index ? <path key={`g${i}`} d={d} className="stroke ghost" /> : null))}
        {/* When finished, the model sits under the learner's ink for comparison. */}
        {done && paths.map((d, i) => <path key={`m${i}`} d={d} className="stroke model" />)}
        {ink.map((points, i) => (
          <polyline key={i} points={points.map((p) => p.join(',')).join(' ')} className="stroke written" />
        ))}
        {showHint && <path key={`hint-${index}-${missesHere}`} d={paths[index]} pathLength={1} className="stroke hint" />}
        <polyline ref={liveRef} className="stroke live" points="" />
      </svg>
      <p className={`writing-feedback ${feedback ? (feedback.ok ? 'ok' : 'wrong') : ''}`} role="status" aria-live="polite">
        {feedback ? (feedback.ok ? '✓ ' : '✕ ') + feedback.text.replace(/ ✓$/, '') : `Draw stroke 1 of ${paths.length}.`}
        {!done && feedback?.ok && ` Next: stroke ${index + 1} of ${paths.length}.`}
      </p>
      {done && <p className="muted small-print center-text">Your strokes in white; the thin coloured lines are the KanjiVG model.</p>}
    </div>
  )
}
