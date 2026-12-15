import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChartNoAxesColumn, ChevronRight, Menu, Search, X } from 'lucide-react'
import { lessons, stages } from './course.ts'
import { catalog, keywords, tracks } from './library.ts'
import { Song, Songs } from './LibraryView.tsx'
import { dayKey, Page, read, save, useSaved } from './common.tsx'
import { Home, Lesson, Progress, Stage, StageCards, Theory } from './Home.tsx'
import { Studio, tools } from './Tools.tsx'
import { InstrumentSelect } from './InstrumentSelect.tsx'
import './style.css'
import './practice.css'
import './responsive.css'
import './library.css'
import './paper.css'
import './singing.css'
import './instrument.css'

const links = [
  ['', '首页'],
  ['path', '学习路径'],
  ['studio', '练习室'],
  ['theory', '乐理课堂'],
  ['songs', '曲谱库'],
]
const entries = [
  ...tools.map((t) => [t.name, '工具', 'studio/' + t.id, t.sub]),
  ...lessons.map((l) => [l.title, '课程', 'lesson/' + l.id, l.actions.join('') + l.music.title]),
  ...lessons.map((l) => [l.concept, '乐理', 'theory/' + l.id, l.theory]),
  ...catalog.map((s) => [s.title + ' · ' + s.artist, '曲谱', 'song/' + s.id, keywords(s)]),
]
function SearchBox({ close }: { close: () => void }) {
  const [term, change] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const matches = term.trim()
    ? entries
        .filter(([name, , , sub]) =>
          term
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .every((part) => (name + sub).toLowerCase().includes(part)),
        )
        .slice(0, 60)
    : entries.slice(0, 7)
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <div className="search-box">
          <Search size={20} />
          <input
            autoFocus
            value={term}
            placeholder="搜索课程、曲谱、乐理和工具"
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length) {
                location.hash = '/' + matches[0][2]
                close()
              }
            }}
          />
          <button aria-label="关闭搜索" className="icon" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="results rows">
          {matches.map(([title, kind, to]) => (
            <a key={to} href={'#/' + to} onClick={close}>
              <small>{kind}</small>
              {title}
              <ChevronRight size={16} />
            </a>
          ))}
          {!matches.length && <p>没有匹配的内容，试试“和弦”或“指板”。</p>}
        </div>
      </div>
    </dialog>
  )
}
function Header({ section }: { section: string }) {
  const [search, show] = useState(false)
  const [open, toggle] = useState(false)
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggle(false)
        show(true)
      }
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])
  return (
    <header>
      <div className="wrap">
        <a className="brand" href="#/" onClick={() => toggle(false)}>
          <img src="./pick.svg" alt="" />
          拾弦<span>GuitarLab</span>
        </a>
        <nav className={open ? 'open' : ''}>
          {links.map(([to, label]) => (
            <a
              href={'#/' + to}
              className={section === to ? 'here' : ''}
              key={to}
              onClick={() => toggle(false)}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="head-right">
          {['', 'studio', 'theory'].includes(section) && <InstrumentSelect />}
          <button
            className="icon"
            aria-label="搜索"
            title="搜索 Ctrl + K"
            onClick={() => {
              toggle(false)
              show(true)
            }}
          >
            <Search size={21} />
          </button>
          <a
            className={'my ' + (section === 'progress' ? 'here' : '')}
            href="#/progress"
            onClick={() => toggle(false)}
          >
            <ChartNoAxesColumn size={19} strokeWidth={2.5} />
            我的学习
          </a>
          <button
            className="icon menu"
            aria-label="导航菜单"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {search && <SearchBox close={() => show(false)} />}
      </div>
    </header>
  )
}
function trackTime() {
  let active = Date.now()
  const refresh = () => {
    active = Date.now()
  }
  const events = ['pointerdown', 'keydown', 'scroll', 'visibilitychange', 'hashchange']
  events.forEach((name) => window.addEventListener(name, refresh))
  const interval = window.setInterval(() => {
    if (
      document.hidden ||
      Date.now() - active > 120000 ||
      !/^#\/(lesson\/|studio\/|song\/|theory)/.test(location.hash)
    )
      return
    const stats = read<Record<string, number>>('stats', {})
    const today = dayKey()
    stats[today] = (stats[today] ?? 0) + 5
    save('stats', stats)
  }, 5000)
  return () => {
    clearInterval(interval)
    events.forEach((name) => window.removeEventListener(name, refresh))
  }
}
function App() {
  const [route, set] = useState(location.hash)
  const [done, update] = useSaved<number[]>('done', [])
  const [temp, setTemp] = useState(false)
  useEffect(trackTime, [])
  useEffect(() => {
    const go = () => {
      window.scrollTo(0, 0)
      set(location.hash)
    }
    const fail = () => setTemp(true)
    window.addEventListener('hashchange', go)
    window.addEventListener('storage-failed', fail)
    return () => {
      window.removeEventListener('hashchange', go)
      window.removeEventListener('storage-failed', fail)
    }
  }, [])
  const [area = '', arg = ''] = route.replace(/^#\/?/, '').split('/')
  const id = /^\d+$/.test(arg) ? +arg : -1
  let page,
    section = area
  switch (area) {
    case 'path':
      page = (
        <Page title="学习路径" sub="6 个阶段 · 30 节课，每节都配有乐理、跟弹谱与自检。">
          <StageCards done={done} />
        </Page>
      )
      break
    case 'stage':
      section = 'path'
      if (stages[id]) page = <Stage id={id} done={done} />
      break
    case 'lesson':
      section = 'path'
      if (lessons[id]) page = <Lesson id={id} done={done} update={update} />
      break
    case 'studio':
      page = <Studio id={arg} />
      break
    case 'songs':
      page = <Songs />
      break
    case 'song':
      section = 'songs'
      if (tracks.has(id)) page = <Song id={id} />
      break
    case 'theory':
      page = <Theory focus={id} />
      break
    case 'progress':
      page = <Progress done={done} />
      break
    default:
      section = ''
      page = <Home done={done} />
  }
  useEffect(() => {
    const name =
      area === 'song'
        ? tracks.get(id)?.title
        : document.querySelector('main h1,main .player-title h2')?.textContent
    document.title = section && name ? name + ' · 拾弦 GuitarLab' : '拾弦 GuitarLab · 从零开始学吉他'
  }, [route, section])
  return (
    <>
      <Header section={section} key={route} />
      {temp && <div className="warning">浏览器存储不可用，本次进度无法持久保存。</div>}
      <div key={'page' + route}>
        {page ?? (
          <Page title="没有找到这个练习">
            <a href="#/path">返回学习路径</a>
          </Page>
        )}
      </div>
      <footer className="wrap">
        <span>拾弦 GuitarLab</span>
        <a href="https://github.com/Rongkangqi/guitar-from-zero" target="_blank" rel="noreferrer">
          GitHub ↗
        </a>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
