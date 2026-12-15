// Two separate parts in standard tuning. Positions are string + fret.
// Four groups of three are straight eighth-note triplets. The theme and
// bridge instead use two eighths per beat. Both use six slots per beat.
type Bar = [chord: string, melody: string, accompaniment: string]
type Section = { name: string; bars: Bar[] }

const bells = [
  '10 23 10 15 10 23 10 23 10 15 10 23',
  '10 23 10 13 10 23 10 23 10 13 10 23',
  '23 21 23 13 23 21 23 21 23 13 23 21',
  '23 10 23 13 23 10 20 32 20 10 20 32',
]
const opening: Bar[] = [
  ['Fmaj7', bells[0], '43 - - - - - 32 - - - - -'],
  ['G', bells[1], '63 - - - - - 40 - - - - -'],
  ['Em7', bells[2], '60 - - - - - 40 - - - - -'],
  ['Am7', bells[3], '50 - - - - - 42 - - - - -'],
]
const echo: Bar[] = [
  ['Fmaj7', bells[0], '43 - - 32 - - 43 - - 32 - -'],
  ['G7', bells[1], '63 - - 40 - - 43 - - 30 - -'],
  ['Em7', '23 21 23 15 23 21 23 21 23 13 23 21', '60 - - 40 - - 60 - - 30 - -'],
  ['Am7', '21 20 21 10 21 20 21 20 32 20 21 32', '50 - - 50 - - 42 - - 50 - -'],
]

const call = '23 10 23 32 23 - - -'
const rise = '. . 23 10 23 10 13 10'
const answer = '23 10 23 32 21 - - -'
const high = '. . 18 - 17 13 10 -'
const close = '23 10 23 21 32 - - -'
const theme: Bar[] = [
  ['Fmaj7', call, '43 - - - 43 32 - 32'],
  ['G7', rise, '63 40 - - 43 - 30 -'],
  ['Am7', answer, '50 - 42 - 50 42 30 -'],
  ['Em7', high, '60 40 - - 60 - 30 -'],
  ['Fmaj7', call, '43 - - - 43 32 - 32'],
  ['G7', rise, '63 40 - - 43 - 30 -'],
  ['Am', close, '50 - 42 - 50 - 42 -'],
  ['Am7', '- - - - . . . .', '50 - 42 - 30 21 10 30'],
]
const variation: Bar[] = [
  ['Fmaj7', call, '43 - 32 - 43 - 32 -'],
  ['G', rise, '63 30 - 40 - - 63 -'],
  ['Am7', answer, '50 42 - - 50 - 30 -'],
  ['Em7', high, '60 30 - 40 - 60 - 30'],
  ['Fmaj7', call, '43 32 - - 43 - 32 -'],
  ['G7', rise, '63 40 - 30 - - 43 -'],
  ['Am7', close, '50 - 30 - 50 - 42 -'],
  ['Am', '- - - - 32 - 20 -', '50 42 - 42 50 - 42 -'],
]
const bridge: Bar[] = [
  ['Gm', '15 13 15 13 - 15 15 -', '63 - 40 - 43 - 63 -'],
  ['Gm', '- 13 15 13 - 15 13 11', '63 - 40 - 43 - 40 -'],
  ['Fmaj7', '10 23 10 23 - 10 10 -', '43 - 32 - 43 - 32 -'],
  ['Fmaj7', '- 23 10 23 - 10 11 13', '43 - 32 - 43 - 32 -'],
  ['Gm', '15 13 15 13 - 15 15 -', '63 - 40 - 33 - 40 -'],
  ['Gm', '- 13 15 13 - 15 13 11', '63 - 40 - 43 - 40 -'],
  ['E7', '11 10 11 15 - 11 11 -', '60 - 40 - 60 - 52 -'],
  ['E7', '- 10 11 14 14 - - -', '60 - 40 - 60 52 40 -'],
]
const reprise: Bar[] = [
  ['Fmaj7', call, '43 - 32 - 43 32 - 32'],
  ['G7', rise, '63 40 30 - 43 - 30 -'],
  ['Am7', answer, '50 - 42 - 50 42 30 42'],
  ['Em7', high, '60 40 30 - 60 - 30 -'],
  ['Fmaj7', call, '43 32 - - 43 32 - 32'],
  ['G7', rise, '63 40 30 - 43 - 30 -'],
  ['Am', close, '50 - 42 - 50 - 42 -'],
  ['Am7', '- - - - 21 23 10 -', '50 - 42 - 50 - 30 -'],
]
const ending: Bar[] = [
  ...opening,
  ['Fmaj7', call, '43 - - - 43 - 32 -'],
  ['G', '23 10 13 10 23 - - -', '63 - 40 - 63 - 30 -'],
  ['Am7', close, '50 - 42 - 50 - 42 -'],
  ['Am', '32 - - - - - - -', '50 - - - - - - -'],
]
const form: Section[] = [
  { name: '前奏', bars: [...opening, ...echo] },
  { name: '主旋律', bars: theme },
  { name: '主题变奏', bars: variation },
  { name: '桥段', bars: bridge },
  { name: '主题再现', bars: reprise },
  { name: '尾声', bars: ending },
]

function compile(sections: Section[]) {
  const melody: string[] = [],
    backing: string[] = [],
    harmony: string[] = []
  const triplets: number[] = []
  const tempoScale: number[] = []
  const markers = sections.map(({ name, bars }) => {
    const start = melody.length
    for (const [chord, lead, bass] of bars) {
      const size = lead.split(' ').length
      if (size === 12) triplets.push(melody.length)
      // In this arrangement, a triplet eighth becomes a straight eighth at
      // the theme. A 2:3 tempo ratio keeps that subdivision continuous.
      tempoScale.push(size === 12 ? 2 / 3 : 1)
      const expand = (line: string) =>
        line
          .split(' ')
          .map((p) => p + (p === '.' ? ' .' : ' -').repeat(24 / size - 1))
          .join(' ')
      melody.push(expand(lead))
      backing.push(expand(bass))
      harmony.push(chord)
    }
    return { name, start, end: melody.length - 1 }
  })
  return { melody: melody.join('|'), backing: backing.join('|'), harmony, markers, triplets, tempoScale }
}

export const lawrence = {
  title: '圣诞快乐，劳伦斯先生',
  alias: 'Merry Christmas Mr. Lawrence',
  artist: '坂本龙一',
  keywords: '坂本龍一 Ryuichi Sakamoto 戦場のメリークリスマス 战场上的快乐圣诞',
  bpm: 80,
  key: 'Am',
  capo: 1,
  hint: '速度框控制主旋律。第 1–8、41–44 小节每拍弹三下，其余段落每拍分两份。换段时，连续短音的间隔保持不变。第 12 小节趁低音空弦换到 1 弦 8 品。',
  ...compile(form),
}
