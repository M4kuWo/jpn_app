import { furiganaReading, furiganaWriting } from '../domain/anki'
import type { CardLayout, FieldRole } from '../domain/types'
import { exactEntryIds } from '../storage/dictionaryStore'
import { dictionaryDb } from './dictionary'

export type ImportPlan = {
  cards: Record<string, string>[] // become the learner's own cards
  linked: { itemId: string; noteText?: string }[] // dictionary words: one item per word
}

const fieldWith = (layout: CardLayout, role: FieldRole) => layout.fields.find((f) => f.role === role)?.name

// Splits imported rows into dictionary words and own cards. A row links to
// the dictionary only when its Japanese (and reading, if there is one)
// matches exactly one dictionary entry; anything ambiguous stays a card,
// so nothing is guessed. The row's other fields become a note.
export const planImport = async (
  rows: Record<string, string>[],
  layout: CardLayout,
  sourceLabel: string,
  linkWords: boolean,
  onProgress: (done: number) => void = () => {},
): Promise<ImportPlan> => {
  const japaneseField = fieldWith(layout, 'japanese')
  const readingField = fieldWith(layout, 'reading')
  if (!linkWords || !japaneseField) return { cards: rows, linked: [] }
  const plan: ImportPlan = { cards: [], linked: [] }
  const batch = 50
  for (let i = 0; i < rows.length; i += batch) {
    const slice = rows.slice(i, i + batch)
    const matches = await Promise.all(
      slice.map((row) => {
        const japanese = row[japaneseField]?.trim()
        if (!japanese) return Promise.resolve([])
        const reading = readingField ? row[readingField] : undefined
        return exactEntryIds(dictionaryDb, furiganaWriting(japanese), reading ? furiganaReading(reading) : furiganaReading(japanese))
      }),
    )
    slice.forEach((row, j) => {
      const ids = matches[j]!
      if (ids.length !== 1) {
        plan.cards.push(row)
        return
      }
      const extras = Object.entries(row)
        .filter(([name, value]) => name !== japaneseField && name !== readingField && value.trim())
        .map(([name, value]) => `${name}: ${value.trim()}`)
      plan.linked.push({
        itemId: ids[0]!,
        ...(extras.length && { noteText: `Imported from ${sourceLabel}. ${extras.join(' · ')}` }),
      })
    })
    onProgress(Math.min(i + batch, rows.length))
  }
  return plan
}
