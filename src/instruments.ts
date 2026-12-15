import manifest from './banks.json' with { type: 'json' }

export const namesByInstrument = {
  steel: '民谣吉他',
  nylon: '古典吉他',
  electric: '电吉他',
  piano: '钢琴',
} as const
export type Instrument = keyof typeof namesByInstrument
export const defaultInstrument: Instrument = 'steel'
export const instruments = Object.keys(namesByInstrument) as Instrument[]
export const sampleSeconds = manifest.seconds
const preference = 'shixian.instrument'
type InstrumentState = { name: Instrument; phase: 'idle' | 'loading' | 'ready' | 'fallback' }
type Bank = { name: Instrument; buffer: AudioBuffer }

function initial(): Instrument {
  try {
    const value = localStorage.getItem(preference) as Instrument
    if (instruments.includes(value)) return value
  } catch {
    /* Private browsing or no storage. */
  }
  return defaultInstrument
}

let state: InstrumentState = { name: initial(), phase: 'idle' }
let bank: Bank | undefined
let loading: Promise<void> | undefined
let request: AbortController | undefined
const listeners = new Set<() => void>()
export const instrumentState = () => state
export function watchInstrument(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function update(value: InstrumentState) {
  state = value
  listeners.forEach((listener) => listener())
}

// Decode at the original rate before the user's first play gesture. The live
// context is still created/resumed only by an interaction.
async function decode(name: Instrument, controller: AbortController) {
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await fetch(`./sounds/${name}-1.mp3`, { signal: controller.signal })
    if (!response.ok) throw Error('Sample file unavailable')
    const bytes = await response.arrayBuffer()
    const decoder = new OfflineAudioContext(1, 1, manifest.sampleRate)
    const buffer = await decoder.decodeAudioData(bytes)
    if (Math.abs(buffer.duration - manifest.banks[name].length * sampleSeconds) > 0.12)
      throw Error('Incomplete sample file')
    if (controller !== request || controller.signal.aborted) throw Error('Replaced sample request')
    bank = { name, buffer }
    update({ name, phase: 'ready' })
  } catch {
    if (controller === request) {
      bank = undefined
      update({ name, phase: 'fallback' })
    }
  } finally {
    clearTimeout(timeout)
    if (controller === request) {
      loading = undefined
      request = undefined
    }
  }
}

export function chooseInstrument(name: Instrument) {
  if (!instruments.includes(name)) return
  if (name === state.name && (state.phase === 'loading' || state.phase === 'ready')) return
  try {
    localStorage.setItem(preference, name)
  } catch {
    /* Session only. */
  }
  request?.abort()
  request = undefined
  loading = undefined
  if (bank?.name === name) {
    update({ name, phase: 'ready' })
    return
  }
  request = new AbortController()
  loading = decode(name, request)
  update({ name, phase: 'loading' })
}
export function preloadInstrument() {
  if (state.phase === 'idle') chooseInstrument(state.name)
}
export function currentBank() {
  return bank
}
export async function instrumentReady() {
  preloadInstrument()
  while (loading) await loading
}

// Each four-second region holds one recording. Favor the actual string over
// an identical pitch on a different string, even on the upper frets.
export function regionFor(name: Instrument, midi: number, string?: number, soft = false) {
  const regions = manifest.banks[name]
  let best = Infinity,
    index = 0
  for (let i = 0; i < regions.length; i++) {
    const [root, source, quiet] = regions[i]
    const error = Math.abs(midi - root)
    const weight =
      error + (string && source && source !== string ? 12 : 0) + (quiet !== Number(soft) ? 2.5 : 0)
    if (weight < best) {
      index = i
      best = weight
    }
  }
  const [root, source, quiet] = regions[index]
  return {
    offset: index * sampleSeconds,
    rate: 2 ** ((midi - root) / 12),
    root,
    string: source,
    soft: !!quiet,
  }
}
