// Builds stroke-order data for kana and kanji from KanjiVG (T5).
//
//   npm run strokes:build              download the pinned release
//   npm run strokes:build -- <xml.gz>  use an already downloaded file
//
// Output: public/strokes/ (git-ignored): strokes-meta.json plus chunk files
// (characters grouped by code point >> 8), each mapping a character to its
// strokes' SVG path data in stroke order. The app fetches a chunk when a
// character is first shown and keeps it on the device
// (src/storage/strokeStore.ts).
//
// Licence: KanjiVG © Ulrich Apel, CC BY-SA 3.0 (file header of release
// r20260714, read 2026-11-20 for T1b). Derived data (these files) is
// CC BY-SA 3.0 too; credited in Settings → Sources and on the writing
// screen. Same pinned release and SHA-256 as scripts/kana-lookalikes.ts.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { chunkOf, type StrokeChunk, type StrokesMeta } from '../src/domain/strokes'

const release = 'r20260714'
const file = 'kanjivg-20260714.xml.gz'
const url = `https://github.com/KanjiVG/kanjivg/releases/download/${release}/${file}`
const sha256 = 'd4a8e5e11533fe6a5d81a158b2c153964322641d2982c90a919461f3c06dca6b'
const outDir = new URL('../public/strokes/', import.meta.url)

const readGz = async (): Promise<Buffer> => {
  if (process.argv[2]) return readFileSync(process.argv[2])
  console.log(`Downloading ${url} …`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  return Buffer.from(await res.arrayBuffer())
}

const gz = await readGz()
const digest = createHash('sha256').update(gz).digest('hex')
if (digest !== sha256) throw new Error(`${file}: SHA-256 is ${digest}, expected ${sha256}. Refusing to use it.`)
const xml = gunzipSync(gz).toString('utf8')

const chunks = new Map<string, StrokeChunk>()
let count = 0
for (const m of xml.matchAll(/<kanji id="kvg:kanji_([0-9a-f]+)">([\s\S]*?)<\/kanji>/g)) {
  const char = String.fromCodePoint(parseInt(m[1]!, 16))
  // Paths are named …-s1, -s2, …: sort by that number (the stroke order).
  const strokes = [...m[2]!.matchAll(/<path id="[^"]*-s(\d+)"[^>]*\sd="([^"]+)"/g)]
    .map((p) => [Number(p[1]), p[2]!] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, d]) => d)
  if (strokes.length === 0) continue
  const name = chunkOf(char)
  const chunk = chunks.get(name) ?? {}
  chunk[char] = strokes
  chunks.set(name, chunk)
  count++
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
let bytes = 0
for (const [name, chunk] of chunks) {
  const json = JSON.stringify(chunk)
  bytes += json.length
  writeFileSync(new URL(name, outDir), json)
}
const meta: StrokesMeta = { release, sha256, count, chunks: [...chunks.keys()].sort() }
writeFileSync(new URL('strokes-meta.json', outDir), JSON.stringify(meta, null, 2))
console.log(`KanjiVG ${release}: ${count} characters in ${chunks.size} files, ${(bytes / 1_000_000).toFixed(1)} MB → public/strokes/`)
