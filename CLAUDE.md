# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

PokéBonk 电脑版挂机辅助（Windows）。本仓库有**两条互不依赖的自动化实现**，不要混淆：

1. **桌面注入线**：`launcher.mjs` + `bot.js`（Electron 客户端，CDP 注入）
2. **网页油猴线**：`web-userscript/pokebonk-afk.user.js`（单一 Tampermonkey 脚本，纯 DOM）

两条线**不能同时运行**（会双份按键冲突）。功能设计/整合背景见 `docs/superpowers/specs/2026-12-07-userscript-full-merge-design.md`。

## 常用命令

无 `package.json`、无 npm 依赖、无构建、无测试、无 lint。唯一自动化检查是语法校验：

```powershell
node --check bot.js
node --check launcher.mjs
node --check web-userscript/pokebonk-afk.user.js
```

运行桌面版（需 Node 22+，`launcher.mjs` 依赖内置 `WebSocket`；`start.bat` 会强制检查并自动寻找/安装 Node）：

```powershell
node launcher.mjs                 # 自动找 PokeBonk.exe，路径记入 game-path.txt（已 gitignore）
node launcher.mjs "G:\PokeBonk\PokeBonk.exe"
.\start.bat
```

- 改 `bot.js` 后直接重启 `start.bat` 生效（`bot.js` 是纯页面脚本；仅当 `window.__pbReload = true` 时支持热替换）。
- 改油猴脚本后在篡改猴重载/刷新页面生效；`game-path.txt` 是本地生成文件，不要提交。
- `start.bat` 里只能写 ASCII（非 ASCII 文本在部分 Windows locale 下会破坏 cmd 解析）。
- 所有验证都在真实游戏里手动完成；游戏升级后行为异常时，先用 git log / 注释里的 `build xxxx 源码实证` 定位失效的混淆符号或 DOM 选择器。

## 桌面注入线架构（launcher.mjs + bot.js）

**launcher.mjs**（Node 侧）：
- 查找 exe：命令行参数 → `game-path.txt` → PowerShell 查进程/快捷方式/注册表 → 常见目录 → 扫盘 → 交互输入。
- 以 `--remote-debugging-port=9333` 启动游戏，通过 CDP WebSocket 只连接 `https://*.pokebonk.com` 的 page（避免误连 `file://` 启动画面）。
- 注入 `bot.js`（`Page.addScriptToEvaluateOnNewDocument` + `Runtime.evaluate`），然后在 `Debugger.enable` 下扫描游戏 bundle 源码，用 `HOOKS` 里的正则匹配函数入口，打**永远返回 false 的条件断点**：条件表达式在游戏函数作用域内调用 `window.__pbBot.xxx(...)`，从而直接拿到活的 `run` / `input` / `options` 对象且不暂停游戏（收到 `Debugger.paused` 立即 `Debugger.resume`）。
- 当前挂钩点：每帧走位（`frame`）、`showLevelUp`（`levelUp`）、`showItemChoice`（`itemChoice`）、`showBlessing`（`blessing`）。正则同时从源码里抓取稀有度/属性查询表达式（用 `safe()` 包成 null 兜底，失败时 bot.js 退回按稀有度选）。
- 修改 hook 时注意：条件表达式运行在游戏函数作用域，能引用正则捕获到的游戏局部变量/模块变量；`HOOKS` 匹配不到只打印警告，对应功能静默失效。

**bot.js**（浏览器页面端，IIFE，暴露 `window.__pbBot = { frame, levelUp, itemChoice, blessing, cfg, state, stop }`）：
- 通过 `window.__pbBot` / `window.__pbReload` 防重复注入；`timers`/`keyHandlers` 由 `stop()` 统一清理。
- 设置存 `localStorage['pbBot.settings.v4']`，顶部 `defaults` 是唯一开关清单；新增开关要同步 `TOGGLES`（面板）与 `sync()`，以及 README。
- 权限过滤：所有自动功能在动手前都调用 `checkAllowed(run)`（基于 `run.meta.ticket` 判定离线/排名/合作/对战），收紧或放宽只改这一处。
- `frame(run, input)` 是每帧主循环：`steer(run, input, info)` 产出世界坐标单位方向 `[x, z]`，优先级依次为 残血逃跑 > 大招冲怪群 > 祭坛充能 > 强制目标（召唤/打 boss、传送门、Bill 融合、抓宝可梦、裂隙口/Alpha） > 候选目标打分（`距离 ÷ 权重 × 怪群惩罚`：狩猎/打怪/互动物 `objectWeight`/拾取物 `PICKUP_W`） > 清怪绕圈/随机游走，再叠加躲怪推力、避边、紫祭坛排斥；最后按 `run.camYaw` 转成相机相对量写入 `input.stickX/stickY`。`objectWeight()` 是互动物是否/多想要的单一决策表。
- 同文件还包含：裂隙自动化（`run.rifts`：开撕裂口 → 按 E → 弃牌卡 → `callWaveNow` 提前叫波次）、终极技/极巨化、投球（`throwMethod` 按候选混淆名 + 源码特征动态找投球方法）、E 互动、看门狗卡死重开、自动闪避/跳跃/卡墙绕路。
- `handleModal(run, now)` 由 500ms 定时器驱动，按 `.modal` 内的结构/class 分派处理：`.rc-modal`（裂隙弃牌卡）、`.seal-modal`（挑战封印）、`.nv-card`（招式风格/太晶/变体/路线之径）、`.rl-wrap`（裂隙遗物，含满 3 个时的替换阶段）、`.bm-modal`（Bill 融合机，排除 MissingNo.）、满员换人弹窗 `showParty`（蛋孵化/化石等招募满员时，自动点「放它走」放生新来的）、老虎机（Máximo 两段确认梭哈）、商店/化石/圣地二选一、通用弹窗（2.5s 后选第一张，再 5s 后仅关闭脚本自己互动打开的弹窗）。弹窗识别优先用结构/class，文字正则兼容 ES/EN/ZH 兜底。
- 选卡决策：`levelUp` 用游戏回调 `cb(card,'reroll'|'banish')` 处理重抽/放逐；评分三层 **方案 `run.planSnap`(20000) > 收藏 `run.favs`(10000) > 品质 `score()`**。`itemChoice` 同样“方案优先 > 稀有度 > 属性档位”；`blessing` 按稀有度 + 属性档位（不扣变难属性）。DOM 点击统一用 `clickCard(selector, index)` 重试。
- 服务端游戏 UI 流程（主菜单自动开局、结算再来一局、离线确认框）也在这个 500ms 定时器里按 DOM 选择器点击。
- 面板/热键：F4 = 隐藏/显示主面板 `panelHidden`（也可点面板右上角 ×），F5/F8 = 总开关 `enabled`（挂起整个 bot；F8 有单独监听 `onKey8`，因为历史语义改过），F6 = `autoJump`，F7 = 折叠，F9 = `autoPick`，F10 = `autoRestart`。
- 游戏版本适配是很重要的维护工作：改动涉及游戏内部机制时，保留/补充带日期和 build id 的「源码实证」注释，并用 `build xxxx` 匹配当前游戏版本；混淆名变化时优先做候选名+源码特征动态发现（参考 `throwMethod`）。

## 网页油猴线架构（web-userscript/pokebonk-afk.user.js）

- 单文件油猴脚本，`@run-at document-start`、`@grant none`、`@inject-into page`。核心是 `PB_AFK_CORE()`：优先直接在主世界执行；检测到处于沙箱时通过创建 `<script>` 标签把 `PB_AFK_CORE.toString()` 注入主世界重跑。
- 版本号两处同步：`@version` 与 `PB_AFK_VERSION`（设计文档提到外部 `build.js` 会校验，但本仓库没有 build 脚本，改版本时两处手动保持一致，并更新 README）。
- 设置存 `localStorage['pbg.cfg.v2']`，`DEFAULTS` 为开关清单。挂机状态跨刷新保持：`settings.enabled` 为 true 时页面加载 1.5s 后自动 `startAutomation()`。
- 三个数据来源：① **存档快照** `readGameSave()` 解码 localStorage 里的游戏存档（游戏状态变化时写，含敌人/拾取物/充能/boss/捕捉状态，决策有约 15s 延迟）；② **实时 HUD DOM**（`hudNum/hudText/hudVisible`，用于充能环、bossbar、弹窗等需要及时性的判断）；③ **弹窗 DOM**。
- 不变量：阻止切屏暂停（重定义 `document.hidden`、拦截 visibilitychange/blur、Worker 保活 rAF）、音频管线保活；`settings.enabled` 时静音游戏，F8 停止时恢复媒体（Chromium 后台音频挂起问题）。
- 输入通过合成键盘事件 `press/release/tap`（维护 `held` 与 `pendingRelease`），WASD 走位由 `worldToKeys` 按角色朝向把世界方向转为按键，支持 `circleMode`（spring 扫图 / circle 绕圈）。
- `tick(now)` 是主循环（绕圈、技能、寻路、抓捕、逃跑等）；`overlayWatcherTick()` 处理弹窗（升级选卡按方案>收藏>品质、遗物恒选品质最高、封印/太晶/变体/路线、裂隙、主菜单自动开局等）；`autoStartFlow()` 负责主菜单流程。
- 面板 `buildPanel()` + `window.__pbg = { start, stop, toggle, settings, status }` 控制句柄；F8 启停全部自动化（含音频恢复），F9 显隐面板。
- 油猴线是 DOM 近似实现，明确放弃逐帧危险度、精确稀有度数值等拿不到的能力；深度决策仍以桌面注入线为准。

## 维护约定

- README.md 同时是用户文档和版本变更日志：每个新功能/修复按日期写一条（含 `build xxxx 源码实证`），并同步面板开关说明。
- 提交信息用中文 conventional commits（如 `fix(userscript): v2.8.4 ...`、`feat: bot.js ...`）。
- 两条线共用同一套 DOM 选择器知识（`.modal`、`.cards`、`.nv-card`、`.rl-card`、`.seal-modal` 等），改一个时检查另一个是否也需要同步；新选择器尽量做多语言/结构兜底，找不到时跳过而不是抛错。
