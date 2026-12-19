// Placeholder audio: the device's own text-to-speech. Free and works offline
// when a Japanese voice is installed, but it is synthetic and unreviewed, and
// the UI must say so. Human recordings replace it later.

type VoiceInfo = Pick<SpeechSynthesisVoice, 'lang' | 'localService'>

const isJapanese = (voice: VoiceInfo) => voice.lang.replace('_', '-').toLowerCase().startsWith('ja')

// Prefer a voice installed on the device (works offline) over a network one.
export const pickJapaneseVoice = <V extends VoiceInfo>(voices: V[]): V | undefined =>
  voices.find((v) => isJapanese(v) && v.localService) ?? voices.find(isJapanese)

export const canSpeak = () => typeof speechSynthesis !== 'undefined'

export const hasJapaneseVoice = () => canSpeak() && pickJapaneseVoice(speechSynthesis.getVoices()) !== undefined

// We speak the kana reading, not the kanji spelling: TTS sometimes picks the
// wrong reading for kanji, and the reading is what we've (eventually) reviewed.
// "Slower" speed. 0.6 sounded the same as normal on an Android phone
// (2026-12-06), mostly because a single kana is one short syllable; 0.5 is
// the slowest that still sounds natural on most engines.
export const slowRate = 0.5

export const speakJapanese = (kana: string, rate = 1) => {
  if (!canSpeak()) return false
  speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(kana)
  utterance.lang = 'ja-JP'
  utterance.rate = rate
  const voice = pickJapaneseVoice(speechSynthesis.getVoices())
  if (voice) utterance.voice = voice
  speechSynthesis.speak(utterance)
  return true
}
