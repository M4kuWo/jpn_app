// Fetches the word-splitting dictionary for the reading helper (T4).
//
//   npm run tokenizer:build              download the pinned release
//   npm run tokenizer:build -- <zip>     use an already downloaded zip
//
// Output: public/tokenizer/ (git-ignored): tokenizer-meta.json, the
// dictionary's binary files gzipped one by one (named *.gz.bin so no server
// adds its own Content-Encoding), and NOTICE.txt. The app downloads them on
// first use of the reading helper and keeps them in IndexedDB
// (src/storage/tokenizerStore.ts).
//
// What it is: Lindera's prebuilt IPADIC dictionary (Lindera is a Japanese
// morphological analyser in Rust, MIT; https://github.com/lindera/lindera),
// matching the `lindera-wasm` version in package.json. The data comes from
// mecab-ipadic-2.7.0-20070801 (© NAIST, with entries from ICOT Free
// Software). Its licence lets anyone redistribute it, original or modified,
// as long as the "NO WARRANTY" section ALWAYS travels with it: NOTICE.txt is
// copied next to the files, and Settings → Sources shows it in full.
// Read from the release zip's NOTICE.txt on 2026-11-21.
//
// Pinned by version and SHA-256 (from the GitHub release's asset digest), so
// a changed or tampered download is refused rather than shipped.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { unzipSync } from 'fflate'
import { tokenizerFileNames, type TokenizerMeta } from '../src/domain/morphology'

const release = '6.2.0'
const zipName = `lindera-ipadic-${release}.zip`
const url = `https://github.com/lindera/lindera/releases/download/v${release}/${zipName}`
const sha256 = '5ed4bba6b429030b0387df67d40d5751d35dedef0306f4bac6d957cad5f04b72'
const outDir = new URL('../public/tokenizer/', import.meta.url)
const localZip = process.argv[2]

const readZip = async (): Promise<Uint8Array> => {
  if (localZip) return new Uint8Array(readFileSync(localZip))
  console.log(`Downloading ${url} …`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`)
  return new Uint8Array(await res.arrayBuffer())
}

const zip = await readZip()
const digest = createHash('sha256').update(zip).digest('hex')
if (digest !== sha256) throw new Error(`${zipName}: SHA-256 is ${digest}, expected ${sha256}. Refusing to use it.`)

const unpacked = unzipSync(zip)
const fileIn = (name: string) => {
  const data = unpacked[`lindera-ipadic/${name}`]
  if (!data) throw new Error(`${zipName} has no ${name}`)
  return data
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const files: TokenizerMeta['files'] = tokenizerFileNames.map((name) => {
  const data = fileIn(name)
  const gz = gzipSync(data, { level: 9 })
  const stored = `${name}.gz.bin`
  writeFileSync(new URL(stored, outDir), gz)
  return { name, file: stored, bytes: data.length, gzBytes: gz.length }
})
writeFileSync(new URL('NOTICE.txt', outDir), fileIn('NOTICE.txt'))
// The app shows a committed copy of the notice (src/content/ipadic-NOTICE.txt);
// a release with different terms must be read and the copy updated first.
const shown = readFileSync(new URL('../src/content/ipadic-NOTICE.txt', import.meta.url))
if (Buffer.compare(Buffer.from(fileIn('NOTICE.txt')), shown) !== 0) {
  throw new Error('NOTICE.txt differs from src/content/ipadic-NOTICE.txt: read the new terms and update the copy')
}

const meta: TokenizerMeta = {
  version: `lindera-ipadic-${release}`,
  source: url,
  sha256,
  data: 'mecab-ipadic-2.7.0-20070801',
  files,
}
writeFileSync(new URL('tokenizer-meta.json', outDir), JSON.stringify(meta, null, 2))

const mb = (n: number) => (n / 1_000_000).toFixed(1)
console.log(
  `Tokenizer dictionary ${meta.version}: ${files.length} files, ` +
    `${mb(files.reduce((s, f) => s + f.gzBytes, 0))} MB to download ` +
    `(${mb(files.reduce((s, f) => s + f.bytes, 0))} MB unpacked) → public/tokenizer/`,
)
