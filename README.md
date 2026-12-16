# 拾弦 GuitarLab

[打开网站](https://rongkangqi.github.io/guitar-from-zero/) · [第一课](https://rongkangqi.github.io/guitar-from-zero/#/lesson/0) · [练习室](https://rongkangqi.github.io/guitar-from-zero/#/studio) · [曲谱库](https://rongkangqi.github.io/guitar-from-zero/#/songs)

为零基础学习者设计的中文吉他网站。按标准六弦调音学习持琴、识谱、左右手指法、和弦、节奏、乐理与完整演奏。

## 第一次练习

1. 打开调音器，先听标准音或允许使用麦克风。按 6 弦至 1 弦依次检查 E2、A2、D3、G3、B3、E4。
2. 从第一课开始，读完动作要领和乐理提示，试答一道小题。点击谱上的数字可以听音并在指板上查看位置。
3. 依次点击两个小节标题设置循环范围。把速度调低，打开预备拍，点「专注跟弹」。勾选渐速后，每轮增加 2 BPM，直到原速。
4. 单音段落可用「听音跟练」逐个核对音高。练习和弦时可在和弦库逐弦试听，录下演奏回听。练完按自检要求标记完成。

## 功能与数据

- 6 阶段 30 节课，每一课都有动作分解、乐理、问答、练习谱和自检目标。
- [每日和弦训练](https://rongkangqi.github.io/guitar-from-zero/#/studio/daily) 设三个难度。跟随节拍完成三轮换指、连弹并自评，即可打卡。下次选择同一难度时，优先练上次标记待巩固的第一组。
- [前三品音阶练习](https://rongkangqi.github.io/guitar-from-zero/#/studio/scales) 练习六根弦上空弦到第 3 品的 17 个自然音。默认从 6 弦空弦 Mi 上行到 1 弦 3 品 Sol，60 BPM，预备四拍。可切换下行、往返和循环，按一拍一音或一拍两音跟弹。指板与六线谱同步显示弦号、品位和唱名，关闭示范音可只听节拍器练习。
- 1,245 首曲子均有指弹独奏和单音旋律。连续六线谱在换和弦处显示指型图，默认用数字标旋律、× 标按和弦拨弦，可切换全数字或添加右手 p、i、m、a 指法。长谱自动翻页，支持 A4 全谱打印。华语曲目另有逐拍下扫、分解和弦和短段练习。
- [《圣诞快乐，劳伦斯先生》](https://rongkangqi.github.io/guitar-from-zero/#/song/12) 是坂本龙一作品的 48 小节器乐练习编配。按 Am 指法跟示范弹，原调夹第 1 品。可选「分段练习」中的「主旋律」从第 9 小节开始循环。参考[吉他合奏版](https://clasico.sakura.ne.jp/open/SNMR/SENMERI.pdf)前奏与主旋律的速度比例，本练习版第 1–8、41–44 小节用主旋律速度的三分之二演奏三连音。主旋律默认 80 BPM，三连音段约 53.3 BPM，两种节奏的连续短音间隔均为 375 毫秒。调节主旋律速度时各段按比例变化。
- 在[《小星星》](https://rongkangqi.github.io/guitar-from-zero/#/song/1)试着点两个小节号设置循环，从「全部声部」切换到「只听旋律」或「只听伴奏」。弹熟后合在一起，竖直对齐的音同时拨。练习设置里有读谱说明、预备拍和节拍器。
- 弹唱时，谱下歌词随节拍高亮，长音用横线标记。点顶部唱词回到这句开头，点谱下的字跳到对应音。点「歌词」可按四分之一拍微调、导入本机 LRC 或逐行文本、隐藏唱词，或切换原谱中标注的不同段落。打印沿用当前显示的歌词。

### 歌词与对拍

12 首入门练习配有童谣或本站编写的练唱词。传统曲集中 299 首从 MusicXML 读取音节和起唱位置，另外 24 份原谱没有歌词。华语练习谱保留原始小节时间和人声旋律位置。启用歌词后，浏览器打开华语曲目时会把曲名和歌手发给 [LRCLIB](https://lrclib.net/docs) 检索歌词，使用 [opencc-js](https://github.com/nk2028/opencc-js) 提供简体显示。歌词匹配结果只在当前页面会话中缓存。网络、曲名、版本都可能影响匹配，自动对字为估算。自填内容只保存在当前浏览器，不上传。
- 练习室提供调音器、节拍与跟拍测试、40 种和弦指法、互动指板、随机练耳和自编伴奏。
- 示范音默认使用古典吉他（尼龙弦）实录采样，可切换到民谣吉他、清音电吉他或钢琴。网站在当前浏览器记住手动选择的音色。麦克风输入在浏览器内处理，听音跟练只核对音高。录音需要在重录或离开页面前自行下载。

### 音源

民谣吉他、古典吉他和立式钢琴选自 [Meta Open Sound](https://github.com/facebookincubator/Meta-open-sound/tree/main/systems/instruments)，电吉他来自 [FreePats FSBS Clean #1](https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html)。选用的乐器采样均为 CC0。吉他按弦位和音高选择录音，民谣与古典吉他还区分轻拨和常规弹奏。相邻品位在播放时变调。每次仅加载选中的音色，加载失败时暂用合成音，可在音色菜单旁重试。

每个音色先下载约 200 KB 的实录样本开始播放，再在后台补全其他音区和力度。完整包下载中断时仍可用首批采样练习。

音源随仓库发布。若要重新生成，使用 Python 3.10+、requests、numpy、scipy、FFmpeg 和支持 7z 的 bsdtar（命令名 tar），运行 `python scripts/build_instruments.py ../instrument-source`。脚本将原始素材保存在指定缓存目录内，校准音高、统一起音与响度，写入 `public/sounds/` 和 `src/banks.json`。
- 学习进度、练习时间、速度偏好、伴奏和弦与收藏用 localStorage 保存。更换设备或清除本地数据后需重新记录。

## 曲库来源

- [POP909 · Music X Lab](https://github.com/music-x-lab/POP909-Dataset) 提供 909 首华语歌曲的旋律、间奏、调性、节拍和和弦。按 MIDI 速度变化对齐节拍，简化到十六分音符。练习版按手型移调、调整八度，简化部分转位及扩展音。跟示范按指法直接弹，对照数据集调高时可按提示使用变调夹。自动标注和编配可能与录音有出入。
- [The Public Domain Song Anthology · David Berger、Chuck Israels](https://doi.org/10.18130/V3/C4RD06) 提供 CC0 乐谱。从 348 份 MusicXML 中选出 323 份，提取旋律、简化节奏和反复并映射到吉他指板。另有原站 12 份练习。
- [完整署名与许可](public/credits.txt)。数据快照随站点发布，无需运行抓取服务或连接第三方曲库。

重新生成数据时，使用 Python 3.10+、openpyxl 和 mido 1.3.3，按顺序给 `scripts/import_music.py` 传入 POP909.zip、曲集 XML 压缩包、Dataverse 最新版本元数据 JSON。XML 压缩包来自 Dataverse 的 `/api/access/datafiles/{ids}`，按元数据中的文件顺序选择所有 .xml 的 ID，用逗号连接。脚本校验 MD5，生成 `src/catalog.json` 与按 ID 分组的 `src/scores/` 和 `src/parts/`。常规开发与发布直接使用仓库内的数据。

`src/fingerstyle.ts` 根据旋律与和声生成交替低音和内声部，检查同时按弦的弦位和品距。`src/Paper.tsx` 按音符时值、换和弦位置和设备宽度绘制 SVG。指弹版供练习使用，未逐曲人工校订。

## 开发与部署

使用 React、TypeScript、Vite 和 Node.js 24。克隆后执行以下命令。

```sh
npm ci
npm run dev
```

默认开发地址为 http://127.0.0.1:5181/ 。本地检查与构建可运行以下命令。

```sh
npm run check
npm test
npm run build
npm run preview
```

课程位于 `src/course.ts`，曲谱和指法位于 `src/music.ts`。推送到 main 后，GitHub Actions 自动校验、构建并将 dist 发布到 GitHub Pages。使用相对资源路径与哈希路由，支持仓库子路径和直接打开单课链接。
