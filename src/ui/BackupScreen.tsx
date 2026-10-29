import { useEffect, useState } from 'react'
import { type Backup, exportLearnerData, importLearnerData, parseBackup } from '../storage/backup'
import { appDb, localLearnerId } from './appDb'
import { backupFileName, describeBackup } from './format'

type Message = { kind: 'ok' | 'error'; text: string }

const downloadJson = (data: unknown, fileName: string) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export const BackupScreen = ({ onImported }: { onImported: () => void }) => {
  const [current, setCurrent] = useState<Backup | null>(null)
  const [pending, setPending] = useState<{ backup: Backup; fileName: string } | null>(null)
  const [message, setMessage] = useState<Message | null>(null)

  const loadCurrent = async () =>
    setCurrent(await exportLearnerData(appDb, localLearnerId, new Date()))

  useEffect(() => {
    void loadCurrent()
  }, [])

  const handleExport = async () => {
    const now = new Date()
    const backup = await exportLearnerData(appDb, localLearnerId, now)
    downloadJson(backup, backupFileName(now))
    setMessage({ kind: 'ok', text: `Exported ${describeBackup(backup)}.` })
  }

  // Step 1 of import: read and check the file, then show what it contains.
  const handleFile = async (file: File | undefined) => {
    setPending(null)
    setMessage(null)
    if (!file) return
    try {
      const backup = parseBackup(await file.text())
      if (backup.learner.id !== localLearnerId) {
        throw new Error('This backup belongs to a different learner profile.')
      }
      setPending({ backup, fileName: file.name })
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) })
    }
  }

  // Step 2: only after the learner has seen the warning and both summaries.
  const handleImport = async () => {
    if (!pending) return
    try {
      await importLearnerData(appDb, pending.backup)
      setMessage({ kind: 'ok', text: `Restored ${describeBackup(pending.backup)}.` })
      setPending(null)
      await loadCurrent()
      onImported()
    } catch (e) {
      setMessage({ kind: 'error', text: `Import failed, nothing was changed. ${e instanceof Error ? e.message : ''}` })
    }
  }

  return (
    <section>
      <div className="panel">
        <h3>On this device</h3>
        <p className="muted">{current ? describeBackup(current) : 'Loading…'}</p>
        <button onClick={() => void handleExport()}>Export backup file</button>
        <p className="muted">
          Saves your words, notes, decks and review progress as a JSON file you own. Import it on
          another device to continue there.
        </p>
      </div>

      <div className="panel">
        <h3>Restore from a backup</h3>
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleFile(e.target.files?.[0])}
        />
        {pending && (
          <div className="confirm">
            <p className="chip warning">
              Importing <strong>replaces</strong> everything on this device. Export first if you
              want to keep what's here.
            </p>
            <p>
              <strong>File</strong> ({pending.fileName}, exported{' '}
              {new Date(pending.backup.exportedAt).toLocaleString()}): {describeBackup(pending.backup)}
            </p>
            <p>
              <strong>This device now:</strong> {current ? describeBackup(current) : '…'}
            </p>
            <div className="row">
              <button onClick={() => void handleImport()}>Replace my data with this backup</button>
              <button className="secondary" onClick={() => setPending(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      {message && (
        <p className={message.kind === 'error' ? 'chip warning' : 'chip'} role="status">
          {message.text}
        </p>
      )}
    </section>
  )
}
