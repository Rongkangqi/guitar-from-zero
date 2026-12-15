import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { arpeggioTime } from '../src/audio.ts'
import { score, tuning } from '../src/music.ts'
import { defaultInstrument, instruments, preferredInstrument, regionFor, sampleSeconds } from '../src/instruments.ts'
import data from '../src/banks.json' with { type: 'json' }

test('nylon replaces the old automatic steel default and explicit choices persist', () => {
  assert.equal(defaultInstrument, 'nylon')
  assert.equal(preferredInstrument(null, null), 'nylon')
  assert.equal(preferredInstrument(null, 'steel'), 'nylon')
  assert.equal(preferredInstrument(null, 'electric'), 'electric')
  assert.equal(preferredInstrument(null, 'piano'), 'piano')
  assert.equal(preferredInstrument('steel', 'steel'), 'steel')
  assert.equal(preferredInstrument('nylon', 'electric'), 'nylon')
  assert.equal(preferredInstrument('invalid', null), 'nylon')
})
test('MP3 regions fit the manifest', () => {
  assert.deepEqual(instruments, ['steel', 'nylon', 'electric', 'piano'])
  for (const name of instruments) {
    const bytes = readFileSync(new URL(`../public/sounds/${name}-1.mp3`, import.meta.url))
    assert.equal(bytes.toString('ascii', 0, 3), 'ID3')
    // 96 kbit/s CBR, excluding ID3 and encoder padding.
    const expected = sampleSeconds * 12000 * data.banks[name].length
    assert.ok(Math.abs(bytes.length - expected) < 2000)
    for (let midi = 40; midi <= 82; midi++) {
      const r = regionFor(name, midi)
      assert.ok(Math.abs(r.root - midi) <= 3)
      assert.ok(Math.abs(r.root + 12 * Math.log2(r.rate) - midi) < 1e-8)
      assert.ok(r.offset >= 0 && r.offset < data.banks[name].length * sampleSeconds)
    }
  }
})
test('each starter bank covers the fingerboard without a full download', () => {
  for (const name of instruments) {
    const bytes = readFileSync(new URL(`../public/sounds/${name}-quick-1.mp3`, import.meta.url))
    assert.ok(bytes.length < 230000)
    assert.ok(Math.abs(bytes.length - 8000 * data.quickSeconds * data.quick[name].length) < 2000)
    for (let midi = 40; midi <= 82; midi++) {
      const sample = regionFor(name, midi, undefined, false, true)
      assert.ok(Math.abs(sample.root - midi) <= 4)
      assert.ok(sample.offset >= 0 && sample.offset < data.quick[name].length * data.quickSeconds)
    }
  }
})
test('guitars retain string identity, soft notes and plucked open strings', () => {
  for (const name of ['steel', 'nylon']) {
    for (const [index, open] of tuning.entries()) {
      const string = 6 - index
      for (let fret = 0; fret <= 12; fret++) {
        const region = regionFor(name, open + fret, string)
        assert.equal(region.string, string)
        assert.ok(Math.abs(region.root - open - fret) <= 2)
      }
      const base = regionFor(name, open, string)
      const soft = regionFor(name, open, string, true)
      assert.equal(base.rate, 1)
      assert.equal(soft.rate, 1)
      assert.notEqual(base.offset, soft.offset)
    }
    assert.notEqual(regionFor(name, 64, 1).offset, regionFor(name, 64, 2).offset)
  }
})
test('broken chords ring across inner notes but stop on a new harmony, rest or repeated string', () => {
  const { steps } = score('test', 60, '50 32 21 32|50 32 . 21')
  steps.slice(0, 4).forEach((x) => (x.harmony = 'Am'))
  steps.slice(4).forEach((x) => (x.harmony = 'A'))
  assert.equal(arpeggioTime(steps, 0, 8, 0.25), 1)
  assert.equal(arpeggioTime(steps, 1, 8, 0.25), 0.5)
  assert.equal(arpeggioTime(steps, 2, 8, 0.25), 0.5)
  assert.equal(arpeggioTime(steps, 4, 8, 0.25), 0.5)
  assert.equal(arpeggioTime(steps, 0, 2, 0.25), 0.5)
})
