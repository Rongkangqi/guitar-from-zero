import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  ListMusic,
  Music2,
  Play,
  Search,
  Shuffle,
} from 'lucide-react'
import { Page, read, useSaved } from './common.tsx'
import { Player } from './Player.tsx'
import { useSinging } from './Singing.tsx'
import { catalog, matchTrack, styleOf, styles, tracks, type Track } from './library.ts'
import { edition, localData, type Part, type SongData } from './fingerstyle.ts'
import { levels } from './training.ts'

const groups = import.meta.glob<Record<string, string>>('./scores/*.json', { import: 'default' })
const voices = import.meta.glob<Record<string, Part>>('./parts/*.json', { import: 'default' })
const pageSize = 18
const colors = ['#e89655', '#578f82', '#8392cd', '#a780af', '#ca7669', '#657fa6', '#b79864']
const genres = ['全部', '民谣', '流行', '经典', '我的收藏']
const initial = { genre: '全部', search: '', style: '', level: '', chord: '', page: 1 }
let lastFilters = initial

export function SongList({ indices }: { indices: number[] }) {
  return (
    <div className="song-list">
      {indices.map((id) => {
        const song = tracks.get(id)
        if (!song) return null
        return (
          <a key={id} href={'#/song/' + id}>
            {id < 1000 ? (
              <img alt="" loading="lazy" src={'./images/course' + [5, 0, 2, 1, 4, 3][id % 6] + '.webp'} />
            ) : (
              <div className="album" style={{ color: colors[(id * 5) % colors.length] }}>
                <Disc3 size={48} strokeWidth={1.1} />
              </div>
            )}
            <div className="song-name">
              <strong>{song.title}</strong>
              <small>
                {song.artist} · {song.genre} · {styleOf(song)}
              </small>
              <small>
                {levels[song.level]}　{song.measures} 小节　{song.bpm} BPM
              </small>
            </div>
            <Play size={16} />
          </a>
        )
      })}
    </div>
  )
}
const allChords = [...new Set(catalog.flatMap((s) => s.chords ?? []))].sort()
function filterLibrary(options: typeof initial, favorites: number[]) {
  const { genre, style, level, chord, search } = options
  return catalog.filter((s) => {
    if (genre === '我的收藏' ? !favorites.includes(s.id) : genre !== '全部' && s.genre !== genre) return false
    if (style && !styles(s).includes(style)) return false
    if (level && levels[s.level] !== level) return false
    if (chord && !s.chords?.includes(chord)) return false
    return !search.trim() || matchTrack(s, search)
  })
}

export function Songs() {
  const [options, set] = useState(lastFilters)
  const fav = read<number[]>('fav', [])
  const result = filterLibrary(options, fav)
  const top = useRef<HTMLDivElement>(null)
  const pages = Math.max(1, Math.ceil(result.length / pageSize))
  const current = Math.min(pages, options.page)
  const offset = (current - 1) * pageSize
  function apply(change: Partial<typeof initial>) {
    lastFilters = { ...options, page: 1, ...change }
    set(lastFilters)
  }
  function page(n: number) {
    apply({ page: n })
    top.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <Page
      title="曲谱库"
      sub={`${catalog.length.toLocaleString('zh-CN')} 首曲子，打开即可读指弹六线谱，也可以单练旋律。`}
      action={
        <div className="inline">
          <button
            disabled={!result.length}
            onClick={() => {
              location.hash = '/song/' + result[Math.floor(Math.random() * result.length)].id
            }}
          >
            <Shuffle size={16} />
            随机练一首
          </button>
          <a className="secondary" href="#/studio/compose">
            <ListMusic size={17} />
            制作伴奏
          </a>
        </div>
      }
    >
      <div className="library-controls" ref={top}>
        <div className="spread">
          <div className="inline genres">
            {genres.map((g) => (
              <button
                key={g}
                aria-label={g}
                aria-pressed={options.genre === g}
                onClick={() => apply({ genre: g })}
              >
                {g}
                {g === '我的收藏' && !!fav.length && ' ' + fav.length}
              </button>
            ))}
          </div>
          <label className="library-query">
            <Search size={17} />
            <input
              type="search"
              value={options.search}
              placeholder="搜索曲名、歌手或作曲家"
              onChange={(e) => apply({ search: e.target.value })}
            />
          </label>
        </div>
        <div className="inline library-select">
          <select aria-label="难度" value={options.level} onChange={(e) => apply({ level: e.target.value })}>
            <option value="">全部难度</option>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
          <select
            aria-label="演奏方式"
            value={options.style}
            onChange={(e) => apply({ style: e.target.value })}
          >
            <option value="">演奏方式</option>
            {['指弹', '单音旋律', '分解和弦', '扫弦伴奏'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
          <select
            aria-label="包含和弦"
            value={options.chord}
            onChange={(e) => apply({ chord: e.target.value })}
          >
            <option value="">包含和弦</option>
            {allChords.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button onClick={() => apply(initial)}>重置</button>
          <small role="status">{result.length} 份曲谱</small>
        </div>
      </div>
      <SongList indices={result.slice(offset, offset + pageSize).map((s) => s.id)} />
      {!result.length && (
        <p>
          {options.genre === '我的收藏' && !fav.length
            ? '打开曲谱点爱心，就能在这里找到它。'
            : '没有匹配的曲谱。试试重置筛选，或只输入歌手名。'}
        </p>
      )}
      {pages > 1 && (
        <div className="inline center pagination">
          <button disabled={current === 1} onClick={() => page(current - 1)}>
            <ChevronLeft size={16} />
            上一页
          </button>
          <select aria-label="跳到指定页" value={current} onChange={(e) => page(+e.target.value)}>
            {Array.from({ length: pages }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} / {pages}
              </option>
            ))}
          </select>
          <button disabled={current === pages} onClick={() => page(current + 1)}>
            下一页
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      <details className="sources">
        <summary>曲谱来源与改编说明</summary>
        <p>
          华语歌曲取自 Music X Lab 的 POP909 旋律、间奏、节拍与和弦数据。传统曲目选自 David Berger 与 Chuck
          Israels 的 The Public Domain Song
          Anthology。指弹练习版由程序简化旋律并编配低音，速度和难度为练习建议。
          启用歌词时，浏览器会用曲名和歌手向 LRCLIB 查询华语歌词，匹配结果和自动对字可能有误差。
          <a href="./credits.txt" target="_blank" rel="noreferrer">
            {' '}
            查看来源与许可 ↗
          </a>
        </p>
      </details>
    </Page>
  )
}

function DownloadedScore({ track }: { track: Track }) {
  const local = track.id < 1000
  const [data, show] = useState<SongData | null>(() => (local ? localData(track) : null))
  const [error, fail] = useState(false)
  const [retry, tryAgain] = useState(0)
  const [passage, excerpt] = useState(false)
  const modes = styles(track)
  const [mode, pick] = useState(modes.includes(lastFilters.style) ? lastFilters.style : '指弹')
  const isPop = track.capo !== undefined
  const singing = useSinging(track, data?.part)
  useEffect(() => {
    if (local) return
    let active = true
    fail(false)
    const name = Math.floor(track.id / 100) + '.json'
    Promise.all([groups['./scores/' + name](), voices['./parts/' + name]()])
      .then(([tabs, parts]) => {
        if (!tabs[track.id] || !parts[track.id]) throw Error('没有这首曲谱')
        if (active) show({ tab: tabs[track.id], part: parts[track.id] })
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [track.id, retry, local])
  const version = useMemo(
    () => (data ? edition(track, data, mode, passage) : null),
    [track, data, passage, mode],
  )
  if (error)
    return (
      <div className="panel">
        曲谱加载失败，请检查网络。 <button onClick={() => tryAgain((n) => n + 1)}>重试</button>
      </div>
    )
  if (!version) return <p role="status">正在读取《{track.title}》的谱面…</p>
  const link = isPop
    ? 'https://github.com/music-x-lab/POP909-Dataset/tree/master/POP909/' +
      String(track.id - 1000).padStart(3, '0')
    : 'https://dataverse.lib.virginia.edu/file.xhtml?fileId=' + track.id
  return (
    <>
      <div className="spread score-options">
        <div>
          <strong>{track.artist}</strong>
          {track.alias && ' · ' + track.alias}　{levels[track.level]}
        </div>
        <div className="inline">
          {modes.map((name) => (
            <button key={name} onClick={() => pick(name)} aria-pressed={mode === name}>
              {name === '指弹' ? '指弹独奏' : name === '扫弦伴奏' && isPop ? '逐拍下扫' : name}
            </button>
          ))}
          {isPop && (
            <button onClick={() => excerpt(!passage)} aria-pressed={passage}>
              {passage ? '返回全曲' : '练习片段'}
            </button>
          )}
        </div>
      </div>
      <Player key={Number(passage) + mode} {...version} singing={track.instrumental ? undefined : singing} />
      {singing.source && singing.visible && (
        <p className="sources">
          歌词 · {singing.source}
          {singing.remote && !singing.custom && (
            <>
              　
              <a href="https://lrclib.net/" target="_blank" rel="noreferrer">
                查看来源 ↗
              </a>
              　字位按旋律估算，可在「歌词」里微调。
            </>
          )}
        </p>
      )}
      {!local && (
        <p className="sources">
          {isPop
            ? '根据旋律、间奏和和弦标注自动编配的练习版。音区、节奏、低音与和声经过简化，可能与录音有差异。'
            : '根据原谱第一声部和和声记号自动改编，省略反复、装饰音与部分短音。'}
          <a href={link} target="_blank" rel="noreferrer">
            {' '}
            {isPop ? 'POP909 数据' : '曲集原谱'} ↗
          </a>
          　
          <a href="./credits.txt" target="_blank" rel="noreferrer">
            署名与许可 ↗
          </a>
        </p>
      )}
    </>
  )
}

export function Song({ id }: { id: number }) {
  const [fav, setFav] = useSaved<number[]>('fav', [])
  const has = fav.includes(id)
  const track = tracks.get(id)!
  const filtered = filterLibrary(lastFilters, fav)
  const choices = filtered.length > 1 && filtered.some((t) => t.id === id) ? filtered : catalog
  const next = choices[(choices.findIndex((t) => t.id === id) + 1) % choices.length]
  return (
    <main className="wrap page">
      <div className="spread song-head">
        <a href="#/songs">
          <Music2 size={18} /> 曲谱库 / {track.genre}
        </a>
        <button aria-pressed={has} onClick={() => setFav(has ? fav.filter((n) => n !== id) : [...fav, id])}>
          <Heart size={16} fill={has ? 'currentColor' : 'none'} />
          {has ? '已收藏' : '收藏'}
        </button>
      </div>
      <DownloadedScore key={id} track={track} />
      <a className="next" href={'#/song/' + next.id}>
        下一首　{next.title}
        <ArrowRight size={17} />
      </a>
    </main>
  )
}
