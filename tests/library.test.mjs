import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { arrange, catalog, matchTrack, tracks } from '../src/library.ts'
import { shapes, songs } from '../src/music.ts'
import { dayPlan, streak } from '../src/training.ts'

test('saved song IDs still resolve and all imported arrangements are playable', () => {
  assert.equal(tracks.size, catalog.length)
  assert.ok(catalog.length > 1200)
  const groups = new Map()
  for (const track of catalog) {
    if (track.id < 1000) {
      assert.equal(track.title, songs[track.id].title)
      continue
    }
    const group = Math.floor(track.id / 100)
    if (!groups.has(group)) {
      const file = new URL(`../src/scores/${group}.json`, import.meta.url)
      groups.set(group, JSON.parse(readFileSync(file, 'utf8')))
    }
    const tab = groups.get(group)[track.id]
    const music = arrange(track, tab)
    assert.equal(music.measures, track.measures)
    assert.ok(music.steps.some((s) => s.notes.length > 0))
    for (const step of music.steps) for (const p of step.notes) assert.ok(p.fret >= 0 && p.fret <= 12)
    if (!track.chords) continue
    assert.deepEqual(music.chords, track.chords)
    const picked = arrange(track, tab, false, true)
    assert.equal(picked.steps.length, music.steps.length * 2)
    assert.ok(picked.steps.every((s) => s.notes.length <= 1))
    const short = arrange(track, tab, true, false)
    assert.equal(short.measures, Math.min(8, track.measures))
    assert.ok(short.chords.length, track.title)
  }
})
test('search by artist and alternative title', () => {
  assert.ok(matchTrack(tracks.get(1516), '周杰伦 晴天'))
  assert.ok(matchTrack(tracks.get(3749), 'Greensleeves'))
})
test('daily rotations, level-specific review, and local calendar streak over a year boundary', () => {
  const slow = { slow: true, bpm: 55, chords: ['Em', 'Am'] }
  const done = { level: 0, rounds: [slow, slow, slow] }
  const history = { '2026-12-30': done, '2026-12-31': done, '2027-01-01': { level: 0, rounds: [slow] } }
  assert.equal(streak('2027-01-01', history), 2)
  assert.equal(streak('2027-01-02', history), 0)
  assert.deepEqual(dayPlan('2027-01-01', 0, history).rounds[0], slow.chords)
  assert.equal(dayPlan('2027-01-01', 1, history).review, false)
  for (const level of [0, 1, 2]) {
    const week = new Set()
    for (let day = 1; day <= 7; day++) {
      const plan = dayPlan('2027-01-0' + day, level, {})
      week.add(plan.rounds[2].join(' '))
      for (const name of plan.rounds.flat()) assert.ok(shapes[name])
    }
    assert.equal(week.size, 7)
  }
})
