// Builds the learner's personal deck packs (content kind 3: decks Claude made
// on request) from source lists in personal/decks/*.json into
// personal/out/, served to the app by the dev server at /my-decks/ (see
// vite.config.ts). personal/ is git-ignored: learner content is never
// committed or bundled with the app (docs/conventions/content.md).
//
//   npm run my-decks:build   (needs the dictionary: npm run dict:build)
//
// Source list format (one deck per file):
//   { id, name, goal?, skills, answerMode?, request, date,
//     words?: [spelling, reading][]          -> JMdict entries (by reference)
//     layout?, cards?: Record<field, value>[] -> learner cards, every field
//                                                 recorded as AI-written }
// A word is matched to the JMdict entry that has both the spelling (as a
// writing, or as a reading for kana words) and the reading; among several,
// the most common. Unmatched words are reported and left out, never guessed.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { type DeckPack, parseDeckPack } from '../src/domain/deckPack'
import { type CompactEntry, type DictionaryMeta, jmdictId } from '../src/domain/jmdict'
import type { AnswerMode, CardLayout, FieldSource, Skill } from '../src/domain/types'

type Source = {
  id: string
  name: string
  goal?: string
  skills: Skill[]
  answerMode?: AnswerMode
  request: string
  date: string
  words?: [string, string][]
  layout?: CardLayout
  cards?: Record<string, string>[]
}

const root = new URL('../', import.meta.url)
const dictDir = new URL('public/dict/', root)
const srcDir = new URL('personal/decks/', root)
const outDir = new URL('personal/out/', root)

const meta = JSON.parse(readFileSync(new URL('jmdict-meta.json', dictDir), 'utf8')) as DictionaryMeta
const entries = meta.chunks.flatMap((n) => JSON.parse(readFileSync(new URL(n, dictDir), 'utf8')) as CompactEntry[])
const byKey = new Map<string, CompactEntry[]>()
for (const e of entries) {
  for (const key of [...e.k.map((k) => k[0]), ...e.r.map((r) => r[0])]) {
    const list = byKey.get(key) ?? []
    list.push(e)
    byKey.set(key, list)
  }
}

const findEntry = (spelling: string, reading: string): CompactEntry | undefined =>
  (byKey.get(spelling) ?? [])
    .filter((e) => (e.k.some((k) => k[0] === spelling) || e.k.length === 0 || spelling === reading) && e.r.some((r) => r[0] === reading))
    .sort((a, b) => a.rank - b.rank)[0]

if (!existsSync(srcDir)) throw new Error('No personal/decks/ folder')
mkdirSync(outDir, { recursive: true })
const index: { id: string; name: string; file: string; words: number; cards: number }[] = []
let problems = 0

for (const file of readdirSync(srcDir).filter((f) => f.endsWith('.json')).sort()) {
  const src = JSON.parse(readFileSync(new URL(file, srcDir), 'utf8')) as Source
  const ids: string[] = []
  for (const [spelling, reading] of src.words ?? []) {
    const e = findEntry(spelling, reading)
    if (e) ids.push(jmdictId(e.i))
    else {
      problems++
      console.warn(`  ${src.id}: no JMdict entry for ${spelling} (${reading}), left out`)
    }
  }
  const ai: FieldSource = { kind: 'aiWritten', generatedBy: { tool: 'Claude', prompt: src.request, date: src.date } }
  const pack: DeckPack = parseDeckPack({
    format: 'jpn-app-deck-pack',
    version: 1,
    id: `my-${src.id}`,
    name: src.name,
    ...(src.goal && { goal: src.goal }),
    skills: src.skills,
    ...(src.answerMode && { answerMode: src.answerMode }),
    origin: 'madeOnRequest',
    madeOnRequest: { by: 'Claude', date: src.date, request: src.request },
    words: [...new Set(ids)],
    ...(src.layout && { layout: src.layout }),
    ...(src.cards && {
      cards: src.cards.map((fields) => ({ fields, sources: Object.fromEntries(Object.keys(fields).map((f) => [f, ai])) })),
    }),
  })
  const out = `${src.id}.json`
  writeFileSync(new URL(out, outDir), JSON.stringify(pack))
  index.push({ id: pack.id, name: pack.name, file: out, words: pack.words.length, cards: pack.cards?.length ?? 0 })
  console.log(`${pack.name}: ${pack.words.length} dictionary words, ${pack.cards?.length ?? 0} own cards`)
}
writeFileSync(new URL('index.json', outDir), JSON.stringify(index))
if (problems) console.warn(`${problems} word(s) not found; see above.`)
