import test from 'node:test'
import assert from 'node:assert/strict'
import { naturalScale, scaleClock, scaleNotes } from '../src/scaleNotes.ts'

test('open position covers 17 natural notes, from low E to high G', () => {
  assert.deepEqual(
    naturalScale.map((n) => n.syllable),
    'Mi Fa Sol La Si Do Re Mi Fa Sol La Si Do Re Mi Fa Sol'.split(' '),
  )
  assert.deepEqual(
    naturalScale.map((n) => n.midi),
    [40, 41, 43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67],
  )
  assert.deepEqual(
    naturalScale.map((n) => `${n.string}-${n.fret}`),
    '6-0 6-1 6-3 5-0 5-2 5-3 4-0 4-2 4-3 3-0 3-2 2-0 2-1 2-3 1-0 1-1 1-3'.split(' '),
  )
})

test('descending and round trips change direction without repeating the endpoints', () => {
  const up = [...naturalScale]
  const down = [...up].reverse()
  assert.deepEqual(scaleNotes('下行', false), down)
  const once = scaleNotes('往返', false)
  assert.equal(once.length, 33)
  assert.deepEqual(once, [...up, ...down.slice(1)])
  const loop = scaleNotes('往返', true)
  assert.equal(loop.length, 32)
  assert.deepEqual([...loop, ...loop.slice(0, 2)], [...once, up[1]])
  assert.deepEqual(scaleNotes('上行', true), up)
})

test('four count-in beats and live tempo changes keep their scheduled onsets', () => {
  const clock = scaleClock(-8, 0.5)
  assert.equal(clock.at(-8), 0)
  assert.equal(clock.at(0), 4)
  assert.equal(clock.at(1), 4.5)
  clock.setIntervalAt(2, 0.25)
  assert.equal(clock.at(2), 5)
  assert.equal(clock.at(4), 5.5)
  clock.setIntervalAt(4, 0.5)
  assert.equal(clock.at(4), 5.5)
  assert.equal(clock.at(6), 6.5)
})
