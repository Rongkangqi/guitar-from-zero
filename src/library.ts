import imported from './catalog.json' with { type: 'json' }
import { chordNotes, score, songs, type Score } from './music.ts'

export type Track = {
  id: number
  title: string
  artist: string
  genre: string
  level: number
  bpm: number
  measures: number
  beats: number
  alias?: string
  keywords?: string
  instrumental?: boolean
  chords?: string[]
  capo?: number
}
const starters: Track[] = songs.map((s, id) => ({
  id,
  title: s.title,
  bpm: s.bpm,
  measures: s.measures,
  beats: s.beats,
  artist: [
    '拾弦原创',
    '传统旋律',
    '贝多芬',
    '法国童谣',
    '节日歌曲',
    '传统旋律',
    '传统旋律',
    '拾弦原创',
    '拾弦原创',
    '拾弦原创',
    '蓝调练习',
    '拾弦原创',
  ][id],
  genre: ['民谣', '经典', '经典', '民谣', '经典', '民谣', '经典', '民谣', '流行', '流行', '经典', '民谣'][id],
  level: [2, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1][id],
  chords: s.chords.length >= 2 ? s.chords : undefined,
  ...(s.arrangement && {
    artist: s.arrangement.artist,
    alias: s.arrangement.alias,
    keywords: s.arrangement.keywords,
    instrumental: true,
    level: 2,
    genre: '经典',
    chords: [...new Set(s.arrangement.harmony)],
  }),
}))
const featured = [
  12, 1346, 1516, 1412, 4176, 1220, 3749, 1227, 1330, 1687, 4123, 1580, 1757, 4275, 1526, 1761, 1428, 0, 1, 2,
  3, 4, 5, 6, 7, 8, 9, 10, 11, 4315, 1791, 1317, 1867, 3972, 4270, 1641, 1292, 1035, 1714,
]
export const tracks = new Map<number, Track>([...starters, ...imported].map((t) => [t.id, t]))
const ordered = [...new Set([...featured, ...tracks.keys()])]
export const catalog = ordered.flatMap((id) => tracks.get(id) ?? [])
export function styles(track: Track) {
  const modes = ['指弹', '单音旋律']
  if (track.instrumental) return modes
  if (track.capo !== undefined) modes.push('分解和弦', '扫弦伴奏')
  else if (track.chords) modes.push('扫弦伴奏')
  else if ([0, 7, 11].includes(track.id)) modes.push('原版练习')
  return modes
}
export function styleOf(track: Track) {
  return styles(track).join(' / ')
}
export function keywords(track: Track) {
  return [
    track.title,
    track.artist,
    track.alias,
    track.keywords,
    track.genre,
    styleOf(track),
    songs[track.id]?.hint,
  ]
    .join(' ')
    .toLowerCase()
}
const normalize = (text: string) => text.toLowerCase().replace(/[.,，。()（）]/g, '')
export function matchesSearch(text: string, term: string) {
  const words = normalize(term).trim().split(/\s+/)
  const haystack = normalize(text)
  return words.every((key) => haystack.includes(key))
}
export function matchTrack(track: Track, term: string) {
  return matchesSearch(keywords(track), term)
}

// Pick a genuine eight-bar passage. Prefer repeated, playable progressions with
// several chord changes over passages with silence or just a single chord.
export function selectPassage(bars: string[]) {
  const length = Math.min(8, bars.length)
  const repeats = new Map<string, number>()
  const options = bars.slice(0, bars.length - length + 1).map((_, i) => {
    const line = bars.slice(i, i + length).join(' ')
    repeats.set(line, (repeats.get(line) ?? 0) + 1)
    return line
  })
  let best = -Infinity
  let start = 0
  options.forEach((line, i) => {
    const beats = line.split(' ')
    const changes = beats.filter((v, j) => j && v !== beats[j - 1]).length
    const count = new Set(beats.filter((c) => c !== '.')).size
    const hard = beats.filter(
      (c) => !['C', 'G', 'Am', 'Em', 'A', 'D', 'E', 'Dm', 'G7', 'Fmaj7', 'Em7', 'Am7'].includes(c),
    )
    const rest = beats.filter((c) => c === '.').length
    const value =
      Math.min(3, repeats.get(line)!) * 3 -
      Math.abs(count - 4) * 2 -
      Math.abs(changes - 8) * 0.5 -
      hard.length * 0.5 -
      rest * 4 -
      (count < 2 ? 100 : 0)
    if (value > best) {
      start = i
      best = value
    }
  })
  return { start, bars: bars.slice(start, start + length) }
}

export function arrange(track: Track, tab: string, passage = false, picking = false): Score {
  if (!track.chords) {
    const hint =
      '主旋律练习版 · 按原谱书写顺序演奏一次，节奏简化到八分音符，音区适配吉他。开头的休止格要数拍。'
    return score(track.title, track.bpm, tab, hint, track.beats, 2)
  }
  let lines = tab.split('|')
  let excerpt = ''
  if (passage) {
    const segment = selectPassage(lines)
    lines = segment.bars
    excerpt = `全曲第 ${segment.start + 1}–${segment.start + lines.length} 小节。`
  }
  const display = track.capo
    ? `跟示范弹时不夹变调夹。想弹回原标注的音高，可夹第 ${track.capo} 品。`
    : '按图直接弹，无需变调夹。'
  const rhythm = picking
    ? '每拍两音，拇指负责低音，其余手指拨细弦。'
    : '每拍下扫一次，可先只扫和弦变化的那一拍。'
  const hint = excerpt + rhythm + display
  if (!picking) return score(track.title, track.bpm, lines.join('|'), hint, track.beats)
  const patterns = lines.map((line) => {
    const names = line.split(' ')
    return names
      .map((name, i) => {
        if (name === '.') return '. .'
        const chord = chordNotes(name)
        const bass = i === 0 || names[i - 1] !== name || i % 2 === 0
        const pair = bass ? [chord[0], chord.at(-3)!] : [chord.at(-2)!, chord.at(-1)!]
        return pair.map((p) => `${p.string}${p.fret}`).join(' ')
      })
      .join(' ')
  })
  const music = score(track.title, track.bpm, patterns.join('|'), hint, track.beats, 2)
  music.chords = [
    ...new Set(
      lines
        .join(' ')
        .split(' ')
        .filter((c) => c !== '.'),
    ),
  ]
  // Preserve chord names above the single-note pattern without turning a pluck into a strum.
  lines
    .join(' ')
    .split(' ')
    .forEach((name, i) => {
      if (name !== '.') music.steps[i * 2].harmony = name
    })
  return music
}
