import { useEffect, useRef, useState } from 'react'
import { Daily, DailyLink } from './Daily.tsx'
import { ScaleLink, ScalePractice } from './Scales.tsx'
import {
  AudioLines,
  AudioWaveform,
  CalendarCheck,
  ChevronRight,
  Metronome as TempoIcon,
  Ear as EarIcon,
  Grid3X3,
  SlidersVertical,
  Hand,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Volume2,
} from 'lucide-react'
import {
  arpeggio,
  bars,
  chordNotes,
  chords,
  describe,
  frequency,
  midiOf,
  names,
  noteName,
  score,
  shapes,
  strum,
  tuning,
  type Position,
} from './music.ts'
import { audio, clock, midiFromHz, playNotes, pluck, tick, stopNote } from './audio.ts'
import { Board, ChordGuide, MicButton, Page, Speed, useMic, useSaved } from './common.tsx'
import { Player } from './Player.tsx'

function Tuner() {
  const [selected, setSelected] = useState(-1)
  const [hz, setHz] = useState<number | null>(null)
  const [refHz, setRef] = useState(440)
  const silent = useRef(0)
  const mic = useMic((v) => {
    if (v) {
      silent.current = 0
      setHz(v)
    } else if (++silent.current > 7) setHz(null)
  })
  const listening = mic.state === 'on'
  const sounding = listening && hz !== null
  const value = sounding ? midiFromHz((hz * 440) / refHz) : null
  const nearest =
    value === null
      ? -1
      : tuning.reduce((best, n, i) => (Math.abs(n - value) < Math.abs(tuning[best] - value) ? i : best), 0)
  const index = selected < 0 ? nearest : selected
  const cents = value === null || index === -1 ? 0 : Math.round((value - tuning[index]) * 100)
  const accurate = Math.abs(cents) <= 5
  const target = tuning[index]
  const tone = refHz / 440
  return (
    <div className="tuner tool-box panel">
      <div className="inline center">
        <button aria-pressed={selected === -1} onClick={() => setSelected(-1)}>
          自动匹配琴弦
        </button>
        <label>
          A4　
          <select value={refHz} onChange={(e) => setRef(+e.target.value)}>
            {bars(11).map((i) => (
              <option key={i} value={i + 435}>
                {i + 435} Hz
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={'tuner-dial ' + (sounding && accurate ? 'good' : '')}>
        <strong>{target ? noteName(target) : '–'}</strong>
        <p>
          {sounding
            ? hz.toFixed(1) + ' Hz · ' + (cents > 0 ? '+' : '') + cents + ' 音分'
            : target
              ? '目标 ' + (frequency(target) * tone).toFixed(1) + ' Hz'
              : listening
                ? '请拨响一根空弦'
                : '点击琴弦可试听标准音'}
        </p>
        <div className="meter">
          {bars(41).map((n) => (
            <i key={n} />
          ))}
          <b style={{ left: Math.max(1, Math.min(99, 50 + cents)) + '%' }} />
        </div>
        <div className="meter-text">
          <span>偏低</span>
          <b>
            {!sounding
              ? '等待输入'
              : accurate
                ? '音准合适'
                : Math.abs(cents) > 100
                  ? '先确认弦号和音区'
                  : cents < 0
                    ? '稍微收紧'
                    : '稍微放松'}
          </b>
          <span>偏高</span>
        </div>
      </div>
      <div className="reference inline center">
        {tuning.map((m, i) => (
          <button
            key={m}
            aria-pressed={index === i}
            onClick={() => {
              setSelected(i)
              const ref = pluck(m, undefined, undefined, undefined, 6 - i)
              ref.detune.value = 1200 * Math.log2(tone)
            }}
          >
            {noteName(m)}
            <small>{6 - i} 弦</small>
          </button>
        ))}
      </div>
      <div className="inline center">
        <MicButton mic={mic} />
      </div>
      {mic.error && <p className="warning">{mic.error}</p>}
      <p>
        标准调弦从最粗的 6 弦到最细的 1
        弦。一次轻拨一根，其他弦止音。自动模式取最接近的空弦，偏差大时请点选实际弦号。麦克风只在本机分析。
      </p>
    </div>
  )
}
function Metronome() {
  const [tempo, setTempo] = useSaved('tempo', 72)
  const [beats, setBeats] = useState(4)
  const [division, setDivision] = useState(1)
  const [on, setOn] = useState(false)
  const [pulse, setPulse] = useState(-1)
  const [offsets, setOffsets] = useState<number[]>([])
  const taps = useRef<number[]>([])
  const lastBeat = useRef(0)
  useEffect(() => {
    setPulse(-1)
    setOffsets([])
    lastBeat.current = 0
    if (!on) return
    return clock(
      60 / tempo / division,
      Infinity,
      (i, time) => [tick(i % (beats * division) === 0, time)],
      (i) => {
        setPulse(i % (beats * division))
        if (i % division === 0) lastBeat.current = audio().currentTime
      },
      () => {},
      0,
      false,
    )
  }, [on, tempo, beats, division])
  function tap() {
    const now = performance.now()
    if (on) {
      if (!lastBeat.current) return
      const ms = (audio().currentTime - lastBeat.current) * 1000
      const period = 60000 / tempo
      const offset = Math.round(ms - period * Math.round(ms / period))
      setOffsets((prev) => [...prev.slice(-15), offset])
      return
    }
    const history = taps.current
    if (history.length && now - history[history.length - 1] > 2000) history.length = 0
    history.push(now)
    if (history.length > 6) history.shift()
    if (history.length > 1)
      setTempo(Math.max(35, Math.min(220, Math.round((60000 * (history.length - 1)) / (now - history[0])))))
  }
  return (
    <div className="tool-box panel metro">
      <div className="pulses">
        {bars(beats).map((n) => (
          <i key={n} className={Math.floor(pulse / division) === n ? 'on' : ''}>
            {n + 1}
          </i>
        ))}
      </div>
      <Speed value={tempo} onChange={setTempo} />
      <input
        type="range"
        aria-label="节拍器速度"
        min={35}
        max={220}
        value={tempo}
        onChange={(e) => setTempo(+e.target.value)}
      />
      <div className="inline center">
        <label>
          拍号　
          <select value={beats} onChange={(e) => setBeats(+e.target.value)}>
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}/4
              </option>
            ))}
          </select>
        </label>
        <label>
          每拍　
          <select value={division} onChange={(e) => setDivision(+e.target.value)}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n} 下
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="inline center">
        <button
          className="primary"
          onClick={() => {
            audio()
            setOn(!on)
          }}
        >
          {on ? <Pause /> : <Play fill="currentColor" />}
          {on ? '停止' : '开始'}
        </button>
        <button disabled={on && pulse < 0} onClick={tap}>
          <Hand size={17} />
          {on ? '跟拍测试' : '点按测速'}
        </button>
      </div>
      {!!offsets.length && (
        <strong>
          上次{offsets.at(-1)! < 0 ? '提前' : '滞后'} {Math.abs(offsets.at(-1)!)} ms　平均偏差{' '}
          {Math.round(offsets.reduce((a, n) => a + Math.abs(n), 0) / offsets.length)} ms
        </strong>
      )}
      <p>
        停止时连续点按可测出速度。播放时跟随每一拍的第一声点按，测量最近 16
        次的平均绝对偏差。设备声音延迟也会影响结果。
      </p>
    </div>
  )
}
function Dictionary() {
  const [current, set] = useState('C')
  const [filter, setFilter] = useState('')
  const [picked, pick] = useState<Position | null>(null)
  const matches = chords.filter((c) => c.toLowerCase().startsWith(filter.trim().toLowerCase()))
  return (
    <div className="panel">
      <input
        className="filter-input"
        placeholder="查找和弦，例如 Am、G7"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="inline options">
        {matches.map((c) => (
          <button
            aria-pressed={current === c}
            key={c}
            onClick={() => {
              pick(null)
              set(c)
              playNotes(chordNotes(c))
            }}
          >
            {c}
          </button>
        ))}
        {!matches.length && <p>没有匹配的指法，请尝试输入根音字母。</p>}
      </div>
      <div className="dictionary">
        <ChordGuide items={[current]} />
        <div>
          <div className="inline">
            <h2>{current}</h2>
            <span>组成音　{shapes[current][2]}</span>
            <button
              onClick={() => {
                pick(null)
                playNotes(chordNotes(current))
              }}
            >
              <Volume2 size={16} />
              扫弦试听
            </button>
          </div>
          <Board active={picked ? [picked] : chordNotes(current)} onPick={pick} />
          <div className="inline">
            {chordNotes(current).map((p) => (
              <button
                key={p.string}
                aria-pressed={picked?.string === p.string && picked.fret === p.fret}
                onClick={() => {
                  pick(p)
                  pluck(midiOf(p), undefined, undefined, undefined, p.string)
                }}
              >
                {p.string} 弦 · {noteName(midiOf(p))}
              </button>
            ))}
          </div>
          {picked && (
            <p>
              {describe(picked)} · {noteName(midiOf(picked))}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
const scales: Record<string, number[]> = {
  大调: [0, 2, 4, 5, 7, 9, 11],
  自然小调: [0, 2, 3, 5, 7, 8, 10],
  大调五声音阶: [0, 2, 4, 7, 9],
  小调五声音阶: [0, 3, 5, 7, 10],
  蓝调: [0, 3, 5, 6, 7, 10],
  大三和弦: [0, 4, 7],
  小三和弦: [0, 3, 7],
  全部音名: bars(12),
}
function Explorer() {
  const [root, setRoot] = useState(0)
  const [mode, setMode] = useState('大调')
  const [selected, set] = useState<Position>({ string: 5, fret: 3 })
  const [mirror, flip] = useState(false)
  const [running, run] = useState(false)
  const notes = scales[mode].map((n) => (n + root) % 12)
  const midi = midiOf(selected)
  useEffect(() => {
    if (!running) return
    const row = [...scales[mode], 12].map((n) => 48 + root + n)
    const notes = row.map((m) => {
      const index = tuning.filter((t) => t <= m).length - 1
      return { string: 6 - index, fret: m - tuning[index] }
    })
    return clock(
      0.55,
      row.length,
      (i, t) => [pluck(row[i], t, 0.77, 0.53)],
      (i) => set(notes[i]),
      () => run(false),
    )
  }, [running, mode, root])
  return (
    <div className="panel explorer">
      <div className="inline">
        <label>
          根音　
          <select value={root} onChange={(e) => setRoot(+e.target.value)}>
            {names.map((n, i) => (
              <option key={i} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <select aria-label="音阶" value={mode} onChange={(e) => setMode(e.target.value)}>
          {Object.keys(scales).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button
          onClick={() => {
            audio()
            run(!running)
          }}
        >
          {running ? <Pause size={16} /> : <Play size={16} />}
          {running ? '停止' : '逐音示范'}
        </button>
        <button aria-pressed={mirror} onClick={() => flip(!mirror)}>
          左手模式
        </button>
      </div>
      <Board
        frets={12}
        scale={notes}
        active={[selected]}
        root={root}
        onPick={(p) => {
          run(false)
          set(p)
        }}
        mirror={mirror}
      />
      <div className="inline">
        <strong>
          {describe(selected)} · {noteName(midi)}
        </strong>
        <span>{frequency(midi).toFixed(2)} Hz</span>
        <span>与根音相距 {(midi - root) % 12} 半音（八度内）</span>
      </div>
      <p>金色标记根音，浅色标记所选音，蓝色标记其他组成音。点任意品位试听。指板统一用升号标记等音。</p>
      <div className="inline">
        {notes.map((n, i) => (
          <button key={n} onClick={() => pluck(48 + root + scales[mode][i])}>
            {names[n]}
          </button>
        ))}
      </div>
    </div>
  )
}
const earSets = {
  上行音程: {
    小二度: [0, 1],
    大二度: [0, 2],
    小三度: [0, 3],
    大三度: [0, 4],
    纯四度: [0, 5],
    纯五度: [0, 7],
    纯八度: [0, 12],
  },
  和弦色彩: { 大三: [0, 4, 7], 小三: [0, 3, 7], 属七: [0, 4, 7, 10], 大七: [0, 4, 7, 11] },
  辨认空弦: Object.fromEntries(tuning.map((m, i) => [`${6 - i} 弦 · ${noteName(m)}`, [m]])),
}
function Ear() {
  const [mode, setMode] = useState<keyof typeof earSets>('上行音程')
  const [question, setQuestion] = useState({ answer: '', root: 0 })
  const [answer, setAnswer] = useState('')
  const [stats, setStats] = useState([0, 0])
  const active = useRef<AudioBufferSourceNode[]>([])
  const options: Record<string, number[]> = earSets[mode]
  function silence() {
    active.current.forEach(stopNote)
    active.current = []
  }
  useEffect(() => silence, [])
  function hear(q = question) {
    silence()
    const start = audio().currentTime + 0.04
    active.current = options[q.answer].map((n, i) =>
      pluck(q.root + n, start + i * (mode === '上行音程' ? 0.72 : 0.02), 0.62, 1.32),
    )
  }
  function next() {
    const keys = Object.keys(options)
    const q = {
      answer: keys[Math.floor(Math.random() * keys.length)],
      root: mode === '辨认空弦' ? 0 : 45 + Math.floor(Math.random() * 12),
    }
    setQuestion(q)
    setAnswer('')
    hear(q)
  }
  return (
    <div className="panel tool-box ear">
      <div className="inline center">
        {Object.keys(earSets).map((k) => (
          <button
            key={k}
            aria-pressed={mode === k}
            onClick={() => {
              silence()
              setMode(k as keyof typeof earSets)
              setQuestion({ answer: '', root: 0 })
              setAnswer('')
              setStats([0, 0])
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <AudioLines size={72} strokeWidth={1.25} />
      <h2>
        {answer
          ? answer === question.answer
            ? '答对了！'
            : '答案是 ' + question.answer
          : '听听这是什么' + mode.replace('辨认', '') + '？'}
      </h2>
      {answer && (
        <p>组成音　{options[question.answer].map((n) => noteName(question.root + n)).join(' · ')}</p>
      )}
      <div className="inline center">
        {question.answer && (
          <button onClick={() => hear()}>
            <Volume2 size={16} />
            重听
          </button>
        )}
        <button className="primary" onClick={next}>
          <Shuffle size={17} />
          {question.answer ? '下一题' : '开始听音'}
        </button>
      </div>
      <div className="inline center">
        {Object.keys(options).map((key) => (
          <button
            key={key}
            disabled={!question.answer || !!answer}
            className={answer && key === question.answer ? 'correct' : key === answer ? 'wrong' : ''}
            onClick={() => {
              setAnswer(key)
              setStats([stats[0] + Number(key === question.answer), stats[1] + 1])
            }}
          >
            {key}
          </button>
        ))}
      </div>
      <p>
        本轮答对 {stats[0]} / {stats[1]} 题
      </p>
    </div>
  )
}

function Arrange() {
  const [items, setItems] = useSaved('arrangement', ['C', 'G', 'Am', 'Fmaj7'])
  const [rhythm, setRhythm] = useState('分解')
  const [choice, set] = useState('C')
  const progression = items.join(' ')
  const single = rhythm === '下扫'
  const tab =
    rhythm === '分解' ? arpeggio(progression) : strum(progression, single ? 'd d d d' : 'd - d u - u d u')
  const music = score('我的伴奏', 72, tab, progression, 4, single ? 1 : 2)
  return (
    <>
      <div className="panel">
        <div className="inline">
          <select aria-label="选择和弦" value={choice} onChange={(e) => set(e.target.value)}>
            {chords.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button disabled={items.length >= 16} onClick={() => setItems([...items, choice])}>
            <Plus size={16} />
            加一小节
          </button>
          <button onClick={() => setItems(['C', 'G', 'Am', 'Fmaj7'])}>
            <RotateCcw size={16} />
            恢复默认
          </button>
          {['分解', '下扫', '流行扫弦'].map((r) => (
            <button key={r} aria-pressed={rhythm === r} onClick={() => setRhythm(r)}>
              {r}
            </button>
          ))}
        </div>
        <p>每个和弦占一小节，最多 16 小节。点名称试听，点减号移除。和弦顺序会保存在本机。</p>
        <div className="inline">
          {items.map((c, i) => (
            <div key={i} className="pair">
              <button onClick={() => playNotes(chordNotes(c))}>
                {i + 1} · {c}
              </button>
              <button
                disabled={items.length === 1}
                aria-label={'删除第 ' + (i + 1) + ' 小节'}
                onClick={() => setItems(items.filter((_, k) => k !== i))}
              >
                <Minus size={14} />
              </button>
            </div>
          ))}
        </div>
        <ChordGuide items={[...new Set(items)]} />
      </div>
      <Player key={progression + rhythm} music={music} />
    </>
  )
}
export const tools = [
  { id: 'tuner', name: '调音器', sub: '实时音高校准', icon: AudioLines, color: '#ffba62', view: Tuner },
  { id: 'tempo', name: '节拍器', sub: '速度与节奏训练', icon: TempoIcon, color: '#77d9bf', view: Metronome },
  { id: 'chords', name: '和弦库', sub: '指法图与试听', icon: Grid3X3, color: '#90baff', view: Dictionary },
  {
    id: 'board',
    name: '互动指板',
    sub: '探索音阶与音程',
    icon: SlidersVertical,
    color: '#c49dff',
    view: Explorer,
  },
  { id: 'ear', name: '练耳训练', sub: '音程与和弦听辨', icon: EarIcon, color: '#ff927b', view: Ear },
  { id: 'compose', name: '伴奏工坊', sub: '编排和弦与节奏', icon: Music2, color: '#ffcf76', view: Arrange },
  {
    id: 'scales',
    name: '音阶练习',
    sub: '跟节拍器练前三品的 17 个自然音',
    icon: AudioWaveform,
    color: '#77d9bf',
    view: ScalePractice,
  },
  {
    id: 'daily',
    name: '每日和弦训练',
    sub: '练习和弦转换与打卡',
    icon: CalendarCheck,
    color: '#ffba62',
    view: Daily,
  },
]
export function ToolLinks({ home = false }: { home?: boolean }) {
  return (
    <div className={home ? 'shortcuts' : 'tool-links'}>
      {tools.slice(0, home ? 5 : 6).map((t) => (
        <a key={t.id} href={'#/studio/' + t.id}>
          <div style={{ color: t.color, background: t.color + '15' }}>
            <t.icon size={25} strokeWidth={1.8} />
          </div>
          <div>
            <b>{t.name}</b>
            <small>{t.sub}</small>
          </div>
          <ChevronRight size={17} />
        </a>
      ))}
    </div>
  )
}
export function Studio({ id }: { id: string }) {
  const tool = tools.find((t) => t.id === id)
  if (tool)
    return (
      <Page
        title={tool.name}
        to="studio"
        back="练习室"
        action={
          <nav className="switch-tools">
            {tools.map((t) => (
              <a className={t.id === id ? 'selected' : ''} key={t.id} href={'#/studio/' + t.id}>
                {t.name}
              </a>
            ))}
          </nav>
        }
      >
        <tool.view />
      </Page>
    )
  return (
    <Page title="练习室" sub="先调准六根弦，再挑一项练习。">
      <div className="studio-training">
        <DailyLink />
        <ScaleLink />
      </div>
      <ToolLinks />
      <div className="panel routine">
        <h2>今天练 15 分钟</h2>
        {[
          ['3 分钟', '四指热身', 'lesson/5'],
          ['4 分钟', '和弦转换', 'lesson/11'],
          ['3 分钟', '上下扫弦', 'lesson/16'],
          ['5 分钟', '弹一首小星星', 'song/1'],
        ].map(([time, title, link]) => (
          <a key={title} href={'#/' + link}>
            <span>{time}</span>
            {title}
            <ChevronRight size={17} />
          </a>
        ))}
      </div>
    </Page>
  )
}
