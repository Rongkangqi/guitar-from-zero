import { bars, midiOf, noteName, type Position } from './music.ts'

const syllables = ['Do', '', 'Re', '', 'Mi', 'Fa', '', 'Sol', '', 'La', '', 'Si']
export const directions = ['上行', '下行', '往返'] as const
export type Direction = (typeof directions)[number]

// Open position, low E to high G. The third string needs only frets 0 and 2.
export const naturalScale = bars(6).flatMap((row) =>
  bars(4).flatMap((fret) => {
    const p: Position = { string: 6 - row, fret }
    const midi = midiOf(p)
    const syllable = syllables[midi % 12]
    return syllable ? [{ ...p, midi, syllable, pitch: noteName(midi) }] : []
  }),
)

export function scaleNotes(direction: Direction, repeat: boolean) {
  if (direction === '上行') return naturalScale
  const down = [...naturalScale].reverse()
  if (direction === '下行') return down
  // The last low E is the first note of the next round when looping.
  return [...naturalScale, ...down.slice(1, repeat ? -1 : undefined)]
}

// Preserve the onset already scheduled on the audio clock when changing BPM.
// Changes to the spacing start with the interval after that onset.
export function scaleClock(start: number, interval: number) {
  let anchor = start
  let time = 0
  const at = (index: number) => time + (index - anchor) * interval
  return {
    at,
    setIntervalAt(index: number, next: number) {
      if (interval === next) return
      time = at(index)
      anchor = index
      interval = next
    },
  }
}
