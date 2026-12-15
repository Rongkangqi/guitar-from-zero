import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, Check, ChevronRight, Mic, MicOff, Minus, Plus, Volume2 } from 'lucide-react'
import { bars, chordNotes, describe, midiOf, names, noteName, shapes, type Position } from './music.ts'
import { audio, listen, microphone, playNotes, pluck } from './audio.ts'

export const pad = (n: number) => String(n).padStart(2, '0')
export const formatTime = (seconds: number) =>
  pad(Math.floor(seconds / 60)) + ':' + pad(Math.floor(seconds % 60))
export function read<T>(key: string, initial: T): T {
  try {
    return JSON.parse(localStorage.getItem('shixian.' + key) ?? 'null') ?? initial
  } catch {
    return initial
  }
}
export function save<T>(key: string, value: T) {
  try {
    localStorage.setItem('shixian.' + key, JSON.stringify(value))
  } catch {
    window.dispatchEvent(new Event('storage-failed'))
  }
}
export function useSaved<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => read(key, initial))
  useEffect(() => save(key, value), [key, value])
  return [value, set] as const
}
export function dayKey(date = new Date()) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}
export function Page({
  back = '首页',
  to = '',
  title,
  sub,
  children,
  action,
}: {
  back?: string
  to?: string
  title: string
  sub?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <main className="wrap page">
      <a className="back" href={'#/' + to}>
        <ArrowLeft size={16} />
        {back}
      </a>
      <div className="heading">
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </main>
  )
}
export function Section({
  title,
  link,
  to,
  children,
}: {
  title: string
  link?: string
  to?: string
  children?: ReactNode
}) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {children}
      {link && (
        <a href={'#/' + to}>
          {link}
          <ChevronRight size={16} />
        </a>
      )}
    </div>
  )
}
export function Speed({
  value,
  onChange,
  prefix,
  min = 35,
  max = 220,
}: {
  value: number
  onChange: (n: number) => void
  prefix?: string
  min?: number
  max?: number
}) {
  return (
    <div className="speed">
      <button aria-label="减慢" onClick={() => onChange(Math.max(min, value - 1))}>
        <Minus size={15} />
      </button>
      <label>
        {prefix}
        <input
          type="number"
          key={value}
          min={min}
          max={max}
          aria-label="速度 BPM"
          defaultValue={value}
          onBlur={(e) => {
            const n = Math.max(min, Math.min(max, Math.round(+e.target.value) || value))
            e.target.value = String(n)
            onChange(n)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />{' '}
        BPM
      </label>
      <button aria-label="加快" onClick={() => onChange(Math.min(max, value + 1))}>
        <Plus size={15} />
      </button>
    </div>
  )
}
export function Chord({ name }: { name: string }) {
  const [frets, fingers, tones] = shapes[name]
  const start =
    Math.max(...[...frets].map((n) => Number(n) || 0)) > 5
      ? Math.min(...[...frets].map(Number).filter((n) => n > 0)) - 1
      : 0
  return (
    <button className="chord" onClick={() => playNotes(chordNotes(name))} title={'试听 ' + name}>
      <b>
        {name}
        <Volume2 size={14} />
      </b>
      <span className="chord-lines" data-base={start ? start + 1 : undefined}>
        {[...frets].map((f, i) => (
          <span key={i}>
            <small>{f === 'x' ? '×' : f === '0' ? '○' : ''}</small>
            {+f > 0 && <i style={{ top: (+f - start - 0.5) * 20 + '%' }}>{fingers[i]}</i>}
          </span>
        ))}
      </span>
      <small>{tones}</small>
    </button>
  )
}
export function ChordGuide({ items }: { items: string[] }) {
  return (
    <div className="guide">
      <div className="chord-list">
        {items.map((c) => (
          <Chord name={c} key={c} />
        ))}
      </div>
      <p>
        点击和弦试听。左粗右细，横线为品丝，× 不弹，○ 空弦。圆点里的 1 至 4
        分别指食指、中指、无名指和小指，同一品重复指号表示横按。
      </p>
    </div>
  )
}
export function Board({
  active = [],
  frets = 5,
  scale = [],
  root,
  onPick,
  mirror = false,
  showAll = false,
}: {
  active?: Position[]
  frets?: number
  scale?: number[]
  root?: number
  onPick?: (p: Position) => void
  mirror?: boolean
  showAll?: boolean
}) {
  return (
    <div className="board-scroll">
      <div className={'board' + (mirror ? ' mirror' : '')} style={{ minWidth: frets > 8 ? 660 : 285 }}>
        <div className="fret-numbers">
          {bars(frets + 1).map((n) => (
            <span key={n}>{n === 0 ? '空弦' : n}</span>
          ))}
        </div>
        {bars(6).map((i) => (
          <div key={i} className="string">
            {bars(frets + 1).map((fret) => {
              const pos = { string: i + 1, fret }
              const tone = midiOf(pos) % 12
              const lit = active.some((n) => n.string === pos.string && n.fret === fret)
              const member = scale.includes(tone)
              const marker = ([3, 5, 7, 9].includes(fret) && i === 2) || (fret === 12 && (i === 1 || i === 3))
              return (
                <button
                  key={fret}
                  className={
                    (lit ? 'lit ' : member ? 'included ' : '') +
                    (tone === root ? 'root ' : '') +
                    (marker ? 'marker' : '')
                  }
                  aria-label={describe(pos) + ' ' + noteName(midiOf(pos))}
                  title={describe(pos) + ' ' + noteName(midiOf(pos))}
                  onClick={() => {
                    pluck(midiOf(pos), undefined, undefined, undefined, pos.string)
                    onPick?.(pos)
                  }}
                >
                  <span>{lit || member || !fret || showAll ? names[tone] : ''}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
export function useMic(onValue: (v: number | null) => void) {
  const handler = useRef(onValue)
  handler.current = onValue
  const [state, set] = useState<'off' | 'pending' | 'on'>('off')
  const [error, setError] = useState('')
  const cleanup = useRef<() => void>(() => {})
  const request = useRef(0)
  function stop() {
    request.current++
    cleanup.current()
    set('off')
  }
  useEffect(
    () => () => {
      request.current++
      cleanup.current()
    },
    [],
  )
  async function start() {
    audio()
    const id = ++request.current
    set('pending')
    setError('')
    try {
      const stream = await microphone()
      if (id !== request.current) return stream.getTracks().forEach((t) => t.stop())
      cleanup.current = listen(stream, (v) => handler.current(v))
      stream.getTracks()[0].onended = () => {
        stop()
        setError('麦克风已断开，请重新连接。')
      }
      set('on')
    } catch (e) {
      if (id === request.current) {
        setError((e as Error).message)
        set('off')
      }
    }
  }
  return { state, error, start, stop }
}
export function MicButton({ mic, label = '开启麦克风' }: { mic: ReturnType<typeof useMic>; label?: string }) {
  return (
    <button
      className={mic.state === 'off' ? 'primary' : 'secondary active'}
      onClick={mic.state === 'off' ? mic.start : mic.stop}
    >
      {mic.state === 'off' ? <Mic size={17} /> : <MicOff size={17} />}
      {mic.state === 'off' ? label : mic.state === 'pending' ? '取消连接' : '关闭麦克风'}
    </button>
  )
}
export function Quiz({ review }: { review: [string, string, string] }) {
  const [selected, set] = useState('')
  const [options] = useState(() => (Math.random() > 0.5 ? review.slice(1) : review.slice(1).reverse()))
  return (
    <div className="quiz">
      <h3>{review[0]}</h3>
      <div className="inline">
        {options.map((a) => (
          <button
            key={a}
            className={selected === a ? (a === review[1] ? 'correct' : 'wrong') : ''}
            onClick={() => set(a)}
          >
            {selected === a && a === review[1] && <Check size={16} />}
            {a}
          </button>
        ))}
      </div>
      {selected && (
        <p role="status">
          {selected === review[1] ? '答对了！试着在琴上验证一下。' : '再读一遍上面的提示，换个答案试试。'}
        </p>
      )}
    </div>
  )
}
