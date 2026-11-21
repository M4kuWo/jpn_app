import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import fixture from './fixtures/ipadic-tokens.json'
import { type RawToken, tokenizerFileNames, type TokenizerMeta } from './morphology'

// Runs the real analyser (lindera-wasm + the built IPADIC files) when
// `npm run tokenizer:build` has been run, and checks the captured fixture
// the other tests use is still what it produces. Skipped otherwise.
const root = new URL('../../', import.meta.url)
const metaFile = new URL('public/tokenizer/tokenizer-meta.json', root)
const built = existsSync(metaFile)

describe.skipIf(!built)('real analyser (Lindera + IPADIC)', () => {
  it('still produces the captured fixture tokens', async () => {
    const lindera = await import('lindera-wasm')
    await lindera.default({ module_or_path: readFileSync(new URL('node_modules/lindera-wasm/lindera_wasm_bg.wasm', root)) })
    const meta = JSON.parse(readFileSync(metaFile, 'utf8')) as TokenizerMeta
    const files = new Map(meta.files.map((f) => [f.name, new Uint8Array(gunzipSync(readFileSync(new URL(`public/tokenizer/${f.file}`, root))))]))
    const args = tokenizerFileNames.map((n) => files.get(n)!) as Parameters<typeof lindera.loadDictionaryFromBytes>
    const builder = new lindera.TokenizerBuilder()
    builder.setDictionaryInstance(lindera.loadDictionaryFromBytes(...args))
    builder.setMode('normal')
    const tokenizer = builder.build()
    for (const [sentence, tokens] of Object.entries(fixture as Record<string, RawToken[]>)) {
      const live = (tokenizer.tokenize(sentence) as RawToken[]).map(({ surface, isUnknown, details }) => ({ surface, isUnknown, details }))
      expect(live).toEqual(tokens)
    }
  })
})
