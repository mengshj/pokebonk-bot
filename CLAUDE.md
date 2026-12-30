# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

PokéBonk 电脑版挂机辅助（Windows）。本仓库有**两条互不依赖的自动化实现**，不要混淆：

1. **桌面注入线**：`launcher.mjs` + `bot.js`（Electron 客户端，CDP 注入）
2. **网页油猴线**：`web-userscript/pokebonk-afk.user.js`（单一 Tampermonkey 脚本，纯 DOM）

两条线**不能同时运行**（会双份按键冲突）。功能设计/整合背景见 `docs/superpowers/specs/2026-12-07-userscript-full-merge-design.md`。

上游项目：<https://github.com/Hrh97/pokebonk-bot.git>（本仓库 `origin`，桌面注入线基础代码来源；本仓库为在其之上持续适配和增改的 YG 维护版，完整上游与致谢见 README）。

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

开发调试（实时查看运行状态；需要先运行 `node launcher.mjs`，本地调试接口仅监听 `127.0.0.1:9334`，`PB_DEBUG_PORT` 可改）：

```powershell
node debug.mjs status                  # 帧率/steer/A*/目标/血量/敌人/寻路/最近日志
node debug.mjs watch 1000              # 每秒刷新
node debug.mjs trace on                # 开启 steer 候选记录（之后 status 显示候选最终代价）
node debug.mjs logs nav -f             # 跟踪日志
node debug.mjs eval "__pbBot.state"    # 在页面上下文执行表达式
node debug.mjs reload                  # 热重载 bot.js（改完无需重启游戏/启动器）
node debug.mjs record 30 1000          # 采样 30 秒状态+日志到 debug-record-*.json
node debug.mjs dump                    # 导出状态+日志到 debug-<时间>.json（gitignore）
```

页面侧对应 `window.__pbBot.debug()` / `window.__pbBot.setTrace(bool)`；launcher 提供 `/api/status`、`/api/logs`、`/api/eval`、`/api/trace`、`/api/reload`、`/api/stream`（SSE）。诊断字段包含弹窗/面板刷新耗时、单次 A* 最大耗时、longtask 与归因（`longTaskBy`/`longTaskMaxBy`，bot 操作 ≥25ms 才记为 `bot:frame|modal|panel`，否则 `game`）、异常计数与最近堆栈。调试快照只保存最新帧（`devTrace` 默认关闭，无额外热路径开销）。

## 桌面注入线架构（launcher.mjs + bot.js）

**launcher.mjs**（Node 侧）：
- 查找 exe：命令行参数 → `game-path.txt` → PowerShell 查进程/快捷方式/注册表 → 常见目录 → 扫盘 → 交互输入。
- 以 `--remote-debugging-port=9333` 启动游戏，通过 CDP WebSocket 只连接 `https://*.pokebonk.com` 的 page（避免误连 `file://` 启动画面）。
- 注入 `bot.js`（`Page.addScriptToEvaluateOnNewDocument` + `Runtime.evaluate`），然后在 `Debugger.enable` 下扫描游戏 bundle 源码，用 `HOOKS` 里的正则匹配函数入口，打**永远返回 false 的条件断点**：条件表达式在游戏函数作用域内调用 `window.__pbBot.xxx(...)`，从而直接拿到活的 `run` / `input` / `options` 对象且不暂停游戏（收到 `Debugger.paused` 立即 `Debugger.resume`）。
- 当前挂钩点：每帧走位（`frame`）、`showLevelUp`（`levelUp`）、`showItemChoice`（`itemChoice`）、`showBlessing`（`blessing`）、`showShop`（`shopInfo`，传入道具定义表与库存）。正则同时从源码里抓取稀有度/属性查询表达式（用 `safe()` 包成 null 兜底，失败时 bot.js 退回按稀有度选）。
- 修改 hook 时注意：条件表达式运行在游戏函数作用域，能引用正则捕获到的游戏局部变量/模块变量；`HOOKS` 匹配不到只打印警告，对应功能静默失效。

**bot.js**（浏览器页面端，IIFE，暴露 `window.__pbBot = { frame, levelUp, itemChoice, blessing, cfg, state, stop }`）：
- 通过 `window.__pbBot` / `window.__pbReload` 防重复注入；`timers`/`keyHandlers` 由 `stop()` 统一清理。
- 设置存 `localStorage['pbBot.settings.v4']`，顶部 `defaults` 是唯一开关清单；新增开关要同步 `TOGGLES`（面板）与 `sync()`，以及 README。
- 权限过滤：所有自动功能在动手前都调用 `checkAllowed(run)`（基于 `run.meta.ticket` 判定离线/排名/合作/对战）；当前策略是所有模式（含排名局、合作、对战）均允许自动运行，如需收紧只改这一处。
- `frame(run, input)` 是每帧主循环：`steer(run, input, info)` 产出世界坐标单位方向 `[x, z]`，优先级依次为 残血逃跑 > 大招冲怪群 > 祭坛充能 > 强制目标（召唤/打 boss、传送门、Bill 融合、抓宝可梦、裂隙口/Alpha） > 候选目标打分（`距离 ÷ 权重 × 怪群惩罚`：狩猎/打怪/互动物 `objectWeight`/拾取物 `PICKUP_W`；开启 `pathfind` 时前 8 候选按路径距离重排） > 清怪绕圈/随机游走，再叠加躲怪推力、避边、紫祭坛排斥；最后按 `run.camYaw` 转成相机相对量写入 `input.stickX/stickY`。`objectWeight()` 是互动物是否/多想要的单一决策表。
- **智能寻路 `nav`**（2026-12-21，开关 `pathfind` 默认开；主面板「移动 → 寻路方案」下拉切换 原寻路/新寻路）：占用网格（通过 `observe()` 移动反馈学习 blocked 格，每局重置）+ A*（预算扩展、路径拉直、不可达目标 6 秒黑名单）；`steer()` 在目标被挡时沿路点绕行，卡墙/贴边被困时都会标记障碍并重算（贴边还会把当前目标拉黑 6 秒、突围方向优先避开已标障碍格），目标位于边缘带且在可走范围内时关闭该轴避边推力，任何失败/关闭开关都回退原势场。改动游戏版本不影响该模块（不依赖混淆符号）；`observe()` 用窗口起点命令方向且前方 0.65m 打标，贴身后 2.5 秒没拿到会清附近误标障碍并短时拉黑（`state.pickHover`），避免在道具旁绕圈。寻路日志用 `logNav()` 写入 `state.navLog`，普通日志用 `log()` 写入 `state.log`；独立日志面板页签由 `cfg.logTab` 控制（锁定模式下页签仍可点击切换）。
- **大探险 / 探险模式（`run.expedition`）**：`steer()` 优先处理撤离点 `openExit` 圈内读条与提前到 `nextWindow().exit` 等待；撤离时机由 `expShouldExtract()` 按 `cfg.expExtract`（`fast`/`smart`/`safe`，默认 `smart`：背包满/高价值/宝库首领/≥75% 或红夜前最后一班）决定；`expWindowPressure()` 在撤离窗口临近时屏蔽开箱/密室/房间/巢穴长行动；`exp.opening()` 读条时留在宝箱/密室 `r+1.2` 内；`kind='exp'` 子类型 `crate/vault/room/clue/crater/den` 在 `expWeight()` 中给权重并由 frame 按 E 交互；`exp.ground` 落地战利品按稀有度/闪光/装备和 `exp.bagFree()` 容量感知加权并加入寻路候选，1.9m 内直接调用 `exp.pickUp(nearLoot())`；frame 在低血量时检查布袋/背包/口袋药水并调用 `exp.quickUse(1)`；`expQuickPickTick()` 每 450ms 扫描 6m 内 `exp.groundList()`（等价打开背包地面列表）按 `expItemValue` 估值从高到低 `exp.pickUp()`（剩余 1-2 格时保护给高稀有度/闪光装备，不吸走低价值杂物），背包满时用 `exp.swapGroundBag()` 将地面高价值装备与背包最低价值可丢弃物品互换（共用 `expBagLowItem()/expSwapGain()`，排除锁定/闪光/钥匙/卡牌/TM/化石/复活/套装；需新价值 > 旧×1.1+1，最多 4 次；开关 `expQuickPick` 默认开）；背包全满时 `steer()` 也会把明显更值钱的地面装备加入候选（寻路靠近后由 quickPick 替换）；`exp.ext.thief` 激活时把小偷 Meowth 加入 hunts（权重 20「追回小偷」）；`exp.ext.conds` 条件撤离圈避免误踩；当无 `openExit` 且满足撤离策略时优先利用免费 `jeep/boat` 条件撤离点（`condOk().ok`，进圈停留读条；`xpaid` 仍跳过）。frame 中低血自动喝药 `quickUse(1)`；首领/怪潮压力大且首个非药水消耗品是 `x-attack/x-speed/x-defense/dire-hit` 时 `quickUse(2)`。装备穿戴 `expGearStatScore()` 解析 `.pc-pstats/.gc-imp/.gc-aff` 词条加权求战力分（一行多词条按分隔符拆开、传说 +40；`expGearSlotOfKey()` 支持 `set-*-held/band/charm/gem` 套装槽位；`expGearDurInfo()` 解析 `.gcell-dur` 耐久百分比并以 `expGearDurFactor()` 温和降权，损坏装备按 0 分），PC 同槽候选与当前装备都按 `expGearBetter()` 优先比战力、其次比价值，升级计划按提升幅度降序应用。`mode='expedition'` 时忽略普通局 565/570s 的时间门限制。基地自动化按 **修理 → 设施升级(含果园收获) → 穿戴 → 售卖 → PC 扩容 → 开启下一局** 顺序在面板 300ms 定时器里执行：`expHubRepairTick()` 按 `cfg.expRepairScope`（默认 `equipped`；`all` 时切「工坊 → Reforja」点 `.ex-repair button.btn.primary` 全部修理）派发到 `expHubRepairEquippedTick()`（装备页逐个点击带 `.gcell-dur` 的 `.ex-slot`，详情卡点 `Reparar/Repair/修理` 按钮，福币不足跳过，等待 `.gcell-dur` 消失；开关 `expRepair` 默认开）；`expHubRefugeTick()` 切「工坊 → Refugio」先点 `.exr5-garden button.primary` 收获成熟果园，再按 `.exr5-card` 的 pips 等级与 `.exr5-up > button.primary` 可负担状态，低等级优先（仓库→工作台→果园→电台）反复升级设施，等待等级+1 并记录日志（开关 `expRefuge` 默认开）；`expHubEquipTick()` 驱动（`装备` 页多选+显示属性读取 `.pc-prow` 的 `.pc-pval` 价值 / 当前槽位 `.exb-pop .gc-val`，按价值升级 4 个槽位，保留锁定当前装备；开关 `expEquip` 默认开）；`expHubSellTick()` 驱动：通过 DOM（`.exb-tab`/`.pcf-multi`/`.ex-batch`/`.pcb-picks`/`.season-modal`）复用游戏官方「可出售」批量出售，每个基地会话只跑一次；检测到已有勾选/其它弹窗时不抢操作；选中后会取消勾选 `k-key`/`k-card` 类（保留钥匙/路线卡牌）；开关 `expSell`（默认开）/ `expSellMats`（默认关=保留材料）；`expHubExpandTick()` 等售卖完成后检查 `.ex-pc .ex-cap` 的 `stash/slots` 与 `.ex-over`，仍满才点「+10 格」扩容（开关 `expExpand` 默认开）；`expHubOverflowSellTick()` 在 PC 仍满且无法扩容（达上限/福币不足）时，切多选+显示属性按价值从低到高选择可批量出售的史诗/传说装备（非锁定/闪光/套装 `set-*`）出售腾格，无候选时记录手动出售建议（开关 `expOverflowSell` 默认开）；`expHubOverflowPackTick()` 在溢出出售后若 `.ex-over` 仍剩物品（游戏 `over.length>0` 会阻止 `.ex-go` 开局），切「装备 → 准备」页退出多选，逐个点 `.ex-over .gcell` 并在详情卡 `.gc-act` 点「A la mochila / 放入背包」把溢出物品移入背包（背包满时用空的安全口袋「Al bolsillo seguro」），清空后才允许开启下一局（独立开关 `expOverflowPack` 默认开，不依赖 `expSell`/`expOverflowSell`）；所有基地自动化通过 `expHubModalOpen()` 在任意可见 `.modal`/`.season-modal`/`.sm-modal` 期间暂停操作；`expEquip` 成功换装后（仅 `expRepairScope='equipped'`）会重新触发一次已穿戴耐久复检；`expHubNextTick()` 等全部完成后切「探险」主页签，按 `cfg.expStartMap`（current/wilds/safari）可选点击 `.exb-mapcard`（最多 3 次，避免选中样式非 `.on` 时卡死），再按 `cfg.expStartMode`（auto=沿用 `state.lastExpScav`；normal；scav）点击 `.ex-go`（普通）或 `.exb-scav-go button.primary`（采集者；记录本次 `state.expNextScav`，若弹出 `.season-modal` 借用宝可梦选择框则点击第一个可用 `.exb-loan`）开启下一局（需 `cfg.autoRestart` 开启）。
- 同文件还包含：裂隙自动化（`run.rifts`：开撕裂口 → 按 E → 弃牌卡 → `callWaveNow` 提前叫波次）、终极技/极巨化、投球（`throwMethod` 按候选混淆名 + 源码特征动态找投球方法）、E 互动、看门狗卡死重开、自动闪避/跳跃/卡墙绕路。
- `handleModal(run, now)` 由 500ms 定时器驱动，按 `.modal` 内的结构/class 分派处理：`.rc-modal`（裂隙弃牌卡）、`.seal-modal`（挑战封印）、`.nv-card`（招式风格/太晶/变体/路线之径；含维生进化/神秘商人/呆呆兽/信使鸟等，渲染等待 250ms）、`.rl-wrap`（裂隙遗物，含满 3 个时的替换阶段，等待 250ms）、`.bm-modal`（Bill 融合机，排除 MissingNo.）、满员换人弹窗 `showParty`（蛋孵化/化石等招募满员时，自动点「放它走」放生新来的，等待 250ms）、多边兽/道场（等待 250ms）、老虎机（Máximo 两段确认梭哈）、商店/化石/圣地二选一、通用弹窗（未知弹窗 2.5s 后选第一张，再 5s 后仅关闭脚本自己互动打开的弹窗；圣地路线/离开圣地/化石识别后走 300ms 快路径）；单件道具拾取提示由独立 50ms 定时器调用 `takeItemPrompt()` 立即点「拾取」（绝不出售）。弹窗识别优先用结构/class，文字正则兼容 ES/EN/ZH 兜底。
- 选卡决策：`levelUp` 用游戏回调 `cb(card,'reroll'|'banish')` 处理重抽/放逐；评分三层 **方案 `run.planSnap`(20000) > 收藏 `run.favs`(10000) > 品质 `score()`**。`itemChoice` 同样“方案优先 > 稀有度 > 属性档位”；`blessing` 按稀有度 + 属性档位（不扣变难属性）。DOM 点击统一用 `clickCard(selector, index)` 重试。
- 服务端游戏 UI 流程（主菜单自动开局、结算再来一局、离线确认框）也在这个 500ms 定时器里按 DOM 选择器点击。主菜单自动开局（`button.mm-item.play` → 经典模式）在 `expHubVisible()`（`.screen.exb/.exb-frame/.exb-nav/.exb-body`）为真时跳过：大探险结算回基地会先渲染主菜单再切到基地屏幕，切屏过渡期旧主菜单节点仍在 DOM，不能抢点成普通模式（`expHubNextTick()` 负责从基地开下一局）。
- 宝可梦培育屋定时收取：`daycareTick(now)` 也在 500ms 定时器中（主菜单自动开局之前）运行。主菜单可见且距 `localStorage['pbBot.daycare.v1']` 记录的 `lastAt` 满 1 小时时，点 `.screen.mm` 里的培育屋 `.mm-item` 磁贴（`img[src*="daycare"]` 或文字 培育屋/Guardería/Day Care）打开 `.screen.daycare`，有 `.ready` 时点 `.dc-dock-btn.main`「全部拾取」（op collect/harvest，最多重试 2 次直到 `.ready` 消失），记录时间并点 `.back-btn` 返回主菜单；流程进行中返回 true 阻止主菜单自动开局抢点。开关 `autoDaycare` 默认开（面板「刷局」）。
- 面板/热键：F4 = 隐藏/显示主面板 `panelHidden`（也可点面板右上角 ×），F5/F8 = 总开关 `enabled`（挂起整个 bot；F8 有单独监听 `onKey8`，因为历史语义改过；`enabled=false` 时 frame 与 500ms 定时器（弹窗/看门狗/自动开局/自动下一局）以及各基地 tick 均早退并清理等待中的重开计时），F6 = `autoJump`，F7 = 折叠，F9 = `autoPick`，F10 = `autoRestart`。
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
