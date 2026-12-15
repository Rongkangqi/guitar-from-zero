import test from 'node:test'
import assert from 'node:assert/strict'
import { tracks } from '../src/library.ts'
import { edition, localData } from '../src/fingerstyle.ts'
import { elapsed, scoreTiming, tempoLabel, withCountIn } from '../src/timing.ts'
import { ringTime } from '../src/audio.ts'

const track = tracks.get(12)
const data = localData(track)
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`)

test('Lawrence keeps a steady subdivision across both tempo changes and the final four bars', () => {
  for (const mode of ['指弹', '单音旋律']) {
    const { music } = edition(track, data, mode)
    const span = music.division * music.beats
    const time = scoreTiming(music, music.bpm)
    assert.equal(tempoLabel(music, 0), 53.3)
    assert.equal(tempoLabel(music, 8), 80)
    for (const [bar, seconds] of [
      [0, 0],
      [8, 36],
      [40, 132],
      [44, 150],
      [48, 162],
    ]) {
      near(time(bar * span), seconds)
    }
    for (let bar = 0; bar < 48; bar++) {
      const triplet = bar < 8 || (bar >= 40 && bar < 44)
      const stride = triplet ? 2 : 3
      for (let i = bar * span; i < (bar + 1) * span; i += stride) {
        near(elapsed(time, i, i + stride), 0.375)
      }
    }
    near(ringTime(music.steps, 0, span, time), 0.375)
    near(ringTime(music.steps, 8 * span, 9 * span, time), 0.375)
  }
})

test('count-in follows the starting bar and manual speed changes preserve the ratio', () => {
  const { music } = edition(track, data, '指弹')
  const span = music.division * music.beats
  for (const bpm of [60, 80, 96, 107]) {
    const time = scoreTiming(music, bpm)
    for (const bar of [0, 8, 40, 44]) {
      const start = bar * span
      const pre = withCountIn(time, start, span)
      const beat = (bar === 0 || bar === 40 ? 90 : 60) / bpm
      for (let j = start; j < start + span; j += music.division) {
        near(elapsed(pre, j, j + music.division), beat)
      }
      near(pre(start + span), time(start))
      near(pre(music.steps.length + span), time(music.steps.length))
      near(elapsed(time, start, start + (bar === 0 || bar === 40 ? 2 : 3)), 30 / bpm)
    }
  }
})

test('scores without tempo changes keep the fixed clock', () => {
  const starter = tracks.get(1)
  const { music } = edition(starter, localData(starter), '指弹')
  const fixed = scoreTiming(music, 75)
  assert.equal(fixed, 60 / 75 / music.division)
  assert.equal(withCountIn(fixed, 8, 8), fixed)
})
