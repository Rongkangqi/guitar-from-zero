import manifest from './banks.json' with { type: 'json' }

export const namesByInstrument = {
  steel: '民谣吉他',
  nylon: '古典吉他',
  electric: '电吉他',
  piano: '钢琴',
} as const
export type Instrument = keyof typeof namesByInstrument
export const defaultInstrument: Instrument = 'nylon'
export const instruments = Object.keys(namesByInstrument) as Instrument[]
export const sampleSeconds = manifest.seconds
const preference = 'shixian.instrument.choice'
type InstrumentState = { name: Instrument; phase: 'idle' | 'loading' | 'ready' | 'fallback'; quick?: boolean }
type Bank = { name: Instrument; buffer: AudioBuffer; quick: boolean; seconds: number }

export function preferredInstrument(choice: string | null, legacy: string | null): Instrument {
  // Older versions saved steel on preload, even when the user never picked it.
  const value = choice ?? (legacy === 'steel' ? null : legacy)
  return instruments.find((name) => name === value) ?? defaultInstrument
}

function initial(): Instrument {
  try {
    return preferredInstrument(localStorage.getItem(preference), localStorage.getItem('shixian.instrument'))
  } catch {
    return defaultInstrument
  }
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
async function decode(name: Instrument, controller: AbortController, quick: boolean) {
  const timeout = setTimeout(() => controller.abort(), quick ? 15000 : 90000)
  try {
    const response = await fetch(`./sounds/${name}${quick ? '-quick' : ''}-1.mp3`, {
      signal: controller.signal,
    })
    if (!response.ok) throw Error('Sample file unavailable')
    const bytes = await response.arrayBuffer()
    const decoder = new OfflineAudioContext(1, 1, manifest.sampleRate)
    const buffer = await decoder.decodeAudioData(bytes)
    const seconds = quick ? manifest.quickSeconds : sampleSeconds
    const count = quick ? manifest.quick[name].length : manifest.banks[name].length
    if (Math.abs(buffer.duration - count * seconds) > 0.12) throw Error('Incomplete sample file')
    if (controller !== request || controller.signal.aborted) throw Error('Replaced sample request')
    bank = { name, buffer, quick, seconds }
    update({ name, phase: 'ready', quick })
  } catch {
    if (controller === request && quick) {
      bank = undefined
      update({ name, phase: 'fallback' })
    }
  } finally {
    clearTimeout(timeout)
    if (controller === request) {
      if (quick) {
        loading = undefined
        // The starter and extended sets are independent files. Keep the
        // starter set playable even if the larger download is interrupted.
        request = new AbortController()
        void decode(name, request, false)
      } else request = undefined
    }
  }
}

export function chooseInstrument(name: Instrument) {
  if (!instruments.includes(name)) return
  if (name === state.name && (state.phase === 'loading' || state.phase === 'ready')) return
  if (name !== state.name) {
    try {
      localStorage.setItem(preference, name)
    } catch {
      /* Session only. */
    }
  }
  request?.abort()
  request = undefined
  loading = undefined
  if (bank?.name === name && !bank.quick) {
    update({ name, phase: 'ready' })
    return
  }
  request = new AbortController()
  loading = decode(name, request, true)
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
export function regionFor(name: Instrument, midi: number, string?: number, soft = false, quick = false) {
  const regions = quick ? manifest.quick[name].map((i) => manifest.banks[name][i]) : manifest.banks[name]
  let best = Infinity,
    index = 0
  for (let i = 0; i < regions.length; i++) {
    const [root, source, quiet] = regions[i]
    const error = Math.abs(midi - root)
    const weight =
      error +
      (string && source && source !== string ? (quick ? 0.5 : 12) : 0) +
      (!quick && quiet !== Number(soft) ? 2.5 : 0)
    if (weight < best) {
      index = i
      best = weight
    }
  }
  const [root, source, quiet] = regions[index]
  return {
    offset: index * (quick ? manifest.quickSeconds : sampleSeconds),
    rate: 2 ** ((midi - root) / 12),
    root,
    string: source,
    soft: !!quiet,
  }
}
