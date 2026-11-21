import { strToU8, zipSync } from 'fflate'
import initSqlJs, { type SqlJsStatic } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { ankiFieldText, furiganaReading, furiganaWriting, layoutForNoteType, noteFields, readApkg } from './anki'

// Builds small .apkg files the way Anki lays them out, with made-up notes.
let SQL: SqlJsStatic
beforeAll(async () => {
  SQL = await initSqlJs()
})

const notesTable = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER, flds TEXT, tags TEXT)'
const addNote = (db: InstanceType<SqlJsStatic['Database']>, mid: number, fields: string[], tags = '') =>
  db.run('INSERT INTO notes (mid, flds, tags) VALUES (?, ?, ?)', [mid, fields.join('\x1f'), tags])

// Older schema: note types as JSON in col.models.
const legacyCollection = () => {
  const db = new SQL.Database()
  db.run('CREATE TABLE col (id INTEGER PRIMARY KEY, models TEXT)')
  db.run('INSERT INTO col (id, models) VALUES (1, ?)', [
    JSON.stringify({
      '111': { name: 'Japanese (recognition)', flds: [{ name: 'Meaning', ord: 2 }, { name: 'Expression', ord: 0 }, { name: 'Reading', ord: 1 }] },
    }),
  ])
  db.run(notesTable)
  addNote(db, 111, ['雷', 'かみなり', 'thunder<br>lightning'], ' weather jlpt ')
  addNote(db, 111, ['猫[ねこ]', '<b>ねこ</b>', 'cat [sound:neko.mp3]'])
  const bytes = db.export()
  db.close()
  return bytes
}

// Newer schema: notetypes + fields tables.
const modernCollection = () => {
  const db = new SQL.Database()
  db.run('CREATE TABLE notetypes (id INTEGER PRIMARY KEY, name TEXT)')
  db.run('CREATE TABLE fields (ntid INTEGER, ord INTEGER, name TEXT)')
  db.run("INSERT INTO notetypes VALUES (222, 'Basic')")
  db.run("INSERT INTO fields VALUES (222, 1, 'Back'), (222, 0, 'Front')")
  db.run(notesTable)
  addNote(db, 222, ['ピカチュウ', 'Pikachu &amp; friends'])
  const bytes = db.export()
  db.close()
  return bytes
}

describe('reading .apkg files', () => {
  it('reads the older schema (collection.anki2) and counts media', () => {
    const pkg = readApkg(zipSync({ 'collection.anki2': legacyCollection(), media: strToU8('{}'), '0': strToU8('x') }), SQL)
    expect(pkg.noteTypes).toEqual([{ id: '111', name: 'Japanese (recognition)', fields: ['Expression', 'Reading', 'Meaning'] }])
    expect(pkg.notes[0]).toEqual({ typeId: '111', fields: ['雷', 'かみなり', 'thunder<br>lightning'], tags: ['weather', 'jlpt'] })
    expect(pkg.mediaFiles).toBe(1)
  })

  it('reads the newer schema, zstd-compressed (collection.anki21b), ignoring a dummy anki2', async () => {
    // node:zlib has zstd (Node 22.15+); loaded by name so the app's
    // browser type setup doesn't need Node types.
    const zlib = (await import(/* @vite-ignore */ 'node:' + 'zlib')) as { zstdCompressSync: (b: Uint8Array) => Uint8Array }
    const pkg = readApkg(
      zipSync({ 'collection.anki21b': new Uint8Array(zlib.zstdCompressSync(modernCollection())), 'collection.anki2': legacyCollection() }),
      SQL,
    )
    expect(pkg.noteTypes).toEqual([{ id: '222', name: 'Basic', fields: ['Front', 'Back'] }])
    expect(pkg.notes.map((n) => n.fields)).toEqual([['ピカチュウ', 'Pikachu &amp; friends']])
  })

  it('explains files that are not Anki packages', () => {
    expect(() => readApkg(strToU8('not a zip'), SQL)).toThrow(/not an Anki .apkg file/)
    expect(() => readApkg(zipSync({ 'readme.txt': strToU8('hi') }), SQL)).toThrow(/no Anki collection/)
  })
})

describe('field text', () => {
  it('turns HTML into text, drops sound references, keeps furigana notation', () => {
    expect(ankiFieldText('thunder<br>lightning')).toBe('thunder\nlightning')
    expect(ankiFieldText('<div>cat</div><div>kitten</div>')).toBe('cat\nkitten')
    expect(ankiFieldText('cat [sound:neko.mp3]')).toBe('cat')
    expect(ankiFieldText('Pikachu &amp; friends&nbsp;&#x2605;')).toBe('Pikachu & friends ★')
    expect(ankiFieldText('猫[ねこ]')).toBe('猫[ねこ]')
  })
})

describe('layouts from note types', () => {
  it('guesses roles from field names, first field on the front', () => {
    const layout = layoutForNoteType({ id: '1', name: 'J', fields: ['Expression', 'Reading', 'Meaning', 'Notes'] })
    expect(layout).toEqual({
      fields: [
        { name: 'Expression', role: 'japanese' },
        { name: 'Reading', role: 'reading' },
        { name: 'Meaning', role: 'meaning' },
        { name: 'Notes' },
      ],
      front: ['Expression'],
      back: ['Reading', 'Meaning', 'Notes'],
    })
    expect(layoutForNoteType({ id: '2', name: 'Basic', fields: ['Front', 'Back'] }).fields).toEqual([
      { name: 'Front', role: 'japanese' },
      { name: 'Back', role: 'meaning' },
    ])
  })

  it('maps note fields by position to field names, as text', () => {
    const type = { id: '1', name: 'J', fields: ['Expression', 'Reading', 'Meaning'] }
    expect(noteFields(type, { typeId: '1', fields: ['雷', 'かみなり', 'thunder<br>lightning'], tags: [] })).toEqual({
      Expression: '雷',
      Reading: 'かみなり',
      Meaning: 'thunder\nlightning',
    })
  })
})

describe('furigana notation', () => {
  it('splits "kanji[kana]" into writing and reading', () => {
    expect(furiganaWriting('食[た]べる')).toBe('食べる')
    expect(furiganaReading('食[た]べる')).toBe('たべる')
    expect(furiganaReading(' 日本語[にほんご]')).toBe('にほんご')
    expect(furiganaWriting('ねこ')).toBe('ねこ')
  })
})
