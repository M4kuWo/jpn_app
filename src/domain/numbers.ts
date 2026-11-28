import { toHiragana } from 'wanakana'

// Number and counter readings for drills (T5): content kind 1
// (rule-generated). Cited reference (content.md: irregular forms never from
// memory). English Wikipedia, CC BY-SA 4.0, read 2026-11-21:
// - "Japanese numerals" (oldid 1380227850), "Numbering in Japanese": digit
//   readings and preferred readings (ゼロ, よん, なな, きゅう; れい, し, しち, く
//   as alternatives); the hundreds/thousands sound-change table (sanbyaku,
//   roppyaku, happyaku; sanzen, hassen; given in romaji); 一万 is ichiman.
// - "Japanese counter word" (oldid 1369916171): "Table of traditional
//   numerals" (ひとつ … とお, kana); "Exceptions" table (romaji) for 人, 分, 歳,
//   時, 日, 月; "Euphonic changes": じゅう becomes じゅっ or じっ before voiceless
//   consonants (じっ the older form), so both are accepted.
// Readings given in romaji are converted with WanaKana. Numbers the
// Exceptions table doesn't list use the regular reading (number + counter).
// Left out until a reviewer or a fuller source confirms them: 7人 (the
// source lists only しちにん), 分 for 7 and 9, and counters whose sound
// changes the source doesn't tabulate (本, 匹, 杯, 個, 枚, 冊, 回).

const r = (romaji: string) => toHiragana(romaji)

// Readings of 0-10 alone: preferred first, then the source's alternatives.
const digitAlone: string[][] = [
  ['ゼロ', 'れい'],
  ['いち'],
  ['に'],
  ['さん'],
  ['よん', 'し'],
  ['ご'],
  ['ろく'],
  ['なな', 'しち'],
  ['はち'],
  ['きゅう', 'く'],
  ['じゅう'],
]

// Preferred digit readings inside larger numbers.
const digit = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']

// Sound-change table rows (romaji in the source).
const hundreds = ['', 'hyaku', 'nihyaku', 'sanbyaku', 'yonhyaku', 'gohyaku', 'roppyaku', 'nanahyaku', 'happyaku', 'kyuuhyaku'].map(r)
const thousands = ['', 'sen', 'nisen', 'sanzen', 'yonsen', 'gosen', 'rokusen', 'nanasen', 'hassen', 'kyuusen'].map(r)

const below10000 = (n: number): string => {
  const th = Math.floor(n / 1000)
  const h = Math.floor((n % 1000) / 100)
  const t = Math.floor((n % 100) / 10)
  const u = n % 10
  return [thousands[th], hundreds[h], t === 0 ? '' : t === 1 ? 'じゅう' : `${digit[t]}じゅう`, digit[u]].join('')
}

// Every accepted reading of a whole number 0-99,999,999, standard first.
export const numberReadings = (n: number): string[] => {
  if (!Number.isInteger(n) || n < 0 || n > 99_999_999) throw new Error(`Out of range: ${n}`)
  if (n <= 10) return digitAlone[n]!
  const man = Math.floor(n / 10_000)
  const rest = n % 10_000
  const manPart = man === 0 ? '' : `${below10000(man)}まん` // 一万 = いちまん
  const main = manPart + below10000(rest)
  const variants = [main]
  // 100 may also be read いっぴゃく (listed in the source's table).
  if (n === 100) variants.push('いっぴゃく')
  // 千 alone may take 一 (いっせん) when not directly before 万; optional.
  if (rest >= 1000 && rest < 2000 && n < 10_000) variants.push(manPart + 'いっ' + below10000(rest))
  return variants
}

// ---- Counters ----

export type CounterId = 'tsu' | 'nin' | 'ji' | 'gatsu' | 'nichi' | 'fun' | 'sai'

export type Counter = {
  id: CounterId
  suffix: string // written after the number: 時, 月, …; '' for つ (written in kana)
  label: string
  numbers: number[] // numbers drilled
  readings: (n: number) => string[]
}

const regular = (counter: string) => (n: number) => [`${numberReadings(n)[0]}${counter}`]

// Listed exceptions (romaji in the source) override the regular reading.
const withExceptions =
  (counter: string, exceptions: Record<number, string[]>) =>
  (n: number): string[] =>
    exceptions[n]?.map(r) ?? regular(counter)(n)

const tsu = ['ひとつ', 'ふたつ', 'みっつ', 'よっつ', 'いつつ', 'むっつ', 'ななつ', 'やっつ', 'ここのつ', 'とお']

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

export const counters: Counter[] = [
  {
    id: 'tsu',
    suffix: 'つ',
    label: 'general things (〜つ)',
    numbers: range(1, 10),
    readings: (n) => [tsu[n - 1]!],
  },
  {
    id: 'nin',
    suffix: '人',
    label: 'people (〜人)',
    numbers: [1, 2, 3, 4, 5, 6, 8, 9, 10],
    readings: withExceptions('にん', { 1: ['hitori'], 2: ['futari'], 4: ['yonin'] }),
  },
  {
    id: 'ji',
    suffix: '時',
    label: 'o’clock (〜時)',
    numbers: range(1, 12),
    readings: withExceptions('じ', { 4: ['yoji'], 7: ['shichiji'], 9: ['kuji'] }),
  },
  {
    id: 'gatsu',
    suffix: '月',
    label: 'months (〜月)',
    numbers: range(1, 12),
    readings: withExceptions('がつ', { 4: ['shigatsu'], 7: ['shichigatsu'], 9: ['kugatsu'] }),
  },
  {
    id: 'nichi',
    suffix: '日',
    label: 'dates (〜日)',
    numbers: range(1, 31),
    readings: withExceptions('にち', {
      1: ['tsuitachi'], 2: ['futsuka'], 3: ['mikka'], 4: ['yokka'], 5: ['itsuka'], 6: ['muika'], 7: ['nanoka'],
      8: ['youka'], 9: ['kokonoka'], 10: ['tooka'], 14: ['juuyokka'], 17: ['juushichinichi'], 19: ['juukunichi'],
      20: ['hatsuka'], 24: ['nijuuyokka'],
    }),
  },
  {
    id: 'fun',
    suffix: '分',
    label: 'minutes (〜分)',
    numbers: [1, 2, 3, 4, 5, 6, 8, 10],
    readings: withExceptions('ふん', {
      1: ['ippun'], 3: ['sanpun'], 4: ['yonpun'], 6: ['roppun'], 8: ['happun'], 10: ['jippun', 'juppun'],
    }),
  },
  {
    id: 'sai',
    suffix: '歳',
    label: 'age (〜歳)',
    numbers: [...range(1, 10), 20],
    readings: withExceptions('さい', { 1: ['issai'], 8: ['hassai'], 10: ['jissai', 'jussai'], 20: ['hatachi'] }),
  },
]

// How the question is written: 3時, 20歳, みっつ is written 3つ.
export const counterPrompt = (c: Counter, n: number) => `${n}${c.suffix}`

// Typed answers: hiragana, no spaces; long vowels as typed in kana.
export const normalizeReading = (text: string) => toHiragana(text.replace(/\s+/g, ''))
