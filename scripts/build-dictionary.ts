// Builds the app's dictionary files from JMdict and KANJIDIC2 (EDRDG).
//
//   npm run dict:build              download the latest files and build
//   npm run dict:build -- <folder>  build from a folder holding JMdict_e.gz
//                                   and kanjidic2.xml.gz (or unzipped files)
//
// Output: public/dict/ (git-ignored): jmdict-meta.json plus numbered chunks
// (most common words first), kanjidic2-meta.json plus one kanji file. The
// app imports them into IndexedDB on first use (src/storage/dictionaryStore.ts).
// Parsing lives in src/domain/jmdictParse.ts and src/domain/kanjidic.ts.
//
// Licence: JMdict and KANJIDIC2 are © James William Breen and the Electronic
// Dictionary Research and Development Group, CC BY-SA 4.0
// (https://www.edrdg.org/edrdg/licence.html, read 2026-11-20). The licence
// requires a regular update procedure for anything distributed; rerunning
// this script IS that procedure (monthly once the app is deployed). It also
// requires acknowledgement on a Sources screen and on web dictionary
// screens: see Settings → Sources and the dictionary footer. KANJIDIC2
// fields owned by others (licence section 8) are not read at all.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type DictionaryMeta, jmdictChunkSize } from '../src/domain/jmdict'
import { parseJmdict } from '../src/domain/jmdictParse'
import { type KanjidicMeta, parseKanjidic } from '../src/domain/kanjidic'

const base = 'http://ftp.edrdg.org/pub/Nihongo/'
const outDir = new URL('../public/dict/', import.meta.url)
const folder = process.argv[2]

// Reads <name>.gz (or <name> unzipped) from the folder, or downloads <name>.gz.
const readSource = async (name: string): Promise<string> => {
  if (folder) {
    const gz = join(folder, `${name}.gz`)
    if (existsSync(gz)) return gunzipSync(readFileSync(gz)).toString('utf8')
    return readFileSync(join(folder, name), 'utf8')
  }
  console.log(`Downloading ${base}${name}.gz …`)
  const res = await fetch(`${base}${name}.gz`)
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  return gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8')
}

const edrdg = {
  license: 'CC BY-SA 4.0',
  copyright: '© James William Breen and the Electronic Dictionary Research and Development Group',
  licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

// ---- JMdict ----
const { version, tagTexts, entries } = parseJmdict(await readSource('JMdict_e'))
entries.sort((a, b) => a.rank - b.rank || a.i - b.i)
const chunks: string[] = []
for (let i = 0; i < entries.length; i += jmdictChunkSize) {
  const name = `jmdict-${version}-${String(chunks.length).padStart(2, '0')}.json`
  writeFileSync(new URL(name, outDir), JSON.stringify(entries.slice(i, i + jmdictChunkSize)))
  chunks.push(name)
}
const jmdictMeta: DictionaryMeta = {
  source: 'JMdict',
  version,
  ...edrdg,
  sourceUrl: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
  entryCount: entries.length,
  chunks,
  tagTexts,
}
writeFileSync(new URL('jmdict-meta.json', outDir), JSON.stringify(jmdictMeta))
const common = entries.filter((e) => e.rank < 100).length
console.log(`JMdict ${version}: ${entries.length} entries (${common} common) in ${chunks.length} chunks`)

// ---- KANJIDIC2 ----
const kd = parseKanjidic(await readSource('kanjidic2.xml'))
const kanjiFile = `kanjidic2-${kd.version}.json`
writeFileSync(new URL(kanjiFile, outDir), JSON.stringify(kd.kanji))
const kanjidicMeta: KanjidicMeta = {
  source: 'KANJIDIC2',
  version: kd.version,
  databaseVersion: kd.databaseVersion,
  ...edrdg,
  sourceUrl: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
  count: kd.kanji.length,
  file: kanjiFile,
}
writeFileSync(new URL('kanjidic2-meta.json', outDir), JSON.stringify(kanjidicMeta))
console.log(`KANJIDIC2 ${kd.version}: ${kd.kanji.length} kanji`)
console.log('→ public/dict/')
