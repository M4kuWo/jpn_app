// Answer sounds: short tones made on the device with the Web Audio API, so
// there are no sound files to license or download. On by default; Settings →
// Sounds turns them off. Requested 2026-12-06 ("a sound cue when you answer
// right"); the tones are our own, not copied from any app.

type Cue = 'correct' | 'wrong' | 'complete'

let enabled = true
let context: AudioContext | null = null

export const setSoundsEnabled = (on: boolean) => {
  enabled = on
}

// One tone: frequency in Hz, start offset and length in seconds.
type Note = { freq: number; at: number; length: number; type?: OscillatorType; volume?: number }

const cues: Record<Cue, Note[]> = {
  // A quick rising major arpeggio (C6 E6 G6).
  correct: [
    { freq: 1046.5, at: 0, length: 0.09 },
    { freq: 1318.5, at: 0.07, length: 0.09 },
    { freq: 1568, at: 0.14, length: 0.22 },
  ],
  // Two soft low notes going down: noticeable, not harsh.
  wrong: [
    { freq: 311.1, at: 0, length: 0.12, type: 'sine', volume: 0.18 },
    { freq: 233.1, at: 0.11, length: 0.22, type: 'sine', volume: 0.18 },
  ],
  // End of a session: a short fanfare (C5 E5 G5, then a held C6 chord).
  complete: [
    { freq: 523.3, at: 0, length: 0.12 },
    { freq: 659.3, at: 0.12, length: 0.12 },
    { freq: 784, at: 0.24, length: 0.12 },
    { freq: 1046.5, at: 0.38, length: 0.5 },
    { freq: 784, at: 0.38, length: 0.5, volume: 0.12 },
    { freq: 659.3, at: 0.38, length: 0.5, volume: 0.1 },
  ],
}

export const playCue = (cue: Cue) => {
  if (!enabled) return
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    context ??= new Ctx()
    if (context.state === 'suspended') void context.resume()
    const start = context.currentTime + 0.01
    for (const note of cues[cue]) {
      const osc = context.createOscillator()
      const gain = context.createGain()
      osc.type = note.type ?? 'triangle'
      osc.frequency.value = note.freq
      const volume = note.volume ?? 0.25
      const t = start + note.at
      // Quick fade in and out, so tones don't click.
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(volume, t + 0.01)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note.length)
      osc.connect(gain).connect(context.destination)
      osc.start(t)
      osc.stop(t + note.length + 0.02)
    }
  } catch {
    // No audio on this device: answers still show ✓ / ✕ and colour.
  }
}

export const playAnswer = (correct: boolean) => playCue(correct ? 'correct' : 'wrong')
