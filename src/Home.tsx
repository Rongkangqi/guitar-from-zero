import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  Headphones,
  Heart,
  ListMusic,
  Map,
  Music2,
  Pause,
  Play,
} from 'lucide-react'
import { bars, songs, type Score } from './music.ts'
import { lessons, stages } from './course.ts'
import { audio, clock, playNotes, ringTime } from './audio.ts'
import { dayKey, formatTime, pad, Page, Quiz, read, Section, useSaved } from './common.tsx'
import { ToolLinks } from './Tools.tsx'
import { Player } from './Player.tsx'

export const nextLesson = (done: number[]) => lessons.find((l) => !done.includes(l.id)) ?? lessons[0]
const stageName = (stage: number) => '阶段 ' + pad(stage + 1)
function Preview() {
  const [playing, set] = useState(false)
  const [position, seek] = useState(0)
  const current = useRef(0)
  const demo = songs[0]
  const seconds = 60 / demo.bpm / demo.division
  const duration = demo.steps.length * seconds
  const [restart, reset] = useState(0)
  useEffect(() => {
    if (!playing) return
    return clock(
      seconds,
      demo.steps.length,
      (n, time) => {
        const step = demo.steps[n]
        return playNotes(step.notes, time, false, ringTime(demo.steps, n, demo.steps.length, seconds))
      },
      (i) => {
        seek(i)
        current.current = i
      },
      () => {
        current.current = 0
        set(false)
        seek(0)
      },
      current.current,
    )
  }, [playing, restart, demo, seconds])
  const progress = position / demo.steps.length
  return (
    <div className="preview">
      <button
        className="preview-play"
        aria-label={playing ? '暂停试听' : '试听晴日来信'}
        onClick={() => {
          audio()
          set(!playing)
        }}
      >
        {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
      </button>
      <div className="excerpt">
        <a href="#/song/0" title="打开六线谱">
          晴日来信 <span>·　指弹示范</span>
          <ChevronRight size={14} />
        </a>
        <div className="wave">
          {bars(64).map((i) => (
            <i
              key={i}
              className={i / 64 <= progress ? 'past' : ''}
              style={{
                height: 3 + Math.abs(Math.sin(i * 2.69) * Math.cos(i * 0.23) + 0.5 * Math.sin(i * 5.76)) * 15,
              }}
            />
          ))}
          <input
            aria-label="试听位置"
            type="range"
            min="0"
            max={demo.steps.length - 1}
            value={position}
            onChange={(e) => {
              current.current = +e.target.value
              seek(current.current)
              reset((n) => n + 1)
            }}
          />
        </div>
      </div>
      <time>{formatTime(playing || position ? position * seconds : duration)}</time>
    </div>
  )
}

export function StageCards({ done, home = false }: { done: number[]; home?: boolean }) {
  return (
    <div className="stage-grid">
      {stages.slice(0, home ? 3 : 6).map(([name, intro], i) => {
        const count = lessons.filter((l) => l.stage === i && done.includes(l.id)).length
        return (
          <a key={name} href={'#/stage/' + i} className="stage-card">
            <div className="stage-image">
              <img src={'./images/course' + i + '.webp'} alt="" />
              <span>{stageName(i)}</span>
            </div>
            <div className="stage-info">
              <h3>
                {name}
                <ChevronRight size={18} />
              </h3>
              <p>{intro}</p>
              <div className="inline">
                <BookOpen size={15} />5 节课
                <span className="line">
                  <i style={{ width: count * 20 + '%' }} />
                </span>
                {count}/5
              </div>
            </div>
          </a>
        )
      })}
    </div>
  )
}
export function Home({ done }: { done: number[] }) {
  const next = nextLesson(done)
  return (
    <main>
      <section className="hero">
        <div className="wrap">
          <div className="hero-content">
            <div className="eyebrow">
              <AudioLines size={23} strokeWidth={2.3} />
              GUITAR FROM ZERO
            </div>
            <h1>
              从零开始，
              <br />
              弹响<span>第一首歌</span>
            </h1>
            <p>
              从基础指法到完整弹唱，
              <wbr />
              跟着互动乐谱一步步学会吉他。
            </p>
            <div className="hero-buttons">
              <a className="primary" href={'#/lesson/' + next.id}>
                <Play size={18} fill="currentColor" />
                {done.length === lessons.length ? '复习第一课' : done.length ? '继续学习' : '开始第一课'}
              </a>
              <a className="secondary" href="#/path">
                <Map size={19} />
                探索学习路径
              </a>
            </div>
          </div>
          <Preview />
        </div>
      </section>
      <div className="wrap home">
        <ToolLinks home />
        <Section title="学习路径" link="查看全部课程" to="path">
          <span>6 个阶段 · {lessons.length} 节课</span>
        </Section>
        <StageCards done={done} home />
        <Section title="精选曲谱" link="进入曲谱库" to="songs" />
        <SongList indices={[1, 2, 0, 8]} />
      </div>
    </main>
  )
}
export function Stage({ id, done }: { id: number; done: number[] }) {
  const group = lessons.filter((l) => l.stage === id)
  return (
    <Page title={stages[id][0]} sub={stages[id][1]} back="学习路径" to="path">
      <div className="stage-page">
        <img src={'./images/course' + id + '.webp'} alt="" />
        <div className="panel rows">
          {group.map((l) => (
            <a key={l.id} href={'#/lesson/' + l.id}>
              <i>{done.includes(l.id) ? <Check size={18} /> : pad(l.id + 1)}</i>
              <div>
                <strong>{l.title}</strong>
                <small>
                  {l.concept} · {l.minutes} 分钟
                </small>
              </div>
              <ChevronRight size={17} />
            </a>
          ))}
        </div>
      </div>
      {id < 5 && (
        <a className="next" href={'#/stage/' + (id + 1)}>
          下一阶段　{stages[id + 1][0]}
          <ArrowRight size={17} />
        </a>
      )}
    </Page>
  )
}
export function Lesson({
  id,
  done,
  update,
}: {
  id: number
  done: number[]
  update: (ids: number[]) => void
}) {
  const l = lessons[id]
  const finished = done.includes(id)
  return (
    <Page
      title={l.title}
      back={stages[l.stage][0]}
      to={'stage/' + l.stage}
      sub={`第 ${pad(id + 1)} 课　·　约 ${l.minutes} 分钟`}
      action={
        <a className="secondary" href="#/studio/tuner">
          <AudioLines size={16} />
          先调音
        </a>
      }
    >
      <div className="lesson-grid">
        <article className="panel">
          <h2>跟着做</h2>
          <ol>
            {l.actions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ol>
        </article>
        <article className="panel theory-note">
          <h2>{l.concept}</h2>
          <p>{l.theory}</p>
          <Quiz review={l.review} />
        </article>
      </div>
      <Player music={l.music} />
      <div className="panel finish">
        <div>
          <h3>过关自检</h3>
          <p>{l.target}</p>
        </div>
        <button
          className={finished ? 'secondary' : 'primary'}
          onClick={() => update(finished ? done.filter((n) => n !== id) : [...done, id])}
        >
          <Check size={17} />
          {finished ? '已完成 · 撤销' : '标记完成'}
        </button>
      </div>
      <div className="spread">
        {id > 0 && <a href={'#/lesson/' + (id - 1)}>上一课</a>}
        <a className="next" href={id === 29 ? '#/progress' : '#/lesson/' + (id + 1)}>
          {id === 29 ? '查看我的学习' : '下一课　' + lessons[id + 1].title}
          <ArrowRight size={17} />
        </a>
      </div>
    </Page>
  )
}
function category(music: Score) {
  if (music.chords.length >= 2) return '扫弦伴奏'
  return music.steps.some((s) => s.notes.length > 1) || music.hint.includes('分解') ? '指弹' : '单音旋律'
}
function SongList({ indices }: { indices: number[] }) {
  return (
    <div className="song-list">
      {indices.map((i) => {
        const s = songs[i]
        return (
          <a key={i} href={'#/song/' + i}>
            <img alt="" loading="lazy" src={'./images/course' + [5, 0, 2, 1, 4, 3][i % 6] + '.webp'} />
            <div>
              <strong>{s.title}</strong>
              <small>
                {category(s)}　·　{s.measures} 小节　·　{s.bpm} BPM
              </small>
            </div>
            <Play size={16} />
          </a>
        )
      })}
    </div>
  )
}
export function Songs() {
  const [filter, set] = useState('全部')
  const [search, change] = useState('')
  const fav = read<number[]>('fav', [])
  const indices = bars(songs.length).filter(
    (i) =>
      songs[i].title.includes(search.trim()) &&
      (filter === '全部' || filter === category(songs[i]) || (filter === '我的收藏' && fav.includes(i))),
  )
  return (
    <Page
      title="曲谱库"
      sub="点击谱上的数字试听，选中小节反复练习。"
      action={
        <a className="secondary" href="#/studio/compose">
          <ListMusic size={17} />
          制作伴奏
        </a>
      }
    >
      <div className="spread filters">
        <div className="inline">
          {['全部', '单音旋律', '指弹', '扫弦伴奏', '我的收藏'].map((n) => (
            <button key={n} aria-pressed={filter === n} onClick={() => set(n)}>
              {n}
            </button>
          ))}
        </div>
        <input type="search" placeholder="搜索曲名" value={search} onChange={(e) => change(e.target.value)} />
      </div>
      <SongList indices={indices} />
      {!indices.length && (
        <p>
          {filter === '我的收藏' && !fav.length
            ? '打开任意曲谱，点击收藏即可加入这里。'
            : '未找到匹配曲目，试试其他分类或曲名。'}
        </p>
      )}
    </Page>
  )
}
export function Song({ id }: { id: number }) {
  const [fav, setFav] = useSaved<number[]>('fav', [])
  const has = fav.includes(id)
  return (
    <main className="wrap page">
      <div className="spread song-head">
        <a href="#/songs">
          <Music2 size={18} />
          曲谱库 / {category(songs[id])}
        </a>
        <button aria-pressed={has} onClick={() => setFav(has ? fav.filter((n) => n !== id) : [...fav, id])}>
          <Heart size={16} fill={has ? 'currentColor' : 'none'} />
          {has ? '已收藏' : '收藏'}
        </button>
      </div>
      <Player music={songs[id]} />
      <a className="next" href={'#/song/' + ((id + 1) % songs.length)}>
        下一首　{songs[(id + 1) % songs.length].title}
        <ArrowRight size={17} />
      </a>
    </main>
  )
}
export function Theory({ focus }: { focus: number }) {
  const [group, choose] = useState(lessons[focus]?.stage ?? 0)
  return (
    <Page
      title="乐理课堂"
      sub="从琴弦上的一个音出发，理解为什么这样弹。"
      action={
        <a className="secondary" href="#/studio/ear">
          <Headphones size={17} />
          听音测试
        </a>
      }
    >
      <div className="inline filters">
        {stages.map(([name], i) => (
          <button key={name} aria-pressed={group === i} onClick={() => choose(i)}>
            {name}
          </button>
        ))}
      </div>
      <div className="topics">
        {lessons
          .filter((l) => l.stage === group)
          .sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : a.id - b.id))
          .map((l) => (
            <article key={l.id} className="panel">
              <h2>{l.concept}</h2>
              <p>{l.theory}</p>
              <Quiz review={l.review} />
              <a className="next" href={'#/lesson/' + l.id}>
                配套练习　{l.title}
                <ArrowRight size={16} />
              </a>
            </article>
          ))}
      </div>
    </Page>
  )
}
export function Progress({ done }: { done: number[] }) {
  const next = nextLesson(done)
  const dates = bars(7).map((i) => {
    const date = new Date()
    date.setDate(date.getDate() - 6 + i)
    return date
  })
  const stats = read<Record<string, number>>('stats', {})
  const times = dates.map((date) => stats[dayKey(date)] ?? 0)
  const fav = read<number[]>('fav', [])
  return (
    <Page
      title="我的学习"
      sub="进度、收藏和练习记录保存在当前浏览器。"
      action={
        <a className="primary" href={'#/lesson/' + next.id}>
          <Play size={16} /> {done.length === 30 ? '复习' : '继续学习'}　{next.title}
        </a>
      }
    >
      <div className="progress-page">
        <div className="panel">
          <h2>课程进度　{done.length} / 30</h2>
          {stages.map(([name], i) => {
            const count = done.filter((n) => lessons[n]?.stage === i).length
            return (
              <a key={name} href={'#/stage/' + i}>
                {name}
                <span className="line">
                  <i style={{ width: 20 * count + '%' }} />
                </span>
                {count}/5
              </a>
            )
          })}
        </div>
        <div className="panel">
          <h2>最近 7 天 · {Math.floor(times.reduce((s, t) => s + t, 0) / 60)} 分钟</h2>
          <div className="chart">
            {dates.map((date, i) => (
              <div key={i}>
                <small>{formatTime(times[i])}</small>
                <i style={{ height: Math.max(3, (times[i] / Math.max(...times, 60)) * 128) }} />
                <span>
                  {date.getMonth() + 1}/{date.getDate()}
                </span>
              </div>
            ))}
          </div>
          <small>按课程、乐理、工具与谱页的前台活跃时间估算。</small>
        </div>
      </div>
      <Section title="收藏的曲谱" link="曲谱库" to="songs" />
      {fav.length ? <SongList indices={fav} /> : <p>打开曲谱，点击爱心收藏想练的曲子。</p>}
    </Page>
  )
}
