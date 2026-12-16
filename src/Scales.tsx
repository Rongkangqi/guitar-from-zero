import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ArrowRight,
  ArrowLeftRight,
  ChevronRight,
  Metronome,
  Pause,
  Play,
  Repeat2,
  RotateCcw,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { audio, clock, pluck, stopNote, tick } from './audio.ts'
import { Speed, useSaved } from './common.tsx'
import { bars, describe } from './music.ts'
import { directions, naturalScale, scaleClock, scaleNotes, type Direction } from './scaleNotes.ts'
import './scales.css'

type Phase = 'ready' | 'playing' | 'paused' | 'finished'
type Tone = (typeof naturalScale)[number]
const fingers = ['左手放松', '食指按弦', '中指按弦', '无名指按弦']
const arrows = [ArrowUpRight, ArrowDownRight, ArrowLeftRight]
const noteLabel = (n: Tone) => `${n.syllable} · ${n.pitch} · ${describe(n)}`

export function ScaleLink() {
  return (
    <a className="scale-link" href="#/studio/scales">
      <span className="scale-bars" aria-hidden="true">
        {[9, 15, 21, 27, 32].map((h) => (
          <i key={h} style={{ height: h }} />
        ))}
      </span>
      <div>
        <strong>音阶练习</strong>
        <small>空弦到 3 品 · 跟节拍器练 17 个音</small>
      </div>
      <b>
        开始练习 <ChevronRight size={17} />
      </b>
    </a>
  )
}

function ScaleBoard({ current, next, pick }: { current: Tone; next?: Tone; pick: (n: Tone) => void }) {
  const [letters, setLetters] = useState(false)
  return (
    <div className="scale-neck">
      <div className="spread">
        <div className="scale-live">
          <strong>{current.syllable}</strong>
          <div>
            <b>{describe(current)}</b>
            <small>
              {current.pitch} · {fingers[current.fret]}
            </small>
          </div>
        </div>
        {next && (
          <div className="scale-next">
            <small>
              {next.string !== current.string ? '准备换弦' : '下一音'} <ArrowRight size={13} />
            </small>
            <b>
              {next.syllable} · {describe(next)}
            </b>
          </div>
        )}
      </div>
      <div className="scale-map" role="group" aria-label="前三品互动指板">
        <div className="scale-frets">
          <span>弦号</span>
          <span>空弦</span>
          <span>1 品</span>
          <span>2 品</span>
          <span>3 品</span>
        </div>
        <div className="scale-strings">
          {bars(6).map((i) => (
            <div className="scale-wire" key={i}>
              <span>{i + 1}</span>
              {bars(4).map((fret) => {
                const tone = naturalScale.find((n) => n.string === i + 1 && n.fret === fret)
                return (
                  <div key={fret}>
                    {tone && (
                      <button
                        aria-label={noteLabel(tone)}
                        aria-current={tone === current ? 'step' : undefined}
                        className={tone === next ? 'upcoming' : ''}
                        title={noteLabel(tone)}
                        onClick={() => pick(tone)}
                      >
                        {letters ? tone.pitch : tone.syllable}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="spread scale-key">
        <span>
          <i />
          当前音 <i />
          下一音
        </span>
        <button aria-label="切换指板音名和唱名" onClick={() => setLetters(!letters)}>
          {letters ? '显示唱名' : '显示音名'}
        </button>
      </div>
    </div>
  )
}

function ScaleTab({
  notes,
  index,
  offset,
  division,
  pick,
}: {
  notes: Tone[]
  index: number
  offset: number
  division: number
  pick: (i: number) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const rail = strip.current
    const target = rail?.children[index] as HTMLElement | undefined
    if (!rail || !target) return
    const x = target.offsetLeft - rail.scrollLeft
    if (x < 0 || x + target.offsetWidth * 2 > rail.clientWidth || index === 0)
      rail.scrollLeft = target.offsetLeft - rail.clientWidth / 3
  }, [index, notes.length])
  return (
    <section className="panel scale-score">
      <div className="spread">
        <h2>跟弹六线谱</h2>
        <span>
          第 <b>{index + 1}</b> / {notes.length} 音
        </span>
      </div>
      <div className="scale-score-body">
        <div className="scale-ident" aria-hidden="true">
          {bars(6).map((i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <div className="scale-strip" ref={strip}>
          {notes.map((n, i) => (
            <button
              key={i}
              aria-current={i === index ? 'step' : undefined}
              aria-label={`第 ${i + 1} 音 · ${noteLabel(n)}`}
              className={(i + offset) % (division * 4) === 0 ? 'bar-start' : ''}
              onClick={() => pick(i)}
            >
              <b>{n.syllable}</b>
              <span>
                <strong style={{ top: (n.string - 1) * 16 }}>{n.fret}</strong>
              </span>
              <i>{(i + offset) % 2 ? 'm' : 'i'}</i>
            </button>
          ))}
        </div>
      </div>
      <p>
        从左往右读，最上面是最细的 1 弦。数字是品位，0 表示空弦。右手用食指 i、中指 m
        交替拨弦。点谱上的音可以试听并从这里开始。
      </p>
    </section>
  )
}

export function ScalePractice() {
  const [direction, setDirection] = useState<Direction>('上行')
  const [bpm, setBpm] = useSaved('scales-bpm', 60)
  const [division, setDivision] = useState(1)
  const [demo, setDemo] = useState(true)
  const [click, setClick] = useState(true)
  const [count, setCount] = useState(true)
  const [repeat, setRepeat] = useState(false)
  const [phase, setPhase] = useState<Phase>('ready')
  // Count from the selected starting note so even a mid-scale start lands on beat one.
  const [first, setFirst] = useState(0)
  const [position, setPosition] = useState(0)
  const cursor = useRef(0)
  const preview = useRef<AudioBufferSourceNode | null>(null)
  const settings = useRef({ bpm, demo, click })
  useEffect(() => {
    settings.current = { bpm, demo, click }
  }, [bpm, demo, click])
  const running = phase === 'playing'
  const notes = scaleNotes(direction, repeat)
  const played = Math.max(0, position)
  const index = (first + played) % notes.length
  const round = Math.floor((first + played) / notes.length)
  const current = notes[index]
  const next = notes[index + 1] ?? (repeat ? notes[0] : undefined)
  const beat = Math.floor(position / division)
  const counting = position < 0

  function endPreview() {
    if (preview.current) stopNote(preview.current)
    preview.current = null
  }
  useEffect(() => endPreview, [])
  useEffect(() => {
    if (!running) return
    const row = scaleNotes(direction, repeat)
    const interval = () => 60 / settings.current.bpm / division
    const timing = scaleClock(cursor.current, interval())
    const stop = clock(
      timing.at,
      repeat ? Infinity : row.length - first,
      (i, t) => {
        const sources: AudioScheduledSourceNode[] = []
        const gap = interval()
        timing.setIntervalAt(i, gap)
        if (settings.current.click && i % division === 0) sources.push(tick(i % (4 * division) === 0, t))
        if (i >= 0 && settings.current.demo) {
          const n = row[(first + i) % row.length]
          sources.push(pluck(n.midi, t, 0.8, gap * 0.93, n.string, 'finger'))
        }
        return sources
      },
      (i) => {
        cursor.current = i
        setPosition(i)
      },
      () => setPhase('finished'),
      cursor.current,
      settings.current.demo,
    )
    const hide = () => {
      if (document.hidden) setPhase('paused')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [running, direction, division, repeat, first])

  function reset(i = 0) {
    endPreview()
    setPhase('ready')
    setFirst(i)
    cursor.current = 0
    setPosition(0)
  }
  function pick(i: number) {
    reset(i)
    const n = notes[i]
    preview.current = pluck(n.midi, undefined, 0.8, 1.1, n.string, 'finger')
  }
  function toggle() {
    if (running) {
      setPhase('paused')
      return
    }
    audio()
    endPreview()
    if (phase === 'finished') setFirst(0)
    if (phase !== 'paused') {
      cursor.current = count ? -4 * division : 0
      setPosition(cursor.current)
    }
    setPhase('playing')
  }
  return (
    <div className="scales">
      <div className="spread scale-options">
        <div>
          <strong>C 大调自然音</strong>
          <small>
            空弦至 3 品 ·{' '}
            {direction === '下行'
              ? '1 弦 Sol 到 6 弦 Mi'
              : direction === '往返'
                ? '6 弦 Mi 往返 1 弦 Sol'
                : '6 弦 Mi 到 1 弦 Sol'}
          </small>
        </div>
        <div className="scale-segments" role="group" aria-label="练习方向">
          {directions.map((dir, i) => {
            const Icon = arrows[i]
            return (
              <button
                key={dir}
                aria-pressed={direction === dir}
                onClick={() => {
                  reset()
                  setDirection(dir)
                }}
              >
                <Icon size={16} />
                {dir}
              </button>
            )
          })}
        </div>
      </div>
      <div className="scale-workbench panel">
        <ScaleBoard
          current={current}
          next={next}
          pick={(n) => {
            const i = notes.indexOf(n, index)
            pick(i < 0 ? notes.indexOf(n) : i)
          }}
        />
        <div className="scale-transport">
          <div className="spread scale-transport-title">
            <h2>
              <Metronome size={20} /> 节拍器 <small>4/4</small>
            </h2>
            <button
              aria-label="节拍器声音"
              title="节拍器声音"
              aria-pressed={click}
              onClick={() => setClick(!click)}
            >
              {click ? <Volume2 size={17} /> : <VolumeX size={17} />} {click ? '开启' : '静音'}
            </button>
          </div>
          <div className="scale-beats" aria-label="四拍指示">
            {bars(4).map((i) => (
              <span key={i} className={running && (beat + 4) % 4 === i ? 'pulse' : ''}>
                {i + 1}
              </span>
            ))}
          </div>
          <div className="scale-tempo">
            <Speed value={bpm} onChange={setBpm} />
            <input
              type="range"
              min={35}
              max={220}
              aria-label="节拍器速度"
              value={bpm}
              onChange={(e) => setBpm(+e.target.value)}
            />
          </div>
          <div className="scale-segments" role="group" aria-label="每拍音数">
            {[1, 2].map((d) => (
              <button
                key={d}
                aria-pressed={division === d}
                onClick={() => {
                  reset()
                  setDivision(d)
                }}
              >
                一拍{d === 1 ? '一' : '两'}音
              </button>
            ))}
          </div>
          <div className="scale-checks">
            <label>
              <input type="checkbox" checked={count} onChange={() => setCount(!count)} />
              预备四拍
            </label>
            <label>
              <input type="checkbox" checked={demo} onChange={() => setDemo(!demo)} />
              示范音
            </label>
            <label>
              <input
                type="checkbox"
                checked={repeat}
                onChange={() => {
                  reset()
                  setRepeat(!repeat)
                }}
              />
              循环
            </label>
          </div>
          <div className="scale-commands">
            <button aria-label="回到开头" title="回到开头" onClick={() => reset()}>
              <RotateCcw size={17} />
            </button>
            <button
              aria-label="上一个音"
              title="上一个音"
              disabled={index === 0}
              onClick={() => pick(index - 1)}
            >
              <StepBack size={17} />
            </button>
            <button className="primary" onClick={toggle} aria-label={running ? '暂停' : undefined}>
              {running ? <Pause size={18} /> : <Play size={17} fill="currentColor" />}
              {running
                ? counting
                  ? '预备 ' + -beat
                  : '暂停'
                : phase === 'paused'
                  ? '继续'
                  : phase === 'finished'
                    ? '再练一次'
                    : '开始练习'}
            </button>
            <button
              aria-label="下一个音"
              title="下一个音"
              disabled={index === notes.length - 1}
              onClick={() => pick(index + 1)}
            >
              <StepForward size={17} />
            </button>
          </div>
          <small className="scale-status">
            {phase === 'finished' ? (
              '本轮完成'
            ) : counting ? (
              '预备拍结束后开始拨弦'
            ) : repeat ? (
              <>
                <Repeat2 size={14} /> 第 {round + 1} 轮
              </>
            ) : (
              '第 ' + (index + 1) + ' / ' + notes.length + ' 音'
            )}
            {!counting && phase !== 'finished' && `　·　右手${played % 2 ? '中指 m' : '食指 i'}`}
          </small>
        </div>
      </div>
      <ScaleTab notes={notes} index={index} offset={played - index} division={division} pick={pick} />
    </div>
  )
}
