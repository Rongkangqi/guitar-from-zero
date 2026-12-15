import type { Score } from './music.ts'

// Fixed-tempo scores need only a step duration. For variable tempo, map each
// step boundary (including the end of the score) to an absolute time in seconds.
export type Timing = number | ((index: number) => number)

export function barTempo(music: Score, bar: number, bpm = music.bpm) {
  return bpm * (music.tempoScale?.[bar] ?? 1)
}

export function tempoLabel(music: Score, bar: number, bpm = music.bpm) {
  return Math.round(barTempo(music, bar, bpm) * 10) / 10
}

export function scoreTiming(music: Score, bpm: number): Timing {
  const { division, beats, measures } = music
  if (!music.tempoScale) return 60 / bpm / division
  const span = beats * division
  const times = new Float64Array(measures * span + 1)
  for (let bar = 0; bar < measures; bar++) {
    const dt = 60 / barTempo(music, bar, bpm) / division
    const start = bar * span
    for (let j = 1; j <= span; j++) times[start + j] = times[start] + dt * j
  }
  return (i) => times[i]
}

export function elapsed(time: Timing, start: number, end: number) {
  return typeof time === 'number' ? (end - start) * time : time(end) - time(start)
}

// Pre-roll uses the first selected bar's tempo, even at a tempo change.
export function withCountIn(time: Timing, start: number, pre: number): Timing {
  if (!pre || typeof time === 'number') return time
  const first = time(start)
  const dt = time(start + 1) - first
  return (j) => (j < start + pre ? first + (j - start - pre) * dt : time(j - pre))
}
