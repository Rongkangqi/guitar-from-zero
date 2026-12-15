import type { Part } from './fingerstyle.ts'
import type { Track } from './library.ts'

// All lyric positions are absolute sixteenth notes, independent of arrangement,
// playback rate and the selected passage.
export type Cue = { at: number; until: number; word: string; line: number }
export type LyricLine = { ms?: number; words: string[] }
export type RecordMatch = {
  id: number
  artistName: string
  trackName: string
  duration: number
  syncedLyrics?: string
  plainLyrics?: string
}

export const starterText = [
  '窗台上有光落下\n信还没有寄出\n风从巷子那头来\n吹向你窗台\n沿街的梧桐轻轻摇\n树下等着你回家\n顺着风把这首歌唱\n轻声唱给你听',
  '一闪一闪亮晶晶\n满天都是小星星\n挂在天上放光明\n好像许多小眼睛\n一闪一闪亮晶晶\n满天都是小星星',
  '听啊晨风轻轻吹来\n花儿在歌唱呀\n听啊小溪流过山岗\n一路向远方呀\n迎着清晨第一缕光\n让歌声飞过那片海\n听啊晨风轻轻吹来\n花儿在歌唱呀',
  '两只老虎\n两只老虎\n跑得快\n跑得快\n一只没有耳朵\n一只没有尾巴\n真奇怪\n真奇怪',
  'Jin- gle bells Jin- gle bells\nJin- gle all the way\nOh what fun it is to ride\nIn a one horse o- pen sleigh\nJin- gle bells Jin- gle bells\nJin- gle all the way\nOh what fun it is to ride\nIn a one horse open sleigh',
  'Ma- ry had a lit- tle lamb\nLit- tle lamb lit- tle lamb\nMa- ry had a lit- tle lamb\nIts fleece was white as snow',
  '祝你生日快乐\n祝你生日快乐\n祝你生日快乐呀\n祝你生日快乐',
  '夜风吹过来\n月光洒落\n树影轻摇啊摇\n梦里相见',
  '晚风吹过窗前\n灯火慢慢亮起\n一把琴一首歌呀\n陪着我长大',
  '小雨停天又晴\n小路闪着光\n沿着路数脚印\n一双又一双\n屋檐下那只小猫\n跟着我走过小桥\n回头看看弯弯小巷\n还闪着光',
  '街灯亮了夜还很长\n我把吉他弹响\n窗外的风轻轻地唱\n我把吉他轻轻弹响\n明天的事明天再想\n今夜就跟我摇摆吧',
  '晨光落下\n小城醒来啦\n窗前的花\n开放啦',
]

export function tokens(text: string) {
  return (
    text
      .normalize('NFC')
      .match(
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{Script=Latin}\p{M}\d]+(?:[’'][\p{Script=Latin}\p{M}]+)*-?|[\p{L}\p{M}]+/gu,
      ) ?? []
  )
}

export function parseLyrics(input: string): LyricLine[] {
  const raw = input.replace(/^\uFEFF/, '').replace(/\r/g, '')
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0)
  const lines: LyricLine[] = []
  for (const l of raw.split('\n')) {
    const times = [...l.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d+)?)\]/g)]
    const text = l.replace(/\[[^\]]*\]|<\d+:\d+(?:\.\d+)?>/g, '').trim()
    if (
      !text ||
      /^(?:(?:作词|作曲|词曲|编曲|演唱|制作人|制作|录音|混音|词|曲|歌手|原唱|音乐总监|出品|监制|Lyric[s]?|Composer|Music|Written by|Vocal[s]?|Produced by)\s*[:：/]|(?:作词|作曲|编曲|制作人|演唱)\s)/i.test(
        text,
      )
    )
      continue
    const words = tokens(text)
    if (!words.length) continue
    if (!times.length) lines.push({ words })
    for (const [, m, s] of times)
      lines.push({ ms: Math.round((+m * 60 + Number(s.replace(':', '.'))) * 1000) - offset, words })
  }
  const timed = lines.filter((l) => l.ms !== undefined).sort((a, b) => a.ms! - b.ms!)
  if (!timed.length) return lines
  return timed.filter((l, i) => !i || l.ms !== timed[i - 1].ms)
}

function normal(s: string) {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}
export function bestMatch(track: Track, part: Part, records: RecordMatch[]) {
  const title = normal(track.title),
    artist = normal(track.artist)
  const expected = (part.grid?.at(-1) ?? 0) / 1000
  let best = Infinity
  let choice: RecordMatch | undefined
  for (const item of records) {
    const t = normal(item.trackName),
      a = normal(item.artistName)
    if (!t || !a || !(t === title || t === artist + title || t === title + artist || t === title + 'live'))
      continue
    if (!(a === artist || a.includes(artist) || artist.includes(a))) continue
    const text = item.syncedLyrics || item.plainLyrics
    if (!text?.trim() || text.length > 60000) continue
    const drift = Math.abs(item.duration - expected)
    const cjk = /\p{Script=Han}/u.test(title) && !/\p{Script=Han}/u.test(text)
    const start =
      part.grid && part.vocal?.length ? recordingTime(part.grid, track.beats * 4, part.vocal[0]) : 0
    const lines = parseLyrics(text)
    if (!lines.length) continue
    const initialError = item.syncedLyrics ? Math.abs(start - (lines[0].ms ?? 0)) / 1000 : 0
    const score =
      (t === title ? 0 : 8) +
      (a === artist ? 0 : 5) +
      (item.syncedLyrics ? 0 : 26) +
      (cjk ? 16 : 0) +
      Math.min(32, drift / 2) +
      Math.min(18, initialError * 0.85) -
      Math.min(4, lines.length * 0.065)
    if (score < best) {
      choice = item
      best = score
    }
  }
  return choice
}

export async function findLyrics(track: Track, part: Part, signal: AbortSignal) {
  const converter = import('opencc-js/t2cn')
    .then((lib) => lib.Converter({ from: 'tw', to: 'cn' }))
    .catch(() => null)
  async function search(query: Record<string, string>) {
    const result = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(query), {
      signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!result.ok) throw Error(result.status === 429 ? '歌词服务繁忙，稍后重试' : '暂时无法连接歌词服务')
    const records: RecordMatch[] = await result.json()
    const convert = await converter
    return bestMatch(
      track,
      part,
      convert
        ? records.map((r) => ({ ...r, trackName: convert(r.trackName), artistName: convert(r.artistName) }))
        : records,
    )
  }
  const item =
    (await search({ track_name: track.title, artist_name: track.artist })) ??
    (await search({ q: track.title }))
  if (!item) return null
  const text = (item.syncedLyrics || item.plainLyrics)!
  const convert = await converter
  return { text, simplified: convert?.(text) ?? text, id: item.id }
}

function notePositions(part: Part) {
  if (part.vocal?.length) return part.vocal
  return [...part.lead].flatMap((c, i) => (c === '-' || c === '.' ? [] : [i * 2]))
}
export function recordingTime(grid: number[], bar: number, at: number) {
  const i = Math.min(grid.length - 2, Math.max(0, Math.floor(at / bar)))
  return grid[i] + (grid[i + 1] - grid[i]) * (at / bar - i)
}
function toTick(grid: number[], bar: number, ms: number) {
  let i = 0
  while (i + 2 < grid.length && grid[i + 1] <= ms) i++
  return bar * (i + (ms - grid[i]) / (grid[i + 1] - grid[i]))
}

// Place each phrase between consecutive recording timestamps. Prefer vocal
// attacks after a breath, then distribute syllables over those attacks.
export function alignLyrics(track: Track, part: Part, lines: LyricLine[], fromService = false) {
  const bar = track.beats * 4,
    end = track.measures * bar
  const notes = notePositions(part)
  if (!lines.length || !notes.length) return []
  const raw: { at: number; word: string; line: number }[] = []
  if (lines[0].ms === undefined) {
    const total = lines.reduce((n, l) => n + l.words.length, 0)
    let index = 0
    for (const [line, l] of lines.entries())
      for (const word of l.words) {
        const j = total <= notes.length ? index : Math.floor((index * notes.length) / total)
        raw.push({ word, at: notes[j], line })
        index++
      }
  } else {
    const grid =
      part.grid ?? Array.from({ length: track.measures + 1 }, (_, i) => (i * track.beats * 60000) / track.bpm)
    const first = recordingTime(grid, bar, notes[0])
    // Some LRC releases include the title and artist at 00:00.
    if (
      fromService &&
      lines.length > 1 &&
      lines[0].ms! < 2500 &&
      first > 6500 &&
      (lines[1].ms! > 5500 || normal(lines[0].words.join('')).includes(normal(track.title)))
    )
      lines = lines.slice(1)
    if (fromService && first > 7500 && lines[0].ms! < first - 3000) {
      let begin = 0
      while (
        begin < lines.length - 1 &&
        lines[begin].ms! < first - 2500 &&
        lines[begin].words.length < 7 &&
        lines[begin + 1].ms! - lines[begin].ms! < 3400
      )
        begin++
      lines = lines.slice(begin)
    }
    const diff = first - lines[0].ms!
    const shift = fromService && Math.abs(diff) <= 22500 ? diff : 0
    const starts: number[] = []
    for (const [i, line] of lines.entries()) {
      const expected = toTick(grid, bar, line.ms! + shift)
      const prior = starts[i - 1] ?? -100
      let at = Math.round(expected),
        score = 5
      for (let j = 0; j < notes.length; j++) {
        const v = notes[j]
        if (v <= prior || v < expected - 5) continue
        if (v > expected + 5) break
        const cost = Math.abs(v - expected) + (j && v - notes[j - 1] < 4 ? 1.25 : 0)
        if (cost < score) {
          at = v
          score = cost
        }
      }
      starts.push(Math.max(at, prior + 1))
    }
    for (const [line, l] of lines.entries()) {
      const n = l.words.length
      const start = starts[line],
        stop = Math.min(starts[line + 1] ?? end, start + bar + n * 8)
      const attacks = notes.filter((v) => v > start && v < stop)
      attacks.unshift(start)
      // Partial LRCs can stop mid-song. Do not stretch a short line over the
      // remaining verses, or hold it across an instrumental break.
      const gap = attacks.findIndex((at, i) => i > 0 && at - attacks[i - 1] >= bar)
      if (gap > 0) attacks.length = gap
      if (attacks.length > Math.ceil(n * 1.6) || line === lines.length - 1)
        attacks.length = Math.min(n, attacks.length)
      // A repeated chorus or a spoken ending can be absent from the melody track.
      if (attacks.length < n) {
        const limit = Math.min(stop, start + Math.max(n * 3, (attacks.at(-1) ?? start) - start + 2))
        for (let j = 1; j < n * 2 && attacks.length < n; j++) {
          const extra = Math.floor(start + ((limit - start) * j) / n)
          if (extra < limit && !attacks.includes(extra)) attacks.push(extra)
        }
        attacks.sort((a, b) => a - b)
      }
      l.words.forEach((word, j) => {
        const index = attacks.length <= n + 1 ? j : Math.floor((j * attacks.length) / n)
        const at = attacks[index] ?? stop - 1
        if (at >= 0 && at < end) raw.push({ at, word, line })
      })
    }
  }
  return finish(raw, part, end)
}

function finish(raw: Omit<Cue, 'until'>[], part: Part, end: number) {
  const cues: Cue[] = []
  const res = part.grid ? 1 : 2
  for (const c of raw) {
    if (!c.word || c.at < 0 || c.at >= end) continue
    const prev = cues.at(-1)
    if (prev && prev.at === c.at) {
      prev.word += c.word
      continue
    }
    let i = c.at / res + 1
    while (part.lead[i] === '-') i++
    const until = Math.min(end, Math.max(c.at + 1, i * res))
    if (prev)
      prev.until = Math.min(
        c.at,
        Math.max(prev.until, prev.line === c.line ? Math.min(prev.at + 4, c.at) : 0),
      )
    cues.push({ ...c, until })
  }
  return cues
}
export function verseLyrics(track: Track, part: Part, verse = 0) {
  const bar = track.beats * 4
  const raw = Object.entries(part.verses?.[verse] ?? {}).map(([at, word]) => ({
    at: +at,
    word,
    line: Math.floor(+at / bar / 2),
  }))
  return finish(raw, part, bar * track.measures)
}
