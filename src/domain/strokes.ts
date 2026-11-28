// Stroke data and handwriting checking (T5). Strokes come from KanjiVG
// (https://kanjivg.tagaini.net, © Ulrich Apel, CC BY-SA 3.0): one SVG path
// per stroke, in stroke order, drawn in a 109×109 box. Checking a drawing
// against the expected character is our own rule-based code (tools-track:
// "built in-house against KanjiVG data"); it judges count, order, direction
// and rough shape, not handwriting style.

export type Point = [number, number]

export const kanjivgBox = 109

// Built by scripts/build-strokes.ts into public/strokes/.
export type StrokesMeta = {
  release: string // e.g. 'r20260714'
  sha256: string
  count: number
  chunks: string[] // file names; chunk = code point >> 8, in hex
}
export type StrokeChunk = Record<string, string[]> // character → path data per stroke

export const chunkOf = (char: string) => `strokes-${(char.codePointAt(0)! >> 8).toString(16).padStart(3, '0')}.json`

// Minimal SVG path parser for the commands KanjiVG uses (M, L, H, V, C, S,
// Z, upper and lower case). Returns points sampled along the path.
export const samplePath = (d: string): Point[] => {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? []
  const points: Point[] = []
  let i = 0
  let cmd = ''
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let lastCtrl: Point | null = null
  const num = () => Number(tokens[i++])
  const cubic = (p0: Point, p1: Point, p2: Point, p3: Point) => {
    for (let s = 1; s <= 16; s++) {
      const t = s / 16
      const u = 1 - t
      points.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      ])
    }
  }
  const line = (to: Point) => {
    for (let s = 1; s <= 8; s++) {
      const t = s / 8
      points.push([x + (to[0] - x) * t, y + (to[1] - y) * t])
    }
  }
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i]!)) cmd = tokens[i++]!
    const rel = cmd === cmd.toLowerCase()
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    switch (cmd.toUpperCase()) {
      case 'M': {
        x = ox + num()
        y = oy + num()
        startX = x
        startY = y
        points.push([x, y])
        cmd = rel ? 'l' : 'L' // further pairs after M are line-tos
        lastCtrl = null
        break
      }
      case 'L': {
        const to: Point = [ox + num(), oy + num()]
        line(to)
        ;[x, y] = to
        lastCtrl = null
        break
      }
      case 'H': {
        const to: Point = [ox + num(), y]
        line(to)
        ;[x, y] = to
        lastCtrl = null
        break
      }
      case 'V': {
        const to: Point = [x, oy + num()]
        line(to)
        ;[x, y] = to
        lastCtrl = null
        break
      }
      case 'C': {
        const p1: Point = [ox + num(), oy + num()]
        const p2: Point = [ox + num(), oy + num()]
        const p3: Point = [ox + num(), oy + num()]
        cubic([x, y], p1, p2, p3)
        lastCtrl = p2
        ;[x, y] = p3
        break
      }
      case 'S': {
        // First control point is the reflection of the previous one.
        const p1: Point = lastCtrl ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y]
        const p2: Point = [ox + num(), oy + num()]
        const p3: Point = [ox + num(), oy + num()]
        cubic([x, y], p1, p2, p3)
        lastCtrl = p2
        ;[x, y] = p3
        break
      }
      case 'Z': {
        line([startX, startY])
        x = startX
        y = startY
        lastCtrl = null
        break
      }
      default:
        throw new Error(`Unsupported path command "${cmd}" in ${d}`)
    }
  }
  return points
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

export const pathLength = (points: Point[]) =>
  points.reduce((sum, p, i) => (i === 0 ? 0 : sum + dist(points[i - 1]!, p)), 0)

// n points spaced evenly along the line (so fast and slow drawing compare alike).
export const resample = (points: Point[], n: number): Point[] => {
  if (points.length === 0) return []
  if (points.length === 1) return Array.from({ length: n }, () => points[0]!)
  const total = pathLength(points)
  if (total === 0) return Array.from({ length: n }, () => points[0]!)
  const step = total / (n - 1)
  const out: Point[] = [points[0]!]
  let carried = 0
  for (let i = 1; i < points.length && out.length < n; i++) {
    let a = points[i - 1]!
    const b = points[i]!
    let seg = dist(a, b)
    while (carried + seg >= step && out.length < n) {
      const t = (step - carried) / seg
      const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      out.push(p)
      a = p
      seg = dist(a, b)
      carried = 0
    }
    carried += seg
  }
  while (out.length < n) out.push(points[points.length - 1]!)
  return out
}

// Distance from a point to the nearest point on a polyline.
const toPolyline = (p: Point, poly: Point[]) => {
  let best = Infinity
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1]!
    const b = poly[i]!
    const abx = b[0] - a[0]
    const aby = b[1] - a[1]
    const len2 = abx * abx + aby * aby
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / len2))
    best = Math.min(best, dist(p, [a[0] + abx * t, a[1] + aby * t]))
  }
  return poly.length === 1 ? dist(p, poly[0]!) : best
}

const meanToPolyline = (points: Point[], poly: Point[]) => points.reduce((sum, p) => sum + toPolyline(p, poly), 0) / points.length

// Average agreement of the two lines' local directions: 1 = same way,
// -1 = drawn backwards.
const directionAgreement = (a: Point[], b: Point[]) => {
  let sum = 0
  for (let i = 1; i < a.length; i++) {
    const ax = a[i]![0] - a[i - 1]![0]
    const ay = a[i]![1] - a[i - 1]![1]
    const bx = b[i]![0] - b[i - 1]![0]
    const by = b[i]![1] - b[i - 1]![1]
    const n = Math.hypot(ax, ay) * Math.hypot(bx, by)
    sum += n === 0 ? 0 : (ax * bx + ay * by) / n
  }
  return sum / (a.length - 1)
}

// ---- Checking a drawn stroke ----
//
// All in KanjiVG units (the 109 box). Same idea as common handwriting
// checkers (e.g. Hanzi Writer's stroke matcher): the drawn line must stay
// close to the expected curve, cover all of it, run the same way, and start
// and end near the right places. Tolerances are generous on purpose: this
// is practice feedback, not a handwriting exam. Tuned with strokes.test.ts.

export const tolerance = {
  shape: 12, // mean distance, drawn → expected curve and expected → drawn
  ends: 22, // start and end points
  dot: 18, // very short strokes (dots): only the position matters
  dotLength: 20, // expected strokes shorter than this count as dots
}

const samples = 24

export type StrokeProblem = 'shape' | 'position' | 'direction'

export type StrokeResult = { ok: boolean; problem?: StrokeProblem; distance: number }

export const checkStroke = (drawn: Point[], expected: Point[]): StrokeResult => {
  const d = resample(drawn, samples)
  const e = resample(expected, samples)
  if (d.length === 0) return { ok: false, problem: 'shape', distance: Infinity }
  // Dots and ticks: shape barely exists, so compare where they are.
  if (pathLength(expected) < tolerance.dotLength) {
    const centre = (ps: Point[]): Point => [
      ps.reduce((s, p) => s + p[0], 0) / ps.length,
      ps.reduce((s, p) => s + p[1], 0) / ps.length,
    ]
    const off = dist(centre(d), centre(e))
    return off <= tolerance.dot ? { ok: true, distance: off } : { ok: false, problem: 'position', distance: off }
  }
  const distance = Math.max(meanToPolyline(d, e), meanToPolyline(e, d))
  if (distance > tolerance.shape) return { ok: false, problem: 'shape', distance }
  if (directionAgreement(d, e) < 0) return { ok: false, problem: 'direction', distance }
  if (dist(d[0]!, e[0]!) > tolerance.ends || dist(d[d.length - 1]!, e[e.length - 1]!) > tolerance.ends) {
    return { ok: false, problem: 'position', distance }
  }
  return { ok: true, distance }
}

// Which expected stroke a drawn stroke looks most like (for "wrong order").
export const closestStroke = (drawn: Point[], expected: Point[][]): number => {
  let best = -1
  let bestDistance = Infinity
  expected.forEach((e, i) => {
    const r = checkStroke(drawn, e)
    if (r.ok && r.distance < bestDistance) {
      best = i
      bestDistance = r.distance
    }
  })
  return best
}

export type StrokeFeedback =
  | { ok: true }
  | { ok: false; problem: StrokeProblem }
  | { ok: false; problem: 'order'; looksLike: number } // drew stroke n+1 (0-based index) too early

// Feedback for the stroke the learner just drew as stroke number `index`.
export const judgeStroke = (drawn: Point[], expected: Point[][], index: number): StrokeFeedback => {
  const target = expected[index]
  if (!target) return { ok: false, problem: 'shape' }
  const r = checkStroke(drawn, target)
  if (r.ok) return { ok: true }
  const other = closestStroke(drawn, expected)
  if (other > index) return { ok: false, problem: 'order', looksLike: other }
  return { ok: false, problem: r.problem ?? 'shape' }
}

// Screen point (in a square canvas of `size` pixels) → KanjiVG units.
export const toBox = ([x, y]: Point, size: number): Point => [(x / size) * kanjivgBox, (y / size) * kanjivgBox]
