import { useEffect, useState } from 'react'
import { kanaLookalikeSource } from '../content/kanaLookalikes'
import ipadicNotice from '../content/ipadic-NOTICE.txt?raw'
import type { TokenizerStatus } from '../storage/tokenizerStore'
import { removeDictionary, useDictionaryState } from './dictionary'
import { readStoredTokenizer, removeTokenizer } from './tokenizer'

// Settings → Sources: where every piece of outside data comes from, its
// licence, and links (JMdict's licence asks apps for a screen like this).

const ExternalLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}</a>
)

export const SourcesPanel = () => {
  const state = useDictionaryState()
  const [confirming, setConfirming] = useState(false)
  const status = state.state === 'error' ? state.previous : state
  const meta = status.state === 'ready' || status.state === 'importing' ? status.meta : null

  return (
    <div className="panel sources">
      <h3>Sources and licences</h3>

      <h4>Dictionary: JMdict</h4>
      <p>
        Japanese–English dictionary data from{' '}
        <ExternalLink href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project">JMdict</ExternalLink>
        , © James William Breen and the{' '}
        <ExternalLink href="https://www.edrdg.org/">Electronic Dictionary Research and Development Group</ExternalLink>,
        used under the <ExternalLink href="https://www.edrdg.org/edrdg/licence.html">EDRDG licence</ExternalLink> (
        <ExternalLink href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</ExternalLink>). Entries are
        shown as JMdict publishes them; this app has not reviewed them.
      </p>
      {meta ? (
        <p className="muted">
          On this device: JMdict version {meta.version}, {meta.entryCount.toLocaleString()} entries
          {status.state === 'importing' && ` (setting up: ${status.chunksDone} of ${meta.chunks.length} parts)`}.
        </p>
      ) : (
        <p className="muted">Not on this device yet; it's set up the first time you open the dictionary.</p>
      )}
      {meta &&
        (confirming ? (
          <div className="row">
            <button
              className="danger"
              onClick={async () => {
                await removeDictionary()
                setConfirming(false)
              }}
            >
              Remove the dictionary copy
            </button>
            <button className="secondary" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        ) : (
          <button className="secondary" onClick={() => setConfirming(true)}>Free up space…</button>
        ))}
      {confirming && (
        <p className="muted">
          Removes only the dictionary data (it downloads again next time you open the dictionary). Saved words, notes
          and reviews stay.
        </p>
      )}

      <h4>Kanji: KANJIDIC2</h4>
      <p>
        Kanji readings, meanings, stroke counts, school grades, frequency and former JLPT levels from{' '}
        <ExternalLink href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC2</ExternalLink>, © James
        William Breen and the Electronic Dictionary Research and Development Group, same licence as JMdict. Fields whose
        copyright stays with other people (such as SKIP codes and Chinese and Korean readings) are not used.
      </p>

      <TokenizerSource />

      <h4>Stroke order and kana look-alikes: {kanaLookalikeSource.name}</h4>
      <p>
        Stroke order, the strokes your writing is checked against, and which kana look alike all come from{' '}
        <ExternalLink href={kanaLookalikeSource.url}>KanjiVG</ExternalLink> (release {kanaLookalikeSource.release}),{' '}
        {kanaLookalikeSource.copyright}, used under{' '}
        <ExternalLink href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</ExternalLink>. Data made
        from it is shared under the same licence. Checking your strokes is this app's own code, not part of KanjiVG.
      </p>

      <h4>Fonts</h4>
      <p>
        Nunito, Klee One, Noto Sans JP, Noto Serif JP, M PLUS Rounded 1c and Yomogi, under the{' '}
        <ExternalLink href="https://openfontlicense.org/">SIL Open Font License</ExternalLink>, served from this app
        via Fontsource.
      </p>

      <h4>Software</h4>
      <p>
        Romaji conversion: <ExternalLink href="https://github.com/WaniKani/WanaKana">WanaKana</ExternalLink> (MIT).
        Scheduling: <ExternalLink href="https://github.com/open-spaced-repetition/ts-fsrs">ts-fsrs</ExternalLink> (MIT)
        with srs-kit (BSD-3-Clause). Reading Anki files: sql.js, fflate and fzstd (MIT). Storage: Dexie (Apache 2.0).
        Splitting text into words: <ExternalLink href="https://github.com/lindera/lindera">Lindera</ExternalLink> (MIT).
        Interface: React (MIT).
      </p>

      <h4>Audio</h4>
      <p>Your device's own text-to-speech voice. It is synthetic and not reviewed.</p>
    </div>
  )
}

// The reading helper's word-splitting dictionary. Its licence (ICOT/NAIST)
// requires the "NO WARRANTY" notice to always come with it: shown in full.
const TokenizerSource = () => {
  const [status, setStatus] = useState<TokenizerStatus | null>(null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    void readStoredTokenizer().then(setStatus)
  }, [])
  const mb = (n: number) => (n / 1_000_000).toFixed(1)
  return (
    <>
      <h4>Reading helper: IPADIC via Lindera</h4>
      <p>
        Text is split into words with <ExternalLink href="https://github.com/lindera/lindera">Lindera</ExternalLink>{' '}
        (MIT) and its build of the IPADIC dictionary, from mecab-ipadic-2.7.0-20070801 by the Nara Institute of Science
        and Technology (NAIST), with many entries from ICOT Free Software. Word splits, dictionary forms and readings
        are guessed by the program and are not reviewed.
      </p>
      <details>
        <summary>IPADIC licence notice (in full)</summary>
        <pre className="licence-text">{ipadicNotice}</pre>
      </details>
      {status?.state === 'ready' || status?.state === 'partial' ? (
        <p className="muted">
          On this device: {status.meta.version}
          {status.state === 'partial' && ` (download stopped part way: ${status.filesDone} of ${status.meta.files.length} files)`}
          , {mb(status.meta.files.reduce((sum, f) => sum + f.gzBytes, 0))} MB.
        </p>
      ) : (
        <p className="muted">Not on this device; it downloads when you set up the reading helper.</p>
      )}
      {(status?.state === 'ready' || status?.state === 'partial') &&
        (confirming ? (
          <div className="row">
            <button
              className="danger"
              onClick={async () => {
                await removeTokenizer()
                setStatus(await readStoredTokenizer())
                setConfirming(false)
              }}
            >
              Remove the word-splitting dictionary
            </button>
            <button className="secondary" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
        ) : (
          <button className="secondary" onClick={() => setConfirming(true)}>Free up space…</button>
        ))}
      {confirming && <p className="muted">Your texts and saved words stay; the reading helper asks to download it again.</p>}
    </>
  )
}
