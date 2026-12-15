import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, styles, tracks } from '../src/library.ts'
import { edition, localData } from '../src/fingerstyle.ts'
import { midiOf, shapes } from '../src/music.ts'

const groups = new Map()
function dataFor(track) {
  if (track.id < 1000) return localData(track)
  const file = Math.floor(track.id / 100) + '.json'
  const data = (folder) => {
    const url = new URL(`../src/${folder}/${file}`, import.meta.url)
    if (!groups.has(url.href)) groups.set(url.href, JSON.parse(readFileSync(url, 'utf-8')))
    return groups.get(url.href)[track.id]
  }
  return { tab: data('scores'), part: data('parts') }
}
test('all library entries include a playable melody, bass and simultaneous fingerpicking', () => {
  const missing = []
  for (const track of catalog) {
    const data = dataFor(track)
    const { music, sheet } = edition(track, data, '指弹')
    const size = music.division * music.beats * track.measures
    assert.equal(music.steps.length, size, track.title)
    assert.ok(sheet.key)
    assert.ok(
      music.chords.every((c) => shapes[c]),
      track.title,
    )
    assert.ok(
      music.steps.some((s) => s.melody),
      track.title,
    )
    if (!music.steps.some((s) => s.melody && s.notes.length > 1)) missing.push(track.title)
    for (const [i, s] of music.steps.entries()) {
      if (s.melody) assert.equal(midiOf(s.melody), data.part.lead.charCodeAt(i) - 10)
      const [a, b] = s.notes
      if (b) {
        assert.ok(a.string > b.string && midiOf(a) < midiOf(b))
        if (a.fret && b.fret) assert.ok(Math.abs(a.fret - b.fret) <= 3)
      }
      for (const p of s.notes) assert.ok(p.fret >= 0 && p.fret <= 10, track.title)
    }
  }
  assert.deepEqual(missing, [])
})
test('versions and excerpts preserve alignment across sources', () => {
  for (const id of [...Array.from({ length: 12 }, (_, i) => i), 1516, 1412, 4176, 3749]) {
    const track = tracks.get(id),
      data = dataFor(track)
    for (const mode of styles(track)) {
      const { music } = edition(track, data, mode)
      assert.equal(music.measures, track.measures)
      if (mode === '单音旋律') assert.ok(music.steps.every((s) => s.notes.length <= 1))
      if (track.capo === undefined) continue
      const cut = edition(track, data, mode, true)
      const begin = cut.sheet.offset * music.beats * music.division
      assert.equal(cut.music.measures, 8)
      assert.deepEqual(
        cut.music.steps.map((s) => s.harmony),
        music.steps.slice(begin, begin + cut.music.steps.length).map((s) => s.harmony),
      )
    }
  }
})
