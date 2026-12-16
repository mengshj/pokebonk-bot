# 网页版油猴脚本功能全整合设计（2026-12-07）

## 目标

把 ego/CDP 那套（bot.js + driver + supervisor）的深度自动化能力整合进单一油猴脚本，用户以后只装一个 Tampermonkey 脚本即可挂机，不再需要 ego-browser / CDP / driver / supervisor。

## 已确认的决策

- 载体：油猴脚本 Tampermonkey（仓库 `web-userscript/pokebonk-afk.user.js`）
- 路线：A · 纯 DOM 复刻，不做浏览器端源码 hook
- 去留：彻底弃用 ego/CDP，只留油猴

## 基线选择（重要）

- 本地仓库 `web-userscript/` 是 2.5.0（80,286B），落后。
- 真正装进篡改猴的是 2.6.4（89,289B），在 `D:\Ai\pokebonk-research\pokebonk-afk\pokebonk-afk.user.js`——含封印弹窗自动选（2.6.1）+ F8 音频保活修复（2.6.4）。
- `C:\Users\onemt\ego-shots\pokebonk-afk.user.js` 是 2.6.3（88,234B），中间态。
- **整合基线 = 2.6.4**，绝不从 2.5.0 开始，否则丢封印/音频修复。

## 能力差距分析（bot.js → 油猴）

### 油猴已具备（无需移植）
防切屏暂停（Document.hidden 重定义 + visibilitychange/blur 拦截 + Worker 接力 + 保活音频）、WASD 弹簧绕圈、Space/Shift/R/E 自动键、自动继续/重开/重试、升级卡 DOM 选卡、打卡/交互弹窗数字键选卡、可交互点导航（.wlabel）、追虚弱精灵、封印弹窗自动选、F8 启停 + F9 面板。

### bot.js 独有能力（DOM 复刻目标）
| 功能 | bot.js 实现 | 油猴 DOM 复刻方案 |
|---|---|---|
| 升级卡按品质/方案精挑 | 拿 offers 对象稀有度 + usePlan + 重抽/放逐 | 已有 rarityTier(text) 按 DOM 中文品质名近似；补：技能优先已有、方案配置读 localStorage 需探 DOM |
| 精灵球/道具选最稀有 | 拿 items id + 稀有度表 | 用弹窗 DOM 文本品质名近似（已有 rarityTier） |
| 祭坛祝福选最稀有 | 拿 opts 稀有度 | DOM 文本品质名近似 |
| 精细走位（危险度/清怪/抓捕） | 拿全部怪物坐标 | 只能用 .wlabel 距离 + 屏幕文本，精度有限（接受） |
| 裂隙两段式开场 | 拿 entrance 坐标导航 + E | DOM 检测"按 E 进入裂缝"提示 + 靠近提示（近似） |
| 圣地/赌场梭哈 | 弹窗内部状态 | DOM 文本判断按钮（近似） |
| 自动开局（主菜单） | 独立定时器点按钮 | DOM 选择器点 开始游戏→经典模式→出发（bot.js 已有同款 flow，直接搬） |

### 明确放弃（DOM 拿不到）
逐帧危险度计算、精确稀有度数值、方案配置（除非游戏 DOM 暴露）、其他需要闭包变量的深度决策。

## 实施步骤

1. **建整合基线**：把 2.6.4 复制到 `web-userscript/pokebonk-afk.user.js`，确认封印/音频修复都在。
2. **搬自动开局**：把 bot.js 的 `autoStart` flow（button.mm-item.play → .mh-pill 经典模式 → button.ls-go → button.btn.big.red 出发）搬进油猴 overlayWatcherTick，每 800ms 节流；只在主菜单/选人界面出现时触发，不干扰对局中。
3. **补弹窗选择增强**：复用 rarityTier，扩展升级/道具/祝福/裂隙遗物弹窗的 DOM 选择器覆盖，技能优先已有保留。
4. **补裂隙两段式 DOM 提示**：检测 HUD 上"按 E 进入"/"撕裂口"文本，走到附近后按 E；没有坐标就靠弹簧绕圈自然靠近。
5. **版本升级**：@version 与 PB_AFK_VERSION 升 2.7.0，README 写明这是全整合版，更新 raw 链接指向仓库 web-userscript/。
6. **一致性校验**：build.js 保证 user.js 与 extension/core.js 字节一致（若保留扩展形态）；@version 与 PB_AFK_VERSION 一致。
7. **验证**：装到篡改猴，游戏页确认 __PB_AFK_ACTIVE__=true、面板功能、封印弹窗自动选、F8 音频恢复、自动开局；观察 1-2 局。
8. **弃用 ego/CDP**：验证通过后停 driver/supervisor，不再拉起。

## 风险与对策

- **游戏换版 DOM 选择器失效**：所有选择器集中定义，加容错（找不到就跳过，不崩脚本）；rarityTier 靠中文品质名，换语言包需更新。
- **2.6.4 是我的修改版，上游 2.5.0**：整合后以仓库为准，README 说明改动来源。
- **同时跑油猴 + bot.js 会双份输入冲突**：整合完成前不要停 ego，整合后必须先停 driver 再装新脚本，避免两套自动化同时按键。
- **F8 语义**：油猴 F8 = 启停整个脚本（含所有整合功能），与之前 bot.js F8 总开关语义一致。

## 验收标准

- 只装油猴脚本（卸载/禁用 ego 相关），挂机一夜星尘持续增长、无自杀/无封禁。
- F8 停 → 全部自动化停 + 音频恢复；F8 开 → 全部恢复。
- 断线重连/主菜单 → 自动进局；封印弹窗自动选；裂隙两段式能开；升级/道具/祝福弹窗自动选。
