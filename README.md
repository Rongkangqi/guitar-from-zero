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
- 1,244 份互动曲谱，支持曲风、歌手、曲名、和弦、难度和演奏方式筛选。长谱自动翻页，打印时显示全谱。华语伴奏可选择逐拍下扫、分解和弦和短段练习。
- 练习室提供调音器、节拍与跟拍测试、40 种和弦指法、互动指板、随机练耳和自编伴奏。
- 使用 Web Audio 合成拨弦声和检测单音音高。麦克风输入在浏览器内处理。听音跟练只核对音高，同音异弦时无法区分实际品位。录音需要在重录或离开页面前自行下载。
- 学习进度、练习时间、速度偏好、伴奏和弦与收藏用 localStorage 保存。更换设备或清除本地数据后需重新记录。

## 曲库来源

- [POP909 · Music X Lab](https://github.com/music-x-lab/POP909-Dataset) 提供 909 首华语歌曲的节拍和和弦标注。练习版取每拍的和弦，选择便于按弦的调，简化部分转位及扩展音。跟示范按指法直接弹，对照数据集调高时可按提示使用变调夹。自动标注可能与录音有出入。
- [The Public Domain Song Anthology · David Berger、Chuck Israels](https://doi.org/10.18130/V3/C4RD06) 提供 CC0 乐谱。从 348 份 MusicXML 中选出 323 份，提取旋律、简化节奏和反复并映射到吉他指板。另有原站 12 份练习。
- [完整署名与许可](public/credits.txt)。数据快照随站点发布，无需运行抓取服务或连接第三方曲库。

重新生成数据时，使用 Python 3.10+ 和 openpyxl，按顺序给 `scripts/import_music.py` 传入 POP909.zip、曲集 XML 压缩包、Dataverse 最新版本元数据 JSON。XML 压缩包来自 Dataverse 的 `/api/access/datafiles/{ids}`，按元数据中的文件顺序选择所有 .xml 的 ID，用逗号连接。脚本校验 MD5，生成 `src/catalog.json` 与按 ID 分组的 `src/scores/`。常规开发与发布直接使用仓库内的数据。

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
