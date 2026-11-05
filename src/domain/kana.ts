// Kana data: rule-generated content (kind 1, docs/conventions/content.md).
//
// The hiragana set is the standard modern gojūon table plus dakuten,
// handakuten and yōon combinations, as encoded in the Unicode Hiragana block
// (U+3040–U+309F). Katakana are derived by the fixed Unicode offset between
// the Hiragana and Katakana blocks (+0x60), not typed by hand.
//
// Romanization reference: display form is modified Hepburn, matching
// WanaKana's toRomaji (MIT; used elsewhere in this app), except を, which is
// shown as "wo" (WanaKana also gives "wo"). Accepted alternatives when the
// learner types an answer are the Kunrei-shiki (ISO 3602) and Nihon-shiki
// spellings of the same kana, so a learner taught either system is not marked
// wrong (e.g. si/shi, tu/tsu, hu/fu, zi/ji, di, du, sya/sha).

import type { ContentOrigin } from './types'

export type KanaScript = 'hiragana' | 'katakana'
export type KanaGroup = 'basic' | 'dakuten' | 'combo'

export type Kana = {
  id: string // stable, unique: 'kana-shi', 'kana-di' (ぢ), 'kana-du' (づ)
  hiragana: string
  katakana: string
  romaji: string // display form (modified Hepburn)
  accepted: string[] // every romaji accepted as a typed answer, display form first
  group: KanaGroup
  row: string // gojūon row label: 'a', 'k', 's', ... for layout
  origin: ContentOrigin // always 'rule'
}

// One entry per kana: [hiragana, display romaji, ...alternative spellings].
// null marks an empty cell in the 5-column chart layout.
type Spec = [string, string, ...string[]] | null

const basicRows: [string, Spec[]][] = [
  ['a', [['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']]],
  ['k', [['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']]],
  ['s', [['さ', 'sa'], ['し', 'shi', 'si'], ['す', 'su'], ['せ', 'se'], ['そ', 'so']]],
  ['t', [['た', 'ta'], ['ち', 'chi', 'ti'], ['つ', 'tsu', 'tu'], ['て', 'te'], ['と', 'to']]],
  ['n', [['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no']]],
  ['h', [['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu', 'hu'], ['へ', 'he'], ['ほ', 'ho']]],
  ['m', [['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo']]],
  ['y', [['や', 'ya'], null, ['ゆ', 'yu'], null, ['よ', 'yo']]],
  ['r', [['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro']]],
  ['w', [['わ', 'wa'], null, null, null, ['を', 'wo', 'o']]],
  ['nn', [['ん', 'n', 'nn'], null, null, null, null]],
]

const dakutenRows: [string, Spec[]][] = [
  ['g', [['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go']]],
  ['z', [['ざ', 'za'], ['じ', 'ji', 'zi'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo']]],
  ['d', [['だ', 'da'], ['ぢ', 'ji', 'di', 'zi'], ['づ', 'zu', 'du'], ['で', 'de'], ['ど', 'do']]],
  ['b', [['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo']]],
  ['p', [['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po']]],
]

// Yōon: i-column kana + small ゃゅょ. Hepburn and Kunrei spellings per row.
const comboBases: [string, string, string][] = [
  // [kana, Hepburn stem, Kunrei/Nihon-shiki stem]
  ['き', 'ky', 'ky'],
  ['し', 'sh', 'sy'],
  ['ち', 'ch', 'ty'],
  ['に', 'ny', 'ny'],
  ['ひ', 'hy', 'hy'],
  ['み', 'my', 'my'],
  ['り', 'ry', 'ry'],
  ['ぎ', 'gy', 'gy'],
  ['じ', 'j', 'zy'],
  ['び', 'by', 'by'],
  ['ぴ', 'py', 'py'],
]
const smallY: [string, string][] = [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']]

// Hiragana → katakana by the fixed Unicode block offset.
export const toKatakanaChar = (hiragana: string) =>
  [...hiragana].map((c) => String.fromCodePoint(c.codePointAt(0)! + 0x60)).join('')

// Ids use the Nihon-shiki spelling where Hepburn collides (ぢ/じ, づ/ず).
const idFor = (spec: [string, ...string[]]) => {
  const [hira, display] = spec
  if (hira === 'ぢ') return 'kana-di'
  if (hira === 'づ') return 'kana-du'
  return `kana-${display}`
}

const fromSpec = (spec: [string, string, ...string[]], group: KanaGroup, row: string): Kana => ({
  id: idFor(spec),
  hiragana: spec[0],
  katakana: toKatakanaChar(spec[0]),
  romaji: spec[1],
  accepted: [...new Set(spec.slice(1))],
  group,
  row,
  origin: 'rule',
})

export type ChartRow = { row: string; cells: (Kana | null)[] }

const buildRows = (rows: [string, Spec[]][], group: KanaGroup): ChartRow[] =>
  rows.map(([row, specs]) => ({
    row,
    cells: specs.map((s) => (s ? fromSpec(s, group, row) : null)),
  }))

export const basicChart = buildRows(basicRows, 'basic')
export const dakutenChart = buildRows(dakutenRows, 'dakuten')

export const comboChart: ChartRow[] = comboBases.map(([base, hepburn, kunrei]) => ({
  row: hepburn,
  cells: smallY.map(([small, vowel]) => {
    const spellings = [`${hepburn}${vowel}`, `${kunrei}${vowel}`]
    if (base === 'じ') spellings.push(`jy${vowel}`) // common typing variant
    return fromSpec([`${base}${small}`, ...(spellings as [string, ...string[]])], 'combo', hepburn)
  }),
}))

export const allKana: Kana[] = [...basicChart, ...dakutenChart, ...comboChart].flatMap((r) =>
  r.cells.filter((c): c is Kana => c !== null),
)

export const kanaChar = (kana: Kana, script: KanaScript) =>
  script === 'hiragana' ? kana.hiragana : kana.katakana

// Typed-answer check: case- and space-insensitive, any accepted spelling.
export const isAcceptedRomaji = (kana: Kana, typed: string) =>
  kana.accepted.includes(typed.trim().toLowerCase().replace(/\s+/g, ''))
