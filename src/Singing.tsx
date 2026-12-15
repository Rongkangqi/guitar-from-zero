import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Settings2, X } from 'lucide-react'
import { useSaved } from './common.tsx'
import { alignLyrics, findLyrics, parseLyrics, starterText, verseLyrics, type Cue } from './lyrics.ts'
import type { Part } from './fingerstyle.ts'
import type { Track } from './library.ts'

type Match = { text: string; simplified: string; id: number }
const session = new Map<number, Match>()
const none: Cue[] = []
export function useSinging(track: Track, part?: Part) {
  const [custom, setCustom] = useSaved('vocal-' + track.id, '')
  const [shift, adjust] = useSaved('timing-' + track.id, 0)
  const [visible, show] = useSaved('lyrics-on', true)
  const [simple, simplify] = useSaved('simple-lyrics', true)
  const [verse, setVerse] = useState(0)
  const [remote, setRemote] = useState(session.get(track.id))
  const [notice, setNotice] = useState('')
  const [attempt, retry] = useState(0)
  const pop = !!part?.grid
  useEffect(() => {
    if (!part || !pop || custom || remote || !visible) return
    let stopped = false
    const abort = new AbortController()
    const timeout = setTimeout(() => abort.abort(), 12000)
    setNotice('正在匹配歌词…')
    findLyrics(track, part, abort.signal)
      .then((item) => {
        if (stopped) return
        if (item) {
          session.set(track.id, item)
          setRemote(item)
          setNotice('')
        } else setNotice('暂未匹配到歌词')
      })
      .catch((err) => {
        if (!stopped) setNotice(err.message?.startsWith('歌词服务') ? err.message : '歌词暂时加载失败')
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      stopped = true
      clearTimeout(timeout)
      abort.abort()
    }
  }, [track, part, pop, custom, remote, attempt, visible])
  const source = custom
    ? '我的歌词'
    : remote
      ? 'LRCLIB'
      : part?.verses?.length
        ? '原谱歌词'
        : starterText[track.id]
          ? [1, 3, 4, 5, 6].includes(track.id)
            ? '童谣歌词'
            : '拾弦练唱词'
          : ''
  const text = custom || (simple ? remote?.simplified : remote?.text) || starterText[track.id] || ''
  const cues = useMemo(() => {
    if (!part || !visible) return none
    const original = text
      ? alignLyrics(track, part, parseLyrics(text), !!remote && !custom)
      : verseLyrics(track, part, verse)
    const end = track.measures * track.beats * 4
    return original
      .map((c) => ({ ...c, at: c.at + shift, until: c.until + shift }))
      .filter((c) => c.at >= 0 && c.at < end)
  }, [track, part, text, verse, shift, visible, remote, custom])
  return {
    cues,
    shift,
    adjust,
    verse,
    setVerse,
    verses: part?.verses?.length ?? 0,
    visible,
    show,
    source,
    simple,
    simplify,
    custom,
    pop,
    notice: pop && !custom ? notice : '',
    remote,
    refresh: () => {
      session.delete(track.id)
      setRemote(undefined)
      show(true)
      retry((x) => x + 1)
    },
    useText: (v: string) => {
      setCustom(v)
      adjust(0)
      show(true)
      setVerse(0)
    },
  }
}

export type Singing = ReturnType<typeof useSinging>

function Settings({ sing, close }: { sing: Singing; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, edit] = useState(sing.custom)
  const [error, fail] = useState('')
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className="sing-settings"
      aria-label="歌词设置"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <div className="spread">
          <h2>弹唱歌词</h2>
          <button className="icon" aria-label="关闭歌词设置" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="inline">
          <button aria-pressed={sing.visible} onClick={() => sing.show(!sing.visible)}>
            {sing.visible ? '隐藏歌词' : '显示歌词'}
          </button>
          {!sing.custom && sing.verses > 1 && (
            <select aria-label="歌词段落" value={sing.verse} onChange={(e) => sing.setVerse(+e.target.value)}>
              {Array.from({ length: sing.verses }, (_, i) => (
                <option value={i} key={i}>
                  第 {i + 1} 段
                </option>
              ))}
            </select>
          )}
          {sing.pop && !sing.custom && <button onClick={sing.refresh}>重新匹配</button>}
          {sing.remote && !sing.custom && sing.remote.simplified !== sing.remote.text && (
            <button aria-pressed={sing.simple} onClick={() => sing.simplify(!sing.simple)}>
              简体歌词
            </button>
          )}
        </div>
        <p>
          {sing.remote && !sing.custom ? (
            <>
              来自{' '}
              <a target="_blank" rel="noreferrer" href={'https://lrclib.net/api/get/' + sing.remote.id}>
                LRCLIB ↗
              </a>
              ，根据旋律估算每个字的落点。不同录音的前奏和重复段可能有差异。
            </>
          ) : (
            sing.notice || sing.source || '这份原谱没有唱词，可以添加自己的版本。'
          )}
        </p>
        <h3>歌词对拍</h3>
        <div className="inline">
          <button onClick={() => sing.adjust(Math.max(-128, sing.shift - 1))}>提前 ¼ 拍</button>
          <strong>
            {sing.shift > 0 ? '+' : ''}
            {sing.shift / 4} 拍
          </strong>
          <button onClick={() => sing.adjust(Math.min(128, sing.shift + 1))}>延后 ¼ 拍</button>
          <button onClick={() => sing.adjust(0)}>复位</button>
        </div>
        <h3>添加自己的歌词</h3>
        <p>
          可粘贴逐行文本，或导入带时间的
          LRC。纯文本从旋律首音开始，按一个汉字一个音排列。自填歌词仅保存在当前浏览器。
        </p>
        <textarea
          aria-label="我的歌词"
          value={draft}
          maxLength={40000}
          onChange={(e) => {
            edit(e.target.value)
            fail('')
          }}
          placeholder={'每行一句，或带时间戳\n[00:12.50]第一句'}
        />
        <input
          aria-label="选择歌词文件"
          type="file"
          accept=".lrc,.txt,text/plain"
          onChange={async (e) => {
            const file = e.currentTarget.files?.[0]
            if (!file) return
            if (file.size > 100000) return fail('请选择 100 KB 以内的歌词文件。')
            try {
              edit(await file.text())
              fail('')
            } catch {
              fail('读取失败，请改为粘贴歌词。')
            }
          }}
        />
        {error && <p role="alert">{error}</p>}
        <div className="inline">
          <button
            className="primary"
            onClick={() => {
              if (!parseLyrics(draft).length) return fail('没有读到可唱的文字。')
              sing.useText(draft.trim())
              close()
            }}
          >
            保存到本机
          </button>
          {sing.custom && (
            <button
              onClick={() => {
                sing.useText('')
                close()
              }}
            >
              清除自填歌词
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

type RibbonProps = {
  sing: Singing
  bar: number
  now: number
  start: number
  end: number
  seek: (at: number) => void
  locked: boolean
}
export function SingRibbon({ sing, bar, now, start, end, seek, locked }: RibbonProps) {
  const [settings, open] = useState(false)
  const cues = useMemo(() => sing.cues.filter((c) => c.at >= start && c.at < end), [sing.cues, start, end])
  const focus = cues.find((c) => c.until > now)
  const coming = focus && now < focus.at
  const line = focus ? cues.filter((c) => c.line === focus.line) : []
  const first = line[0]
  const next = focus && cues.find((c) => c.line > focus.line)
  const fallback = !sing.visible
    ? '显示歌词'
    : sing.notice || (sing.cues.length ? '这段没有唱词' : sing.pop ? '添加歌词' : '原谱未标歌词 · 可自行添加')
  const barNum = first ? Math.floor(first.at / bar) + 1 : 0
  const beatNum = first ? Math.floor((first.at % bar) / 4) + 1 : 0
  const wait = first ? (first.at - now) / 4 : 0
  return (
    <div className="sing-ribbon">
      <button
        className="sing-open"
        title="切换歌词、校准或导入"
        aria-label="歌词设置"
        onClick={() => open(true)}
      >
        <Settings2 size={15} />
        歌词
      </button>
      {first ? (
        <div className="sing-line">
          <button
            className="sing-current"
            onClick={() => seek(first.at)}
            disabled={locked}
            title="回到这句开头"
          >
            {coming && now < first.at && (
              <small>
                {wait <= 4
                  ? `还有 ${wait} 拍${now < cues[0].at ? '起唱' : '接唱'}`
                  : `${now < cues[0].at ? '起唱' : '接唱'} · 第 ${barNum} 小节第 ${beatNum} 拍${['', '后 ¼ 拍', '后半拍', '后 ¾ 拍'][first.at % 4]}`}
              </small>
            )}
            <span>
              {line.map((c) => (
                <span className={c.at <= now && c.until > now ? 'sing-active' : ''} key={c.at}>
                  {c.word}
                  {/[a-z]$/i.test(c.word) ? ' ' : ''}
                </span>
              ))}
            </span>
          </button>
          {next && (
            <button
              className="sing-next"
              aria-label="跳到下一句"
              onClick={() => seek(next.at)}
              disabled={locked}
            >
              <ChevronRight size={16} />
              <span>
                {cues
                  .filter((c) => c.line === next.line)
                  .map((c) => c.word + (/[a-z]$/i.test(c.word) ? ' ' : ''))
                  .join('')}
              </span>
            </button>
          )}
        </div>
      ) : (
        <button
          className="sing-empty"
          onClick={() => (cues.length ? seek(cues[0].at) : !sing.visible ? sing.show(true) : open(true))}
          disabled={locked}
        >
          {cues.length ? '唱段结束 · 回到第一句' : fallback}
        </button>
      )}
      {settings && <Settings sing={sing} close={() => open(false)} />}
    </div>
  )
}
