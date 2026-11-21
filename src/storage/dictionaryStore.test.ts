// testHelpers first: it installs the in-memory IndexedDB before Dexie loads.
import './testHelpers'
import { describe, expect, it } from 'vitest'
import type { CompactEntry, DictionaryMeta } from '../domain/jmdict'
import { parseJmdict } from '../domain/jmdictParse'
import type { KanjidicMeta } from '../domain/kanjidic'
import { parseKanjidic } from '../domain/kanjidic'
import kanjiXml from '../domain/fixtures/kanjidic2-sample.xml?raw'
import {
  createDictionaryDb,
  deleteDictionary,
  type DictionaryStatus,
  type FetchFile,
  getKanji,
  getKanjiList,
  getStoredEntry,
  importDictionary,
  importKanjidic,
  readStatus,
  searchStoredDictionary,
  exactEntryIds,
  entriesForKeys,
  similarSounding,
  wordsWithKanji,
} from './dictionaryStore'

import sampleXml from '../domain/fixtures/jmdict-sample.xml?raw'

const parsed = parseJmdict(sampleXml)

// Pretend "built files": the five sample entries split into chunks of two.
const files = (version = parsed.version) => {
  const chunks: CompactEntry[][] = []
  for (let i = 0; i < parsed.entries.length; i += 2) chunks.push(parsed.entries.slice(i, i + 2))
  const meta: DictionaryMeta = {
    source: 'JMdict',
    version,
    license: 'CC BY-SA 4.0',
    copyright: '© EDRDG',
    sourceUrl: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
    licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
    entryCount: parsed.entries.length,
    chunks: chunks.map((_, i) => `chunk-${i}.json`),
    tagTexts: parsed.tagTexts,
  }
  const byName = new Map<string, unknown>([['jmdict-meta.json', meta], ...chunks.map((c, i) => [`chunk-${i}.json`, c] as [string, unknown])])
  const fetched: string[] = []
  const fetchFile: FetchFile = async (name) => {
    fetched.push(name)
    return byName.get(name) ?? null
  }
  return { fetchFile, fetched, meta }
}

let n = 0
const freshDictDb = () => createDictionaryDb(`dict-test-${Date.now()}-${n++}`)

describe('dictionary import', () => {
  it('without built files the dictionary stays missing', async () => {
    const db = freshDictDb()
    expect(await importDictionary(db, async () => null)).toEqual({ state: 'missing' })
  })

  it('imports every chunk and reports progress', async () => {
    const db = freshDictDb()
    const { fetchFile } = files()
    const seen: DictionaryStatus['state'][] = []
    const status = await importDictionary(db, fetchFile, (s) => seen.push(s.state))
    expect(status.state).toBe('ready')
    expect(seen).toEqual(['importing', 'importing', 'importing', 'ready'])
    expect(await db.entries.count()).toBe(5)
  })

  it('resumes after an interruption without re-fetching finished chunks', async () => {
    const db = freshDictDb()
    const { fetchFile, fetched } = files()
    let calls = 0
    const flaky: FetchFile = async (name) => {
      if (name === 'chunk-1.json' && calls++ === 0) throw new Error('network dropped')
      return fetchFile(name)
    }
    await expect(importDictionary(db, flaky)).rejects.toThrow('network dropped')
    expect((await readStatus(db)).state).toBe('importing')
    fetched.length = 0
    expect((await importDictionary(db, flaky)).state).toBe('ready')
    expect(fetched).toEqual(['jmdict-meta.json', 'chunk-1.json', 'chunk-2.json'])
  })

  it('a new JMdict version replaces the old data', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    await db.entries.put({ ...parsed.entries[0]!, i: 999, ek: [], kc: [] }) // stray old entry
    const status = await importDictionary(db, files('2026-12-20').fetchFile)
    expect(status.state === 'ready' && status.meta.version).toBe('2026-12-20')
    expect(await db.entries.get(999)).toBeUndefined()
  })

  it('can be deleted and imported again', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    await deleteDictionary(db)
    expect(await readStatus(db)).toEqual({ state: 'missing' })
  })
})

describe('dictionary search', () => {
  const ready = async () => {
    const db = freshDictDb()
    const { fetchFile, meta } = files()
    await importDictionary(db, fetchFile)
    return { db, meta }
  }

  it('finds entries by kanji, kana, romaji and English', async () => {
    const { db, meta } = await ready()
    for (const query of ['水', 'みず', 'mizu', 'water']) {
      const results = await searchStoredDictionary(db, meta, query)
      expect(results[0]?.id, query).toBe('jmdict-1371260')
    }
  })

  it('katakana and kana prefixes match too', async () => {
    const { db, meta } = await ready()
    expect((await searchStoredDictionary(db, meta, 'クチナシ'))[0]?.id).toBe('jmdict-1003820')
    expect((await searchStoredDictionary(db, meta, 'いちご'))[0]?.id).toBe('jmdict-1161700')
  })

  it('English words are found inside longer glosses; filler words alone find nothing', async () => {
    const { db, meta } = await ready()
    expect((await searchStoredDictionary(db, meta, 'encounter')).map((e) => e.id)).toEqual(['jmdict-1161700'])
    expect(await searchStoredDictionary(db, meta, 'the')).toEqual([])
  })

  it('looks up a stored entry by id', async () => {
    const { db } = await ready()
    expect((await getStoredEntry(db, 'jmdict-1000520'))?.readings[0]?.kana).toBe('あら')
    expect(await getStoredEntry(db, 'vocab-coffee')).toBeUndefined()
  })
})

describe('import format', () => {
  it('re-imports a copy made with an older stored format', async () => {
    const db = freshDictDb()
    const { fetchFile, fetched } = files()
    await importDictionary(db, fetchFile)
    // Simulate a copy from before the kanji index existed.
    const row = await db.meta.get('jmdict')
    await db.meta.put({ ...row!, format: undefined } as never)
    fetched.length = 0
    await importDictionary(db, fetchFile)
    expect(fetched).toEqual(['jmdict-meta.json', 'chunk-0.json', 'chunk-1.json', 'chunk-2.json'])
    expect((await db.entries.get(1371260))?.kc).toEqual(['水'])
  })
})

describe('kanji (KANJIDIC2)', () => {
  const kanjiFiles = (version = '2026-11-20') => {
    const parsedKanji = parseKanjidic(kanjiXml)
    const meta: KanjidicMeta = {
      source: 'KANJIDIC2',
      version,
      databaseVersion: parsedKanji.databaseVersion,
      license: 'CC BY-SA 4.0',
      copyright: '© EDRDG',
      sourceUrl: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
      licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
      count: parsedKanji.kanji.length,
      file: `kanjidic2-${version}.json`,
    }
    const fetched: string[] = []
    const fetchFile: FetchFile = async (name) => {
      fetched.push(name)
      if (name === 'kanjidic2-meta.json') return meta
      if (name === meta.file) return parsedKanji.kanji
      return null
    }
    return { fetchFile, fetched }
  }

  it('imports once, and again only for a new version', async () => {
    const db = freshDictDb()
    const { fetchFile, fetched } = kanjiFiles()
    await importKanjidic(db, fetchFile)
    await importKanjidic(db, fetchFile)
    expect(fetched).toEqual(['kanjidic2-meta.json', 'kanjidic2-2026-11-20.json', 'kanjidic2-meta.json'])
    await importKanjidic(db, kanjiFiles('2026-12-20').fetchFile)
    expect((await db.meta.get('kanjidic2'))?.meta.version).toBe('2026-12-20')
  })

  it('looks up kanji, single and several', async () => {
    const db = freshDictDb()
    await importKanjidic(db, kanjiFiles().fetchFile)
    expect((await getKanji(db, '水'))?.meanings).toEqual(['water'])
    expect((await getKanjiList(db, ['食', '空', '水'])).map((k) => k.character)).toEqual(['食', '水'])
  })

  it('finds words written with a kanji, most common first, and links words to their kanji', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    expect((await wordsWithKanji(db, '水')).map((e) => e.id)).toEqual(['jmdict-1371260'])
    expect((await getStoredEntry(db, 'jmdict-1196510'))?.kanjiIds).toEqual(['kanji-霞', 'kanji-翳'])
  })

  it('deleting the dictionary removes kanji too', async () => {
    const db = freshDictDb()
    await importKanjidic(db, kanjiFiles().fetchFile)
    await deleteDictionary(db)
    expect(await getKanji(db, '水')).toBeUndefined()
  })
})

describe('similar-sounding words', () => {
  it('finds common words with the same first kana and a similar length', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    // みず (水, common) vs reading みず: same start, same length.
    expect((await similarSounding(db, 'みず')).map((e) => e.id)).toEqual(['jmdict-1371260'])
    // Uncommon words (rank 100) are left out: くちなし is in the sample but not common.
    expect(await similarSounding(db, 'くちな')).toEqual([])
  })
})

describe('exact matches for linking imports', () => {
  it('matches the writing exactly, and the reading if given', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    expect(await exactEntryIds(db, '水')).toEqual(['jmdict-1371260'])
    expect(await exactEntryIds(db, '水', 'みず')).toEqual(['jmdict-1371260'])
    expect(await exactEntryIds(db, '水', 'ミズ')).toEqual(['jmdict-1371260']) // katakana reading
    expect(await exactEntryIds(db, '水', 'すい')).toEqual([]) // different reading
    expect(await exactEntryIds(db, 'みず')).toEqual([]) // a reading is not the writing of 水
    expect(await exactEntryIds(db, 'あら')).toEqual(['jmdict-1000520']) // kana-only word
  })
})

describe('batch lookup for the reading helper', () => {
  it('returns entries spelled exactly like each key, by writing or kana reading', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    const found = await entriesForKeys(db, ['水', 'みず', 'クチナシ', 'くちなし', '霞む', 'あら'])
    expect(found.get('水')!.map((e) => e.id)).toEqual(['jmdict-1371260'])
    expect(found.get('みず')!.map((e) => e.id)).toEqual(['jmdict-1371260'])
    // Both kana spellings find 梔子; a different word (霞む) finds nothing.
    expect(found.get('クチナシ')!.map((e) => e.id)).toEqual(['jmdict-1003820'])
    expect(found.get('くちなし')!.map((e) => e.id)).toEqual(['jmdict-1003820'])
    expect(found.get('霞む')).toBeUndefined()
    expect(found.get('あら')!.map((e) => e.id)).toEqual(['jmdict-1000520'])
  })

  it('finds nothing before the dictionary is imported', async () => {
    expect((await entriesForKeys(freshDictDb(), ['水'])).size).toBe(0)
  })

  it('deleting the dictionary leaves the tokenizer alone', async () => {
    const db = freshDictDb()
    await importDictionary(db, files().fetchFile)
    const row = { key: 'tokenizer' as const, meta: { version: 'v', source: '', sha256: '', data: '', files: [] }, filesDone: [] }
    await db.meta.put(row)
    await deleteDictionary(db)
    expect(await db.meta.get('tokenizer')).toBeDefined()
    expect(await db.meta.get('jmdict')).toBeUndefined()
  })
})
