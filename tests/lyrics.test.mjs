import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, tracks } from '../src/library.ts'
import { localData, edition } from '../src/fingerstyle.ts'
import {
  alignLyrics,
  parseLyrics,
  bestMatch,
  verseLyrics,
  starterText,
  recordingTime,
} from '../src/lyrics.ts'

const parts = new Map()
function partFor(id) {
  if (id < 1000) return localData(tracks.get(id)).part
  const group = Math.floor(id / 100)
  if (!parts.has(group))
    parts.set(group, JSON.parse(readFileSync(new URL(`../src/parts/${group}.json`, import.meta.url), 'utf8')))
  return parts.get(group)[id]
}

test('syllable anchors lie inside the music, with separate verses and valid time maps', () => {
  let builtIn = 0,
    timed = 0
  for (const track of catalog) {
    const p = partFor(track.id),
      end = track.beats * track.measures * 4
    if (p.grid) {
      timed++
      assert.equal(p.grid.length, track.measures + 1)
      assert.ok(p.grid.every((ms, i) => !i || ms > p.grid[i - 1]))
      assert.ok(p.vocal.length)
      for (const tick of p.vocal) assert.match(p.lead[tick], /[A-Z]/)
      continue
    }
    if (p.verses && !p.verses.length) continue
    builtIn++
    for (let verse = 0; verse < (p.verses?.length ?? 1); verse++) {
      const cues = p.verses
        ? verseLyrics(track, p, verse)
        : alignLyrics(track, p, parseLyrics(starterText[track.id]))
      assert.ok(cues.length > 0)
      if (!p.verses) assert.equal(cues.length, p.lead.replace(/[.-]/g, '').length, track.title)
      for (const [j, cue] of cues.entries()) {
        assert.ok(cue.at >= 0 && cue.until > cue.at && cue.until <= end)
        assert.ok(!j || cue.at >= cues[j - 1].until)
      }
    }
  }
  assert.equal(timed, 909)
  assert.equal(builtIn, 311)
})

test('LRC repeats, metadata and offsets preserve syllables and ignore credits', () => {
  const rows = parseLyrics(
    '[ar:练习]\n[offset:100]\n[00:00.10]作曲：练习\n[00:04.00][00:12.00]慢慢弹\n[00:08.10]轻轻唱',
  )
  assert.deepEqual(
    rows.map((r) => r.ms),
    [3900, 8000, 11900],
  )
  assert.deepEqual(rows[0].words, ['慢', '慢', '弹'])
})
test('importing a short LRC excerpt does not spread its final line over the whole song', () => {
  const cues = alignLyrics(
    tracks.get(1516),
    partFor(1516),
    parseLyrics('[00:29.40]练习弹唱\n[00:32.70]跟着节奏'),
  )
  assert.equal(cues.length, 8)
  assert.ok(cues.every((c) => c.at >= 128 && c.at < 160))
})
test('recording intro is aligned to the vocal staff, independent of guitar playing style', () => {
  const track = tracks.get(1412),
    part = partFor(1412)
  const text = '[00:17.95]听风吹来\n[00:25.88]听雨声'
  const cues = alignLyrics(track, part, parseLyrics(text), true)
  assert.equal(cues[0].at, 135)
  assert.ok(recordingTime(part.grid, 16, cues[0].at) > 33000)
  const tab = JSON.parse(readFileSync(new URL('../src/scores/14.json', import.meta.url), 'utf8'))[1412]
  for (const mode of ['指弹', '单音旋律', '扫弦伴奏', '分解和弦']) {
    const { music } = edition(track, { tab, part }, mode)
    assert.equal(music.division, 4)
    assert.equal(music.steps.length, part.lead.length)
  }
})
test('reject covers with a different singer and prefer a matching vocal entry over a credit block', () => {
  const track = tracks.get(1516),
    part = partFor(1516)
  const candidate = {
    id: 1,
    trackName: track.title,
    artistName: track.artist,
    duration: 270,
    syncedLyrics: '[00:29.4]风轻轻吹',
  }
  const wrong = { ...candidate, id: 2, artistName: '不同歌手' }
  assert.equal(bestMatch(track, part, [wrong]), undefined)
  assert.equal(
    bestMatch(track, part, [
      wrong,
      { ...candidate, id: 3, syncedLyrics: '[00:00.00]曲名\n[00:01.12]名字' },
      candidate,
    ]).id,
    1,
  )
})
