import { frequency, midiOf, type Position, type Step } from './music.ts'
import { elapsed, type Timing } from './timing.ts'
import { currentBank, instrumentReady, instrumentState, preloadInstrument, regionFor } from './instruments.ts'

let context: AudioContext
const samples = new Map<number, AudioBuffer>()
export function audio() {
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

// Plucked string model: the pick position weights each partial. The high
// harmonics ring out faster, leaving the fundamental and the soundboard.
function fallbackGuitar(midi: number) {
  const ctx = audio()
  if (samples.has(midi)) return samples.get(midi)!
  const rate = ctx.sampleRate
  const sound = ctx.createBuffer(1, Math.floor(rate * 3.6), rate)
  const data = sound.getChannelData(0)
  const f = frequency(midi)
  function partial(hz: number, amplitude: number, decay: number) {
    const step = (2 * Math.PI * hz) / rate
    const attenuation = Math.exp(-decay / rate)
    const recurrence = 2 * Math.cos(step) * attenuation
    const damping = attenuation * attenuation
    let previous = 0,
      current = amplitude * Math.sin(step)
    const end = Math.min(data.length, Math.ceil((rate * 7) / decay))
    for (let i = 0; i < end; i++) {
      data[i] += current
      const next = current * recurrence - previous * damping
      previous = current
      current = next
    }
  }
  for (let h = 1; h <= Math.min(36, 9000 / f); h++) {
    const hz = f * h * Math.sqrt(1 + 0.000012 * h * h)
    const amp = (0.44 * Math.sin(h * 0.63)) / Math.pow(h, 1.32)
    partial(hz, amp, 1.35 + 0.38 * h + 0.016 * h * h)
    partial(hz * 1.0014, amp * 0.23, 2 + 0.7 * h)
  }
  partial(102, 0.065, 24)
  partial(205, 0.053, 19)
  partial(358, 0.033, 28)
  for (let i = 0; i < rate * 0.06; i++) {
    const t = i / rate
    data[i] = (data[i] + (Math.random() - 0.5) * 0.055 * Math.exp(-115 * t)) * Math.min(1, t * 500)
  }
  samples.set(midi, sound)
  return sound
}

const queued = new WeakSet<AudioScheduledSourceNode>()
export function stopNote(node: AudioScheduledSourceNode) {
  if (!queued.delete(node)) node.stop()
}

export function pluck(
  midi: number,
  at = audio().currentTime,
  gain = 0.82,
  duration = 3.6,
  string?: number,
  touch: 'normal' | 'soft' | 'finger' | 'strum' = 'normal',
) {
  const ctx = audio()
  const node = ctx.createBufferSource()
  function start(when: number) {
    const bank = currentBank()
    let offset = 0
    if (bank) {
      const soft = touch === 'soft' || (bank.name === 'nylon' && touch !== 'strum')
      const region = regionFor(bank.name, midi, string, soft, bank.quick)
      node.buffer = bank.buffer
      node.playbackRate.value = region.rate
      offset = region.offset
      // Bound playback in source time too, even when retuning the reference tone.
      duration = Math.min(duration, (bank.seconds - 0.045) / region.rate)
    } else node.buffer = fallbackGuitar(midi)
    const volume = ctx.createGain()
    const end = when + Math.max(0.025, duration)
    volume.gain.setValueAtTime(gain, when)
    volume.gain.setValueAtTime(gain, Math.max(when, end - 0.045))
    volume.gain.linearRampToValueAtTime(0, end)
    node.connect(volume).connect(ctx.destination)
    if (bank) node.start(when, offset, bank.seconds - 0.025)
    else node.start(when)
    node.stop(end + 0.005)
  }
  preloadInstrument()
  if (!currentBank() && instrumentState().phase === 'loading') {
    const delay = Math.max(0, at - ctx.currentTime)
    queued.add(node)
    void instrumentReady().then(() => {
      if (queued.delete(node)) start(ctx.currentTime + delay)
    })
  } else start(at)
  return node
}
export function playNotes(notes: Position[], time = audio().currentTime, up = false, duration = 3.6) {
  const ordered = up ? [...notes].reverse() : notes
  return ordered.map((n, i) => {
    const strum = notes.length > 2
    const delay = strum && instrumentState().name !== 'piano' ? i * 0.015 : 0
    return pluck(
      midiOf(n),
      time + delay,
      0.83 / Math.sqrt(notes.length),
      duration - delay,
      n.string,
      up ? 'soft' : strum ? 'strum' : 'normal',
    )
  })
}
export function tick(strong: boolean, time = audio().currentTime) {
  const ctx = audio()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.frequency.value = strong ? 1450 : 910
  gain.gain.setValueAtTime(strong ? 0.23 : 0.16, time)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05)
  osc.connect(gain).connect(ctx.destination)
  osc.start(time)
  osc.stop(time + 0.06)
  return osc
}

// Schedule against the audio clock. UI refreshes follow the same timestamps.
export function clock(
  timing: Timing,
  length: number,
  schedule: (i: number, time: number) => AudioScheduledSourceNode[],
  display: (i: number) => void,
  finished: () => void,
  start = 0,
  withInstrument = true,
) {
  const ctx = audio()
  let origin = 0
  const offset = typeof timing === 'number' ? (i: number) => i * timing : timing
  let timer: number | undefined
  let next = start,
    visible = start - 1,
    stopped = false
  const voices = new Set<AudioScheduledSourceNode>()
  function update() {
    if (stopped) return
    const now = ctx.currentTime
    while (next < length && origin + offset(next) <= now + 0.12) {
      const time = origin + offset(next)
      if (time >= now - 0.05) {
        for (const source of schedule(next, time)) {
          voices.add(source)
          source.onended = () => voices.delete(source)
        }
      }
      next++
    }
    let index = visible
    while (index < length && origin + offset(index + 1) <= now) index++
    if (index >= length) {
      clearInterval(timer)
      finished()
    } else if (index > visible) {
      visible = index
      display(index)
    }
  }
  function begin() {
    if (stopped) return
    origin = ctx.currentTime + 0.06 - offset(start)
    timer = window.setInterval(update, 15)
    update()
  }
  // Start the score, vocals and count-in together after the first bank is
  // decoded. An in-flight instrument switch keeps the previous bank playing.
  if (withInstrument && !currentBank()) void instrumentReady().then(begin)
  else begin()
  return () => {
    stopped = true
    clearInterval(timer)
    voices.forEach(stopNote)
    voices.clear()
  }
}
export function ringTime(steps: Step[], index: number, end: number, timing: Timing) {
  let next = index + 1
  while (next < end && steps[next].label === '-') next++
  return elapsed(timing, index, next)
}

// Let the strings of a broken chord ring together. A repeated string,
// a rest or a chord change damps it before the next attack.
export function arpeggioTime(steps: Step[], index: number, end: number, timing: Timing) {
  const step = steps[index]
  if (step.notes.length !== 1) return ringTime(steps, index, end, timing)
  const note = step.notes[0]
  let j = index + 1
  while (j < end && elapsed(timing, index, j) < 1.65) {
    const next = steps[j]
    if (
      next.label === '.' ||
      next.harmony !== step.harmony ||
      next.notes.some((n) => n.string === note.string)
    )
      break
    j++
  }
  return Math.max(elapsed(timing, index, j), ringTime(steps, index, end, timing))
}

// A plucked melody can keep ringing over inner notes. Release a bass note
// before another bass, a change of harmony or a move out of reach.
export function fingerNotes(
  steps: Step[],
  i: number,
  end: number,
  timing: Timing,
  time = audio().currentTime,
  voice = 'both',
) {
  const step = steps[i]
  return step.notes
    .filter((n) => voice === 'both' || (voice === 'lead') === (step.melody === n))
    .map((n) => {
      const top = step.melody === n
      const limit = top ? Math.min(end, i + (step.hold ?? 1)) : end
      let j = i + 1
      while (j < limit && (top || elapsed(timing, i, j) < 1.45)) {
        const next = steps[j]
        if (
          next.label === '.' ||
          (!top && next.harmony !== step.harmony) ||
          next.notes.some(
            (p) =>
              p.string === n.string ||
              (!top && n.string >= 4 && p.string >= 4) ||
              (p.fret && n.fret && Math.abs(p.fret - n.fret) > 3),
          )
        )
          break
        j++
      }
      return pluck(
        midiOf(n),
        time,
        top ? 0.82 : n.string >= 4 ? 0.48 : 0.36,
        elapsed(timing, i, j),
        n.string,
        top ? 'finger' : 'soft',
      )
    })
}

// Normalized difference, with parabolic interpolation around the first trough.
export function pitch(input: Float32Array, rate: number) {
  const stride = rate > 64000 ? 4 : 2
  const max = Math.floor(rate / stride / 66)
  const size = Math.min(760, Math.floor(input.length / stride) - max)
  let energy = 0
  for (let i = 0; i < size; i++) energy += input[i * stride] ** 2
  if (energy / size < 0.000012) return null
  const diff = new Float32Array(max + 1)
  let sum = 0
  for (let lag = 1; lag <= max; lag++) {
    let d = 0
    for (let i = 0; i < size; i++) d += (input[i * stride] - input[(i + lag) * stride]) ** 2
    sum += d
    diff[lag] = sum ? (lag * d) / sum : 1
    const p = lag - 1
    if (p > rate / stride / 1100 && diff[p] < 0.16 && diff[p] < diff[p - 1] && diff[p] <= diff[lag]) {
      const correction = (diff[p - 1] - diff[lag]) / (2 * (diff[p - 1] + diff[lag] - 2 * diff[p]))
      return rate / stride / (p + correction)
    }
  }
  return null
}
export const midiFromHz = (hz: number) => 69 + 12 * Math.log2(hz / 440)
export async function microphone() {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('当前浏览器无法使用麦克风，请在 HTTPS 页面打开。')
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
  } catch {
    throw Error('未能连接麦克风，请检查浏览器权限和输入设备后重试。')
  }
}
export function listen(stream: MediaStream, onPitch: (value: number | null) => void) {
  const ctx = audio()
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 4096
  source.connect(analyser)
  const samples = new Float32Array(analyser.fftSize)
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples)
    onPitch(pitch(samples, ctx.sampleRate))
  }, 42)
  return () => {
    clearInterval(timer)
    source.disconnect()
    stream.getTracks().forEach((t) => t.stop())
  }
}
