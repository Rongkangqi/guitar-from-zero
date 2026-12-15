import { frequency, midiOf, type Position, type Step } from './music.ts'

let context: AudioContext
const samples = new Map<number, AudioBuffer>()
export function audio() {
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

// Plucked string model: the pick position weights each partial. The high
// harmonics ring out faster, leaving the fundamental and the soundboard.
function guitar(midi: number) {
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

export function pluck(midi: number, at = audio().currentTime, gain = 0.82, duration = 3.6) {
  const ctx = audio()
  const node = ctx.createBufferSource()
  node.buffer = guitar(midi)
  const volume = ctx.createGain()
  volume.gain.value = gain
  const end = at + duration
  volume.gain.setValueAtTime(gain, Math.max(at, end - 0.035))
  volume.gain.linearRampToValueAtTime(0, end)
  node.connect(volume).connect(ctx.destination)
  node.start(at)
  node.stop(end + 0.01)
  return node
}
export function playNotes(notes: Position[], time = audio().currentTime, up = false, duration = 3.6) {
  const ordered = up ? [...notes].reverse() : notes
  return ordered.map((n, i) => {
    const delay = notes.length > 2 ? i * 0.015 : 0
    return pluck(midiOf(n), time + delay, 0.83 / Math.sqrt(notes.length), duration - delay)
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
  seconds: number,
  length: number,
  schedule: (i: number, time: number) => AudioScheduledSourceNode[],
  display: (i: number) => void,
  finished: () => void,
  start = 0,
) {
  const ctx = audio()
  const origin = ctx.currentTime + 0.06 - start * seconds
  let next = start,
    visible = start - 1,
    stopped = false
  const voices = new Set<AudioScheduledSourceNode>()
  function update() {
    if (stopped) return
    const now = ctx.currentTime
    while (next < length && origin + next * seconds <= now + 0.12) {
      const time = origin + next * seconds
      if (time >= now - 0.05) {
        for (const source of schedule(next, time)) {
          voices.add(source)
          source.onended = () => voices.delete(source)
        }
      }
      next++
    }
    const index = Math.floor((now - origin) / seconds)
    if (index >= length) {
      clearInterval(timer)
      finished()
    } else if (index > visible) {
      visible = index
      display(index)
    }
  }
  const timer = window.setInterval(update, 15)
  update()
  return () => {
    stopped = true
    clearInterval(timer)
    voices.forEach((v) => v.stop())
    voices.clear()
  }
}
export function ringTime(steps: Step[], index: number, end: number, seconds: number) {
  let next = index + 1
  while (next < end && steps[next].label === '-') next++
  return (next - index) * seconds
}

// A plucked melody can keep ringing over inner notes. Release a bass note
// before another bass, a change of harmony or a move out of reach.
export function fingerNotes(
  steps: Step[],
  i: number,
  end: number,
  seconds: number,
  time = audio().currentTime,
  voice = 'both',
) {
  const step = steps[i]
  return step.notes
    .filter((n) => voice === 'both' || (voice === 'lead') === (step.melody === n))
    .map((n) => {
      const top = step.melody === n
      const limit = Math.min(end, i + (top ? (step.hold ?? 1) : Math.ceil(1.45 / seconds)))
      let j = i + 1
      while (j < limit) {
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
      return pluck(midiOf(n), time, top ? 0.82 : n.string >= 4 ? 0.48 : 0.36, (j - i) * seconds)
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
