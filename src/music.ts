import { lawrence } from './lawrence.ts'

export const tuning = [40, 45, 50, 55, 59, 64]
export const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export const noteName = (midi: number) => names[midi % 12] + (Math.floor(midi / 12) - 1)
export const frequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
export const bars = (count: number) => Array.from({ length: count }, (_, i) => i)
export type Position = { string: number; fret: number }
export const midiOf = ({ string, fret }: Position) => tuning[6 - string] + fret
export const describe = ({ string, fret }: Position) => `${string} 弦${fret ? ' ' + fret + ' 品' : '空弦'}`

// Six positions from the bass string to the treble string. X means mute.
export const shapes: Record<string, [string, string, string]> = {
  C: ['x32010', 'x32010', 'C E G'],
  G: ['320003', '210003', 'G B D'],
  Am: ['x02210', 'x02310', 'A C E'],
  Em: ['022000', '023000', 'E G B'],
  D: ['xx0232', 'xx0132', 'D F♯ A'],
  Dm: ['xx0231', 'xx0231', 'D F A'],
  Fmaj7: ['xx3210', 'xx3210', 'F A C E'],
  E: ['022100', '023100', 'E G♯ B'],
  A: ['x02220', 'x01230', 'A C♯ E'],
  A7: ['x02020', 'x01020', 'A C♯ E G'],
  G7: ['320001', '320001', 'G B D F'],
  D7: ['xx0212', 'xx0213', 'D F♯ A C'],
  E7: ['020100', '020100', 'E G♯ B D'],
  B7: ['x21202', 'x21304', 'B D♯ F♯ A'],
  Am7: ['x02010', 'x02010', 'A C E G'],
  Em7: ['020000', '020000', 'E G B D'],
  Cmaj7: ['x32000', 'x32000', 'C E G B'],
  Cadd9: ['x32033', 'x21034', 'C E G D'],
  Asus2: ['x02200', 'x01200', 'A B E'],
  Asus4: ['x02230', 'x01230', 'A D E'],
  Dsus4: ['xx0233', 'xx0134', 'D G A'],
  Dsus2: ['xx0230', 'xx0130', 'D E A'],
  F: ['133211', '134211', 'F A C'],
  Bm: ['x24432', 'x13421', 'B D F♯'],
  B: ['x24442', 'x12341', 'B D♯ F♯'],
  Cm: ['x35543', 'x13421', 'C E♭ G'],
  Fm: ['133111', '134111', 'F A♭ C'],
  Gm: ['355333', '134111', 'G B♭ D'],
  Dmaj7: ['xx0222', 'xx0111', 'D F♯ A C♯'],
  Amaj7: ['x02120', 'x02130', 'A C♯ E G♯'],
  'C#': ['x46664', 'x12341', 'C♯ E♯ G♯'],
  'C#m': ['x46654', 'x13421', 'C♯ E G♯'],
  Eb: ['xx1343', 'xx1243', 'E♭ G B♭'],
  Ebm: ['xx1342', 'xx1342', 'E♭ G♭ B♭'],
  'F#': ['244322', '134211', 'F♯ A♯ C♯'],
  'F#m': ['244222', '134111', 'F♯ A C♯'],
  Ab: ['466544', '134211', 'A♭ C E♭'],
  Abm: ['466444', '134111', 'A♭ C♭ E♭'],
  Bb: ['x13331', 'x12341', 'B♭ D F'],
  Bbm: ['x13321', 'x13421', 'B♭ D♭ F'],
}
export const chords = Object.keys(shapes)
export function chordNotes(chord: string): Position[] {
  return [...shapes[chord][0]].flatMap((f, i) => (f === 'x' ? [] : [{ string: 6 - i, fret: +f }]))
}
export type Step = {
  notes: Position[]
  label: string
  chord?: string
  harmony?: string
  up?: boolean
  melody?: Position
  hold?: number
  picking?: string
}
export type Score = {
  title: string
  bpm: number
  tempoScale?: readonly number[]
  beats: number
  division: number
  steps: Step[]
  measures: number
  chords: string[]
  hint: string
}

// Tokens are string+fret, a chord name (optionally prefixed by ^ for upstroke),
// a simultaneous pluck joined by +, a sustain (-) or a rest (.).
export function score(title: string, bpm: number, tab: string, hint = '', beats = 4, division = 1): Score {
  const measures = tab.trim().split('|')
  const seen = new Set<string>()
  const steps = measures.flatMap((measure) => {
    const tokens = measure.trim().split(/\s+/)
    if (tokens.length !== beats * division) throw Error(title + ' 小节拍数错误 ' + measure)
    return tokens.map((label): Step => {
      if (label === '-' || label === '.') return { notes: [], label }
      const chord = label.replace('^', '')
      if (shapes[chord]) {
        seen.add(chord)
        return { notes: chordNotes(chord), chord, label, up: label.startsWith('^') }
      }
      const notes = label.split('+').map((s) => {
        if (!/^[1-6]\d{1,2}$/.test(s)) throw Error(title + ' 指法错误 ' + s)
        return { string: +s[0], fret: +s.slice(1) }
      })
      return { notes, label }
    })
  })
  return { title, bpm, steps, beats, division, measures: measures.length, chords: [...seen], hint }
}

export function arpeggio(progression: string, pattern = 'B3231323') {
  return progression
    .split(' ')
    .map((chord) => {
      const notes = chordNotes(chord)
      return [...pattern]
        .map((key) => {
          const pos = key === 'B' ? notes[0] : notes.find((n) => n.string === +key)!
          return `${pos.string}${pos.fret}`
        })
        .join(' ')
    })
    .join('|')
}
export const strum = (progression: string, pattern = 'd - d u - u d u') =>
  progression
    .split(' ')
    .map((chord) => pattern.replace(/[du]/g, (stroke) => (stroke === 'd' ? chord : '^' + chord)))
    .join('|')

export const songs: (Score & { arrangement?: typeof lawrence })[] = [
  score(
    '晴日来信',
    80,
    arpeggio('C G Am Em Fmaj7 C G7 C') +
      '|53+10 30 21 30 13 30 10 21|63+23 30 20 30 13 23 20 30|50+21 32 10 32 13 10 21 32|60+20 30 10 30 20 30 42 30|43+10 32 21 32 11 10 21 32|53+10 30 21 30 10 21 30 42|63+11 30 20 30 23 20 30 52|53+21 30 10 30 C - - -',
    '原创指弹 · 前八小节按 C、G、Am、Em、Fmaj7、C、G7、C 分解。后半段每小节第一拍用拇指和另一指同时拨响。',
    4,
    2,
  ),
  score(
    '小星星',
    72,
    '21 21 13 13|15 15 13 -|11 11 10 10|23 23 21 -|13 13 11 11|10 10 23 -|13 13 11 11|10 10 23 -|21 21 13 13|15 15 13 -|11 11 10 10|23 23 21 -',
    '传统旋律 · 一弦 5 品用无名指换把，回到 3 品时让手掌跟着回来。',
  ),
  score(
    '欢乐颂',
    76,
    '10 10 11 13|13 11 10 23|21 21 23 10|10 - 23 -|10 10 11 13|13 11 10 23|21 21 23 10|23 - 21 -|23 23 10 21|23 10 11 10|21 23 10 11|10 23 21 23|10 10 11 13|13 11 10 23|21 21 23 10|23 - 21 -',
    '贝多芬主题简化练习 · 用耳朵记住开头的 E E F G。第二弦三品用无名指。',
  ),
  score(
    '两只老虎',
    84,
    '21 - 23 - 10 - 21 -|21 - 23 - 10 - 21 -|10 - 11 - 13 - - -|10 - 11 - 13 - - -|13 15 13 11 10 - 21 -|13 15 13 11 10 - 21 -|21 - 30 - 21 - - -|21 - 30 - 21 - - -',
    '法国童谣 · 把第五、六小节圈出来慢练，前四个音均分两拍。',
    4,
    2,
  ),
  score(
    '铃儿响叮当',
    88,
    '10 10 10 -|10 10 10 -|10 13 21 23|10 - - -|11 11 11 11|11 10 10 10|10 23 23 10|23 - 13 -|10 10 10 -|10 10 10 -|10 13 21 23|10 - - -|11 11 11 11|11 10 10 10|13 13 11 23|21 - - -',
    '副歌简化版 · 重复音用食指和中指交替，长音保持到下一拍起音。',
  ),
  score(
    '玛丽有只小羊羔',
    74,
    '10 23 21 23|10 10 10 -|23 23 23 -|10 13 13 -|10 23 21 23|10 10 10 10|23 23 10 23|21 - - -',
    '传统旋律 · 全曲在两根细弦上就能完成。第一拍轻轻加重。',
  ),
  score(
    '生日快乐',
    70,
    '. . . . 30 30|32 - 30 - 21 -|20 - - - 30 30|32 - 30 - 23 -|21 - - - 30 30|13 - 10 - 21 -|20 - 32 - 11 11|10 - 21 - 23 -|21 - - - - -',
    '传统旋律 · 弱起简化版，先数两拍再弹两个短音。每小节数三拍。',
    3,
    2,
  ),
  score(
    '山间圆舞曲',
    78,
    arpeggio('Am Em Fmaj7 C Dm Am E7 Am', 'B32123'),
    '原创分解 · Am、Em、Fmaj7、C、Dm、Am、E7、Am。每组低音稍重，后面五个音均匀。',
    3,
    2,
  ),
  score(
    '晚风慢慢',
    72,
    strum('C Am Fmaj7 G C Am G7 C', 'd - d - d - d u'),
    '原创伴奏 · 先在每小节第一拍唱根音，再加上最后半拍的上扫。',
    4,
    2,
  ),
  score(
    '雨后散步',
    86,
    strum('G D Em C G D C D G D Em C Am D G G'),
    '原创伴奏 · 下、下上、空上、下上。第三拍下扫时手掠过琴弦，保持摆动。',
    4,
    2,
  ),
  score(
    '十二小节蓝调',
    84,
    strum('A7 A7 A7 A7 D7 D7 A7 A7 E7 D7 A7 E7', 'd - d -'),
    'A 调伴奏 · 先用均匀的四分音符练十二小节循环。最后 E7 把听觉引回开头。',
  ),
  score(
    '晨光练习曲',
    66,
    '53+10 30 21 30|52+13 30 23 30|50+10 32 21 32|60+20 30 42 30|43+21 32 11 32|42+10 30 21 30|63+23 30 20 30|53+21 - C -',
    '原创指弹 · 低声部从 C、B 到 A。拇指和中指或无名指一起拨，听低音和旋律能否分开。',
  ),
  {
    ...score(lawrence.title, lawrence.bpm, lawrence.melody, lawrence.hint, 4, 6),
    tempoScale: lawrence.tempoScale,
    arrangement: lawrence,
  },
]
