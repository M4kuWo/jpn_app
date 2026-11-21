import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
// Regenerates src/domain/fixtures/ipadic-tokens.json: real Lindera + IPADIC
// output for the test sentences (original sentences written for the tests).
// Needs `npm run tokenizer:build` first. Run: node scripts/capture-token-fixture.mjs
const root = new URL('../', import.meta.url).pathname
const { default: init, TokenizerBuilder, loadDictionaryFromBytes } = await import(root + 'node_modules/lindera-wasm/lindera_wasm.js')
await init({ module_or_path: readFileSync(root + 'node_modules/lindera-wasm/lindera_wasm_bg.wasm') })
const meta = JSON.parse(readFileSync(root + 'public/tokenizer/tokenizer-meta.json'))
const f = Object.fromEntries(meta.files.map(x => [x.name, new Uint8Array(gunzipSync(readFileSync(root + 'public/tokenizer/' + x.file)))]))
const dict = loadDictionaryFromBytes(...['metadata.json','dict.trie','dict.valsidx','dict.vals','dict.wordsidx','dict.words','matrix.mtx','char_def.bin','unk.bin'].map(n => f[n]))
const b = new TokenizerBuilder(); b.setDictionaryInstance(dict); b.setMode('normal'); const tk = b.build()
const sentences = ['昨日、友達と日本語を勉強していました。', 'お茶を飲みたくない。', 'ピカチュウは可愛い！', '東京に行った。', '今日は静かな日です。', '日本人の人が来る。', 'かわいい猫を見てください。', '3人で食べました。', '携帯電話を買いたい。', '電車で学校に行きます。', '友達に会えなかった。', '音楽を聞くのが好きだ。']
const out = Object.fromEntries(sentences.map(s => [s, tk.tokenize(s).map(t => ({ surface: t.surface, isUnknown: t.isUnknown, details: t.details }))]))
writeFileSync(root + 'src/domain/fixtures/ipadic-tokens.json', JSON.stringify(out, null, 1))
console.log(`Captured ${sentences.length} sentences`)
