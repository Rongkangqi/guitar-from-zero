import { useEffect, useSyncExternalStore } from 'react'
import { Guitar, Piano, LoaderCircle, RefreshCw } from 'lucide-react'
import {
  chooseInstrument,
  instruments,
  instrumentState,
  namesByInstrument,
  preloadInstrument,
  watchInstrument,
  type Instrument,
} from './instruments.ts'

export function InstrumentSelect() {
  const { name, phase, quick } = useSyncExternalStore(watchInstrument, instrumentState)
  useEffect(preloadInstrument, [])
  const loading = phase === 'loading' || phase === 'idle'
  const failed = phase === 'fallback'
  const Icon = loading ? LoaderCircle : name === 'piano' ? Piano : Guitar
  const title = loading
    ? '正在加载实录音色'
    : failed
      ? '暂时使用合成音'
      : '实录音色 · ' + namesByInstrument[name]
  return (
    <div
      className="instrument"
      data-sound={name}
      data-status={phase}
      data-bank={phase === 'ready' ? (quick ? 'quick' : 'full') : undefined}
    >
      <label title={title}>
        <Icon size={16} className={loading ? 'bank-loading' : ''} aria-hidden="true" />
        <select
          aria-label="演奏音色"
          aria-busy={loading}
          value={name}
          onChange={(e) => chooseInstrument(e.target.value as Instrument)}
        >
          {instruments.map((option) => (
            <option key={option} value={option}>
              {namesByInstrument[option]}
            </option>
          ))}
        </select>
      </label>
      {failed && (
        <button
          className="retry-bank"
          aria-label="重新加载实录音色"
          title="音色加载失败，正在使用合成音。点击重试"
          onClick={() => chooseInstrument(name)}
        >
          <RefreshCw size={14} />
          <span>合成音 · 重试</span>
        </button>
      )}
    </div>
  )
}
