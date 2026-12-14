import test from 'node:test'
import assert from 'node:assert/strict'
import { lessons, stages } from '../src/course.ts'
import { chords, chordNotes, frequency, midiOf, score, shapes, songs, arpeggio, strum } from '../src/music.ts'
import { midiFromHz, pitch } from '../src/audio.ts'

test('every lesson and song has complete, playable measures', () => {
  assert.equal(lessons.length, stages.length * 5)
  for (const music of [...songs, ...lessons.map((l) => l.music)]) {
    assert.equal(music.steps.length, music.measures * music.division * music.beats)
    for (const { notes } of music.steps) {
      assert.equal(new Set(notes.map((p) => p.string)).size, notes.length)
      for (const p of notes) assert.ok(p.fret >= 0 && p.fret <= 12 && Number.isInteger(midiOf(p)))
    }
  }
})

test('all chord diagrams contain their stated tones and work in each backing pattern', () => {
  const pitchClasses = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  for (const key of chords) {
    const [frets, fingers, tones] = shapes[key]
    const expected = tones
      .split(' ')
      .map((t) => (12 + pitchClasses[t[0]] + (t.includes('♯') ? 1 : t.includes('♭') ? -1 : 0)) % 12)
    assert.deepEqual(new Set(chordNotes(key).map((p) => midiOf(p) % 12)), new Set(expected), key)
    assert.equal(frets.length, 6)
    assert.equal(fingers.length, 6)
    for (const tab of [arpeggio(key), strum(key)]) assert.equal(score(key, 72, tab, '', 4, 2).steps.length, 8)
  }
})

test('single-note analysis resolves the guitar range on mobile and desktop audio clocks', () => {
  const buffer = new Float32Array(4096)
  assert.equal(pitch(buffer, 48000), null)
  for (const rate of [44100, 48000, 96000]) {
    for (let midi = 40; midi <= 76; midi++) {
      const wanted = midi + 0.17
      for (let i = 0; i < buffer.length; i++) {
        const x = (2 * Math.PI * frequency(wanted) * i) / rate
        buffer[i] = 0.25 * Math.sin(x) + 0.14 * Math.sin(2 * x) + 0.1 * Math.sin(3 * x)
      }
      const result = midiFromHz(pitch(buffer, rate))
      assert.ok(Math.abs(result - wanted) < 0.03, `${rate} / ${midi}: ${result}`)
    }
  }
})
