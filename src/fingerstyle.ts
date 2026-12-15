import { arrange, selectPassage, type Track } from './library.ts'
import { chordNotes, midiOf, score, songs, tuning, type Position, type Score, type Step } from './music.ts'

export type Part = {
  key: string
  lead: string
  harmony?: string
  entry?: number
  grid?: number[]
  vocal?: number[]
  verses?: Record<string, string>[]
}
export type Edition = {
  artist: string
  mode: string
  key: string
  capo: number
  offset: number
  entry?: number
  sections?: { name: string; start: number; end: number }[]
  triplets?: number[]
  subtitle?: string
}
export type SongData = { part: Part; tab: string }

// One printed chord per bar unless two changes are separated by a slash.
const changes = [
  'C G Am Em Fmaj7 C G7 C C G Am Em Fmaj7 C G7 C',
  'C F/C F/C G7/C C/F C/G7 C/F C/G7 C F/C F/C G7/C',
  'C G7 C C/G7 C G7 C G7/C G7 G7 Am/F C/G7 C G7 C G7/C',
  'C C C C C C C C',
  'C C C C F C G7/C G C C C C F C G7 C',
  'C C G7 C C C G7 C',
  '. C G7 G7 C C G7/F C/G7 C',
  'Am Em Fmaj7 C Dm Am E7 Am',
  'C Am Fmaj7 G C Am G7 C',
  'G D Em C G D C D G D Em C Am D G G',
  'A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7',
  'C G Am Em Fmaj7 C G C',
]
const themes: Record<number, string> = {
  0: '10 13 10 21|20 23 13 -|21 10 15 13|10 20 - -|11 10 21 32|10 - 23 21|20 23 11 23|21 - - -|10 21 13 10|23 20 13 20|21 10 13 21|20 10 20 -|10 21 11 21|10 21 10 30|11 20 23 30|21 - 10 -',
  7: '21 10 15|13 - 10|11 10 21|10 - -|23 11 15|10 21 32|20 10 34|32 - -',
  8: '10 13 - 10|21 10 15 -|11 10 21 -|23 - 20 30|10 13 - 10|15 13 10 21|23 11 23 20|21 - - -',
  9: '20 23 13 -|12 - 23 32|30 20 10 -|23 21 - -|20 23 13 -|15 12 23 -|21 10 13 10|12 - - -|13 12 10 23|15 - 12 23|10 13 10 20|21 - 10 23|21 10 15 13|12 10 23 32|20 23 13 -|13 - - -',
  10: '32 21 22 10|13 10 22 32|32 21 22 10|13 - 10 -|23 11 12 15|18 15 12 23|32 21 22 10|13 10 22 32|10 13 14 17|15 12 11 23|22 10 13 10|23 22 20 31',
  11: '10 - 21 -|13 - 23 -|10 - 21 32|20 - 30 -|21 - 11 -|10 - 21 -|23 - 20 -|21 - - -',
}

export function localData(track: Track): SongData {
  const id = track.id
  const theme = themes[id] ? score(track.title, track.bpm, themes[id], '', track.beats) : songs[id]
  const lead = theme.steps
    .map((s) => {
      const note = s.notes[0]
      const token = note ? String.fromCharCode(65 + midiOf(note) - 55) : s.label
      return token + (theme.division === 1 ? (token === '.' ? '.' : '-') : '')
    })
    .join('')
  const written = songs[id].arrangement
  if (written) {
    return {
      tab: written.backing,
      part: { key: written.key, lead, verses: [], entry: written.markers[1].start },
    }
  }
  const harmony = changes[id]
    .split(' ')
    .flatMap((bar) => {
      const names = bar.split('/')
      return Array.from(
        { length: track.beats * 2 },
        (_, i) => names[Math.floor((i * names.length) / (track.beats * 2))],
      )
    })
    .join(' ')
  return {
    tab: '',
    part: { lead, harmony, key: ({ 7: 'Am', 9: 'G', 10: 'A' } as Record<number, string>)[id] || 'C' },
  }
}

function position(token: string): Position {
  const pitch = token.charCodeAt(0) - 65 + 55
  const string = pitch >= 64 ? 1 : pitch >= 59 ? 2 : 3
  return { string, fret: pitch - tuning[6 - string] }
}

const playable = (a: Position, b?: Position) =>
  !b ||
  (a.string > b.string && midiOf(a) < midiOf(b) && (!a.fret || !b.fret || Math.abs(a.fret - b.fret) <= 3))

// Follow the melody with a root/alternate bass on strong beats and quiet
// inner strings between phrases. Avoid re-attacking the held melody string.
function duet(track: Track, lead: string, chords: string[], division: number, solo: boolean): Score {
  const bar = track.beats * division
  const steps: Step[] = []
  const shapes = new Map([...new Set(chords)].filter((c) => c !== '.').map((c) => [c, chordNotes(c)]))
  let ringing: Position | undefined
  for (let i = 0; i < lead.length; i++) {
    const token = lead[i]
    const melody = token === '-' || token === '.' ? undefined : position(token)
    if (token !== '-') ringing = melody
    const name = chords[i]
    const shape = shapes.get(name)
    const beat = (i % bar) / division
    const changed = name !== chords[i - 1]
    const notes: Position[] = []
    if (shape && !solo) {
      const bass = beat === 0 || changed || (track.beats === 4 && beat === 2)
      if (bass) {
        const choices = shape.filter((n) => n.string >= 4 && playable(n, ringing))
        const alternate =
          beat === 2 && !changed && choices.find((n) => (midiOf(n) - midiOf(shape[0])) % 12 === 7)
        const bottom = alternate || choices[0]
        if (bottom) notes.push(bottom)
      } else if (!melody && Number.isInteger(beat * 2) && (beat % 1 === 0 || !ringing)) {
        const inner = shape.filter((n) => n.string <= 4 && n !== shape[0] && playable(n, ringing))
        if (inner.length) notes.push(inner[beat % 1 ? 0 : Math.min(1, inner.length - 1)])
      }
    }
    if (melody) notes.push(melody)
    let hold = 1
    if (melody) while (lead[i + hold] === '-') hold++
    const sustain = i > 0 && steps[i - 1].label !== '.' && (token === '-' || (!solo && shape && !changed))
    steps.push({
      notes,
      melody,
      hold: melody ? hold : undefined,
      harmony: shape ? name : undefined,
      label: notes.length ? notes.map((n) => String(n.string) + n.fret).join('+') : sustain ? '-' : '.',
    })
  }
  const hint = solo
    ? '只弹主旋律，跟着数字找弦和品位。'
    : '拇指拨低音，细弦突出旋律。同一竖列的音一起拨，先慢练两小节。'
  return {
    steps,
    measures: lead.length / bar,
    beats: track.beats,
    division,
    chords: [...shapes.keys()],
    title: track.title,
    bpm: track.bpm,
    hint,
  }
}

export function edition(track: Track, data: SongData, mode: string, passage = false) {
  const { part, tab } = data
  const pop = track.capo !== undefined
  const division = pop ? 4 : 2
  const length = track.beats * division
  const segment = passage && pop ? selectPassage(tab.split('|')) : undefined
  const offset = segment?.start ?? 0
  const start = offset * length
  const end = start + (segment?.bars.length ?? track.measures) * length
  const sheet: Edition = {
    artist: track.artist,
    key: part.key,
    capo: track.capo ?? 0,
    mode,
    offset,
    entry: part.entry,
  }
  const original = songs[track.id]
  const written = original?.arrangement
  if (written) {
    const { beats, division } = original
    const backing = score(track.title, track.bpm, tab, '', beats, division)
    let lastFinger = ''
    const steps = original.steps.map((step, i): Step => {
      const melody = step.notes[0]
      const bass = mode === '指弹' ? backing.steps[i].notes : []
      let hold = 1
      if (melody) while (part.lead[i + hold] === '-') hold++
      const notes = [...bass, ...step.notes]
      // Alternate on repeated treble strings. Reserve the index finger
      // when it is already playing an inner voice on the third string.
      const picking = notes
        .map((note) => {
          if (note.string >= 4) return 'p'
          if (note !== melody) return ['', 'a', 'm', 'i'][note.string]
          if (bass[0]?.string === 3) lastFinger = lastFinger === 'm' ? 'a' : 'm'
          else lastFinger = lastFinger === 'm' ? 'i' : 'm'
          return lastFinger
        })
        .join('')
      // A rest in the upper line does not stop the thumb's ringing bass.
      const continuing = step.label === '.' && mode === '指弹' && backing.steps[i].label === '-'
      return {
        melody,
        notes,
        picking,
        hold: melody ? hold : undefined,
        label: bass.length
          ? notes.map((p) => String(p.string) + p.fret).join('+')
          : continuing
            ? '-'
            : step.label,
        harmony: written.harmony[Math.floor(i / (beats * division))],
      }
    })
    return {
      music: { ...original, steps, chords: track.chords ?? [] },
      sheet: {
        ...sheet,
        capo: written.capo,
        subtitle: written.alias,
        sections: written.markers,
        triplets: written.triplets,
      },
    }
  }
  const harmonies =
    part.harmony?.split(' ') ?? tab.split(/[| ]/).flatMap((ch) => Array<string>(division).fill(ch))
  let music: Score
  if (mode === '指弹' || (mode === '单音旋律' && (pop || themes[track.id]))) {
    music = duet(
      track,
      part.lead.slice(start, end),
      harmonies.slice(start, end),
      division,
      mode === '单音旋律',
    )
  } else if (pop) {
    music = arrange(track, tab, passage, mode === '分解和弦')
    music.steps.forEach((s, i) => {
      const name = harmonies[start + (i * division) / music.division]
      if (name !== '.') s.harmony = name
    })
    // Move the lyric cursor on off-beats without adding guitar attacks.
    const subdivisions = 4 / music.division
    music = {
      ...music,
      division: 4,
      steps: music.steps.flatMap((s) => [
        s,
        ...Array.from({ length: subdivisions - 1 }, () => ({
          notes: [],
          label: s.label === '.' ? '.' : '-',
          harmony: s.harmony,
        })),
      ]),
    }
  } else {
    const base = songs[track.id] ?? arrange(track, tab)
    const steps = base.steps.map((s, i) => {
      const name = harmonies[(i * division) / base.division]
      return {
        ...s,
        harmony: name === '.' ? undefined : name,
        melody: mode === '单音旋律' ? s.notes[0] : undefined,
      }
    })
    music = { ...base, steps, chords: [...new Set(harmonies.filter((c) => c !== '.'))] }
  }
  return { music, sheet }
}
