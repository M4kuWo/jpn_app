// Generates src/content/kanaLookalikes.ts: for each basic kana, the other
// kana of the same script whose shape is most similar.
//
// Source data: KanjiVG (https://kanjivg.tagaini.net), © Ulrich Apel,
// CC BY-SA 3.0. Download the release .xml.gz from
// https://github.com/KanjiVG/kanjivg/releases, gunzip it, then run:
//
//   npx tsx scripts/kana-lookalikes.ts <path/to/kanjivg-YYYYMMDD.xml> <release tag> <sha256 of the .xml.gz>
//
// Method (deliberately simple so it can be checked by eye):
// 1. Each kana's stroke paths are sampled into points (Bézier curves walked
//    in small steps) and drawn as thick lines on a 64×64 grid.
// 2. The grid is blurred, so strokes that are close but not identical still
//    overlap.
// 3. Similarity = cosine similarity of the two blurred grids (1 = identical).
// Only the 46 basic shapes per script are compared; dakuten/handakuten and
// combinations are handled as rules in the quiz engine, otherwise か/が would
// always be each other's closest match.

import { readFileSync, writeFileSync } from 'node:fs'
import { basicChart, toKatakanaChar } from '../src/domain/kana.ts'

const [xmlPath, releaseTag, sha256] = process.argv.slice(2)
if (!xmlPath || !releaseTag || !sha256) {
  console.error('usage: npx tsx scripts/kana-lookalikes.ts <kanjivg.xml> <release tag> <sha256>')
  process.exit(1)
}

const xml = readFileSync(xmlPath, 'utf8')

type Point = [number, number]

// KanjiVG stores one <kanji id="kvg:kanji_XXXXX"> block per character.
const strokePaths = (char: string): string[] => {
  const hex = char.codePointAt(0)!.toString(16).padStart(5, '0')
  const start = xml.indexOf(`<kanji id="kvg:kanji_${hex}">`)
  if (start < 0) throw new Error(`KanjiVG has no entry for ${char} (${hex})`)
  const block = xml.slice(start, xml.indexOf('</kanji>', start))
  return [...block.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]!)
}

// Minimal SVG path parser: the commands KanjiVG uses (M, L, H, V, C, S, Z,
// upper and lower case). Returns points sampled along the path.
const samplePath = (d: string): Point[] => {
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

const size = 64
const scale = size / 109 // KanjiVG drawings use a 109×109 box

const rasterize = (char: string): Float64Array => {
  const grid = new Float64Array(size * size)
  for (const d of strokePaths(char)) {
    for (const [px, py] of samplePath(d)) {
      const cx = px * scale
      const cy = py * scale
      // Pen radius ~2 cells, similar to a textbook stroke.
      for (let gy = Math.floor(cy - 2); gy <= Math.ceil(cy + 2); gy++) {
        for (let gx = Math.floor(cx - 2); gx <= Math.ceil(cx + 2); gx++) {
          if (gx < 0 || gy < 0 || gx >= size || gy >= size) continue
          if ((gx - cx) ** 2 + (gy - cy) ** 2 <= 4) grid[gy * size + gx] = 1
        }
      }
    }
  }
  return blur(grid, 3)
}

// Box blur, applied twice per axis (close to a Gaussian).
const blur = (grid: Float64Array, radius: number): Float64Array => {
  let current = grid
  for (let pass = 0; pass < 2; pass++) {
    for (const horizontal of [true, false]) {
      const out = new Float64Array(size * size)
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let sum = 0
          let count = 0
          for (let k = -radius; k <= radius; k++) {
            const sx = horizontal ? x + k : x
            const sy = horizontal ? y : y + k
            if (sx < 0 || sy < 0 || sx >= size || sy >= size) continue
            sum += current[sy * size + sx]!
            count++
          }
          out[y * size + x] = sum / count
        }
      }
      current = out
    }
  }
  return current
}

const cosine = (a: Float64Array, b: Float64Array) => {
  let dot = 0
  let na = 0
  let nb = 0
  for (let k = 0; k < a.length; k++) {
    dot += a[k]! * b[k]!
    na += a[k]! * a[k]!
    nb += b[k]! * b[k]!
  }
  return dot / Math.sqrt(na * nb)
}

const neighbours = 6

const basic = basicChart.flatMap((r) => r.cells).filter((k) => k !== null)

const compute = (script: 'hiragana' | 'katakana') => {
  const chars = basic.map((k) => ({
    id: k.id,
    char: script === 'hiragana' ? k.hiragana : toKatakanaChar(k.hiragana),
  }))
  const grids = new Map(chars.map((c) => [c.id, rasterize(c.char)]))
  const result: Record<string, [string, number][]> = {}
  for (const a of chars) {
    result[a.id] = chars
      .filter((b) => b.id !== a.id)
      .map((b): [string, number] => [b.id, Math.round(cosine(grids.get(a.id)!, grids.get(b.id)!) * 1000) / 1000])
      .sort((x, y) => y[1] - x[1])
      .slice(0, neighbours)
  }
  return { chars, result }
}

const hira = compute('hiragana')
const kata = compute('katakana')

// Human-readable preview for checking by eye.
const charOf = new Map<string, string>()
for (const c of hira.chars) charOf.set(`h:${c.id}`, c.char)
for (const c of kata.chars) charOf.set(`k:${c.id}`, c.char)
for (const [prefix, data] of [['h', hira], ['k', kata]] as const) {
  for (const c of data.chars) {
    const list = data.result[c.id]!.map(([id, s]) => `${charOf.get(`${prefix}:${id}`)}${s.toFixed(2)}`).join(' ')
    console.log(`${c.char}  ${list}`)
  }
}

const format = (r: Record<string, [string, number][]>) =>
  Object.entries(r)
    .map(([id, list]) => `    '${id}': [${list.map(([n, s]) => `['${n}', ${s}]`).join(', ')}],`)
    .join('\n')

const out = `// GENERATED by scripts/kana-lookalikes.ts. Do not edit by hand; rerun the script.
//
// Shape similarity between basic kana, derived from KanjiVG stroke data.
// Content kind 2 (open data) + 1 (rule-derived): see docs/conventions/content.md.
// Source: KanjiVG ${releaseTag} (https://kanjivg.tagaini.net),
//   © Ulrich Apel, licensed CC BY-SA 3.0
//   (https://creativecommons.org/licenses/by-sa/3.0/).
//   kanjivg-${releaseTag.replace(/^r/, '')}.xml.gz sha256 ${sha256}
// This derived data is likewise licensed CC BY-SA 3.0.
//
// For each kana id: up to ${neighbours} most similar kana of the same script,
// as [id, cosine similarity of blurred stroke rasters], most similar first.

export const kanaLookalikeSource = {
  name: 'KanjiVG',
  release: '${releaseTag}',
  url: 'https://kanjivg.tagaini.net',
  license: 'CC BY-SA 3.0',
  copyright: '© Ulrich Apel',
} as const

export const kanaLookalikes: Record<'hiragana' | 'katakana', Record<string, [string, number][]>> = {
  hiragana: {
${format(hira.result)}
  },
  katakana: {
${format(kata.result)}
  },
}
`

writeFileSync(new URL('../src/content/kanaLookalikes.ts', import.meta.url), out)
console.log('wrote src/content/kanaLookalikes.ts')
