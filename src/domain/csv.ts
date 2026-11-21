// Reading and writing delimited text (CSV, or tab-separated as Anki's
// "Notes in Plain Text" export writes it). Follows RFC 4180: fields may be
// quoted, quotes inside are doubled, and quoted fields may contain the
// delimiter and line breaks.

export type Delimiter = ',' | '\t' | ';'

// Tab if the first line has one, else semicolon if it has more of those
// than commas (common in European spreadsheet exports), else comma.
export const detectDelimiter = (text: string): Delimiter => {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  if (firstLine.includes('\t')) return '\t'
  const count = (ch: string) => firstLine.split(ch).length - 1
  return count(';') > count(',') ? ';' : ','
}

export const parseDelimited = (input: string, delimiter: Delimiter = detectDelimiter(input)): string[][] => {
  const text = input.replace(/^﻿/, '') // byte-order mark from Excel
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        field += ch
      }
    } else if (ch === '"' && field === '') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  // Anki plain-text exports start with "#separator:tab"-style comment lines;
  // blank lines carry nothing.
  return rows.filter((r) => !(r.length === 1 && (r[0]!.trim() === '' || r[0]!.startsWith('#'))))
}

const quote = (value: string) => (/[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

export const toCsv = (rows: string[][]): string => rows.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n'

// Column → field guess from a header row, by name (case-insensitive).
export const guessMapping = (header: string[], fieldNames: string[]): (string | null)[] =>
  header.map((h) => fieldNames.find((f) => f.toLowerCase() === h.trim().toLowerCase()) ?? null)
