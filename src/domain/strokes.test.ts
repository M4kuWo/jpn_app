import { describe, expect, it } from 'vitest'
import fixture from './fixtures/kanjivg-strokes.json'
import { checkStroke, chunkOf, judgeStroke, type Point, pathLength, resample, samplePath, toBox } from './strokes'

// Real KanjiVG r20260714 strokes (CC BY-SA 3.0, © Ulrich Apel) for a few
// characters, copied from the built files. "Drawings" below are made by
// distorting them the way a hand would.
const strokes = (char: string): Point[][] => (fixture as Record<string, string[]>)[char]!.map(samplePath)

// Deterministic wobble so tests don't flake.
const wobble = (points: Point[], amount: number, shift: Point = [0, 0]): Point[] =>
  points.map(([x, y], i) => [x + shift[0] + Math.sin(i * 1.7) * amount, y + shift[1] + Math.cos(i * 2.3) * amount])

describe('path sampling', () => {
  it('follows KanjiVG paths: 十 is a horizontal then a vertical line', () => {
    const [first, second] = strokes('十')
    const dx = (s: Point[]) => Math.abs(s[s.length - 1]![0] - s[0]![0])
    const dy = (s: Point[]) => Math.abs(s[s.length - 1]![1] - s[0]![1])
    expect(dx(first!)).toBeGreaterThan(dy(first!) * 5)
    expect(dy(second!)).toBeGreaterThan(dx(second!) * 5)
  })

  it('resamples evenly, whatever the drawing speed', () => {
    const line: Point[] = [[0, 0], [1, 0], [2, 0], [10, 0]]
    const r = resample(line, 6)
    expect(r.map((p) => Math.round(p[0]))).toEqual([0, 2, 4, 6, 8, 10])
    expect(pathLength(r)).toBeCloseTo(10)
  })

  it('maps screen points into the 109 box and names chunk files', () => {
    expect(toBox([150, 300], 300)).toEqual([54.5, 109])
    expect(chunkOf('水')).toBe('strokes-06c.json')
    expect(chunkOf('あ')).toBe('strokes-030.json')
  })
})

describe('checking strokes', () => {
  it('accepts a wobbly, slightly shifted copy of each stroke', () => {
    for (const char of ['水', '口', 'あ', '川', '人']) {
      for (const s of strokes(char)) expect(checkStroke(wobble(s, 3, [5, -4]), s).ok).toBe(true)
    }
  })

  it('says "direction" for a stroke drawn backwards', () => {
    const [h] = strokes('十')
    expect(checkStroke([...h!].reverse(), h!)).toMatchObject({ ok: false, problem: 'direction' })
  })

  it('says "shape" for a different stroke', () => {
    const [h, v] = strokes('十')
    expect(checkStroke(v!, h!)).toMatchObject({ ok: false, problem: 'shape' })
  })

  it('rejects the right shape far from its place', () => {
    const [h] = strokes('十')
    expect(checkStroke(wobble(h!, 0, [0, 30]), h!).ok).toBe(false)
  })

  it('rejects half a stroke', () => {
    const [h] = strokes('十')
    expect(checkStroke(h!.slice(0, Math.floor(h!.length / 2)), h!).ok).toBe(false)
  })

  it('judges dots by where they are', () => {
    const dot = strokes('犬')[3]!
    expect(pathLength(dot)).toBeLessThan(20)
    expect(checkStroke(wobble(dot, 2, [4, 4]), dot).ok).toBe(true)
    expect(checkStroke(wobble(dot, 0, [-40, 30]), dot)).toMatchObject({ ok: false, problem: 'position' })
  })
})

describe('judging strokes in order', () => {
  it('spots a later stroke drawn too early', () => {
    const ten = strokes('十')
    expect(judgeStroke(ten[1]!, ten, 0)).toEqual({ ok: false, problem: 'order', looksLike: 1 })
    expect(judgeStroke(ten[0]!, ten, 0)).toEqual({ ok: true })
  })

  it('walks through 口 stroke by stroke', () => {
    const kuchi = strokes('口')
    kuchi.forEach((s, i) => expect(judgeStroke(wobble(s, 2), kuchi, i)).toEqual({ ok: true }))
  })
})
