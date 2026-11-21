// Reads an Anki deck package (.apkg) into note types and notes, for import
// as the learner's own cards (content kind 3: theirs, never distributed).
//
// An .apkg is a zip. Inside is a SQLite collection: `collection.anki21b`
// (zstd-compressed, Anki 2.1.50+), `collection.anki21`, or the oldest
// `collection.anki2`. Newer exports may also contain a dummy anki2 that
// only says "please update Anki", so the newest format present wins.
// Note types live in `notetypes` + `fields` tables (newer schema) or as
// JSON in `col.models` (older schema); notes are `notes.flds`, fields
// separated by the 0x1f character, which is the same in both.
//
// Not imported: media (audio, images), review history, card templates.

import { unzipSync } from 'fflate'
import { decompress } from 'fzstd'
import type { Database, SqlJsStatic } from 'sql.js'
import type { CardLayout, FieldRole } from './types'

export type AnkiNoteType = { id: string; name: string; fields: string[] }
export type AnkiNote = { typeId: string; fields: string[]; tags: string[] }
export type AnkiPackage = { noteTypes: AnkiNoteType[]; notes: AnkiNote[]; mediaFiles: number }

const rows = (db: Database, sql: string): unknown[][] => db.exec(sql)[0]?.values ?? []

const hasTable = (db: Database, name: string) =>
  rows(db, `SELECT name FROM sqlite_master WHERE type='table' AND name='${name}'`).length > 0

const noteTypesOf = (db: Database): AnkiNoteType[] => {
  if (hasTable(db, 'notetypes') && hasTable(db, 'fields')) {
    const fields = new Map<string, string[]>()
    for (const [ntid, , name] of rows(db, 'SELECT ntid, ord, name FROM fields ORDER BY ntid, ord')) {
      const id = String(ntid)
      fields.set(id, [...(fields.get(id) ?? []), String(name)])
    }
    return rows(db, 'SELECT id, name FROM notetypes').map(([id, name]) => ({
      id: String(id),
      name: String(name),
      fields: fields.get(String(id)) ?? [],
    }))
  }
  const json = rows(db, 'SELECT models FROM col')[0]?.[0]
  if (typeof json !== 'string') throw new Error('This file has no Anki note types.')
  const models = JSON.parse(json) as Record<string, { name: string; flds: { name: string; ord: number }[] }>
  return Object.entries(models).map(([id, m]) => ({
    id,
    name: m.name,
    fields: [...m.flds].sort((a, b) => a.ord - b.ord).map((f) => f.name),
  }))
}

export const readApkg = (bytes: Uint8Array, SQL: SqlJsStatic): AnkiPackage => {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch {
    throw new Error('This is not an Anki .apkg file (it is not a zip archive).')
  }
  const collection = files['collection.anki21b']
    ? decompress(files['collection.anki21b'])
    : (files['collection.anki21'] ?? files['collection.anki2'])
  if (!collection) throw new Error('This .apkg has no Anki collection inside.')
  const db = new SQL.Database(collection)
  try {
    const noteTypes = noteTypesOf(db)
    const notes = rows(db, 'SELECT mid, flds, tags FROM notes').map(([mid, flds, tags]) => ({
      typeId: String(mid),
      fields: String(flds).split('\x1f'),
      tags: String(tags).trim().split(/\s+/).filter(Boolean),
    }))
    // Media files are stored under numeric names ("0", "1", …).
    const mediaFiles = Object.keys(files).filter((n) => /^\d+$/.test(n)).length
    return { noteTypes, notes, mediaFiles }
  } finally {
    db.close()
  }
}

// ---- Field text ----

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

// Anki fields are HTML. Line breaks stay line breaks; sound and image
// references are dropped (media isn't imported); "漢字[かんじ]" furigana
// notation is kept as written.
export const ankiFieldText = (html: string): string =>
  html
    .replace(/\[sound:[^\]]*\]/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      return entities[e.toLowerCase()] ?? m
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

// ---- Layout guess ----

// Field names in common Japanese decks; the learner can change roles after.
const rolePatterns: [FieldRole, RegExp][] = [
  ['reading', /reading|kana|furigana|yomi|hiragana/i],
  ['meaning', /meaning|english|definition|gloss|translation|back/i],
  ['japanese', /expression|japanese|vocab|word|kanji|front|term/i],
]

export const layoutForNoteType = (type: AnkiNoteType): CardLayout => {
  const used = new Set<FieldRole>()
  const fields = type.fields.map((name) => {
    const role = rolePatterns.find(([r, re]) => !used.has(r) && re.test(name))?.[0]
    if (role) used.add(role)
    return { name, ...(role && { role }) }
  })
  return { fields, front: type.fields.slice(0, 1), back: type.fields.slice(1) }
}

export const noteFields = (type: AnkiNoteType, note: AnkiNote): Record<string, string> =>
  Object.fromEntries(type.fields.map((name, i) => [name, ankiFieldText(note.fields[i] ?? '')]))

// ---- Furigana notation ("猫[ねこ]", "食[た]べる") ----

// Japanese Anki decks often write readings inline. For matching against
// the dictionary only (the card keeps the text as written):
// writing: 食[た]べる → 食べる; reading: 食[た]べる → たべる.
export const furiganaWriting = (text: string) => text.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '')
export const furiganaReading = (text: string) =>
  text.replace(/[㐀-鿿々〆ヶ]+\[([^\]]+)\]/g, '$1').replace(/\s+/g, '')
