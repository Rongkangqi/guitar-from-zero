"""Build static guitar practice files from POP909 annotations and UVA PDSA MusicXML."""

import argparse
from bisect import bisect_right
from collections import Counter, defaultdict
from hashlib import md5
from io import BytesIO
import json
from pathlib import Path
import re
from statistics import median
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import openpyxl
import mido

ROOT = Path(__file__).resolve().parents[1]
PITCHES = "C C# D Eb E F F# G Ab A Bb B".split()
OPEN = "C G D E A Am Dm Em G7 A7 E7 D7 Fmaj7 Am7 Em7 Cmaj7".split()
TUNING = [40, 45, 50, 55, 59, 64]
FOLK = set(
    """一个人的北京 二十岁的某一天 传奇 借 假如爱有天意 像我这样的人 像风一样自由 儿歌 光 光阴的故事
关于郑州的记忆 南山南 安和桥 宝贝 少年锦时 平凡之路 异乡人 当你老了 恋曲1990 成都 故乡 旅行 旅行的意义
春风十里 曾经的你 消愁 父亲写的散文诗 生如夏花 白桦林 盛夏 童年 莉莉安 蓝莲花 贝加尔湖畔 远在北方孤独的鬼 阿刁
风吹麦浪 在那遥远的地方 同桌的你 橄榄树 斑马斑马 董小姐 理想 三十岁的女人 画 城市山林 玫瑰 虎口脱险 奇妙能力歌 南方姑娘""".split()
)
OLDIES = set(
    """月亮代表我的心 甜蜜蜜 后来 漫步人生路 海阔天空 吻别 朋友 红豆 追梦人 偏偏喜欢你 光辉岁月 爱的代价
似水流年 千千阙歌 我只在乎你 酒干倘卖无 东方之珠 凡人歌 昨夜星辰 一生所爱 一生何求 真的爱你 小城故事
飘雪 你的样子 爱如潮水 一路上有你 同一首歌 上海滩 祝福 铁血丹心 恰似你的温柔 我愿意 沧海一声笑""".split()
)

# Anthology file names in the deposited 2020 ZIP determine these editorial labels.
TRANSLATIONS = {
    1: "与我同在",
    2: "齐来崇拜",
    11: "所有漂亮的小马",
    13: "珍重再见",
    14: "云雀",
    15: "奇异恩典",
    17: "美丽的美利坚",
    19: "天使歌唱在高天",
    20: "安妮·劳丽",
    23: "阿肯色旅行者",
    26: "友谊地久天长",
    28: "奥拉·李",
    30: "圣母颂",
    31: "远远在马槽里",
    38: "美丽的梦中人",
    41: "比利男孩",
    42: "吹倒那个人",
    45: "水牛城姑娘",
    50: "康城赛马",
    51: "无心的爱",
    53: "钟声颂歌",
    56: "查尔斯顿",
    57: "芝加哥",
    60: "重归苏莲托",
    61: "穿过麦田",
    62: "乡村花园",
    63: "摇篮曲",
    64: "黛西之歌",
    67: "黑眼睛",
    70: "装饰大厅",
    71: "深河",
    75: "在河边",
    77: "山谷里",
    78: "小星星之歌",
    81: "第一个圣诞",
    90: "缆车之歌",
    95: "摩西，下去吧",
    97: "金银圆舞曲",
    101: "晚安，女士们",
    104: "绿袖子",
    117: "牧场上的家",
    120: "幽默曲",
    149: "我在铁路上工作",
    156: "金发的珍妮",
    158: "约翰·亨利",
    160: "普世欢腾",
    163: "蟑螂之歌",
    164: "马赛曲",
    165: "鸽子",
    173: "洛蒙德湖",
    174: "伦敦桥要塌了",
    175: "伦敦德里小调",
    192: "风流寡妇圆舞曲",
    197: "我的邦妮",
    201: "一朵红红的玫瑰",
    204: "我的肯塔基故乡",
    206: "更近我主",
    215: "亲爱的克莱门汀",
    218: "故乡的亲人",
    220: "老麦克唐纳有个农场",
    226: "我的太阳",
    227: "圣诞树",
    231: "玩具兵进行曲",
    236: "威风堂堂进行曲",
    243: "红河谷",
    245: "摇啊摇，小宝贝",
    250: "划小船",
    253: "桑塔露琪亚",
    255: "斯卡布罗集市",
    260: "她将绕过那座山",
    261: "雪兰多",
    266: "平安夜",
    268: "简单的礼物",
    270: "睡美人圆舞曲",
    277: "印度之歌",
    278: "伏尔加船夫曲",
    282: "圣路易斯蓝调",
    289: "轻轻摇，甜蜜的马车",
    291: "带我去看棒球赛",
    300: "雀鸟",
    301: "老虎拉格",
    306: "致野玫瑰",
    311: "稻草堆里的火鸡",
    313: "圣诞十二日",
    318: "丛林流浪",
    322: "漂泊的旅人",
    324: "祝你圣诞快乐",
    331: "圣徒进行曲",
    340: "扬基歌",
    342: "得克萨斯的黄玫瑰",
}
FOLK_SONGS = {
    13,
    20,
    23,
    26,
    28,
    38,
    42,
    45,
    50,
    54,
    55,
    60,
    62,
    67,
    69,
    83,
    88,
    92,
    117,
    128,
    140,
    156,
    165,
    171,
    179,
    205,
    218,
    220,
    235,
    245,
    250,
    253,
    264,
    268,
    283,
    286,
    298,
    318,
    329,
    342,
}
CHINESE_ARTISTS = {
    30: "舒伯特",
    63: "勃拉姆斯",
    120: "德沃夏克",
    236: "埃尔加",
    270: "柴可夫斯基",
    277: "里姆斯基-科萨科夫",
    306: "麦克道威尔",
}


def guitar_chord(label, capo):
    if label == "N":
        return "."
    pitch, kind = label.split(":")
    root = PITCHES[(PITCHES.index(pitch) - capo) % 12]
    kind = kind.split("/")[0]
    extra = {"7": "7", "min7": "m7", "maj7": "maj7", "sus4": "sus4", "sus2": "sus2"}.get(kind)
    if extra and root + extra in OPEN + ["Amaj7", "Dmaj7", "B7", "Asus2", "Asus4", "Dsus2", "Dsus4"]:
        return root + extra
    if kind.startswith(("min", "dim", "hdim")):
        return root + "m"
    return root


def choose_capo(labels):
    counts = Counter(labels)

    def difficulty(capo):
        effort = 0
        for label, n in counts.items():
            chord = guitar_chord(label, capo)
            if chord in OPEN or chord == ".":
                continue
            effort += n * (
                1
                if chord in ["F", "Bm", "B7", "Asus2", "Asus4", "Dsus2", "Dsus4", "Dmaj7", "Amaj7"]
                else 2.5
            )
        return effort + len(labels) * capo * 0.012

    return min(range(8), key=difficulty)


def encode_lead(slots):
    """Keep pitch class, preferring whole phrases in one octave on strings 1-3."""
    notes = [(i, n) for i, n in enumerate(slots) if isinstance(n, int)]
    assert notes
    # Choose octave changes at breaks, avoiding leaps within a melodic phrase.
    prev = {}
    trace = []
    for k, (i, note) in enumerate(notes):
        costs, parents = {}, {}
        for p in range(55 + (note - 55) % 12, 72, 12):
            cost = abs(62 - p) * .09 + max(0, p - 68) * .65
            if k:
                j, last = notes[k - 1]
                gap = (i - j > 6 or "." in slots[j + 1:i])
                options = [(c + (0.9 if gap else 7) * (p - note != q - last)
                            + max(0, abs(p - q) - 7) * .48
                            + max(0, abs(max(p, 64) - max(q, 64)) - 4) * .8, q)
                           for q, c in prev.items()]
                extra, parents[p] = min(options)
                cost += extra
            costs[p] = cost
        trace.append(parents)
        prev = costs
    pitch = min(prev, key=prev.get)
    for (i, _), parents in zip(reversed(notes), reversed(trace)):
        slots[i] = chr(65 + pitch - 55)
        pitch = parents.get(pitch)
    return "".join(slots)


def pop_lead(raw, times, offset, length, capo):
    midi = mido.MidiFile(file=BytesIO(raw))
    tracks = [midi.tracks[0]]
    for track in midi.tracks[1:]:
        if track.name not in ("MELODY", "BRIDGE"):
            continue
        for msg in track:
            if msg.type in ("note_on", "note_off"):
                msg.channel = int(track.name == "BRIDGE")
        tracks.append(track)

    def slot(sec):
        i = min(len(times) - 2, max(0, bisect_right(times, sec) - 1))
        fraction = (sec - times[i]) / (times[i + 1] - times[i])
        return round((i + offset + fraction) * 4)

    tempo, seconds = 500000, 0
    active, notes = {}, []
    for event in mido.merge_tracks(tracks):
        seconds += mido.tick2second(event.time, midi.ticks_per_beat, tempo)
        if event.type == "set_tempo":
            tempo = event.tempo
        if event.type not in ("note_on", "note_off"):
            continue
        key = event.channel, event.note
        if event.type == "note_on" and event.velocity:
            active[key] = slot(seconds)
        elif key in active:
            a = active.pop(key)
            b = slot(seconds)
            if 0 <= a < length and b > a:
                notes.append((event.channel, a, -b, -event.note))
    # The lead takes priority. Use the bridge only in instrumental gaps.
    result = ["."] * length
    intro = None
    vocals = None
    for channel, a, neg_end, neg_note in sorted(notes):
        if channel == 0 and intro is None:
            intro = a
        if channel:
            if vocals is None:
                vocals = result.copy()
            if any(v != "." for v in vocals[max(0, a-3):a+4]):
                continue
        if isinstance(result[a], int):
            continue
        result[a] = -neg_note - capo
        for j in range(a + 1, min(-neg_end, length)):
            if isinstance(result[j], int):
                break
            result[j] = "-"
    # Avoid a single sixteenth rest from a slightly early note-off.
    for i in range(1, length - 1):
        if result[i] == "." and result[i - 1] != "." and isinstance(result[i + 1], int):
            result[i] = "-"
    vocal = sorted({a for channel, a, _, _ in notes if channel == 0})
    return encode_lead(result), intro or 0, vocal


def pop_entries(archive):
    book = openpyxl.load_workbook(BytesIO(archive.read("POP909/index.xlsx")), read_only=True)
    for number, name, artist, _, meter, _ in list(book.active.values)[1:]:
        number = str(number).zfill(3)
        title = re.sub("【消音版】", "", name).strip()
        artist = str(artist).replace("民谣 ", "").strip()

        def rows(stem):
            raw = archive.read("POP909/" + number + "/" + stem + ".txt").decode("utf8")
            return [line.split() for line in raw.splitlines() if line.strip()]

        pulses = rows("beat_midi")
        events = rows("chord_midi")
        times = [float(p[0]) for p in pulses]
        changes = [float(row[0]) for row in events]
        delays = [b - a for a, b in zip(times, times[1:])]
        period = median(delays)
        # Downbeat labels can be irregular. Use the dominant phase of the beat grid.
        accents = [i for i, row in enumerate(pulses) if float(row[2]) == 1]
        intervals = Counter(b - a for a, b in zip(accents, accents[1:]))
        spacing = intervals.most_common(1)[0][0] if intervals else int(meter)
        beats = 3 if spacing in (3, 6) else 4
        phase = Counter(i % beats for i in accents).most_common(1)[0][0] if accents else 0
        offset = (beats - phase) % beats
        labels = ["N"] * offset
        for t in times:
            j = bisect_right(changes, t + period * 0.35) - 1
            labels.append(events[j][2] if j >= 0 and t < float(events[j][1]) else "N")
        labels.extend(["N"] * ((-len(labels)) % beats))
        while labels[:beats] == ["N"] * beats:
            del labels[:beats]
            offset -= beats
        while labels[-beats:] == ["N"] * beats:
            del labels[-beats:]
        if len(labels) < beats * 4 or labels.count("N") > len(labels) * 0.35:
            continue
        capo = choose_capo(labels)
        chords = [guitar_chord(symbol, capo) for symbol in labels]
        distinct = list(dict.fromkeys(c for c in chords if c != "."))
        if len(distinct) < 2:
            continue
        bars = [" ".join(chords[i : i + beats]) for i in range(0, len(chords), beats)]
        stretch = sum(c != "." and c not in OPEN for c in chords) / len(chords)
        level = (
            0
            if len(distinct) <= 6 and not stretch
            else 1
            if len(distinct) <= 12 and stretch < 0.21
            else 2
        )
        genre = "民谣" if title in FOLK else "经典" if title in OLDIES else "流行"
        key = max(rows("key_audio"), key=lambda r: float(r[1]) - float(r[0]))[2]
        root, kind = key.split(":")
        key = root + ("m" if kind == "min" else "")
        lead, intro, vocal = pop_lead(archive.read(f"POP909/{number}/{number}.mid"), times,
                                      offset, len(labels) * 4, capo)
        # Preserve original recording times independent of practice tempo or capo.
        # Include partial bars padded on the left and the boundary after the last bar.
        grid = []
        for beat in range(0, len(labels)+1, beats):
            j = beat - offset
            edge = max(0, min(j, len(times)-1))
            grid.append(round((times[edge] + (j - edge) * period) * 1000))
        yield dict(
            id=1000 + int(number),
            title=title,
            artist=artist,
            genre=genre,
            level=level,
            capo=capo,
            bpm=max(48, min(round(60 / period), 104)),
            beats=beats,
            measures=len(bars),
            chords=distinct,
        ), "|".join(bars), dict(key=key, lead=lead, entry=intro // (beats * 4), grid=grid, vocal=vocal)


def melody_bar(bar, size, first, harmony, verses):
    # Keep the lead voice, quantize to eighth notes and left-pad a short pickup.
    offset = 0
    events = []
    changes = []
    for node in bar:
        if node.tag == "harmony" and node.find("root") is not None:
            root = PITCHES.index(node.findtext("root/root-step"))
            root += int(node.findtext("root/root-alter", "0"))
            quality = node.findtext("kind", "major")
            kind = {"dominant": "7", "major-seventh": "maj7", "minor-seventh": "min7"}.get(quality, quality)
            changes.append((offset + int(node.findtext("offset", "0")),
                            guitar_chord(PITCHES[root % 12] + ":" + kind, 0)))
        length = int(node.findtext("duration", "0"))
        if node.tag == "backup":
            offset -= length
        if node.tag == "forward":
            offset += length
        if node.tag != "note" or node.find("chord") is not None or node.find("grace") is not None:
            continue
        start = offset
        offset += length
        if node.findtext("voice", "1") != "1":
            continue
        pitch = node.find("pitch")
        midi = None
        if pitch is not None:
            midi = (
                (int(pitch.findtext("octave")) + 1) * 12
                + PITCHES.index(pitch.findtext("step"))
                + int(pitch.findtext("alter", "0"))
            )
        events.append((start, offset, midi, node.find("tie[@type='stop']") is not None, node))
    shift = max(0, size * 128 - events[-1][1]) if first and events else 0
    names = [None] * size
    for start, chord in changes:
        names[max(0, min(size-1, (start + shift + 64) // 128))] = chord
    for name in names:
        harmony.append(name or (harmony[-1] if harmony else "."))
    slots = ["."] * size
    for begin, end, note, tie, node in events:
        a, b = (begin + shift + 64) // 128, (end + shift + 64) // 128
        if note is not None and 0 <= a < size:
            for word in node.findall("lyric"):
                text = "".join(t.text or "" for t in word.findall("text")).strip()
                if not text:
                    continue
                if word.findtext("syllabic") in ("begin", "middle"):
                    text += "-"
                line = verses[word.get("number", "1")]
                slot = 2 * (len(harmony) - size + a)
                line[slot] = (line.get(slot, "") + " " + text).strip()
        if note is None or b <= a or a >= size:
            continue
        slots[a] = "-" if tie else note
        for k in range(a + 1, min(b, size)):
            slots[k] = "-"
    return slots


def finger(pitch):
    # Closest open string keeps the fingering in first position where possible.
    i = max(i for i, n in enumerate(TUNING) if n <= pitch)
    return str(6 - i) + str(pitch - TUNING[i])


def anthology_entries(archive, metadata):
    data = json.loads(metadata.read_text(encoding="utf8"))["data"]["latestVersion"]
    index = {entry["dataFile"]["filename"]: entry["dataFile"] for entry in data["files"]}
    for i, path in enumerate(archive.namelist()):
        # Same tunes already taught in the original beginner library.
        if not path.endswith(".xml") or i in (89, 107, 157, 187, 314):
            continue
        raw = archive.read(path)
        file = index[Path(path).name]
        assert md5(raw).hexdigest() == file["md5"]
        song = ET.fromstring(raw)
        if len(song.findall(".//time")) != 1 or song.findtext(".//divisions") != "256":
            continue
        numerator = int(song.findtext(".//beats"))
        denominator = int(song.findtext(".//beat-type"))
        size = numerator * 8 // denominator
        if size not in (4, 6, 8):
            continue
        measures = song.findall("part/measure")
        harmony = []
        verses = defaultdict(dict)
        slots = [melody_bar(m, size, j == 0, harmony, verses) for j, m in enumerate(measures)]
        notes = [n for bar in slots for n in bar if isinstance(n, int)]
        if len(notes) < 12 or len(notes) < 0.73 * len(song.findall(".//note/pitch")):
            continue
        # Retain pitch classes. Favor the lowest reachable fret without transposing by a non-octave.
        delta = next(
            (d for d in [-12, 0, -24, 12] if min(notes) + d >= 40 and max(notes) + d <= 72), None
        )
        if delta is None:
            continue

        def convert(x):
            return finger(x + delta) if isinstance(x, int) else x

        tab = "|".join(" ".join(map(convert, bar)) for bar in slots)
        title = (
            " ".join(Path(path).stem.replace("_", "'").title().split())
            .replace("'S", "'s")
            .replace("'T", "'t")
        )
        credit = " ".join((song.findtext(".//creator") or "").split())
        if not credit:
            credit = "传统曲目"
        artist = CHINESE_ARTISTS.get(i, credit)
        genre = (
            "民谣"
            if i in FOLK_SONGS or re.search(r"folk|traditional|spiritual|ballad|irish", credit, re.I)
            else "经典"
        )
        level = (
            2
            if max(notes) + delta > 69 or len(notes) > size * len(slots) * 0.8
            else 0
            if len(notes) < 65
            else 1
        )
        row = dict(
            id=file["id"],
            title=TRANSLATIONS.get(i, title),
            artist=artist,
            genre=genre,
            level=level,
            beats=size // 2,
            bpm=[64, 72, 80][level],
            measures=len(slots),
        )
        if i in TRANSLATIONS:
            row["alias"] = title
        minor = song.findtext(".//key/mode") == "minor"
        pitch = (int(song.findtext(".//key/fifths", "0")) * 7 - 3 * minor) % 12
        key = PITCHES[pitch] + ("m" if minor else "")
        lead = encode_lead([v for bar in slots for v in bar])
        assert any(v != "." for v in harmony)
        yield row, tab, dict(key=key, lead=lead, harmony=" ".join(harmony), verses=list(verses.values()))


def main():
    parser = argparse.ArgumentParser()
    for key in ("pop", "anthology", "metadata"):
        parser.add_argument(key, type=Path)
    args = parser.parse_args()
    with ZipFile(args.pop) as pop, ZipFile(args.anthology) as anthology:
        assert anthology.namelist()[104].endswith("GREENSLEEVES.xml")
        entries = [*pop_entries(pop), *anthology_entries(anthology, args.metadata)]
    entries.sort(key=lambda pair: pair[0]["id"])
    groups = defaultdict(dict)
    catalog = []
    parts = defaultdict(dict)
    for row, tab, part in entries:
        catalog.append(row)
        groups[row["id"] // 100][row["id"]] = tab
        parts[row["id"] // 100][row["id"]] = part
    assert sum(map(len, groups.values())) == len(catalog)
    output = ROOT / "src" / "scores"
    output.mkdir(exist_ok=True)
    voices = ROOT / "src" / "parts"
    voices.mkdir(exist_ok=True)
    for group, tracks in parts.items():
        lines = [json.dumps(str(i)) + ": " + json.dumps(part, ensure_ascii=False, separators=(",", ":"))
                 for i, part in tracks.items()]
        (voices / f"{group}.json").write_text("{\n  " + ",\n  ".join(lines) + "\n}\n", encoding="utf8")
    for group, tracks in groups.items():
        (output / f"{group}.json").write_text(json.dumps(tracks, indent=2) + "\n", encoding="utf8")
    lines = [json.dumps(row, ensure_ascii=False) for row in catalog]
    (ROOT / "src" / "catalog.json").write_text("[\n  " + ",\n  ".join(lines) + "\n]\n", encoding="utf8")
    print(len(catalog), Counter(m["genre"] for m in catalog), Counter(m["level"] for m in catalog))


if __name__ == "__main__":
    main()
