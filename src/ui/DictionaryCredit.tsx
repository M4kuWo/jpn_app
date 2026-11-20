import { type DictionaryState, hasRealDictionary } from './dictionary'

// The EDRDG licence asks web dictionary displays to credit the source on
// each screen (https://www.edrdg.org/edrdg/licence.html, section 3).
export const DictionaryCredit = ({ state, kanji = false }: { state: DictionaryState; kanji?: boolean }) => {
  if (!hasRealDictionary(state)) return null
  return (
    <p className="muted small-print credit">
      {kanji ? 'Kanji and dictionary data: ' : 'Dictionary data: '}
      {kanji && (
        <>
          <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project" target="_blank" rel="noreferrer">
            KANJIDIC2
          </a>{' '}
          and{' '}
        </>
      )}
      <a href="https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project" target="_blank" rel="noreferrer">
        JMdict
      </a>{' '}
      by the Electronic Dictionary Research and Development Group, used under{' '}
      <a href="https://www.edrdg.org/edrdg/licence.html" target="_blank" rel="noreferrer">
        CC BY-SA 4.0
      </a>
      . Details in Settings → Sources.
    </p>
  )
}
