import { useState } from 'react'
import { layoutForNoteType, noteFields, readApkg } from '../domain/anki'
import { parseDelimited } from '../domain/csv'
import type { CardLayout, Deck } from '../domain/types'
import { importCards } from '../storage/deckStore'
import { saveDeck } from '../storage/learnerStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'
import { hasRealDictionary, useDictionaryState } from './dictionary'
import { planImport } from './importPlan'
import { loadSql } from './sqlLoader'

type Proposed = { name: string; layout: CardLayout; rows: Record<string, string>[] }
type Parsed = { fileName: string; source: string; decks: Proposed[]; notes: string[] }

const baseName = (fileName: string) => fileName.replace(/\.[^.]+$/, '')

const parseApkg = async (file: File): Promise<Parsed> => {
  const pkg = readApkg(new Uint8Array(await file.arrayBuffer()), await loadSql())
  const decks = pkg.noteTypes
    .map((type) => ({ type, notes: pkg.notes.filter((n) => n.typeId === type.id) }))
    .filter(({ notes }) => notes.length > 0)
    .map(({ type, notes }, _, all) => ({
      name: all.length > 1 ? `${baseName(file.name)} · ${type.name}` : baseName(file.name),
      layout: layoutForNoteType(type),
      rows: notes.map((n) => noteFields(type, n)),
    }))
  const notes = ['Review history and card templates are not imported; cards start as new.']
  if (pkg.mediaFiles > 0) notes.push(`${pkg.mediaFiles} audio/image file${pkg.mediaFiles === 1 ? ' is' : 's are'} not imported.`)
  return { fileName: file.name, source: `Anki: ${file.name}`, decks, notes }
}

const parseText = async (file: File, hasHeader: boolean): Promise<Parsed> => {
  const table = parseDelimited(await file.text())
  const width = Math.max(0, ...table.map((r) => r.length))
  const header = hasHeader && table[0] ? table[0].map((h, i) => h.trim() || `Column ${i + 1}`) : Array.from({ length: width }, (_, i) => `Column ${i + 1}`)
  const names = header.map((h, i) => (header.indexOf(h) === i ? h : `${h} (${i + 1})`)) // unique names
  const body = hasHeader ? table.slice(1) : table
  return {
    fileName: file.name,
    source: `${file.name.split('.').pop()?.toUpperCase() ?? 'File'}: ${file.name}`,
    decks: [
      {
        name: baseName(file.name),
        layout: layoutForNoteType({ id: 'csv', name: file.name, fields: names }),
        rows: body.map((r) => Object.fromEntries(names.map((n, i) => [n, (r[i] ?? '').trim()]))),
      },
    ],
    notes: [],
  }
}

// Study tab: make new decks from an Anki .apkg or a CSV / tab-separated file.
export const ImportDeckPanel = ({ onImported }: { onImported: (deckId: string) => void }) => {
  const dictState = useDictionaryState()
  const [file, setFile] = useState<File | null>(null)
  const [hasHeader, setHasHeader] = useState(true)
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [linkWords, setLinkWords] = useState(true)
  const [status, setStatus] = useState<{ kind: 'busy' | 'ok' | 'error'; text: string } | null>(null)
  const [firstDeck, setFirstDeck] = useState<string | null>(null)

  const read = async (f: File, header = hasHeader) => {
    setFile(f)
    setParsed(null)
    setFirstDeck(null)
    setStatus({ kind: 'busy', text: 'Reading the file…' })
    try {
      setParsed(f.name.toLowerCase().endsWith('.apkg') ? await parseApkg(f) : await parseText(f, header))
      setStatus(null)
    } catch (e) {
      setStatus({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
    }
  }

  const doImport = async () => {
    if (!parsed) return
    const summaries: string[] = []
    let first: string | null = null
    try {
      for (const proposal of parsed.decks) {
        const deck: Deck = {
          id: `deck-${newId()}`,
          learnerId: localLearnerId,
          name: proposal.name,
          itemIds: [],
          skills: ['meaning'],
          layout: proposal.layout,
        }
        const now = new Date()
        await saveDeck(appDb, deck, scheduler, now)
        first ??= deck.id
        const plan = await planImport(proposal.rows, proposal.layout, parsed.source, linkWords && hasRealDictionary(dictState), (done) =>
          setStatus({ kind: 'busy', text: `${proposal.name}: checking ${done} of ${proposal.rows.length} against the dictionary…` }),
        )
        const result = await importCards(
          appDb, deck.id, plan.cards, { kind: 'imported', from: parsed.source }, newId, scheduler, now, plan.linked,
        )
        summaries.push(
          `${proposal.name}: ${result.added} own card${result.added === 1 ? '' : 's'}, ${result.linked} dictionary word${result.linked === 1 ? '' : 's'}${result.skipped ? `, ${result.skipped} duplicate${result.skipped === 1 ? '' : 's'} skipped` : ''}.`,
        )
      }
      setStatus({ kind: 'ok', text: summaries.join(' ') })
      setFirstDeck(first)
      setParsed(null)
    } catch (e) {
      setStatus({ kind: 'error', text: `Import stopped: ${e instanceof Error ? e.message : String(e)}` })
    }
  }

  return (
    <div className="panel">
      <h3>Import a deck</h3>
      <p className="muted small-print">
        From Anki (.apkg) or a spreadsheet saved as CSV or tab-separated text. Imported cards are yours: kept on this
        device and in your backups, never shared.
      </p>
      <input
        type="file"
        accept=".apkg,.csv,.tsv,.txt"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void read(f)
        }}
      />
      {file && !file.name.toLowerCase().endsWith('.apkg') && (
        <label className="check">
          <input
            type="checkbox"
            checked={hasHeader}
            onChange={(e) => {
              setHasHeader(e.target.checked)
              void read(file, e.target.checked)
            }}
          />
          <span>The first row has column names</span>
        </label>
      )}

      {parsed && (
        <div className="import-preview">
          {parsed.decks.length === 0 && <p className="chip warning">No cards found in this file.</p>}
          {parsed.decks.map((d) => (
            <div key={d.name} className="import-deck">
              <p>
                <strong>{d.name}</strong> · {d.rows.length} card{d.rows.length === 1 ? '' : 's'}
              </p>
              <p className="muted small-print">
                Fields:{' '}
                {d.layout.fields.map((f) => `${f.name}${f.role ? ` (${f.role})` : ''}`).join(', ')}. You can change roles
                and sides in the deck afterwards.
              </p>
              <table className="sample">
                <tbody>
                  {d.rows.slice(0, 3).map((r, i) => (
                    <tr key={i}>
                      {d.layout.fields.map((f) => (
                        <td key={f.name} lang="ja">{r[f.name]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {parsed.notes.map((n) => (
            <p key={n} className="muted small-print">{n}</p>
          ))}
          <label className="check">
            <input
              type="checkbox"
              checked={linkWords && hasRealDictionary(dictState)}
              disabled={!hasRealDictionary(dictState)}
              onChange={(e) => setLinkWords(e.target.checked)}
            />
            <span>
              Use the dictionary entry for words that are in it (recommended)
              <span className="muted small-print" style={{ display: 'block' }}>
                {hasRealDictionary(dictState)
                  ? 'A word you already study stays one word with one review history. Only exact, unambiguous matches; other fields are kept as your note on the word.'
                  : 'Needs the dictionary on this device: open the Dictionary tab once first.'}
              </span>
            </span>
          </label>
          {parsed.decks.length > 0 && (
            <button onClick={() => void doImport()} disabled={status?.kind === 'busy'}>
              Import {parsed.decks.length > 1 ? `${parsed.decks.length} decks` : 'deck'}
            </button>
          )}
        </div>
      )}

      {status && (
        <p className={`chip ${status.kind === 'error' ? 'warning' : status.kind === 'ok' ? 'ok' : 'info'}`} role="status">
          {status.text}
        </p>
      )}
      {firstDeck && (
        <button className="secondary" onClick={() => onImported(firstDeck)}>Open the imported deck</button>
      )}
    </div>
  )
}
