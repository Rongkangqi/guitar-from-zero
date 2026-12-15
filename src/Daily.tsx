import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarCheck,
  Check,
  ChevronRight,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react'
import { audio, clock, playNotes, tick } from './audio.ts'
import { bars, chordNotes } from './music.ts'
import { Chord, ChordGuide, dayKey, read, save, Speed, useSaved } from './common.tsx'
import { dayPlan, levels, streak, type Journal } from './training.ts'
import { catalog } from './library.ts'

function useToday() {
  const [day, setDay] = useState(dayKey)
  useEffect(() => {
    const update = () => setDay(dayKey())
    const handle = window.setInterval(update, 15000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(handle)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return day
}
export function DailyLink() {
  const day = useToday()
  const history = read<Journal>('daily', {})
  const record = history[day]
  const level = record?.level ?? read('daily-level', 0)
  const count = record?.rounds.length ?? 0
  const plan = dayPlan(day, level, history)
  return (
    <a className="daily-link" href="#/studio/daily">
      <CalendarCheck size={24} />
      <div>
        <strong>每日和弦训练</strong>
        <small>{count === 3 ? '今日已打卡' : `第 ${count + 1} 轮 · ${plan.rounds[count].join(' → ')}`}</small>
      </div>
      <div className="mini-rounds">
        {bars(3).map((i) => (
          <i key={i} className={i < count ? 'filled' : ''} />
        ))}
      </div>
      <span>{count}/3 轮</span>
      <b>
        {count === 3 ? '查看记录' : count ? '继续训练' : '开始训练'} <ChevronRight size={17} />
      </b>
    </a>
  )
}

function Trainer({ day }: { day: string }) {
  const [journal, change] = useState(() => read<Journal>('daily', {}))
  const [preferred, setLevel] = useSaved('daily-level', 0)
  const level = journal[day]?.level ?? preferred
  const results = journal[day]?.rounds ?? []
  const round = results.length
  const { rounds, review } = dayPlan(day, level, journal)
  const current = rounds[Math.min(round, 2)]
  const [bpm, setBpm] = useSaved('daily-bpm', 60)
  const [demo, setDemo] = useState(true)
  const [phase, setPhase] = useState<'ready' | 'running' | 'paused' | 'rate'>('ready')
  const [beat, show] = useState(-4)
  const [repeat, setRepeat] = useState(false)
  const offset = useRef(0)
  const running = phase === 'running'
  const complete = round === 3
  const bar = Math.floor(Math.max(0, beat) / 4)
  const chord = current[bar % current.length]
  const next = current[(bar + 1) % current.length]
  const pairs = current.join(' ')

  const suggestion = catalog
    .filter(
      (s) =>
        s.chords?.length && s.genre !== '经典' && rounds[2].filter((c) => s.chords!.includes(c)).length >= 3,
    )
    .sort((a, b) => a.chords!.length - b.chords!.length)
    .slice(0, 3)
  useEffect(() => {
    if (!running) return
    const order = pairs.split(' ')
    const duration = 60 / bpm
    const stop = clock(
      duration,
      36,
      (i, t) => {
        const sources: AudioScheduledSourceNode[] = [tick(i % 4 === 0, t)]
        if (i >= 4 && i % 4 === 0 && demo)
          sources.push(
            ...playNotes(
              chordNotes(order[Math.floor(i / 4 - 1) % order.length]),
              t,
              false,
              Math.min(3.5, duration * 4),
            ),
          )
        return sources
      },
      (i) => {
        offset.current = i
        show(i - 4)
      },
      () => {
        offset.current = 0
        if (repeat) {
          show(-4)
          setRepeat(false)
          setPhase('ready')
        } else setPhase('rate')
      },
      offset.current,
      demo,
    )
    const hide = () => {
      if (document.hidden) setPhase('paused')
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [running, bpm, pairs, demo, repeat])
  function reset() {
    offset.current = 0
    show(-4)
    setPhase('ready')
    setRepeat(false)
  }
  function start() {
    audio()
    if (complete) setRepeat(true)
    setPhase('running')
  }
  function rate(slow: boolean) {
    const date = dayKey()
    const saved = read<Journal>('daily', journal)
    if (day !== date || round !== (saved[day]?.rounds.length ?? 0)) {
      change(saved)
      reset()
      return
    }
    const updated = { ...saved, [day]: { level, rounds: [...results, { slow, bpm, chords: current }] } }
    save('daily', updated)
    change(updated)
    reset()
  }
  const recent = Object.entries(journal)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 7)
  return (
    <>
      <div className="spread daily-top">
        <div className="inline">
          {levels.map((v, i) => (
            <button
              key={v}
              aria-pressed={level === i}
              disabled={round > 0 || phase !== 'ready'}
              onClick={() => setLevel(i)}
            >
              {v}
            </button>
          ))}
        </div>
        <span>
          {day}　<Flame size={16} /> 连续 {streak(day, journal)} 天
        </span>
      </div>
      <div className="rounds">
        {rounds.map((sequence, i) => (
          <div key={i} className={i < round ? 'passed' : i === round ? 'due' : ''}>
            <small>
              {i < round ? <Check size={15} /> : i + 1}　
              {i === 0 && review ? '复练' : i === 2 ? '连弹' : '换和弦'}
            </small>
            <b>{sequence.join(' → ')}</b>
          </div>
        ))}
      </div>
      <section className="panel trainer">
        {complete && !repeat ? (
          <div>
            <CalendarCheck size={38} />
            <h2>今天的三轮都完成了</h2>
            <p>
              {results.some((r) => r.slow)
                ? '下次同难度训练会优先复习第一组待巩固的转换。'
                : '三轮都顺畅！明天换一组和弦再练。'}
            </p>
            <button className="secondary" onClick={start}>
              <RotateCcw size={16} />
              加练最后一轮
            </button>
          </div>
        ) : (
          <>
            <div className="spread">
              <h2>
                {repeat ? '加练' : `第 ${round + 1} 轮`} ·{' '}
                {phase === 'rate' ? '给自己打个分' : beat < 0 ? '预备四拍' : '第 ' + (bar + 1) + ' / 8 小节'}
              </h2>
              <div className="inline">
                <Speed
                  min={40}
                  max={140}
                  value={bpm}
                  onChange={(v) => {
                    if (phase !== 'rate') setBpm(v)
                  }}
                />
                <button aria-pressed={demo} onClick={() => setDemo(!demo)}>
                  <Volume2 size={16} />
                  示范音
                </button>
              </div>
            </div>
            <div className="transition">
              <div>
                <small>{beat < 0 ? '准备按' : '当前和弦'}</small>
                <Chord name={chord} />
              </div>
              <ArrowRight />
              <div>
                <small>{bar === 7 ? '收尾后回到' : '下一个'}</small>
                <Chord name={next} />
              </div>
            </div>
            <div className="pulses">
              {bars(4).map((n) => (
                <i key={n} className={phase !== 'ready' && (beat + 4) % 4 === n ? 'on' : ''}>
                  {n + 1}
                </i>
              ))}
            </div>
            {phase === 'rate' ? (
              <>
                <p>第一拍能按时换好，每根弦也都清楚吗？按实际感受记录本轮。</p>
                <div className="inline center">
                  <button
                    onClick={() => {
                      reset()
                      setBpm(Math.max(40, bpm - 5))
                    }}
                  >
                    减速重练
                  </button>
                  <button onClick={() => rate(true)}>标记待巩固</button>
                  <button className="primary" onClick={() => rate(false)}>
                    顺畅完成
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="inline center">
                  <button className="primary" onClick={() => (running ? setPhase('paused') : start())}>
                    {running ? <Pause size={17} /> : <Play size={17} />}
                    {running ? '暂停' : phase === 'paused' ? '继续' : '开始本轮'}
                  </button>
                  <button onClick={reset}>
                    <RotateCcw size={16} />
                    重来
                  </button>
                </div>
                <p>先听四拍。每小节第一拍下扫，第四拍准备换手型。每轮 8 小节，完成三轮并自评后自动打卡。</p>
              </>
            )}
          </>
        )}
      </section>
      <details className="daily-chords">
        <summary>查看今天的指法图与试听</summary>
        <ChordGuide items={[...new Set(rounds.flat())]} />
      </details>
      <div className="daily-bottom">
        <section className="panel">
          <h2>用今天的和弦练首歌</h2>
          {suggestion.map((s) => (
            <a href={'#/song/' + s.id} key={s.id}>
              <strong>{s.title}</strong>{' '}
              <small>
                {s.artist} · 匹配 {s.chords!.filter((c) => rounds[2].includes(c)).join(' / ')}
              </small>
              <ChevronRight size={16} />
            </a>
          ))}
          {!suggestion.length && (
            <a href="#/songs">
              浏览曲谱库 <ChevronRight size={16} />
            </a>
          )}
        </section>
        <section className="panel">
          <h2>最近训练</h2>
          {recent.length === 0 && <p>完成第一轮自评后，这里会记录练过的和弦和速度。</p>}
          {recent.map(([day, r]) => (
            <details key={day} open={day === dayKey()}>
              <summary>
                {day}　{levels[r.level]}　{r.rounds.length}/3 轮
              </summary>
              {r.rounds.map((result, i) => (
                <p key={i}>
                  {result.chords.join(' → ')}　{result.bpm} BPM · {result.slow ? '待巩固' : '顺畅'}
                </p>
              ))}
            </details>
          ))}
        </section>
      </div>
    </>
  )
}
export function Daily() {
  const day = useToday()
  return <Trainer key={day} day={day} />
}
