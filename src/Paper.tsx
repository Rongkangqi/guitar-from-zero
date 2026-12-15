import { memo, useCallback, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { bars, chordNotes, describe, shapes, type Score, type Step } from './music.ts'
import { playNotes } from './audio.ts'
import { tempoLabel } from './timing.ts'
import type { Edition } from './fingerstyle.ts'
import type { Cue } from './lyrics.ts'

type PaperProps = {
  music: Score
  sheet: Edition
  playbackBpm?: number
  cues?: Cue[]
  first: number
  end: number
  range: number[]
  pos: number
  printing: boolean
  focus: boolean
  digits: boolean
  fingers: boolean
  locked: boolean
  select: (i: number) => void
  seek: (i: number) => void
}

const top = 95
const line = (s: number) => top + (s - 1) * 12
const base = line(6)
const stem = base + 28
const hand = ['', 'a', 'm', 'i', 'p', 'p', 'p']
const chordOf = (s?: Step) => s?.harmony ?? s?.chord
function action(label: string, fn: () => void, locked = false) {
  return {
    role: 'button',
    tabIndex: locked ? -1 : 0,
    'aria-label': label,
    'aria-disabled': locked,
    onClick: () => !locked && fn(),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        if (!locked) fn()
      }
    },
  }
}

function Chord({ name, locked }: { name: string; locked: boolean }) {
  const strings = [...shapes[name][0]]
  const barred = [...shapes[name][1]].flatMap((f, i) => (f === '1' ? [i] : []))
  const high = Math.max(...strings.map((f) => +f || 0))
  const start = high > 4 ? Math.min(...strings.filter((f) => +f > 0).map(Number)) : 1
  return (
    <g className="printed-chord" {...action('试听 ' + name, () => playNotes(chordNotes(name)), locked)}>
      <title>
        {name}　{chordNotes(name).map(describe).join('，')}
      </title>
      <rect className="hit" x="-24" y="0" width="48" height="73" />
      <text y="16" fontSize="17" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif">
        {name}
      </text>
      {start > 1 && (
        <text x="-25" y="39" fontSize="11">
          {start}
        </text>
      )}
      {bars(5).map((i) => (
        <path
          key={i}
          d={`M-19 ${30 + i * 10}h38`}
          stroke="currentColor"
          strokeWidth={i === 0 && start === 1 ? 2.2 : 0.95}
        />
      ))}
      {barred.length > 1 && (
        <path
          d={`M${(barred[0] - 2.5) * 7.6} ${35 + (+strings[barred[0]] - start) * 10}H${(barred.at(-1)! - 2.5) * 7.6}`}
          stroke="currentColor"
          strokeWidth="5"
        />
      )}
      {strings.map((f, i) => (
        <g key={i} transform={`translate(${(i - 2.5) * 7.6} 0)`}>
          <path d="M0 30v40" stroke="currentColor" strokeWidth=".9" />
          {f === 'x' ? (
            <path d="M-2.3 21l4.6 4.6m-4.6 0l4.6 -4.6" stroke="currentColor" strokeWidth="1.3" />
          ) : f === '0' ? (
            <circle cy="23.4" r="2.35" stroke="currentColor" fill="white" />
          ) : (
            <circle cy={35 + (Number(f) - start) * 10} r="3.55" />
          )}
        </g>
      ))}
    </g>
  )
}

type Mark = {
  index: number
  x: number
  length: number
  rest: boolean
  tied: boolean
  step: Step
  flags: number
  dot: boolean
}
function rhythm(music: Score, bar: number, width: number, triplets: boolean) {
  const { steps, beats, division } = music
  const count = beats * division
  const start = bar * count
  const unit = (width - 31) / count
  const marks: Mark[] = []
  // Each group of three equal eighths spans one quarter-note beat.
  if (triplets) {
    for (let i = 0; i < count; i += division / 3) {
      const step = steps[start + i]
      marks.push({
        index: start + i,
        step,
        x: 25 + i * unit,
        length: 2,
        flags: 1,
        rest: step.label === '.',
        tied: false,
        dot: false,
      })
    }
    return { marks, unit }
  }
  // Quantities are in sixteenths. Split unsupported values, sustaining across the split.
  for (let n = start; n < start + count;) {
    const head = n
    const rest = steps[n].label === '.'
    let onset = n
    while (onset > 0 && steps[onset].label === '-') onset--
    n++
    while (n < start + count && steps[n].label === (rest ? '.' : '-')) n++
    let at = head
    while (at < n) {
      const available = ((n - at) * 4) / division
      const length = [16, 12, 8, 6, 4, 3, 2, 1].find((t) => t <= available)!
      marks.push({
        index: at,
        step: steps[onset],
        x: 25 + (at - start) * unit,
        rest,
        tied: at !== onset,
        length,
        flags: length === 1 ? 2 : length < 4 ? 1 : 0,
        dot: [3, 6, 12].includes(length),
      })
      at += (length * division) / 4
    }
  }
  return { marks, unit }
}

function Rest({ length }: { length: number }) {
  if (length >= 8) return <rect x="-6" y={length >= 16 ? -6 : 0} width="12" height="6" />
  if (length >= 4) return <path d="M-3 -13L4 -5L0 1L5 7Q-4 3 -1 12 Q-10 4 1 4L-4 -2L0 -7Z" />
  return (
    <g>
      <path d="M-4 -6Q1 -3 5 -8L-2 10" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="-4" cy="-7" r="2.6" />
      {length === 1 && (
        <>
          <circle cx="-6" cy=".3" r="2.6" />
          <path d="M-6 1Q-1 4 2 0" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </>
      )}
    </g>
  )
}

const Measure = memo(function Measure({
  bar,
  width,
  music,
  sheet,
  range,
  pos,
  digits,
  fingers,
  select,
  seek,
  focus,
  locked,
}: Omit<PaperProps, 'first' | 'end' | 'printing'> & { bar: number; width: number }) {
  const { beats, division, steps } = music
  const count = beats * division
  const start = bar * count
  const number = sheet.offset + bar + 1
  const triplets = sheet.triplets?.includes(bar) ?? false
  const { marks, unit } = rhythm(music, bar, width, triplets)
  const outside = bar < range[0] || bar > range[1]
  const diagrams: { x: number; name: string }[] = []
  for (let j = 0; j < count; j++) {
    const i = start + j
    const name = chordOf(steps[i])
    if (name && (!j || chordOf(steps[i - 1]) !== name)) {
      diagrams.push({ x: 25 + j * unit, name })
    }
  }
  // Separate diagrams when two harmonies change on neighboring eighth notes.
  const spacing = Math.min(52, (width - 49) / Math.max(1, diagrams.length - 1))
  for (let i = diagrams.length - 1; i >= 0; i--) {
    diagrams[i].x = Math.min(
      diagrams[i].x,
      i === diagrams.length - 1 ? width - 24 : diagrams[i + 1].x - spacing,
    )
  }
  for (let i = 0; i < diagrams.length; i++) {
    diagrams[i].x = Math.max(diagrams[i].x, i === 0 ? 25 : diagrams[i - 1].x + spacing)
  }
  const selected = pos >= start && pos < start + count
  return (
    <g data-measure={bar} className={outside ? 'paper-muted' : ''}>
      <rect width={width} height={stem} fill="none" />
      {selected && (
        <rect className="paper-cursor" x="1" width={width - 2} y={top - 8} height="76" fill="#ffbf3322" />
      )}
      <path d={`M0 ${top}v60`} stroke="currentColor" strokeWidth="1.1" />
      {diagrams.map(({ name, x }, i) => (
        <g key={i} transform={`translate(${x} 0) scale(${spacing / 52})`}>
          <Chord name={name} locked={locked} />
        </g>
      ))}
      <g
        className="paper-index"
        {...action('选择第 ' + number + ' 小节', () => select(bar), locked || focus)}
      >
        <title>点小节号，设置循环范围</title>
        <rect x="-1" y={top - 24} width="29" height="23" className="hit" />
        <text x="2" y={top - 5} textAnchor="start" fontSize="12" fill="#686868">
          {number}
        </text>
      </g>
      {marks.map((m, k) => {
        const { step: s, x, index, rest, length, flags } = m
        const next = marks[k + 1],
          prev = marks[k - 1]
        const active = pos >= index && pos < (next?.index ?? start + count)
        const joined = (v: Mark | undefined, flag: number) =>
          v && !v.rest && v.flags >= flag && Math.floor(index / division) === Math.floor(v.index / division)
        const low = s.notes.length ? line(Math.max(...s.notes.map((n) => n.string))) : base
        const right = next?.x ?? width + 3
        const label = rest ? '休止' : m.tied ? '延音' : s.notes.map(describe).join('，')
        const useCross = (p: Step['notes'][number]) =>
          !digits &&
          p !== s.melody &&
          !!chordOf(s) &&
          sheet.mode !== '原版练习' &&
          shapes[chordOf(s)!][0][6 - p.string] === String(p.fret)
        const beat = triplets
          ? Math.floor((index - start) / division) + 1 + ['', '⅓', '⅔'][k % 3]
          : (index - start) / division + 1
        return (
          <g
            key={index}
            transform={`translate(${x} 0)`}
            className={'paper-note' + (active ? ' sounding' : '')}
            {...action(`第 ${number} 小节 第 ${beat} 拍 ${label}`, () => seek(index), locked)}
          >
            <title>{label}</title>
            {active && (
              <rect
                className="paper-cursor"
                x="-9"
                width="18"
                y={top - 8}
                height="76"
                rx="4"
                fill="#ffca5c"
              />
            )}
            {rest ? (
              <g transform={`translate(0 ${top + 30})`}>
                <rect fill="white" x="-7" y="-13" width="14" height="26" />
                <Rest length={length} />
              </g>
            ) : (
              <>
                {length < 16 && (
                  <path
                    d={`M0 ${length >= 8 ? base + 9 : low + 6}V${stem}`}
                    stroke="currentColor"
                    strokeWidth="1.35"
                  />
                )}
                {bars(flags).map((f) => {
                  const y = stem - f * 6
                  if (joined(next, f + 1))
                    return (
                      <path
                        key={f}
                        d={`M-.6 ${y}H${next.x - x + 0.6}`}
                        stroke="currentColor"
                        strokeWidth="3.6"
                      />
                    )
                  if (joined(prev, f + 1)) return null
                  if (f === 1 && (joined(prev, 1) || joined(next, 1)))
                    return (
                      <path
                        key={f}
                        d={`M0 ${y}h${joined(prev, 1) ? -7 : 7}`}
                        stroke="currentColor"
                        strokeWidth="3.6"
                      />
                    )
                  return <path key={f} d={`M0 ${y}q10 -7 7 -15q-1 7 -7 9z`} />
                })}
                {s.notes.map((p) => {
                  const str = p.string
                  const y = line(str)
                  const cross = useCross(p)
                  const w = p.fret > 9 && !cross ? 15 : 10
                  return (
                    <g
                      key={str}
                      className={s.melody === p ? 'lead-note' : 'backing-note'}
                      transform={`translate(0 ${y})`}
                    >
                      <rect x={-w / 2} y="-5.8" width={w} height="11.6" className="note-mask" fill="white" />
                      {cross ? (
                        <path
                          className="cross-note"
                          d="M-4.5 -4.5l9 9m0 -9l-9 9"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          fill="none"
                        />
                      ) : (
                        <text
                          fontSize={p.fret > 9 ? 12.7 : 14.6}
                          y="5"
                          fontWeight={s.melody === p ? 700 : 500}
                        >
                          {p.fret}
                        </text>
                      )}
                      {m.tied && (
                        <path
                          d={`M-${(prev ? x - prev.x : 21) - 5} -4Q-${(prev ? x - prev.x : 21) / 2} -16 -5 -4`}
                          stroke="currentColor"
                          fill="none"
                        />
                      )}
                    </g>
                  )
                })}
                {s.chord && !m.tied && (
                  <text fontSize="17" x="-10" y={top + 35}>
                    {s.up ? '↑' : '↓'}
                  </text>
                )}
                {fingers && !m.tied && !s.chord && (
                  <text fontSize="14" fontFamily="Georgia,serif" fontStyle="italic" y={stem + 19}>
                    {s.picking ?? s.notes.map((p) => hand[p.string]).join('')}
                  </text>
                )}
              </>
            )}
            {triplets && k % 3 === 1 && (
              <g className="triplet">
                <rect className="note-mask" x="-4.5" y={stem - 17} width="9" height="13" fill="white" />
                <text y={stem - 6} fontSize="13" fontWeight="bold" fontStyle="italic">
                  3
                </text>
              </g>
            )}
            {m.dot && <circle cx="6.5" cy={rest ? top + 32 : stem - 4} r="1.9" />}
            <rect
              className="hit"
              x={-Math.min(10, unit * 0.52)}
              width={right - x}
              y={top - 3}
              height={stem - top + 8}
            />
          </g>
        )
      })}
    </g>
  )
})

type RowProps = {
  cues: Cue[]
  start: number
  bar: number
  prefix: number
  width: number
  total: number
  now: number
  locked: boolean
  seek: (at: number) => void
}
function WordRow({ cues, start, bar, prefix, width, total, now, locked, seek }: RowProps) {
  const space = total - prefix - 6
  const items = cues.map((c) => {
    const delta = c.at - start
    const target = prefix + Math.floor(delta / bar) * width + 25 + ((delta % bar) * (width - 31)) / bar
    const latin = /^[a-z]/i.test(c.word)
    const size = latin ? Math.min(88, c.word.length * 8.6 + 4) : Math.min(84, [...c.word].length * 17 + 1)
    return { c, target, x: target, w: size, latin }
  })
  // Leave breathing room between adjacent syllables, respecting both margins
  // even when the score has a run of sixteenths or long English words.
  const scale = Math.min(1, space / items.reduce((s, v) => s + v.w + 1, 0))
  let left = prefix + 2
  for (const v of items) {
    v.w *= scale
    v.x = Math.max(v.x, left + v.w / 2)
    left = v.x + v.w / 2 + scale
  }
  let right = total - 3
  for (const v of [...items].reverse()) {
    v.x = Math.min(v.x, right - v.w / 2)
    right = v.x - v.w / 2 - scale
  }
  return (
    <g className="lyric-row">
      {items.map(({ x, w, c, latin }, i) => {
        const next = items[i + 1]
        const lineEnd = Math.min(
          next ? next.x - next.w / 2 - 4 : total - 4,
          x + ((c.until - c.at) * (width - 31)) / bar - 9,
        )
        const active = c.at <= now && c.until > now
        return (
          <g
            key={c.at}
            data-lyric-at={c.at}
            className={active ? 'lyric-word lyric-now' : 'lyric-word'}
            {...action('跳到「' + c.word + '」', () => seek(c.at), locked)}
          >
            <rect
              className="lyric-bg"
              x={x - w / 2}
              y="-16"
              width={w}
              rx="3"
              height="22"
              fill="transparent"
            />
            <text
              x={x}
              y="0"
              fontSize={latin ? 16 : 17}
              textLength={Math.max(1, w - (latin ? 4 : 1))}
              lengthAdjust="spacingAndGlyphs"
            >
              {c.word}
            </text>
            {c.until - c.at > 4 && lineEnd > x + w / 2 + 8 && (
              <path d={`M${x + w / 2 + 3} -1H${lineEnd}`} stroke="currentColor" strokeWidth="1" />
            )}
          </g>
        )
      })}
    </g>
  )
}

export function Paper(props: PaperProps) {
  const { music, sheet, first, end, printing, focus, digits, fingers } = props
  const baseBpm = music.tempoScale && !printing ? props.playbackBpm : music.bpm
  // Only the old and new cursor measures need to repaint on an audio tick.
  const actions = useRef(props)
  useLayoutEffect(() => {
    actions.current = props
  })
  const select = useCallback((i: number) => actions.current.select(i), [])
  const seek = useCallback((i: number) => actions.current.seek(i), [])
  const current = Math.floor(props.pos / (music.division * music.beats))
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(1000)
  useLayoutEffect(() => {
    const element = box.current!
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    setWidth(element.clientWidth)
    return () => observer.disconnect()
  }, [])
  const columns = printing ? 4 : focus ? 1 : width < 466 ? 1 : width < 690 ? 2 : width < 914 ? 3 : 4
  const barWidth = printing && sheet.sections ? 286 : music.beats === 4 ? 247 : music.beats === 3 ? 222 : 200
  const count = Math.ceil((end - first) / columns)
  const height = stem + (fingers ? 31 : 17)
  const mixed = !digits && !['单音旋律', '原版练习'].includes(sheet.mode)
  return (
    <div className="paper" ref={box}>
      {(!focus || printing) && (
        <div className="paper-header">
          <div className="paper-heading">
            <h2>{music.title}</h2>
            {sheet.subtitle && <div>{sheet.subtitle}</div>}
            <div>{sheet.artist}</div>
          </div>
          <div className="paper-key">
            <div>
              Key = {sheet.key}　{music.beats}/4
            </div>
            <div>
              ♩ = {tempoLabel(music, first, baseBpm)}　{sheet.sections ? '标准调弦' : 'Capo = ' + sheet.capo}
            </div>
          </div>
          <div className="paper-credit">
            <b>{sheet.mode === '指弹' ? '指弹独奏' : sheet.mode}</b>
            <div>
              拾弦 · {sheet.offset || (music.measures === 8 && sheet.entry !== undefined) ? '选段' : '练习版'}
            </div>
          </div>
        </div>
      )}
      {(!focus || printing) && (
        <div className="paper-caption">
          <span>
            最上方是 1 弦　数字为品位，0 为空弦　同列一起拨{mixed ? '　× 按上方和弦拨该弦' : ''}
            {fingers ? '　p 拇指　i 食指　m 中指　a 无名指' : ''}
            {!!props.cues?.length && '　歌词后的横线表示拖长'}
          </span>
          {sheet.triplets && <span>标 3 处每拍三拨，换段时保持短音等长</span>}
          {sheet.capo > 0 && (
            <span>
              {sheet.sections
                ? `跟示范不夹 · 跟原调夹第 ${sheet.capo} 品`
                : '谱中品位从变调夹起算 · 示范不夹'}
            </span>
          )}
        </div>
      )}
      {bars(count).map((r) => {
        const start = first + r * columns
        const n = Math.min(columns, end - start)
        const prefix = start === 0 ? 67 : 36
        const full = prefix + n * barWidth
        const span = music.beats * 4
        const firstTick = (start + sheet.offset) * span
        const words = props.cues?.filter((c) => c.at >= firstTick && c.at < firstTick + n * span) ?? []
        const last = start + n === music.measures
        const marker = sheet.sections?.find((s) => s.start >= start && s.start < start + n)
        const change =
          music.tempoScale?.findIndex(
            (scale, bar, scales) => bar >= start && bar < start + n && scale !== scales[bar - 1],
          ) ?? -1
        let section = ''
        if (marker) {
          section = `${marker.name} · 第 ${marker.start + 1}–${marker.end + 1} 小节`
          if (music.tempoScale) section += `　♩ = ${tempoLabel(music, marker.start, baseBpm)}`
        } else if (change >= 0) {
          section = `第 ${change + 1} 小节起　♩ = ${tempoLabel(music, change, baseBpm)}`
        } else if (sheet.entry && sheet.entry > 0) {
          if (start + sheet.offset === 0) section = '前奏'
          else if (sheet.entry >= start + sheet.offset && sheet.entry < start + n + sheet.offset)
            section = `主旋律 · 第 ${sheet.entry + 1} 小节`
        }
        const extra = section ? 22 : 0
        return (
          <svg
            key={start}
            className="paper-line"
            viewBox={`0 0 ${prefix + columns * barWidth + 6} ${height + extra + (words.length ? 29 : 0)}`}
            aria-label={`第 ${start + sheet.offset + 1} 至 ${start + n + sheet.offset} 小节`}
          >
            {section && (
              <text
                x={1 + Math.max(0, (marker?.start ?? change) - start) * barWidth}
                y="15"
                textAnchor="start"
                fontWeight="bold"
                fontSize="16"
              >
                {section}
              </text>
            )}
            <g transform={`translate(0 ${extra})`}>
              {bars(6).map((s) => (
                <path key={s} d={`M2 ${line(s + 1)}H${full}`} stroke="currentColor" strokeWidth=".91" />
              ))}
              <path d={`M2 ${top}v60M${full} ${top}v60`} stroke="currentColor" strokeWidth="1.9" />
              {last && <path d={`M${full - 5} ${top}v60`} stroke="currentColor" strokeWidth="3.4" />}
              {['T', 'A', 'B'].map((letter, j) => (
                <text key={j} x="18" y={top + 17 + 20 * j} fontSize="24" fontWeight="600">
                  {letter}
                </text>
              ))}
              {!start &&
                [music.beats, 4].map((v, j) => (
                  <text
                    key={j}
                    x="47"
                    y={top + 26 + 29 * j}
                    fontSize="37"
                    fontWeight="bold"
                    fontFamily="Georgia,serif"
                  >
                    {v}
                  </text>
                ))}
              {bars(n).map((i) => (
                <g key={i} transform={`translate(${prefix + i * barWidth} 0)`}>
                  <Measure
                    bar={start + i}
                    width={barWidth}
                    {...{ music, sheet, digits, fingers, select, seek, focus }}
                    range={props.range}
                    locked={props.locked}
                    pos={start + i === current ? props.pos : -1}
                  />
                </g>
              ))}
              {!!words.length && (
                <g transform={`translate(0 ${height + 12})`}>
                  <WordRow
                    cues={words}
                    start={firstTick}
                    bar={span}
                    prefix={prefix}
                    width={barWidth}
                    total={full}
                    now={sheet.offset * span + (props.pos * 4) / music.division}
                    locked={props.locked}
                    seek={(at) => seek(Math.floor(((at - sheet.offset * span) * music.division) / 4))}
                  />
                </g>
              )}
            </g>
          </svg>
        )
      })}
    </div>
  )
}
