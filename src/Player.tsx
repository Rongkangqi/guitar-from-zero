import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Maximize2,
  Minimize2,
  Mic,
  Pause,
  Play,
  Printer,
  Repeat2,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { bars, describe, midiOf, noteName, type Score, type Position } from './music.ts'
import { audio, clock, microphone, midiFromHz, playNotes, ringTime, tick } from './audio.ts'
import { Board, ChordGuide, formatTime, MicButton, pad, Speed, useMic } from './common.tsx'

function Recorder({ onStart }: { onStart: () => void }) {
  const [status, setStatus] = useState('idle')
  const [url, setUrl] = useState('')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const current = useRef<MediaRecorder | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (current.current?.state === 'recording') current.current.stop()
      current.current?.stream.getTracks().forEach((t) => t.stop())
    }
  }, [])
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  useEffect(() => {
    if (status !== 'recording') return
    const interval = window.setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(interval)
  }, [status])
  async function record() {
    onStart()
    setError('')
    setStatus('pending')
    let stream: MediaStream | undefined
    try {
      if (!window.MediaRecorder) throw Error('此浏览器不支持录音。')
      stream = await microphone()
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop())
      const recorder = new MediaRecorder(stream)
      current.current = recorder
      const parts: Blob[] = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop())
        if (!alive.current) return
        if (parts.length) setUrl(URL.createObjectURL(new Blob(parts, { type: recorder.mimeType })))
        else setError('没有收到音频，请检查输入设备。')
        setStatus('idle')
      }
      recorder.start()
      setSeconds(0)
      setStatus('recording')
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop())
      setError((e as Error).message)
      setStatus('idle')
    }
  }
  return (
    <div className="record">
      <div className="inline">
        {status === 'recording' ? (
          <button className="stop" onClick={() => current.current?.stop()}>
            <Square size={14} fill="currentColor" />
            结束录音 {formatTime(seconds)}
          </button>
        ) : (
          <button disabled={status === 'pending'} onClick={record}>
            <Mic size={16} />
            {status === 'pending' ? '正在请求麦克风' : url ? '重新录音' : '录下我的演奏'}
          </button>
        )}
        {url && status === 'idle' && (
          <>
            <audio controls src={url} />
            <a
              href={url}
              download={
                '拾弦练习.' +
                (current.current?.mimeType.includes('mp4')
                  ? 'm4a'
                  : current.current?.mimeType.includes('ogg')
                    ? 'ogg'
                    : 'webm')
              }
            >
              <Download size={16} />
              保存录音
            </a>
          </>
        )}
        <small>建议戴耳机。录音仅留在本页，重录或离开前请下载。</small>
      </div>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function Coach({
  music,
  start,
  end,
  move,
}: {
  music: Score
  start: number
  end: number
  move: (n: number) => void
}) {
  const sequence = music.steps
    .map((step, i) => ({ i, n: step.notes[0] }))
    .filter((t) => t.i >= start && t.i < end && t.n)
  const [index, setIndex] = useState(0)
  const [heard, setHeard] = useState('')
  const [mistakes, setMistakes] = useState<number[]>([])
  const last = useRef({ note: 0, count: 0, locked: false })
  const target = sequence[index]
  const mic = useMic((hz) => {
    const tracker = last.current
    if (!hz) {
      tracker.count = 0
      tracker.locked = false
      return
    }
    if (!target) return
    const value = midiFromHz(hz)
    const note = Math.round(value)
    if (note !== tracker.note) {
      tracker.note = note
      tracker.count = 0
      tracker.locked = false
    }
    if (++tracker.count < 3 || tracker.locked || Math.abs(value - note) > 0.4) return
    tracker.locked = true
    const expected = midiOf(target.n)
    if (note !== expected) {
      setHeard(`听到 ${noteName(note)}，偏${note > expected ? '高' : '低'}。再试一次。`)
      setMistakes((prev) => (prev.includes(index) ? prev : [...prev, index]))
    } else {
      setHeard('正确 · ' + noteName(note))
      setIndex(index + 1)
      if (sequence[index + 1]) move(sequence[index + 1].i)
      else mic.stop()
    }
  })
  const done = index === sequence.length
  if (!sequence.length) return <p>这段只有休止符，请扩大练习范围。</p>
  return (
    <div className="coach">
      <div className="inline">
        {done ? (
          <button
            className="primary"
            onClick={() => {
              setIndex(0)
              setMistakes([])
              setHeard('')
              move(sequence[0].i)
              last.current.locked = false
            }}
          >
            再练一次
          </button>
        ) : (
          <MicButton mic={mic} label="开始识别" />
        )}
        <strong>
          {done
            ? `完成！首次命中 ${sequence.length - mistakes.length} / ${sequence.length} 个音`
            : `第 ${index + 1} / ${sequence.length} 音 · ${describe(target.n)} · ${noteName(midiOf(target.n))}`}
        </strong>
        <span role="status">{heard}</span>
      </div>
      {mic.error && <p className="warning">{mic.error}</p>}
      {done && mistakes.length > 0 && (
        <div className="inline">
          重点复练
          {mistakes.map((k) => (
            <button
              key={k}
              onClick={() => {
                move(sequence[k].i)
                playNotes([sequence[k].n])
              }}
            >
              第 {k + 1} 音 · {describe(sequence[k].n)}
            </button>
          ))}
        </div>
      )}
      <p>
        按顺序单独拨响每个音，音高正确自动前进。重复音之间先止音。只比较音高，跳过休止和延音，不判定节拍与实际弦位。麦克风在本机处理。
      </p>
    </div>
  )
}

export function Player({ music }: { music: Score }) {
  const { steps, beats, measures, division } = music
  const perBar = beats * division
  const [bpm, setBpm] = useState(music.bpm)
  const [pos, setPos] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [loop, setLoop] = useState(false)
  const [increase, setIncrease] = useState(false)
  const [click, setClick] = useState(false)
  const [demo, setDemo] = useState(true)
  const [range, setRange] = useState([0, measures - 1])
  const [anchor, setAnchor] = useState<number | null>(null)
  const [count, setCount] = useState(false)
  const [lead, setLead] = useState(0)
  const [withMic, setWithMic] = useState(false)
  const [picked, setPicked] = useState<Position | null>(null)
  const [round, setRound] = useState(0)
  const [complete, setComplete] = useState(false)
  const [focus, setFocus] = useState(false)
  const stopAudio = useRef(() => {})
  const cursor = useRef(0)
  const tab = useRef<HTMLDivElement>(null)
  const start = range[0] * perBar,
    end = (range[1] + 1) * perBar
  const mono = steps.slice(start, end).every((s) => s.notes.length <= 1)
  const firstNote = steps.findIndex((s, i) => i >= start && i < end && s.notes.length > 0)
  let sounding = pos
  while (sounding > start && steps[sounding].label === '-') sounding--
  const active = picked ? [picked] : steps[sounding].notes
  const maxFret = Math.max(5, ...steps.flatMap((s) => s.notes.map((n) => n.fret)))
  function move(n: number) {
    cursor.current = n
    setPos(n)
    setPicked(null)
  }
  function stop() {
    stopAudio.current()
    setLead(0)
    setPlaying(false)
  }
  function selectBars(a: number, b: number) {
    stop()
    setWithMic(false)
    setComplete(false)
    setRange([a, b])
    move(a * perBar)
  }
  function changeBar(i: number) {
    if (anchor === null) {
      setAnchor(i)
      selectBars(i, i)
      setLoop(true)
    } else {
      selectBars(Math.min(i, anchor), Math.max(i, anchor))
      setAnchor(null)
    }
  }
  function toggle() {
    if (playing) {
      stop()
      return
    }
    audio()
    if (complete) move(start)
    setComplete(false)
    setPicked(null)
    setRound(1)
    setAnchor(null)
    setPlaying(true)
  }
  useEffect(() => {
    if (!playing) return
    const seconds = 60 / bpm / division
    const pre = count && cursor.current === start && round === 1 ? perBar : 0
    stopAudio.current = clock(
      seconds,
      end + pre,
      (j, time) => {
        const i = j - pre
        const voices: AudioScheduledSourceNode[] = []
        if ((click || i < start) && i % division === 0) voices.push(tick(i % perBar === 0, time))
        if (demo && i >= start) {
          const s = steps[i]
          voices.push(...playNotes(s.notes, time, s.up, ringTime(steps, i, end, seconds)))
        }
        return voices
      },
      (j) => {
        if (j < start + pre) setLead(Math.ceil((start + pre - j) / division))
        else {
          setLead(0)
          move(j - pre)
        }
      },
      () => {
        if (loop) {
          move(start)
          if (increase) setBpm((b) => (b < music.bpm ? Math.min(music.bpm, b + 2) : b))
          setRound((r) => r + 1)
        } else {
          setPlaying(false)
          setComplete(true)
        }
      },
      cursor.current,
    )
    return () => stopAudio.current()
  }, [
    playing,
    round,
    bpm,
    demo,
    click,
    loop,
    increase,
    count,
    start,
    end,
    steps,
    division,
    perBar,
    music.bpm,
  ])
  const currentBar = Math.floor(pos / perBar)
  const [printing, setPrinting] = useState(false)
  const pageSize = 12
  const paginated = measures > 24 && !printing && !focus
  const firstVisible = paginated ? Math.floor(currentBar / pageSize) * pageSize : 0
  const lastVisible = paginated ? Math.min(firstVisible + pageSize, measures) : measures
  const visibleBars =
    focus && !printing ? [currentBar] : bars(lastVisible - firstVisible).map((n) => n + firstVisible)
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  function turnPage(bar: number) {
    if (bar < range[0] || bar > range[1]) setRange([0, measures - 1])
    jump(bar)
  }
  function jump(bar: number) {
    stop()
    move(bar * perBar)
    setComplete(false)
  }
  useEffect(() => {
    if (!focus) return
    const exit = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFocus(false)
    }
    window.addEventListener('keydown', exit)
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', exit)
    }
  }, [focus])
  useEffect(() => {
    if (focus || (!playing && !withMic)) return
    const bar = tab.current?.children[currentBar - firstVisible]
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    if (rect.bottom > window.innerHeight - 20 || rect.top < 5)
      bar.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [currentBar, playing, withMic, focus, firstVisible])
  const details =
    active.length === 1
      ? describe(active[0]) + ' · ' + noteName(midiOf(active[0]))
      : steps[sounding].chord || (!active.length ? (steps[pos].label === '.' ? '休止' : '延音') : '同时拨弦')
  return (
    <section className={'panel player' + (focus ? ' focus' : '')}>
      <div className="player-title">
        <div>
          <h2>{music.title}</h2>
          <small>
            {beats}/4 拍　{measures} 小节　建议 {music.bpm} BPM
          </small>
        </div>
        <div className="inline">
          <button
            onClick={() => {
              setFocus(!focus)
              setAnchor(null)
            }}
          >
            {focus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            {focus ? '退出专注' : '专注跟弹'}
          </button>
          {!focus && (
            <button
              className="icon"
              title="打印或存为 PDF"
              aria-label="打印或存为 PDF"
              onClick={() => window.print()}
            >
              <Printer size={19} />
            </button>
          )}
        </div>
      </div>
      {music.hint && <p>{music.hint}</p>}
      <div className="controls inline">
        <button className="primary" disabled={withMic} onClick={toggle}>
          {playing ? <Pause size={17} /> : <Play size={17} fill="currentColor" />}
          {lead ? '预备 ' + lead : playing ? '暂停' : complete ? '再听一遍' : '播放'}
        </button>
        <button
          aria-label="回到开头"
          title="回到开头"
          disabled={withMic}
          onClick={() => {
            stop()
            move(start)
            setComplete(false)
          }}
        >
          <RotateCcw size={17} />
        </button>
        <Speed value={bpm} onChange={setBpm} />
        <button aria-pressed={demo} onClick={() => setDemo(!demo)}>
          {demo ? <Volume2 size={16} /> : <VolumeX size={16} />}示范音
        </button>
        <button aria-pressed={click} onClick={() => setClick(!click)}>
          节拍器
        </button>
        <button aria-pressed={count} onClick={() => setCount(!count)}>
          预备拍
        </button>
        <button aria-pressed={loop} onClick={() => setLoop(!loop)}>
          <Repeat2 size={17} />
          循环
        </button>
        {mono && firstNote >= 0 && (
          <button
            aria-pressed={withMic}
            onClick={() => {
              stop()
              move(firstNote)
              setWithMic(!withMic)
            }}
          >
            <Headphones size={17} />
            听音跟练
          </button>
        )}
      </div>
      <div className="range inline">
        <span>练习范围</span>
        {[0, 1].map((k) => (
          <label key={k}>
            {k === 1 ? '至 ' : ''}
            <select
              aria-label={k ? '结束小节' : '起始小节'}
              value={range[k]}
              onChange={(e) => {
                const n = +e.target.value
                setAnchor(null)
                if (k === 0) selectBars(n, Math.max(n, range[1]))
                else selectBars(Math.min(n, range[0]), n)
              }}
            >
              {bars(measures).map((i) => (
                <option key={i} value={i}>
                  第 {i + 1} 小节
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          onClick={() => {
            selectBars(0, measures - 1)
            setAnchor(null)
          }}
        >
          重置范围
        </button>
        {loop && (
          <label>
            <input type="checkbox" checked={increase} onChange={(e) => setIncrease(e.target.checked)} /> 每轮
            +2 至建议速度 {playing && ' · 第 ' + round + ' 轮'}
          </label>
        )}
      </div>
      {withMic && <Coach music={music} start={start} end={end} move={move} />}
      {paginated && (
        <div className="score-pages inline">
          <button disabled={withMic || !firstVisible} onClick={() => turnPage(firstVisible - pageSize)}>
            <ChevronLeft size={15} />
            上一页
          </button>
          <select
            aria-label="跳转小节"
            disabled={withMic}
            value={firstVisible}
            onChange={(e) => turnPage(+e.target.value)}
          >
            {bars(Math.ceil(measures / pageSize)).map((i) => (
              <option key={i} value={i * pageSize}>
                第 {i * pageSize + 1}–{Math.min((i + 1) * pageSize, measures)} 小节
              </option>
            ))}
          </select>
          <button disabled={withMic || lastVisible === measures} onClick={() => turnPage(lastVisible)}>
            下一页
            <ChevronRight size={15} />
          </button>
        </div>
      )}
      <div className="readout">
        {focus && (
          <button
            aria-label="上一小节"
            disabled={withMic || currentBar <= range[0]}
            onClick={() => jump(currentBar - 1)}
          >
            <ChevronLeft size={16} />
          </button>
        )}
        <strong>
          第 {currentBar + 1} 小节 · 第 {Math.floor((pos % perBar) / division) + 1} 拍
        </strong>
        <span>{details}</span>
        <div>
          {bars(beats).map((i) => (
            <i key={i} className={i === Math.floor((pos % perBar) / division) ? 'on' : ''} />
          ))}
        </div>
        {focus && (
          <button
            aria-label="下一小节"
            disabled={withMic || currentBar >= range[1]}
            onClick={() => jump(currentBar + 1)}
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>
      <div className={'tab-grid ' + (division === 2 ? 'eighth' : '')} ref={tab}>
        {visibleBars.map((i) => (
          <div
            key={i}
            className={
              'measure ' + (i < range[0] || i > range[1] ? 'outside' : '') + (i === currentBar ? ' now' : '')
            }
          >
            {!focus && (
              <button className="bar-name" onClick={() => changeBar(i)}>
                <span>小节 {pad(i + 1)}</span>
                {i === anchor && <Bookmark size={13} />}
              </button>
            )}
            <div className="staff">
              <div className="string-ids">
                {bars(6).map((s) => (
                  <span key={s}>{s + 1}</span>
                ))}
              </div>
              {steps.slice(i * perBar, (i + 1) * perBar).map((step, j) => {
                const index = i * perBar + j
                return (
                  <button
                    key={j}
                    disabled={withMic}
                    className={index === pos ? 'current' : ''}
                    aria-label={`第 ${i + 1} 小节 第 ${j + 1} 格 ${step.notes.map(describe).join(' ')}`}
                    onClick={() => {
                      stop()
                      if (index < start || index >= end) {
                        setRange([0, measures - 1])
                        setAnchor(null)
                      }
                      setComplete(false)
                      move(index)
                      playNotes(step.notes, undefined, step.up)
                    }}
                  >
                    <b>
                      {step.harmony
                        ? step.harmony
                        : step.chord
                          ? step.chord + (step.up ? '↑' : '↓')
                          : step.label === '.'
                            ? '休'
                            : step.label === '-'
                              ? '—'
                              : ''}
                    </b>
                    {bars(6).map((s) => (
                      <span key={s}>
                        <i>{step.notes.find((n) => n.string === s + 1)?.fret}</i>
                      </span>
                    ))}
                    <small>{j % division === 0 ? Math.floor(j / division) + 1 : '&'}</small>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="legend">
        {anchor !== null ? '再点一个小节标题，设置循环终点。' : '依次点两个小节标题可圈选循环。'} 顶线为 1
        弦，数字是品位，0 是空弦，— 延音，休为止音。{division === 2 ? '每格半拍，& 是后半拍。' : '每格一拍。'}
        {steps.some((s) => s.chord) && '↓ 下扫，↑ 上扫。'}
      </div>
      <div className="fret-link">
        <div className="inline">
          <h3>同步指板</h3>
          <span>{details}</span>
        </div>
        <Board
          frets={maxFret}
          active={active}
          onPick={(p) => {
            if (!playing && !withMic) setPicked(p)
          }}
        />
      </div>
      {!!music.chords.length && <ChordGuide items={music.chords} />}
      <Recorder onStart={() => setWithMic(false)} />
    </section>
  )
}
