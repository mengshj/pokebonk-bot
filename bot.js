// PokéBonk 辅助脚本（页面端）。由 launcher.mjs 注入到游戏页面。
// 离线 / 非排名 / 排名 / 合作 / 对战局均支持自动运行；权限判定统一集中在 checkAllowed(run)。
(() => {                                         // 立即执行函数：把所有变量关在自己的作用域里，不污染游戏
  if (window.__pbBot && !window.__pbReload) return; // 已经注入过一次就不再重复注入（页面重载/启动器重复执行时）
  if (window.__pbBot?.stop) window.__pbBot.stop(); // 热更新（window.__pbReload = true 时）：先停掉旧版本
  window.__pbReload = false;
  const timers = [], keyHandlers = [];          // 本版本开的定时器和热键监听，stop() 时全部清掉
  const every = (f, ms) => timers.push(setInterval(f, ms));

  // ==================== 设置 ====================
  const SETTINGS_KEY = 'pbBot.settings.v4';      // 设置保存在浏览器 localStorage 里的键名
  const defaults = {                             // 所有开关的默认值
    enabled: true,        // 2026-12-05 F8 总开关（挂起/恢复整个 bot，含自动开局；面板可调）
    autoMove: true,       // 自动走位（总开关：收集、躲怪都靠它）
    pathfind: true,       // 2026-12-21 智能寻路：占用网格 + A* 绕障（宏观路由点，微观势场不变；失败自动回退）
    autoDodge: true,      // 被包围时自动滑铲脱身（Shift）
    autoJump: true,       // 自动跳跃（Space），防止被高墙卡住
    jumpMode: 'always',   // always 不停地跳 | stuck 只在卡住时跳
    autoUlt: true,        // 终极技自动释放（R）：攒着等怪多再放
    autoForm: true,       // 极巨化自动释放（F，Forma Máxima）：有充能且 boss 在场时变形（2026-12-04）
    autoOrb: true,        // 战斗功能宝珠自动使用（nv 系统 run.novel.orbs：沉眠/石化/爆裂/治愈；照明/诱惑不自动用）
    rifts: true,          // 裂隙自动化（2026-12-03）：C 开缝 / 3 香开融合缝 / 走向缝入口按 E
    ultMin: 12,           // 10 米内至少多少只怪才放终极技
    iaBoost: 2,           // 地图互动点的整体倍率（越大越爱去互动点，少捡零碎的金币经验）
    clearMob: true,       // 怪多时优先清怪（在怪群外圈绕着打）
    clearMin: 30,         // 15 米内至少多少只怪算“怪多”
    restartOnCatch: false, // 用精灵球抓到宝可梦后自动重开这一局
    ultDive: true,        // 终极技好了就冲进怪最多的地方放，放完马上跑开
    hunt: true,           // 主动击杀值得打的宝可梦：捕捉目标、闪光、宝藏怪、精英、首领
    fight: true,          // 打怪升级：附近有怪就靠过去绕着打
    fightW: 3,            // 打怪的优先级（和捡东西比；越大越爱打怪；面板可调）
    fightDist: 5,         // 打怪时和怪保持的距离（米）
    xpW: 2,               // 经验球的优先级（0 = 不专门去捡，只顺路吸；面板可调）
    autoPick: true,       // 升级时自动选卡
    autoItem: true,       // 精灵球/道具选择时自动选
    autoBless: true,      // 祭坛祝福自动选
    autoModal: true,      // 其它“选一张卡”的弹窗卡住 3 秒后自动选第一张
    autoStyle: true,      // 招式风格选择（精神利刃等招式到 4 级时）自动选第一个
    autoTera: true,       // 太晶水晶选择（Cristal Tera）自动选第一个
    autoVariant: true,    // 招式满级后的变体选择（Variante de）自动选第一个
    autoVitEvo: true,     // 维生素进化（两种维生素满级后弹窗）：按效果评分自动接受进化（不选以后再说）
    autoRoute: true,      // 打完守护者后的路线之径（Caminos de la Ruta）自动选第 1 个
    autoRelic: true,      // 裂隙遗物：优先收藏(方案)/高品质，栏位满了替换最低品质
    autoMerchant: true,   // 神秘商人（nv 遭遇 rocket）：主动前往，优先选高品质道具（传说交易 > 史诗交易）
    autoTablet: true,     // 未知图腾石板（nv 遭遇 tab）：主动前往拾取（每块给一个宝珠，集齐 4 块开未知图腾密室）
    autoSlowpoke: true,   // 井边的呆呆兽（nv 遭遇 slowpoke）：主动前往，默认选第 1 个，不可选则选第 2 个
    autoDelibird: true,   // 信使鸟的快递（nv 遭遇 delibird）：主动前往，弹窗自动点「打开礼物」领宝珠/金币
    sealCount: 0,         // 普通模式挑战守护者前的挑战封印（Sellos del Desafío）自动选几个：0-3
    prefer: 'farm',       // 选卡策略：farm 刷奖励 | rarity 稀有度 | moves 招式 | stats 属性
    usePlan: true,        // 方案（配置计划）里的卡和道具最优先
    autoReroll: true,     // 三张升级卡全是垃圾卡时自动重抽
    keepReroll: 0,        // 重抽次数留几次不用
    autoBanish: true,     // 总出现的垃圾卡自动放逐
    keepBanish: 1,        // 放逐次数留几次不用
    flee: true,           // 死亡保护：血量低时放下一切，逃跑 + 找回血
    fleeHp: 30,           // 血量低于百分之多少开始逃
    watchdog: true,       // 挂机看门狗：长时间卡住 / 弹窗关不掉时自动重开这一局
    watchMin: 2,          // 卡住多少分钟算挂了
    autoMeowth: true,     // 喵喵商店自动购物：金币 > 互动阈值才去；金币 > 全部购买阈值时全部购买+刷新循环
    meowthGold: 10000,    // 喵喵商店互动金币阈值（超过才去互动）
    meowthAllGold: 50000, // 喵喵商店批量购买+刷新金币阈值（超过才触发批量循环）
    shopMinScore: 160,    // 喵喵商店智能购买评分阈值（低于不买；0 = 不限；方案内道具始终优先）
    getMeta: true,        // 局外资源（Bonk 代币、任务线索）
    getMons: true,        // 精灵：捕捉虚弱的野生精灵
    autoReleaseAlly: true, // 队伍已满时：不扔友友球、直接放生新头目；满员换人弹窗（蛋孵化/化石等）自动放生新来的
    autoPorygon: true,    // 多边兽：主动交互（交换道具）
    autoHypno: true,      // 引梦貘人：自动领免费课程并选最优招式；用伤害占比≤8%的弱招式换课程（不花钱/不遗忘维生素）
    freeCage: true,       // 精灵：花钱解救笼子里的精灵（钱够时）
    getLoot: true,        // 地上的金币、经验、道具、招式学习器
    openFree: true,       // 免费精灵球 / 超级球
    openPaid: true,       // 付费精灵球（钱够时；排在免费的之后）
    useMisc: true,        // 其它安全互动：Magnemite、浆果、岩石、卡比兽、祭坛、挑战祭坛
    risky: true,          // 高风险互动：诅咒祭坛/诅咒球、耿鬼祭坛、钻角犀兽（变难换奖励）
    useNpc: true,         // 其它全部：商店、老虎机、百变怪、催眠貘、多边兽、化石、道场、巢穴、Bill（弹窗用最简单的方式处理）
    bossAt3: true,        // 区域剩 3 分钟时去召唤首领
    portal: true,         // 有传送门就进
    autoRestart: false,   // 对局结束后自动开始下一局
    autoDaycare: true,    // 宝可梦培育屋：在主菜单时每 1 小时自动进入并点「全部拾取」一次
    expRepair: true,      // 大探险：回城后自动修理磨损装备
    expRepairScope: 'equipped', // 大探险修理范围：equipped 只修已穿戴 4 槽 | all 工坊「全部修理」
    expStartMode: 'auto', // 大探险自动下一局模式：auto 沿用上一局 | normal 普通山谷 | scav 采集者（不可用回退普通）
    expQuickPick: true,   // 大探险：6 米内附近道具快速拾取，背包满时按价值用高价值地面装备替换低价值背包物品
    expStartMap: 'current', // 大探险自动下一局地图：current 当前选择 | wilds 野性山谷 | safari 狩猎地带
    expExtract: 'smart',  // 大探险撤离策略：fast 第一班就撤 | smart 满包/高价值/红夜前撤 | safe 红夜前最后一班才撤
    expRefuge: true,      // 大探险：工坊·避难所设施自动升级（仓库/工作台/果园/电台，可负担时）
    expExpand: true,      // 大探险：PC 格子满时自动扩容（+10 格，福币不足/达上限则跳过）
    expEquip: true,       // 大探险基地自动穿戴装备（每槽位按游戏道具价值选最优，保留锁定中的当前装备）
    expSell: true,        // 大探险基地 PC 自动售卖可出售战利品（游戏安全规则：保留锁定/闪光/史诗+/高价值）
    expSellMats: false,   // 大探险自动售卖时连材料一起卖（默认关闭=保留材料）
    expOverflowSell: true, // 大探险：PC 满且无法扩容时自动出售低价值史诗/传说装备腾格子
    expOverflowPack: true, // 大探险：PC 溢出（临时背包）物品自动移入背包/安全口袋（清空后才能开局）
    restartDelay: 5,      // 自动下一局前等待的秒数
    maxRuns: 0,           // 最多自动刷几局（0 = 不限）
    collapsed: false,     // 面板是否折叠
    sectionOpen: {},      // 各开关分组展开状态（标题 → true/false）
    advOpen: false,       // 「策略参数」分组展开状态
    panelHidden: false,   // 主面板隐藏开关（F4 或在面板上点 ×；隐藏后按 F4 恢复）
    x: null, y: null,     // 面板拖动后的位置
    logPanel: true,       // 独立游戏日志面板显示开关（半透明；可拖动位置、右下角调大小）
    logTab: 'main',       // 独立日志面板当前页签：main 游戏日志 | nav 寻路日志
    logLocked: false,     // 独立日志面板锁定：禁止拖动/缩放，背景完全透明（只留文字）
    logX: null, logY: null, logW: 300, logH: 170, // 独立日志面板位置与大小（记住）
  };
  let cfg = { ...defaults };                     // 当前生效的设置，先复制一份默认值
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch {} // 读取上次保存的设置覆盖默认值；读不到就忽略
  if (cfg.xpW === 4 && !cfg.xpWSet) cfg.xpW = 2;
  if (cfg.fightW === 6 && !cfg.fightWSet) cfg.fightW = 3;  // 旧默认打怪权重 6 太高，换成 3（自己改过的不动）  // 旧版本存下的默认值 4 太高，自动换成新的默认值 2（自己在面板改过的不动）
  const save = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg)); } catch {} }; // 把当前设置写回 localStorage

  const state = {                                // 运行状态（面板读取它来显示）
    altar: null,               // 正在充能的祭坛 { o, since, best, bestAt }
    altarBan: new WeakMap(),   // 充失败的祭坛 → 到什么时候之前不再去
    allowed: false,            // 当前对局是否允许脚本运行
    reason: '等待对局开始…',   // 面板状态栏文字
    lastFrame: 0,              // 最后一次收到游戏帧的时间
    run: null,                 // 最近一局的对局对象
    runAllowed: false,         // 最近一局是否允许运行（自动下一局只在允许的局之后触发）
    runsDone: 0,               // 本次启动后自动刷完的局数
    totalKills: 0,             // 自动刷完的局累计击杀
    restartAt: 0,              // 上次自动点“再来一局”的时间
    restartTimer: null,        // 等待自动下一局的计时器
    lastUse: 0, lastDodge: 0, lastUlt: 0, lastThrow: 0, lastForm: 0, lastOrb: 0, // 各动作上次触发的时间（防止连发）
    lastExpLoot: 0, expLootLogAt: 0, lastExpExitLog: 0, // 大探险：拾取战利品/撤离点日志节流
    expSellStep: 'idle', expSellAt: 0, expSellPending: 0, expSellCount: 0, expSellLogAt: 0, expSellIdle: false, expSellPrune: 0, // 大探险基地自动售卖状态机
    expEquipIdle: false, expEquipStartAt: 0, expEquipStep: 'idle', expEquipAt: 0, expEquipSlot: 0, expEquipIdx: 0, expEquipTries: 0,
    expEquipCand: null, expEquipCur: null, expEquipPlan: null, expEquipApplied: null, // 大探险基地自动穿戴状态机
    expRepairIdle: false, expRepairStartAt: 0, expRepairStep: 'idle', expRepairAt: 0, expRepairCost: 0, expRepairMode: '', // 大探险基地自动修理状态机
    expRepairEqStep: 'idle', expRepairEqAt: 0, expRepairEqStartAt: 0, expRepairEqSlot: '', expRepairEqName: '', expRepairEqCost: 0, expRepairEqTries: 0, expRepairEqDone: 0, expRepairEqTried: [], // 仅修已穿戴 4 槽
    expExpandIdle: false, expExpandStartAt: 0, expExpandStep: 'idle', expExpandAt: 0, expExpandOldSlots: 0, expExpandCost: 0, expExpandStepN: 10, // 大探险基地 PC 自动扩容状态机
    expRefugeIdle: false, expRefugeStartAt: 0, expRefugeStep: 'idle', expRefugeAt: 0, expRefugeIdx: -1, expRefugeOldLv: 0, expRefugePending: null, expRefugeCount: 0, // 避难所设施自动升级状态机
    expFilterAt: 0, // 大探险：切回「全部」分类/清除隐藏筛选的节流
    expOverflowIdle: false, expOverflowStep: 'idle', expOverflowAt: 0, expOverflowStartAt: 0, expOverflowNeed: 1, expOverflowPicked: [], expOverflowSeal: false, // PC 满且无法扩容时出售腾格
    expOverflowPackIdle: false, expOverflowPackStep: 'idle', expOverflowPackAt: 0, expOverflowPackStartAt: 0, expOverflowPackDone: 0, expOverflowPackTries: 0, expOverflowPackOverCount: 0, expOverflowPackToPocket: false, expOverflowPackName: '', expOverflowPackLogAt: 0, // PC 溢出（临时背包）物品移入背包/安全口袋
    lastExpPotion: 0, lastExpPotionLog: 0, // 大探险：自动使用药水的冷却与日志节流
    lastExpBuff: 0, lastExpBuffLog: 0, lastExpCondLog: 0, // 大探险：强化道具/条件撤离点日志节流
    lastExpQuick: 0, lastExpQuickLog: 0, // 大探险：背包快速拾取/价值替换节流
    expSkipExitLogAt: 0, // 大探险：撤离点开启但按策略继续搜刮的日志节流
    lastExpScav: false, // 上一局大探险是否为采集者模式（决定下一局点击哪个进入按钮）
    expNextStep: 'idle', expNextAt: 0, expNextStableAt: 0, expNextLogAt: 0, expNextScav: false, expNextMapTries: 0, // 大探险：基地自动化完成后自动开启下一局
    target: '',                // 当前正在去拿的东西（面板显示）
    pickHover: null,           // 捡道具防绕圈：贴身后迟迟拿不到的拾取物 { x, z, label, since, minD }
    modalEl: null,             // 当前正在处理的弹窗元素
    modalSeen: 0,              // 这个弹窗第一次出现的时间
    modalStep: 0,              // 处理到第几步：0 还没动 / 1 已经选过一次 / 2 正在关闭
    modalOurs: false,          // 这个弹窗是不是脚本自己互动打开的（只有自己打开的才会去关）
    stylePicked: null,         // 已经自动选过风格的弹窗元素（同一个弹窗只点一次）
    teraPicked: null,          // 已经自动选过太晶水晶的弹窗元素（同一个弹窗只点一次）
    variantPicked: null,       // 已经自动选过变体的弹窗元素（同一个弹窗只点一次）
    vitEvoPicked: null,        // 已经自动选过维生素进化的弹窗元素（同一个弹窗只点一次）
    routePicked: null,         // 已经自动选过路线之径的弹窗元素（同一个弹窗只点一次）
    merchantPicked: null,      // 已经自动选过神秘商人交易的弹窗元素（同一个弹窗只点一次）
    slowpokePicked: null,      // 已经自动选过井边的呆呆兽的弹窗元素（同一个弹窗只点一次）
    delibirdPicked: null,      // 已经自动领过信使鸟快递的弹窗元素（同一个弹窗只点一次）
    cardInfos: new Map(),      // offerCard 渲染时记录的招式数值（卡名 → 归一化数值），用于引梦貘人课程选卡
    hypnoEl: null,             // 当前正在处理的引梦貘人弹窗元素
    hypnoAt: 0,                // 进入这个引梦貘人弹窗视图的时间
    hypnoActed: false,         // 这个视图里是否已经点过一次（防止点空）
    hypnoActAt: 0,             // 上次操作引梦貘人弹窗的时间
    porygonEl: null,           // 当前正在处理的多边兽祭坛弹窗元素
    porygonAt: 0,              // 进入这个多边兽祭坛弹窗的时间
    dojoEl: null,              // 当前正在处理的道场弹窗元素
    dojoAt: 0,                 // 上次操作道场弹窗的时间（等渲染/重绘）
    dojoStep: 0,               // 道场进度：0 未选挑战 / 1 已选挑战等选祝福 / 2 已选祝福待确认 / 3 已确认
    dojoChoice: null,          // 选中的道场挑战 { i, el, key, belt }
    dojoSkip: new WeakSet(),   // 弹窗里全是排除挑战的道场 → 这一区不再去
    shopEl: null,              // 当前正在处理的喵喵商店弹窗元素
    shopAt: 0,                 // 上次操作喵喵商店弹窗的时间
    shopOurs: false,           // 这个喵喵商店是不是脚本互动打开的
    shopAll: false,            // 这次喵喵商店是否进入「批量购买+刷新」循环（保留兼容）
    shopSmart: false,          // 这次喵喵商店是否走智能购买流程
    shopDefs: null,            // 喵喵商店道具定义表（launcher showShop hook 传入：rarity/mods/max/name）
    shopInfoStock: null,       // showShop hook 传入的初始库存信息（have/max/can，仅参考）
    shopStockSig: '',          // 商店弹窗打开时的库存 key 签名（判断 DOM 卡片是否仍对应当前库存）
    shopDone: null,            // 已经处理完、等待关闭的喵喵商店弹窗元素
    lastAllyRelease: 0,        // 上次放生支援头目的时间（防连按）
    partyPicked: null,         // 已经自动放生过新队员的满员换人弹窗元素（同一个弹窗只点一次）
    relicEl: null,             // 当前正在处理的裂隙遗物弹窗元素
    relicAt: 0,                // 上次操作遗物弹窗的时间（等渲染稳定）
    relicStep: 0,              // 遗物选择进度：0 未选 / 1 已选，等替换界面 / 2 已决定
    relicChoice: null,         // 已选遗物信息 { plan 是否收藏/方案, rarity 品质 }
    sealStep: 0,               // 挑战封印进度：0 未选 / 1 已按回车等确认（失败再点确认按钮）
    sealConfirmAt: 0,          // 上次按回车确认挑战封印的时间
    riftCardStep: 0,           // 裂隙卡进度：0 未按 E / 1 已按 E 等面板消失（失败再点确认按钮）
    riftConfirmAt: 0,          // 上次在裂隙卡里按 E 开启的时间
    lastRiftE: 0,              // 上次在裂隙口按 E 查看裂隙的时间
    session: null,             // 最近一次脚本互动：{ kind 种类, start 时间, acted 是否已经在弹窗里选过 }
    oursGoneAt: 0,             // 上一个脚本打开的弹窗消失的时间
    exitTry: 0,                // 上次尝试关闭弹窗的时间
    visited: new WeakMap(),    // 已经互动过的东西 → 时间（同一个东西不反复去）
    stuckX: 0, stuckZ: 0, stuckAt: 0, // 卡墙检测：上次记录的位置和时间
    stuckFor: 0,               // 已经连续卡了多少秒
    sidestep: null,            // 卡太久时临时绕路的方向 { x, z, until }
    holdSpace: false,          // 脚本是不是正按着空格（滑翔用），只松开自己按的
    log: [],                   // 面板底部的最近动作记录
    navLog: [],                // 寻路 / 卡墙绕路日志（独立日志面板的「寻路日志」页签）
    diag: {
      frameMs: 0, frameMax: 0, steerMs: 0, steerMax: 0,
      modalMs: 0, modalMax: 0, tickMs: 0, tickMax: 0,        // 500ms 弹窗处理 / 300ms 面板刷新耗时
      longTaskN: 0, longTaskMax: 0, longTaskAt: 0,           // PerformanceObserver longtask 统计（>50ms 主线程长任务）
      longTaskBy: {}, longTaskMaxBy: 'game',                 // 长任务归因：game / bot:frame / bot:modal / bot:panel（bot 操作耗时 ≥25ms 才计入 bot）
      lastAt: 0, maxAt: 0,
    },
    errCount: 0, lastErr: null, // 异常统计：frame / 定时器 / 面板刷新捕获到的错误次数与最近一条 {at, where, msg}
    portalSince: 0, portalSkipUntil: 0, // 传送门久未进入保护（连续强制去传送门 90s → 跳过 60s）
    daycareStep: 'idle', daycareAt: 0, daycareClickAt: 0, daycareTries: 0, daycareReadyBefore: '', daycareBackAt: 0, daycareLogAt: 0, // 培育屋每小时自动收取状态机
    daycare: { lastAt: 0, lastResult: '' }, // 培育屋上次收取时间（Date.now，持久化）与结果
    runTrack: null,            // 当前对局收益统计（金币/击杀/等级/目标分布/A*/异常），对局结束写日志
    runTrackIndex: 0,          // 已开始统计的对局序号
    lastRunSummary: null,      // 最近一局统计结果
    runSummaries: [],          // 最近 10 局统计结果（最新在前）
    devTrace: false,           // 开发调试：开启后记录最近一次 steer 候选评分/决策（window.__pbBot.setTrace(true)）
    lastInfo: null,            // 开发调试：最近一次 steer 的统计信息 { danger, close, near10, ... }
    lastDir: null,             // 开发调试：最近一次 steer 输出方向 [x, z]
    lastSteer: null,           // 开发调试：最近一次目标选择的候选/最佳快照
    traceCands: null,          // 开发调试：pickCands 计算的候选最终代价
  };
  try { Object.assign(state.daycare, JSON.parse(localStorage.getItem('pbBot.daycare.v1') || '{}')); } catch {} // 培育屋上次收取时间（跨刷新保留）
  let logRev = 0;              // 日志版本号：面板只在有新日志时重绘日志框，否则每次定时器都 join 80 行很浪费
  const pushLog = (arr, msg) => { logRev++; arr.unshift(new Date().toLocaleTimeString() + ' ' + msg); arr.length = Math.min(arr.length, 80); }; // 记一条日志，保留最近 80 条
  const log = (msg) => pushLog(state.log, msg);       // 普通动作日志（主面板显示前 6 条，独立日志面板「游戏日志」显示全部）
  const logNav = (msg) => pushLog(state.navLog, msg); // 寻路日志（独立日志面板「寻路日志」页签）
  function noteError(where, e) {                      // 记录被捕获的异常（供面板诊断 / debug.mjs 查看）
    state.errCount++;
    state.lastErr = { at: Date.now(), where, msg: String(e?.stack || e?.message || e).slice(0, 300) };
  }
  // 记录 bot 自身操作的时间区间（frame / modal / panel），供 longtask 回调判断长任务是否由 bot 引起
  function recordBotOp(where, t0, t1) {
    try {
      const ops = state.botOps || (state.botOps = []);
      ops.push({ where, t0, t1 });
      if (ops.length > 24) ops.shift();
    } catch {}
  }
  let longTaskObs = null;                             // 主线程长任务监控（>50ms；Chromium PerformanceObserver）
  try {
    if (typeof PerformanceObserver === 'function') {
      longTaskObs = new PerformanceObserver((list) => {
        const dg = state.diag;
        for (const ent of list.getEntries()) {
          dg.longTaskN++;
          const start = ent.startTime, end = start + ent.duration;
          let who = 'game';
          try {
            for (const op of state.botOps || []) {     // 只把耗时明显（≥25ms 或 ≥50% 长任务）的 bot 操作归到 bot；游戏帧内顺带调用的微小钩子不算
              if (op.t1 < start || op.t0 > end) continue;
              const dur = op.t1 - op.t0;
              if (dur >= 25 || dur >= ent.duration * 0.5) { who = 'bot:' + op.where; break; }
            }
          } catch {}
          dg.longTaskBy[who] = (dg.longTaskBy[who] || 0) + 1;
          if (ent.duration > dg.longTaskMax) { dg.longTaskMax = ent.duration; dg.longTaskMaxBy = who; }
          dg.longTaskAt = performance.now();
        }
      });
      longTaskObs.observe({ entryTypes: ['longtask'] });
    }
  } catch { longTaskObs = null; }

  // ==================== 【在线/排名模式检测】（始终开启，不可关闭） ====================
  // 返回 [是否允许运行, 面板上显示的状态文字]。
  // 数据来源：run.meta.ticket —— 开局时游戏向服务器 POST /runs 得到的“对局票据”：
  //   ticket.offline = true  → 连不上服务器、选择离线游玩（不计进度/排名）
  //   ticket.id 为空         → 同上，没有服务器端对局
  //   ticket.ranked          → 服务器判定这局是否进排行榜
  // 所有自动功能（走位、收集、互动、捕捉、首领、传送门、选卡、选道具、祝福、弹窗、自动下一局）都先经过这里。
  // 当前策略：离线局 / 非排名局 / 排名局 / 合作局 / 对战局全部允许自动操作；如以后要收紧，只改这个函数。
  function checkAllowed(run) {
    const t = run?.meta?.ticket;                               // 取出这局的对局票据
    if (!t) return [true, '没有对局信息，运行中'];   // 读不到票据 → 仍运行
    if (run.coop) return [true, '合作局，运行中'];    // 多人合作
    if (run.duel) return [true, '对战局，运行中'];    // 对战
    if (t.offline || !t.id) return [true, '离线局，运行中'];  // 离线局 → 允许
    if (t.ranked === false) return [true, '非排名局，运行中']; // 服务器明确不计排名 → 允许
    return [true, '排名局，运行中'];                        // 其余（排名局）→ 也运行
  }
  // =====================================================================================

  // ==================== 目标优先级 ====================
  // 权重越大越优先；实际排序 = 距离 ÷ 权重 × 目标附近怪物的惩罚。0 = 不去。
  // 优先级大致是：局外资源 / 精灵 > 免费宝箱 > 地上的钱和道具 > 其它免费互动 > 付费的 > 经验球。
  const PICKUP_W = {                             // 地上拾取物（游戏内部种类名 → 权重）
    candy: 9,                                    // 神奇糖果
    chestkey: 10,                                // 宝箱钥匙
    coin: 6,                                     // 金币
    'tm-swords': 8, 'tm-agility': 8, 'tm-iron': 8, 'tm-thunder': 8, 'tm-payday': 8, // 招式学习器
    magnet: 8, bomb: 6, repel: 5,                // 磁铁、炸弹、驱虫喷雾
    heal: 2,                                     // 回血（残血时会提高）
    xp: 1.2,                                     // 经验球（太多了，权重最低）
  };
  const PICKUP_KINDS = ['xp', 'coin', 'heal', 'magnet', 'bomb', 'repel', 'candy', 'chestkey', 'tm-swords', 'tm-agility', 'tm-iron', 'tm-thunder', 'tm-payday']; // 游戏里拾取物种类的顺序（kind[i] 是这里的下标）
  const isLootLabel = (lbl) => lbl === '探险战利品' || Object.prototype.hasOwnProperty.call(PICKUP_W, lbl); // 无需按 E、走过去即可拾取的地面物品
  // 宝珠（novel.orbs，build mxua1qy7 源码实证）：战斗类 = 沉眠/石化/爆裂/治愈；照明（地图标记）、诱惑（吸经验）属探索拾取类，不自动用
  const ORB_CN = { sleep: '沉眠宝珠', stun: '石化宝珠', blast: '爆裂宝珠', heal: '治愈宝珠', light: '照明宝珠', magnet: '诱惑宝珠' };

  // 最后的首领关（游戏的判断：第 4 区是圣域；没有圣域的地图第 3 区就是最终战）
  // 0.10.51 兼容：endless/relay 由布尔改成对象（模式配置），用 !! 归一成"是否处于该模式"。
  //   老版本 run.endless=true(布尔)/null；新版本 = {...配置对象}/null。两者都要 truthy 判定。
  //   注意 relay 是经典多区推进（要打 boss），不该被当成 endless 排除——只有真·无尽(tower/expedition/endless.run)才跳过 boss。
  const isEndless = (run) => !!(run.endless && (typeof run.endless !== 'object' || run.endless.run)) && !(run.relay && run.relay.active);
  const isFinal = (run) => !isEndless(run) && !run.tower && !run.expedition && (run.sanctuary || run.stage >= 4 || (run.stage >= 3 && !run.biome?.sanctuary));
  const bossTime = (run) => !isEndless(run) && !run.tower && !run.expedition && ((run.stageTime || 0) >= 360 || isFinal(run)); // 2026-12-04：420→360（剩 4 分钟就召唤）。原因：页面卡死/自杀重拉让新局从 Lv1 重开，活到 420s 才召唤的话很多局根本打不到 boss；提前 1 分钟给 boss 更多击杀窗口，boss 打完进传送门继续推进。最终关仍一进来就开。

  // 能不能融合：至少两个“单独的”招式（不是融合招式、没被合并、不是随机/天气/强化类）升到了 8 级（游戏融合机的要求）
  // build mxua1qy7 对齐：游戏 Rl() 只允许 arch 不是 fusion，且 weather/buff 招式不进融合机（除非招式在队伍配置里，这里不细分）。
  const moveSig = (run) => (run.player?.moves || []).map((m) => m ? (m.def?.id ?? '?') + ':' + (m.level || 0) : '-').join(','); // 招式组合的“指纹”
  // 友友球队伍满了没有（游戏：队伍上限 = 局外队伍格数 + 船票道具；满了再抓会弹出“换掉谁”的窗口）
  const teamFull = (run) => { const al = run.allies; try { return !!al && (al.team?.length ?? 0) >= al.cap; } catch { return false; } };
  function fuseReady(run) {
    if (state.billSkipSig && state.billSkipSig === moveSig(run)) return false;   // 这套招式没有可用新融合（无组合/MissingNo./已拥有）→ 招式变了之前不再去
    const mv = run.player?.moves || [];
    return mv.filter((m) => m && !m.def?.fusion && !m.link && !(m.parents?.length) && !['random', 'weather', 'buff', 'fusion'].includes(m.def?.arch) && (m.level || 0) >= 8).length >= 2;
  }
  const isPurple = (o) => o && ((o.kind === 'altar' && (o.data?.tier === 2 || o.data?.tier === 3)) || o.kind === 'greed'); // 紫色（史诗/耿鬼）和金色祭坛
  const purpleOk = (run) => false;               // 金色、紫色祭坛：永远不开
  // ===== 新遭遇系统 nv（build mxua1qy7 源码实证）=====
  //   神秘商人：placeEncounter → addNovel(kind='nv', data={nv:'enc', scene:'rocket'})，按 E 弹 3 张 nv-card 交易。
  //   未知图腾石板：placeTablet → addNovel(kind='nv', data={nv:'tab'}, 201)，按 E 直接拾取（takeTablet：每块给 1 个宝珠，
  //   集齐 4 块开启未知图腾密室——传奇道具 + 2 个超级球）。
  //   井边的呆呆兽：addNovel(kind='nv', data={nv:'enc', scene:'slowpoke'})，按 E 弹 nv-cards：第 1 张「Despertarlo/
  //   Wake it up/叫醒它」（需要水/超能属性招式，否则 .off）、第 2 张「Esperar a su lado/Wait by its side/在它身边等待」
  //   （圈内站 15 秒得稀有或更好道具）、第 3 张「继续赶路」。
  //   太晶水晶：placeTera → addNovel(kind='nv', data={nv:'tera', model:'ruins_crystals'})，按 E 弹「Cristal Tera」选一个
  //   太晶属性（30 秒内该属性招式 +50% 伤害）；弹窗由原有 nvTera 分支按 cfg.autoTera 自动选第 1 张。
  // ===== 大探险 / 探险模式（mode='expedition'，build mxx4lhb2 源码实证）=====
  //   run.expedition.exits 是定时撤离点（day.windows=[150,330,510,690,870,1080]、plan[win] 决定哪个口开启；
  //   开启后 openExit 在圈内自动 channel 15s 撤离，离开圈进度按 25%/s 衰减，出去后 out=true/lifting 起飞结束）。
  //   crates/vaults/rooms 需按 E 开始 opening 并留在 r+1.2 内读条；vault guard=0 唤醒守卫、guard=1 等击杀、guard=2 开启。
  //   clues 揭示 den（接近 den 46m 生成 Alpha 首领）；ground 物品要靠近按 E 拾取（game 的 pickUp/nearLoot）。
  const EXP_SUB_CN = { crate: '火箭队宝箱', convoy: '火箭队车队宝箱', room: '火箭队房间', vault: '古代密室', clue: '线索', crater: '陨石坑',
    den: '宝藏巢穴', exit: '撤离点', xjeep: '吉普车撤离点', xboat: '小船撤离点', xpaid: '应急出口' };
  const EXP_E_SUBS = new Set(['crate', 'convoy', 'vault', 'room', 'clue', 'crater']); // 需要按 E 交互的探险对象
  const isMerchant = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'rocket';
  const isTablet = (o) => o?.kind === 'nv' && o.data?.nv === 'tab';
  const isSlowpoke = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'slowpoke';
  const isTera = (o) => o?.kind === 'nv' && o.data?.nv === 'tera';
  // 信使鸟的快递（build mxvoz5gb 源码实证）：placeEncounter → addNovel 225，data={nv:'enc', scene:'delibird'}，
  //   按 E 弹 nv-cards：1 张「打开礼物/Abrir el regalo/Open the gift」+ 取消「继续赶路」；act → novel.giveOrb()
  //   （宝珠槽 <2 给随机战斗宝珠，满了给 Pokédólares），随后 used=true。
  const isDelibird = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'delibird';
  const nvLabel = (o) => isMerchant(o) ? '神秘商人' : isSlowpoke(o) ? '井边的呆呆兽' : isDelibird(o) ? '信使鸟的快递' : isTablet(o) ? '未知图腾石板' : isTera(o) ? '太晶水晶'
    : o?.kind === 'exp' ? (EXP_SUB_CN[o.data?.sub] || '探险物品') : o.kind;
  // 大探险撤离决策：fast=第一班就撤；safe=红夜前最后一班（690s）起才撤；
  // smart=背包满/有高价值战利品（稀有度≥3 或闪光）/开过宝库或首领/背包≥75%/红夜前最后一班才撤。
  function expShouldExtract(run, exp) {
    if (!exp) return false;
    const mode = cfg.expExtract || 'smart';
    if (mode === 'fast') return true;
    const t = run?.time || 0;
    const night = exp.day?.night ?? 840;
    if (mode === 'safe') return t >= night - 150;    // 红夜（840s）前最后一班窗口约 690s
    if (t >= night - 150) return true;
    let bagFree = null;
    try { if (typeof exp.bagFree === 'function') bagFree = exp.bagFree(); } catch {}
    if (bagFree === 0) return true;
    let filled = 0, total = 0, high = false;
    try {
      const bag = Array.isArray(exp.bag) ? exp.bag : [];
      total = bag.length;
      for (const x of bag) {
        if (!x) continue;
        filled++;
        const it = x.it || x;
        if ((it.r ?? 0) >= 3 || it.sh) high = true;
      }
    } catch {}
    if (high) return true;
    try {
      const p = exp.pocket?.it || exp.pocket;
      if (p && ((p.r ?? 0) >= 3 || p.sh)) return true;
    } catch {}
    const c = exp.counts || {};
    if ((c.trophy || 0) > 0 || (c.vault || 0) > 0 || (c.boss || 0) > 0) return true;
    if (total > 0 && filled >= Math.max(6, Math.floor(total * 0.75))) return true;
    return false;
  }
  // 下一次撤离窗口是否临近到“现在再开箱/开密室会来不及撤离”（用于阻止启动长读条动作）
  function expWindowPressure(run, exp) {
    if (!exp || exp.openExit || exp.out || (exp.lifting || 0) > 0) return false;
    let nw = null;
    try { if (typeof exp.nextWindow === 'function') nw = exp.nextWindow(); } catch {}
    if (!nw?.exit || nw.at == null) return false;
    const mode = cfg.expExtract || 'smart';
    const night = exp.day?.night ?? 840;
    const willExtract = mode === 'fast' || expShouldExtract(run, exp) || nw.at >= night - 150;
    if (!willExtract) return false;
    const p = run.player?.pos; if (!p) return false;
    const d = Math.hypot(nw.exit.x - p.x, nw.exit.z - p.z);
    const eta = d / 8 + 18;                        // 跑图时间 + 读条约 15s + 余量
    return (nw.at - (run.time || 0)) <= eta;
  }
  // 大探险背包快速拾取：每 450ms 扫描 6 米内可见地面物品（等价于打开背包「En el suelo」列表），
  // 直接调用游戏 pickUp 按价值从高到低快速拾取；背包满时找地面高价值装备与背包最低价值物品
  // 调用 swapGroundBag 互换（对应背包界面拖拽交换，丢弃低价值拾取高价值），不碰锁定/闪光/钥匙/卡牌/复活等。
  const EXP_RAR_CN = ['普通', '少见', '稀有', '史诗', '传说'];
  function expIsGearItem(it) { return !!it && it.d != null; }
  function expItemValue(it) {
    if (!it) return 0;
    const r = Math.max(0, Math.min(4, it.r ?? 0)), sh = it.sh ? 3 : 1;
    if (it.d != null) {                            // 装备：稀有度/等级/闪光/耐久（与游戏价值公式同结构）
      return [5, 13, 34, 150, 800][r] * (0.7 + (it.lv || 1) / 30) * sh *
        (0.5 + 0.5 * Math.max(0, Math.min(100, it.d ?? 100)) / 100);
    }
    return [4, 10, 30, 80, 200][r] * Math.max(1, it.q ?? 1) * sh;
  }
  function expItemDesc(it) {
    if (!it) return '物品';
    const rn = EXP_RAR_CN[Math.max(0, Math.min(4, it.r ?? 0))] || '普通';
    if (it.d != null) return `${rn} Lv.${it.lv || 1} 装备`;
    return `${rn} 物品${(it.q ?? 1) > 1 ? `×${it.q}` : ''}`;
  }
  // 从 .gcell 图标 src 取物品基础 key（图标文件名 = 物品 key，如 set-silph-gem.png）
  function expGearImgKey(cell) {
    if (!cell) return '';
    const img = cell.querySelector ? cell.querySelector('img') : null;
    const src = (img && (img.getAttribute('src') || img.src)) || '';
    try { return decodeURIComponent(src.split('?')[0].split('/').pop() || '').replace(/\.[^.]+$/, ''); } catch { return ''; }
  }
  // 套装物品 key 以 set- 开头（set-rocket-*/set-silph-*/set-dojo-*，build mxx4lhb2 源码实证）
  function expIsSetGearCell(cell) { return /^set-/.test(expGearImgKey(cell)); }
  // 背包可空位（优先用游戏 exp.bagFree，读不到再数空格）
  function expBagFreeSlots(exp) {
    try {
      if (typeof exp?.bagFree === 'function') {
        const n = exp.bagFree();
        if (Number.isFinite(n)) return Math.max(0, n);
      }
    } catch {}
    const bag = Array.isArray(exp?.bag) ? exp.bag : [];
    return bag.filter((x) => !x).length;
  }
  // 背包里最低价值且可被地面装备替换的物品（排除锁定/闪光/套装/钥匙/卡牌/TM/化石/复活/保险物品）
  function expBagLowItem(exp) {
    const bag = Array.isArray(exp?.bag) ? exp.bag : [];
    let low = null;
    for (let k = 0; k < bag.length; k++) {
      const x = bag[k], it = x?.it; if (!it) continue;
      const b = it.b || '';
      if (it.lk || it.sh || /^key-|^card-|^tm-|^set-|fossil/.test(b) || b === 'revive') continue;
      try { if (Array.isArray(exp.ins) && exp.ins.includes(x.id)) continue; } catch {}
      const v = expItemValue(it);
      if (!low || v < low.v) low = { i: k, v, it };
    }
    return low;
  }
  // 地面装备是否值得替换背包最低价值物品（需明显更值钱：> 旧值×1.1+1）
  function expSwapGain(it, low) {
    if (!low || !expIsGearItem(it) || (it.d ?? 100) <= 0) return 0;
    const v = expItemValue(it);
    return v > low.v * 1.1 + 1 ? v : 0;
  }
  function expQuickPickTick(run, now) {
    const exp = run?.expedition;
    if (!cfg.enabled || !cfg.expQuickPick || !exp || exp.out || (exp.lifting || 0) > 0) return;
    if (now - (state.lastExpQuick || 0) < 450) return;
    const p = run.player?.pos; if (!p) return;
    const listGrounds = () => {
      try {
        if (typeof exp.groundList === 'function') return exp.groundList();
        return (exp.ground || []).filter((g) => { try { return !exp.lootShown || exp.lootShown(g); } catch { return true; } });
      } catch { return []; }
    };
    const near = listGrounds().filter((g) => g && g.inv?.it && g.landed && !g.keep && !g.pack && Math.hypot(g.x - p.x, g.z - p.z) < 6);
    state.lastExpQuick = now;
    if (!near.length) return;
    near.sort((a, b) => expItemValue(b.inv.it) - expItemValue(a.inv.it));
    let picked = 0;
    const fitsFn = typeof exp.fits === 'function' ? exp.fits.bind(exp) : null;
    const pickUpFn = typeof exp.pickUp === 'function' ? exp.pickUp.bind(exp) : null;
    let bagFree = expBagFreeSlots(exp);
    if (pickUpFn) {
      for (const g of near) {
        const it = g.inv?.it; if (!it) continue;
        if (fitsFn) { let okFit = false; try { okFit = !!fitsFn(it); } catch { okFit = true; } if (!okFit) continue; }
        // 容量保护：最后 1-2 格留给高稀有度/闪光装备，不自动吸走低价值杂物
        if (expIsGearItem(it) && bagFree <= 2) {
          const rr = it.r ?? 0;
          if (bagFree <= 1 && rr < 2 && !it.sh) continue;
          if (bagFree === 2 && rr < 1 && !it.sh) continue;
        }
        let ok = false; try { ok = !!pickUpFn(g); } catch {}
        if (ok) { picked++; bagFree = Math.max(0, bagFree - 1); if (bagFree === 0) break; }
      }
    }
    if (picked && now - (state.lastExpQuickLog || 0) > 2000) {
      state.lastExpQuickLog = now;
      log(`大探险：背包快速拾取 ${picked} 件附近物品`);
    }
    // 背包满时按价值替换：地面高价值装备 ↔ 背包最低价值可丢弃物品
    if (typeof exp.swapGroundBag !== 'function') return;
    bagFree = expBagFreeSlots(exp);
    if (bagFree > 0) return;                       // 还有空格：pickUp 已自动放入
    for (let turn = 0; turn < 4; turn++) {
      const low = expBagLowItem(exp);
      if (!low) break;
      let bestG = null, bestV = 0;
      for (const g of listGrounds()) {
        if (!g || !g.inv?.it || !g.landed || g.keep || g.pack) continue;
        if (Math.hypot(g.x - p.x, g.z - p.z) >= 6) continue;
        const v = expSwapGain(g.inv.it, low);
        if (v > bestV) { bestV = v; bestG = g; }
      }
      if (!bestG) break;
      const incoming = bestG.inv.it;
      let ok = false;
      try { ok = !!exp.swapGroundBag(bestG, low.i); } catch {}
      if (!ok) break;
      log(`大探险：背包已满，丢弃低价值「${expItemDesc(low.it)}」（价值 ${Math.round(low.v)}）→ 拾取高价值「${expItemDesc(incoming)}」（价值 ${Math.round(bestV)}）`);
      if (expBagFreeSlots(exp) > 0) break;
    }
  }
  function expWeight(run, o) {                   // 大探险互动对象权重（撤离点/应急出口由专门的撤离处理，不占普通候选）
    const exp = run?.expedition;
    if (!exp || exp.out || (exp.lifting || 0) > 0) return 0;
    if (o.data?.hide || o.data?.opening) return 0;
    const hp = run.player.hp / run.player.maxHp;
    // 撤离窗口临近时不再开始开箱/密室等长读条动作（clue/crater 是即时交互不受影响）
    const sub0 = o.data?.sub;
    if ((sub0 === 'crate' || sub0 === 'room' || sub0 === 'vault' || sub0 === 'den') && expWindowPressure(run, exp)) return 0;
    // 区域噪音过高且血量不满时避免再触发噪音/精英潮（不主动开箱/密室/房间）
    if ((sub0 === 'crate' || sub0 === 'room' || sub0 === 'vault') && hp < 0.65) {
      let noise = 0;
      try { if (typeof exp.ext?.noiseNow === 'function') noise = exp.ext.noiseNow(); } catch {}
      if (noise >= 0.85) return 0;
    }
    switch (o.data?.sub) {
      case 'crate': return o.data?.convoy ? 24 : 16 + Math.min(3, o.data?.tier || 1);   // 火箭队宝箱：免费战利品
      case 'room': {                                                                  // 火箭队房间：锁着时要有钥匙/万能钥匙
        if (o.data?.locked) {
          let has = false;
          try { has = !!(exp.carries?.(o.data.key) || exp.carries?.('key-master')); } catch {}
          if (!has) return 0;
        }
        return 20;
      }
      case 'vault': {                                                                 // 古代密室：guard=0 唤醒守卫(需血量)，guard=1 等击杀，guard=2 直接开
        const g = o.data?.guard ?? 0;
        if (g === 1) return 0;
        if (g === 0) return hp > 0.55 ? 18 : 0;
        return 24;
      }
      case 'clue': {                                                                  // 线索：巢穴已现身/首领已打完则不再捡
        const ext = exp.ext;
        if (ext?.bossDown || (ext?.den && !ext.den.data?.hide)) return 0;
        return 13;
      }
      case 'crater': return 16;                                                       // 陨石坑碎片
      case 'den': {                                                                   // 宝藏巢穴：靠近触发 Alpha 首领；打完后不再去
        const ext = exp.ext;
        if (!ext || ext.den?.data?.hide || ext.bossDown) return 0;
        return hp > 0.5 ? 15 : 0;
      }
      default: return 0;                                                              // exit / xjeep / xboat / xpaid 由撤离逻辑处理
    }
  }
  function objectWeight(run, o) {                // 地图互动物的权重（0 = 不碰）
    if (!o || (o.used && o.kind !== 'portal')) return 0;      // 已经用过的跳过（传送门除外）
    const seen = state.visited.get(o);                        // 脚本互动过的：NPC 类这一区不再去；传送门 20 秒后再试；
    if (seen && performance.now() - seen < (o.kind === 'bill' || isMerchant(o) ? 60000 : NPC_KINDS.has(o.kind) ? Infinity : o.kind === 'portal' ? 1500 : 4000)) return 0; // 宝箱等 4 秒后还没打开就再试（游戏开箱有 1.7 秒冷却）；传送门 1.5 秒后再按一次（附近有没开的超级球时游戏要按两次）
    const ia = run.interactables, gold = run.gold || 0, hp = run.player.hp / run.player.maxHp;
    if (o.kind === 'bonk' || o.data?.lead) return cfg.getMeta ? 16 : 0;         // 局外资源：Bonk 代币、任务线索
    switch (o.kind) {
      case 'freechest': return cfg.openFree ? 15 : 0;                           // 超级球（免费）
      case 'chest': {
        if (o.data?.gift) return cfg.openFree ? 15 : 0;                         // 赠送的精灵球（免费）
        let cost = Infinity; try { cost = ia.chestCost(); } catch {}
        return cfg.openPaid && gold >= cost ? 15 : 0;                            // 付费精灵球：钱够才去，排在免费的后面
      }
      case 'cage': {                                                            // 笼子里的精灵：花钱解救
        let cost = Infinity; try { cost = ia.cageCost(); } catch {}
        return cfg.freeCage && gold >= cost ? 15 : 0;  // 解救笼中精灵：第 4 优先（和祭坛、精灵球同档）
      }
      case 'magnet': return cfg.useMisc ? 14 : 0;                               // Magnemite：吸全图经验
      case 'berry': return cfg.useMisc && hp < 0.7 ? 4 + (1 - hp) * 6 : 0;     // 浆果：回 50% 血，越残越优先
      case 'rock': return cfg.useMisc ? 14 : 0;                                 // 岩石：打碎掉钱
      case 'snorlax': return cfg.useMisc ? 15 : 0;                              // 卡比兽
      case 'altar': return cfg.useMisc && !o.data?.sealed && (!isPurple(o) || purpleOk(run)) && !((state.altarBan.get(o) || 0) > performance.now()) ? 15 : 0;              // 祝福祭坛：站进圈里充能
      case 'challenge': return cfg.useMisc && hp > 0.5 && (run.player.level || 0) >= 30 ? 15 : 0; // 挑战：30 级以后才去                 // 挑战祭坛：打赢一波给超级球（血量够才去）
      case 'cursed': case 'cursedchest': return cfg.risky && hp > 0.5 ? 15 : 0;  // 诅咒祭坛 / 诅咒球
      case 'greed': return cfg.risky && hp > 0.5 ? 15 : 0;                      // 耿鬼祭坛（Gengar acepta tu desafío：+20% 难度 换 +25% XP/金币）；build mxvoz5gb 实证：E 互动 → used=true
      case 'rhydon': return cfg.risky && !run.bossSpawned && (run.roars || 0) < 3 && hp > 0.6 ? 14 : 0; // 钻角犀兽：首领还没召唤、还没开满 3 层才去
      case 'boss': case 'shrine':                                               // 召唤首领
        return cfg.bossAt3 && !run.bossSpawned && bossTime(run) ? 9 : 0;
      case 'portal':                                                            // 传送门
        return cfg.portal ? 6 : 0;
      case 'ditto': return cfg.useNpc && run.player.items?.size ? 14 : 0;      // 百变怪：复制一个道具（有道具才去）
      case 'meowth': return cfg.useNpc && (!cfg.autoMeowth || (run.gold || 0) > (cfg.meowthGold ?? 10000)) ? 14 : 0; // 喵喵商店：超过互动金币阈值才去（autoMeowth 开时）
      case 'dojo': return cfg.useNpc && !state.dojoSkip.has(o) && !(run.dojo && !run.dojo.done) && (run.player.level || 0) > 100 ? 15 : 0; // 空手道馆：等级超过 100 级才交互（挑战/祝福在弹窗里按策略选）
      case 'bill': return cfg.useNpc && fuseReady(run) ? 25 : 0;            // Bill 融合机：两个招式都满 8 级才去
      case 'porygon': return cfg.useNpc && cfg.autoPorygon !== false ? 14 : 0;  // 多边兽：交换道具（独立开关 autoPorygon）
      case 'nest': return cfg.useNpc ? 14 : 0;                                  // 巢穴：选第一个
      case 'slots': return cfg.useNpc ? 6 : 0;                                  // 老虎机：转一次就走
      case 'fossil': return cfg.useNpc && hp > 0.6 ? 15 : 0; // 化石（翼龙）：选第二个选项                    // 化石：花最大血量复活，血多才去
      case 'hypno': return cfg.useNpc && cfg.autoHypno !== false ? 6 : 0;      // 引梦貘人：自动领免费课程 / 用弱招式换课程（独立开关 autoHypno）
      case 'nv': return isMerchant(o) ? (cfg.autoMerchant ? 16 : 0)              // 神秘商人：主动前往（史诗/传说道具交易）
        : isSlowpoke(o) ? (cfg.autoSlowpoke ? 16 : 0)                            // 井边的呆呆兽：主动前往（默认选第 1 个，不可选则选第 2 个）
        : isDelibird(o) ? (cfg.autoDelibird ? 16 : 0)                            // 信使鸟的快递：主动前往（打开礼物领宝珠/金币）
        : isTablet(o) ? (cfg.autoTablet ? 16 : 0)                                // 未知图腾石板：主动拾取
        : isTera(o) ? (cfg.autoTera ? 14 : 0)                                    // 太晶水晶：主动前往按 E 交互（弹窗按 autoTera 选第 1 个属性）
        : 0;                                                                     // 其它 nv 不碰
      case 'exp': return expWeight(run, o);                                     // 大探险 / 探险模式掉落的宝箱/密室/线索/巢穴
      default: return 0;                         // 爬塔/远征模式专用的东西不碰
    }
  }
  const PAID_KINDS = new Set(['chest', 'cage', 'meowth', 'slots', 'boss', 'shrine', 'portal']); // 要花钱的（还有首领/传送门这种不算“免费互动”的）
  const NEEDS_STAY = new Set(['altar']);         // 这些要站在圈里等，不是按 E
  const WALK_ONLY = new Set(['bonk']);           // 这些走过去碰到就自动捡，不用按 E
  const NPC_KINDS = new Set(['meowth', 'slots', 'ditto', 'hypno', 'porygon', 'dojo', 'nest', 'bill', 'fossil']); // 用了不会消失的，一区只去一次

  // ==================== 智能寻路（占用网格 + A*） ====================
  // 目标名称中文化表（寻路日志/面板当前目标共用）
  const KIND_CN = { candy: '神奇糖果', chestkey: '宝箱钥匙', coin: '金币', xp: '经验', heal: '回血', magnet: '磁铁', bomb: '炸弹', repel: '喷雾',
    bonk: 'Bonk 代币', freechest: '超级球', chest: '精灵球', cage: '笼中精灵', berry: '浆果', rock: '岩石', snorlax: '卡比兽', altar: '祭坛',
    challenge: '挑战祭坛', boss: '召唤首领', shrine: '召唤首领', portal: '传送门', cursed: '诅咒祭坛', cursedchest: '诅咒球', greed: '耿鬼祭坛', rhydon: '钻角犀兽',
    meowth: '喵喵商店', slots: '老虎机', ditto: '百变怪', hypno: '引梦貘人', porygon: '多边兽', dojo: '道场', nest: '巢穴', bill: 'Bill 融合机', fossil: '化石', nv: '遭遇事件', exp: '探险物品' };
  const cn = (k) => {
    const s = String(k ?? '');
    const suffix = s.endsWith('（寻路）') ? '（寻路）' : '';
    const base = suffix ? s.slice(0, -suffix.length) : s;
    return (KIND_CN[base] || (base.startsWith('tm-') ? '招式学习器' : base)) + suffix;
  };
  // 2026-12-21：宏观 A* 路点 + 微观势场走位。游戏地形对象在不同 build 下字段不稳定，
  //   所以障碍来源以“移动反馈学习”为兜底：想走却几乎没位移 → 前方格子置信度 +1，
  //   连续 2 次确认 blocked；正常走过 → 清除该格。每局重置；任何失败（预算/无解/关闭开关）
  //   都回退到原来的直线势场，不影响游戏。
  const nav = (() => {
    const CELL = 1.0, MAX_EXPAND = 1400, BUDGET_EXPAND = 700, BLOCK_TTL = 15000, BAN_MS = 6000;
    const key = (cx, cz) => cx + ',' + cz;
    const toCell = (v) => Math.floor(v / CELL);
    const cellOf = (x, z) => [toCell(x), toCell(z)];
    const center = (cx, cz) => [cx * CELL + CELL / 2, cz * CELL + CELL / 2];
    const blocked = new Map();     // key -> { n: 连续受阻次数, at: 最近观察时间 }
    const banned = new Map();      // label@x,z -> 解禁时间
    const cache = new Map();       // 路径距离缓存 key -> { len, at, ver }
    let version = 0;               // blocked 变化版本号（路径/缓存失效依据）
    let lim = 0;                   // walkLim（有限时用于边界判定）
    let path = null;               // { tx, tz, wp: [[x,z],...], i, at, ver }
    let failAt = 0, failKey = '';  // 上次寻路失败节流
    let lastBanLog = 0, lastDetourLog = 0, lastBlockLog = 0, lastDirectLog = 0;
    let lastTargetLog = { key: '', label: '', at: 0 }; // 目标选择决策日志：只在目标变化时记，节流防刷屏
    let lastObs = { x: 0, z: 0, at: 0, cmdX: 0, cmdZ: 0, turn: false };
    // 2026-12-30 性能：A* 统计 + 单帧预算。一帧内最多花 FRAME_BUDGET_MS 跑 A*，超预算的查询按未知（null）处理，
    // 让候选退回首帧评分/直线走位，下一帧再算，避免瞬间多目标同时寻路卡住游戏帧。
    let astarCalls = 0, astarMs = 0, astarFails = 0, astarBudgetFails = 0, astarMaxMs = 0, lastAstarSlowLog = 0, budgetAt = 0, budgetUsed = 0;
    const FRAME_BUDGET_MS = 4;
    function overBudget(now) {
      if (now - budgetAt > 16) { budgetAt = now; budgetUsed = 0; }
      return budgetUsed >= FRAME_BUDGET_MS;
    }

    function reset(run) {
      blocked.clear(); banned.clear(); cache.clear(); path = null; failAt = 0; failKey = ''; version++;
      lastObs = { x: 0, z: 0, at: 0, cmdX: 0, cmdZ: 0, turn: false };
      lastTargetLog = { key: '', label: '', at: 0 }; lastBlockLog = 0; lastDirectLog = 0; lastDetourLog = 0;
      try { lim = run?.terrain?.walkLim || 0; if (!(lim > 0) || lim > 1e5) lim = 0; } catch { lim = 0; }
    }
    const isBlockedCell = (cx, cz) => {
      const b = blocked.get(key(cx, cz));
      return !!(b && b.n >= 2 && performance.now() - b.at < BLOCK_TTL);
    };
    function blockedAt(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return true;
      if (lim && (Math.abs(x) > lim || Math.abs(z) > lim)) return true;
      const [cx, cz] = cellOf(x, z);
      return isBlockedCell(cx, cz);
    }
    function clearCell(cx, cz) { if (blocked.delete(key(cx, cz))) { version++; path = null; } }
    // 清除某点周围 r 格内的障碍标记（拾取物贴身后绕圈/被卡时清掉假阳性障碍）
    function clearAround(x, z, r = 2) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      const [cx, cz] = cellOf(x, z);
      let changed = false;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (blocked.delete(key(cx + dx, cz + dz))) changed = true;
      }
      if (changed) { version++; path = null; }
      return changed;
    }
    function markFreeLine(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1, d = Math.hypot(dx, dz);
      const steps = Math.max(1, Math.ceil(d / (CELL * 0.5)));
      for (let i = 0; i <= steps; i++) {
        const [cx, cz] = cellOf(x1 + dx * i / steps, z1 + dz * i / steps);
        clearCell(cx, cz);
      }
    }
    function noteBlocked(x, z, hard = false) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const [cx, cz] = cellOf(x, z);
      const k = key(cx, cz), now = performance.now();
      let b = blocked.get(k);
      if (!b) { b = { n: 0, at: now }; blocked.set(k, b); }
      const was = b.n >= 2;
      b.n = hard ? Math.max(2, b.n + 1) : b.n + 1;
      b.at = now;
      if (!was && b.n >= 2) {
        version++; path = null;
        if (now - lastBlockLog > 2000) { lastBlockLog = now; logNav(`决策：检测到障碍 → 标记格子 (${cx}, ${cz})`); }
      }
      if (hard) { version++; path = null; }
    }
    // 移动反馈：每 ~450ms 检查“命令方向 vs 实际位移”
    // 2026-12-24 修复“捡道具在旁边晃”：① 命令方向取窗口起点而不是最新一帧（目标切换/转向时不会把新方向
    //   误判成障碍）；窗口内方向变化 >60° 或起点无命令时不做障碍判定（抖动/绕圈不再制造假障碍）；
    //   ② 受阻点取前方 0.65m（接触面附近）而不是 1.2m，避免越墙把墙后的可行走格/道具格误标成障碍。
    function observe(pos, cmdX, cmdZ, now) {
      if (!pos) return;
      const o = lastObs;
      const cx = cmdX || 0, cz = cmdZ || 0, cl = Math.hypot(cx, cz);
      if (!o.at) { o.x = pos.x; o.z = pos.z; o.at = now; o.cmdX = cx; o.cmdZ = cz; o.turn = false; return; }
      const ocl = Math.hypot(o.cmdX, o.cmdZ);
      if (cl > 0.2 && ocl > 0.2 && (cx * o.cmdX + cz * o.cmdZ) / (cl * ocl) < 0.5) o.turn = true;
      if (now - o.at < 450) return;
      const dt = now - o.at, moved = Math.hypot(pos.x - o.x, pos.z - o.z);
      if (ocl > 0.2 && !o.turn) {
        const ux = o.cmdX / ocl, uz = o.cmdZ / ocl;
        if (moved < 0.35 && dt >= 400) {
          const markAhead = (x, z) => {          // 标在接触面附近；落进自己所在格时前移到下一格，避免把玩家自己封死
            let mx = x + ux * 0.65, mz = z + uz * 0.65;
            const [c0x, c0z] = cellOf(x, z), [cmx, cmz] = cellOf(mx, mz);
            if (cmx === c0x && cmz === c0z) { mx = x + ux * 1.1; mz = z + uz * 1.1; }
            noteBlocked(mx, mz);
          };
          markAhead(pos.x, pos.z);
          markAhead(o.x, o.z);
        } else if (moved > 0.8) markFreeLine(o.x, o.z, pos.x, pos.z);
      } else if (moved > 0.8) markFreeLine(o.x, o.z, pos.x, pos.z);
      o.x = pos.x; o.z = pos.z; o.at = now; o.cmdX = cx; o.cmdZ = cz; o.turn = false;
    }
    function los(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1, d = Math.hypot(dx, dz);
      if (d < 1e-3) return true;
      const steps = Math.max(1, Math.ceil(d / (CELL * 0.5)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        if (blockedAt(x1 + dx * t, z1 + dz * t)) return false;
      }
      return true;
    }
    function nearestFree(cx, cz, r = 3) {
      if (!isBlockedCell(cx, cz)) return [cx, cz];
      for (let rad = 1; rad <= r; rad++) {
        for (let dx = -rad; dx <= rad; dx++) for (let dz = -rad; dz <= rad; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
          const nx = cx + dx, nz = cz + dz;
          if (lim && (Math.abs(nx * CELL) > lim || Math.abs(nz * CELL) > lim)) continue;
          if (!isBlockedCell(nx, nz)) return [nx, nz];
        }
      }
      return [cx, cz];
    }
    // A*（8 邻域、Octile 启发、禁止斜穿墙角、限制扩展数）
    function astarRaw(sx, sz, tx, tz, maxExpand) {
      const [scx, scz] = nearestFree(...cellOf(sx, sz));
      const [rcx, rcz] = cellOf(tx, tz);
      if (lim && (Math.abs(tx) > lim || Math.abs(tz) > lim)) return { fail: 'nopath' };
      if (isBlockedCell(rcx, rcz)) return { fail: 'blocked' }; // 目标格是障碍：不硬往里走（否则会顶着空气墙/墙一直推）
      let freeNbr = 0;                          // 目标被障碍四面包围 → 直接判定不可达（不用行动态搜索）
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = rcx + dx, nz = rcz + dz;
        if (lim && (Math.abs(nx * CELL) > lim || Math.abs(nz * CELL) > lim)) continue;
        if (!isBlockedCell(nx, nz)) { freeNbr++; break; }
      }
      if (!freeNbr) return { fail: 'blocked' };
      const [gcx, gcz] = nearestFree(rcx, rcz, 2);
      if (scx === gcx && scz === gcz) return { cells: [[scx, scz]] };
      const pad = 24;
      let minX = Math.min(scx, gcx) - pad, maxX = Math.max(scx, gcx) + pad;
      let minZ = Math.min(scz, gcz) - pad, maxZ = Math.max(scz, gcz) + pad;
      if (lim) {
        const lo = toCell(-lim) + 1, hi = toCell(lim) - 1;
        minX = Math.max(minX, lo); maxX = Math.min(maxX, hi);
        minZ = Math.max(minZ, lo); maxZ = Math.min(maxZ, hi);
      }
      const sk = key(scx, scz), gk = key(gcx, gcz);
      const gScore = new Map([[sk, 0]]), came = new Map(), closed = new Set();
      const heap = [];
      const push = (o) => {
        heap.push(o); let i = heap.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (heap[p].f <= o.f) break; heap[i] = heap[p]; i = p; }
        heap[i] = o;
      };
      const pop = () => {
        const top = heap[0], last = heap.pop();
        if (heap.length) {
          let i = 0; const n = heap.length;
          while (true) {
            let l = i * 2 + 1; if (l >= n) break;
            const r = l + 1;
            const c = r < n && heap[r].f < heap[l].f ? r : l;
            if (heap[c].f >= last.f) break;
            heap[i] = heap[c]; i = c;
          }
          heap[i] = last;
        }
        return top;
      };
      const h = (cx, cz) => { const ax = Math.abs(cx - gcx), az = Math.abs(cz - gcz); return Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az); };
      push({ f: h(scx, scz), k: sk, x: scx, z: scz });
      const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
      let expand = 0, reached = false;
      const tStart = performance.now(), CALL_BUDGET_MS = 2.5; // 单次 A* 时间上限：每 16 次扩展检查一次，避免单次调用卡住游戏帧
      while (heap.length) {
        const cur = pop();
        if (closed.has(cur.k)) continue;
        closed.add(cur.k);
        if (++expand > maxExpand) return { fail: 'budget' };
        if ((expand & 15) === 0 && performance.now() - tStart > CALL_BUDGET_MS) return { fail: 'budget' };
        if (cur.k === gk) { reached = true; break; }
        const g0 = gScore.get(cur.k);
        for (const [dx, dz, cost] of dirs) {
          const nx = cur.x + dx, nz = cur.z + dz;
          if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;
          if (isBlockedCell(nx, nz)) continue;
          if (dx && dz && (isBlockedCell(cur.x + dx, cur.z) || isBlockedCell(cur.x, cur.z + dz))) continue;
          const nk = key(nx, nz);
          if (closed.has(nk)) continue;
          const ng = g0 + cost;
          const old = gScore.get(nk);
          if (old !== undefined && old <= ng) continue;
          gScore.set(nk, ng); came.set(nk, cur.k);
          push({ f: ng + h(nx, nz), k: nk, x: nx, z: nz });
        }
      }
      if (!reached) return { fail: 'nopath' };
      const cells = [];
      let k = gk;
      for (let guard = 0; k && guard < 5000; guard++) {
        const [cx, cz] = k.split(',').map(Number);
        cells.push([cx, cz]);
        if (k === sk) break;
        k = came.get(k);
      }
      cells.reverse();
      return { cells };
    }
    function astar(sx, sz, tx, tz, maxExpand) {   // 包装：统计调用次数/耗时/失败，并累加单帧预算消耗
      const t0 = performance.now();
      astarCalls++;
      let res, dt = 0;
      try { res = astarRaw(sx, sz, tx, tz, maxExpand); } finally {
        dt = performance.now() - t0;
        astarMs += dt; budgetUsed += dt;
        if (dt > astarMaxMs) astarMaxMs = dt;
      }
      if (dt > 3) {                               // 单次 A* 超过 3ms：记一条节流的慢寻路日志
        const tn = performance.now();
        if (tn - lastAstarSlowLog > 2000) {
          lastAstarSlowLog = tn;
          logNav(`性能：A* 单次耗时 ${dt.toFixed(1)}ms（上限 ${maxExpand} 扩展，${res.cells ? '成功' : '失败 ' + res.fail}）`);
        }
      }
      if (!res.cells) { astarFails++; if (res.fail === 'budget') astarBudgetFails++; }
      return res;
    }
    function smooth(x, z, tx, tz, cells) {
      const pts = [[x, z], ...cells.slice(1).map(([cx, cz]) => center(cx, cz))];
      if (pts.length > 1) pts[pts.length - 1] = [tx, tz];
      const out = [];
      let i = 0;
      while (i < pts.length - 1) {
        let j = pts.length - 1;
        while (j > i + 1 && !los(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--;
        if (j === i) j = i + 1;
        out.push(pts[j]);
        i = j;
      }
      return out;
    }
    function lenOf(x, z, tx, tz, cells) {
      const pts = [[x, z], ...cells.slice(1).map(([cx, cz]) => center(cx, cz)), [tx, tz]];
      let len = 0;
      for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      return len;
    }
    function ban(tx, tz, label, now) {
      const bk = (label || '') + '@' + Math.round(tx / 2) + ',' + Math.round(tz / 2);
      banned.set(bk, now + BAN_MS);
      if (now - lastBanLog > 5000) {
        lastBanLog = now;
        logNav(`寻路：到不了「${cn(label || '目标')}」，暂时放弃（${Math.round(BAN_MS / 1000)} 秒）`);
      }
    }
    function isBanned(x, z, label, now) {
      const bk = (label || '') + '@' + Math.round(x / 2) + ',' + Math.round(z / 2);
      const until = banned.get(bk);
      if (until === undefined) return false;
      if (now < until) return true;
      banned.delete(bk);
      return false;
    }
    // 目标路径距离：直线可达 → 欧氏；否则 A*。返回 Infinity = 到不了，null = 预算不足/未知，number = 距离
    function pathLen(x, z, tx, tz, now, label) {
      const d = Math.hypot(tx - x, tz - z);
      if (los(x, z, tx, tz)) return d;
      const ck = key(...cellOf(x, z)) + '>' + key(...cellOf(tx, tz));
      const c = cache.get(ck);
      if (c && c.ver === version && now - c.at < 600) return c.len;
      if (overBudget(now)) return null;           // 本帧寻路预算用完：按未知处理，保留基础分，下一帧再算
      const res = astar(x, z, tx, tz, BUDGET_EXPAND);
      let len;
      if (res.cells) len = lenOf(x, z, tx, tz, res.cells);
      else if (res.fail === 'blocked' || res.fail === 'nopath') { len = Infinity; ban(tx, tz, label, now); }
      else len = null;
      cache.set(ck, { len, at: now, ver: version });
      if (cache.size > 400) for (const [k, v] of cache) if (now - v.at > 2000) cache.delete(k);
      return len;
    }
    // 朝目标的下一步路由方向：直线可达/未启用 → null（调用方走原直线）；需要绕行 → [ux, uz]
    function routeDir(x, z, tx, tz, now, label, force = false) {
      if (!cfg.pathfind) return null;
      const d = Math.hypot(tx - x, tz - z);
      if (d < 0.8) return null;
      if (los(x, z, tx, tz)) {
        if (path && now - lastDirectLog > 2000) { lastDirectLog = now; logNav(`决策：直线可达「${cn(label || '目标')}」→ 直接前往`); }
        path = null;
        return null;
      }
      const tk = Math.round(tx / 2) + ',' + Math.round(tz / 2);
      if (!force && failKey === tk && now - failAt < 400) return null;
      const p = path;
      const movedT = !!p && (Math.abs(p.tx - tx) > 1.5 || Math.abs(p.tz - tz) > 1.5);
      if (force || !p || (movedT && now - p.at > 250) || p.ver !== version || now - p.at > 450) {
        if (overBudget(now)) return null;         // 本帧预算用完：先按直线走，下一帧再规划
        const res = astar(x, z, tx, tz, MAX_EXPAND);
        if (!res.cells) {
          path = null; failAt = now; failKey = tk;
          if (res.fail === 'blocked' || res.fail === 'nopath') ban(tx, tz, label, now);
          return null;
        }
        const wp = smooth(x, z, tx, tz, res.cells);
        if ((!p || force || movedT) && wp.length && now - lastDetourLog > 2000) {
          lastDetourLog = now;
          const plen = lenOf(x, z, tx, tz, res.cells);
          logNav(`决策：路径规划「${cn(label || '目标')}」→ 绕行（直线 ${d.toFixed(1)}m，寻路 ${plen.toFixed(1)}m，${wp.length} 个路点）`);
        }
        path = { tx, tz, wp, i: 0, at: now, ver: version };
      }
      if (!path || !path.wp.length) return null;
      while (path.i < path.wp.length - 1 && Math.hypot(path.wp[path.i][0] - x, path.wp[path.i][1] - z) < 0.9) path.i++;
      const w = path.wp[path.i], dx = w[0] - x, dz = w[1] - z, dl = Math.hypot(dx, dz);
      if (dl < 0.15) return null;
      return [dx / dl, dz / dl];
    }
    // 局部避障：合成方向若指向 blocked 格，旋转到最近的安全方向（无 blocked 时原样返回）
    function avoidBlocked(x, z, dx, dz, radius = 1.1) {
      if (!cfg.pathfind) return [dx, dz];
      const len = Math.hypot(dx, dz);
      if (!(len > 1e-3)) return [dx, dz];
      const ux = dx / len, uz = dz / len;
      for (const a of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI * 3 / 4, -Math.PI * 3 / 4]) {
        const c = Math.cos(a), s = Math.sin(a);
        const vx = ux * c - uz * s, vz = uz * c + ux * s;
        if (!blockedAt(x + vx * radius, z + vz * radius) && !blockedAt(x + vx * radius * 2, z + vz * radius * 2)) {
          return [vx * len, vz * len];
        }
      }
      return [dx, dz];
    }
    // 目标选择决策日志（寻路日志页签）：同一目标不重复记；同类目标切换 5 秒最多记一次，异类目标 1 秒节流
    function decision(label, x, z, detail) {
      const now = performance.now();
      const nm = cn(label || '目标');
      const k = nm + '@' + Math.round(x / 2) + ',' + Math.round(z / 2);
      if (k === lastTargetLog.key) return;
      const sameKind = nm === lastTargetLog.label;
      if (lastTargetLog.key && now - lastTargetLog.at < (sameKind ? 5000 : 1000)) return; // 同类目标切换（如连续捡金币）5 秒最多记一次
      lastTargetLog = { key: k, label: nm, at: now };
      logNav(`决策：选中目标「${nm}」${detail ? '（' + detail + '）' : ''}`);
    }
    function debug() {
      return {
        path: path ? { tx: +path.tx.toFixed(1), tz: +path.tz.toFixed(1), wp: path.wp.length, i: path.i } : null,
        blocked: blocked.size, banned: banned.size, cache: cache.size,
        failKey, astar: { calls: astarCalls, ms: +astarMs.toFixed(2), fails: astarFails, budgetFails: astarBudgetFails, maxMs: +astarMaxMs.toFixed(2) },
      };
    }
    return { reset, observe, blockedAt, noteBlocked, clearAround, isBlockedCell, pathLen, routeDir, avoidBlocked, isBanned, ban, decision, debug,
      stats: () => ({ astarCalls, astarMs, astarFails, astarBudgetFails, astarMaxMs }) };
  })();

  // ==================== 自动走位（收集 + 躲怪） ====================
  let wander = Math.random() * Math.PI * 2;      // 附近没东西时随机游走的方向（弧度），初始随机
  // 2026-12-30 性能：steer() 每帧复用的临时集合，避免每帧重新分配数组/Map 产生 GC 抖动
  const foes = [];                               // 附近敌人坐标（给目标算“周围有多少怪”用）
  const hunts = [];                              // 值得主动去打的宝可梦：[下标, 权重, 名称, 保持距离]
  const topCands = [], candCount = new Map();    // 候选目标池（按 baseCost（基础代价）升序保留前 10）
  const foeGrid = new Map();                     // 怪群空间网格（5m 一格），crowd / crowdBox 查询用
  const FOE_GRID = 5;
  function banAltar(o, why) {                   // 祭坛充失败：2 分钟内不再去这个祭坛
    state.altarBan.set(o, performance.now() + 120000); state.altar = null; log(`放弃祭坛（${why}），先不管它`);
  }
  function breakoutDir(run) {                    // 被困在地图边：找一个往里走、怪最少的方向
    const p = run.player.pos, en = run.enemies, lim = run.terrain?.walkLim || 1e9;
    const cl = Math.hypot(p.x, p.z) || 1;
    let best = null, bestT = Infinity, fb = null, fbT = Infinity;
    for (let a = 0; a < 16; a++) {
      const ux = Math.cos(a * Math.PI / 8), uz = Math.sin(a * Math.PI / 8);
      const inward = (-p.x * ux - p.z * uz) / cl;                       // 1 = 正对地图中心
      if (inward < 0.2) continue;                                       // 只考虑往里走的方向
      let t = -inward * 2;
      for (const ahead of [6, 14]) {                                    // 这个方向前面会不会又撞到边
        const ax = p.x + ux * ahead, az = p.z + uz * ahead;
        if (Math.abs(ax) > 0.92 * lim || Math.abs(az) > 0.92 * lim) t += 5;
      }
      // 2026-12-29：已知障碍格优先硬排除（2m 内被标 blocked 的方向不再选，避免突围方向本身也顶墙/顶坎，
      //   导致 1 秒后又"贴边被困"）；全被挡时才退回按惩罚选最优。
      let free2 = true;
      if (cfg.pathfind) {
        if (nav.blockedAt(p.x + ux * 2, p.z + uz * 2)) { free2 = false; t += 8; }
        else if (nav.blockedAt(p.x + ux * 4, p.z + uz * 4)) t += 3;
      }
      if (en) for (let i = 0; i < en.n; i++) {                          // 这个方向上的怪：越近越正对越糟
        if (!en.alive[i] || en.dying?.[i] > 0 || en.charm?.[i] > 0) continue;
        const ex = en.x[i] - p.x, ez = en.z[i] - p.z, d = Math.hypot(ex, ez);
        if (d > 16 || d < 1e-3) continue;
        const c = (ex * ux + ez * uz) / d;
        if (c > 0.3) t += c * c * 4 / Math.max(1, d);
      }
      if (!free2) { if (t < fbT) { fbT = t; fb = [ux, uz]; } continue; }
      if (t < bestT) { bestT = t; best = [ux, uz]; }
    }
    return best || fb || [-p.x / cl, -p.z / cl];
  }
  function steer(run, input, info) {            // 计算这一帧想走的方向，返回世界坐标里的单位向量 [x, z]，或 null（不动）
    const p = run.player?.pos;                   // 玩家位置（地面是 x-z 平面）
    const en = run.enemies;                      // 敌人池：一组按下标对齐的数组（x[i]、z[i]、alive[i]…）
    if (!p || !en) return null;                  // 还没加载好就不动
    foes.length = 0; hunts.length = 0;           // 复用上一帧的数组
    if (state.devTrace) { state.lastSteer = null; state.traceCands = null; } // 调试快照每帧重置（提前返回的分支会显示 null）
    const exp = run.expedition;                  // 大探险 / 探险模式状态（mode='expedition'），普通局为 null
    const expLeaving = !!(exp && (exp.out || (exp.lifting || 0) > 0)); // 正在撤离/起飞升空阶段
    if (expLeaving) return null;                 // 已开始撤离/起飞：原地不动，等结算
    // ===== 2026-12-19 新裂隙机制（build mxtfzndz 源码实证）=====
    //   openOnMap() 直接在当前地图 startField()（field.tear，不再进入独立裂隙地图）：
    //   波次刷在玩家周围（spawnWave 用 player.pos），Alpha 落在撕裂口（玩家离口 >40 米则落在玩家附近），
    //   field.phase = waves → alpha-in → alpha → won / failed；打完/失败才 endField。
    //   新机制不困住玩家：打开裂隙后照常按普通地图目标走，波次怪当成普通战斗目标顺路打（不守裂隙口），
    //   只有限时的裂隙 Alpha 出现时优先去杀；祭坛/宝箱/商店等普通互动不受影响。
    const rfNow = cfg.rifts !== false ? run.rifts : null;
    let riftField = null;
    try {
      const f0 = rfNow?.field, i0 = rfNow?.inside;
      const activePhase = (x) => x && (x.phase === 'waves' || x.phase === 'alpha-in' || x.phase === 'alpha');
      if (activePhase(f0)) riftField = f0;
      else if (activePhase(i0)) riftField = i0;
    } catch {}
    const riftActive = !!riftField;
    const riftMobs = new Set();                  // 大地图裂隙波次/护卫怪的下标（只认 field.mobs 登记，不误伤普通野怪）
    if (riftActive) {
      const mobs = riftField.mobs || [];
      for (let k = 0; k + 1 < mobs.length; k += 2) {
        const i = mobs[k], g = mobs[k + 1];
        if (i >= 0 && i < en.n && en.alive?.[i] && !(en.dying?.[i] > 0) && !(en.charm?.[i] > 0) &&
            (g == null || !en.gen || en.gen[i] === g)) riftMobs.add(i);
      }
    }
    const cap = run.capture;                     // 捕捉流程：fight/roaming（要先打虚弱）→ weakened（能扔球）
    const capIdx = cap?.state === 'weakened' ? cap.index : -1;                       // 已经虚弱、可以扔球的
    let capFight = cap && (cap.state === 'fight' || cap.state === 'roaming') ? cap.index : -1; // 要先打到虚弱的
    // 抓宝可梦最优先：捕捉目标不设时间上限，一直打到能扔球为止（只有逃命、区域快结束时才放下）
    // 友友球（Amigo Ball）：头目宝可梦被打倒后会趴下，9 米内按 E 扔友友球，收下它当队友
    // 支援头目已满（team.length >= cap）时：不扔友友球；autoReleaseAlly 开着则直接放生（见 frame）
    //   （队伍满员还有别的来源：巢穴给的蛋孵化、化石/事件招募都会走 allies.recruit → 满员弹 showParty，见 handleModal）
    const al = run.allies, amigoIdx = cfg.getMons && !teamFull(run) && al?.state === 'down' && al.down >= 0 && en.alive[al.down] ? al.down : -1;
    let alphaIdx = -1;                           // 头目宝可梦：已改到“打怪”那一档（见下面 hunts），这里不再强制去打
    if (false) {
      let ad = 40;
      for (let i = 0; i < en.n; i++) {
        if (!en.alive[i] || en.dying?.[i] > 0 || en.charm?.[i] > 0 || !((en.flags?.[i] || 0) & 2) || (en.flags[i] & 4)) continue;
        const d = Math.hypot(en.x[i] - p.x, en.z[i] - p.z); if (d < ad) { ad = d; alphaIdx = i; }
      }
    }
    // 2026-12-04：boss 在场时不抓宝可梦——原 capturing 分支(line 449)会把"打首领"forced 覆盖成扔球，boss 召唤出来却跑去抓怪。
    //   boss 沙/局是抓怪的 2.5~4 倍，优先打 boss。裂隙头目(alpha)除外：它就在当前场里，打着不影响。
    const bossInField = run.boss?.alive && run.boss.bossIndex >= 0;
    const capturing = cfg.getMons && !bossInField && (capIdx >= 0 || capFight >= 0 || amigoIdx >= 0 || alphaIdx >= 0) && (exp || (run.stageTime || 0) < 565);
    const bossIdx = run.boss?.alive ? run.boss.bossIndex : -1;                      // 场上的首领
    let rx = 0, rz = 0, danger = 0, close = 0;   // rx/rz：躲避推力；danger：危险程度；close：贴身敌人数
    let nearD = Infinity, nx = 0, nz = 0;        // 最近敌人的距离，以及指向它的方向
    const R = 10;                                // 10 米内的敌人会产生躲避推力
    const expThief = exp?.ext?.thief || null;    // 大探险小偷 Meowth：偷走物品后优先追回
    for (let i = 0; i < en.n; i++) {             // 遍历敌人池
      if (!en.alive[i] || en.dying?.[i] > 0 || en.charm?.[i] > 0) continue; // 跳过：空槽、正在死亡、被魅惑（友方）的
      const dx = p.x - en.x[i], dz = p.z - en.z[i];                         // 从敌人指向玩家
      const d = Math.hypot(dx, dz) - (en.radius?.[i] || 0.5);               // 到敌人边缘的距离
      if (d < 40) foes.push(en.x[i], en.z[i]);
      if (i === capIdx || i === amigoIdx) continue; // 要扔球的那只不躲
      // 要击杀的宝可梦（游戏给敌人打的标记）：捕捉目标 128、闪光 2048、宝藏怪 16384、精英 1 / 头目 2 / 图腾 4096
      const f = en.flags?.[i] || 0;
      if (cfg.hunt && expThief && expThief.i === i && (!expThief.gen || !en.gen || en.gen[i] === expThief.gen)) {
        hunts.push([i, 20, '追回小偷', 5]);
      } else if (cfg.hunt && i === capFight) hunts.push([i, 9.5, '打虚弱再抓', 5]);
      else if (riftMobs.has(i)) {                // 裂隙波次怪：中等偏高权重，顺路打（不压过附近的普通地图目标）
        if (cfg.fight || cfg.hunt) hunts.push([i, Math.max(0, cfg.fightW) + 2, '裂隙波次怪', cfg.fightDist]);
      } else if (cfg.hunt) {
        if (i === bossIdx) hunts.push([i, 6, '打首领', 11]); // 首领伤害高，离远点打
        else if (f & 2048) hunts.push([i, 16, '闪光宝可梦', 5]);
        else if (f & 16384) hunts.push([i, 8, '宝藏宝可梦', 5]);
        else if (f & 2) hunts.push([i, cfg.fightW + 0.5, teamFull(run) ? '打头目（队伍满了，只拿奖励）' : '打头目（打倒扔友友球）', 6]); // 头目：和打怪同一档（略高一点点）
        else if (f & (1 | 4096)) hunts.push([i, cfg.fightW, '精英宝可梦', 6]);
      }
      if (d < nearD) { nearD = d; nx = -dx; nz = -dz; }
      if (d < 2.5) close++;                      // 2.5 米内算贴身
      if (d < 10) info.near10++;                 // 10 米内的数量（终极技用）
      if (i === bossIdx && d < 15) info.bossNear = true;                    // 首领在 15 米内（终极技用）
      if (i === bossIdx) info.bossD = d;                                    // 离首领多远（滑铲用）
      const isBoss = i === bossIdx;
      if (d < (isBoss ? 16 : R)) {             // 首领：16 米内就开始躲
        const w = (i === capFight || i === alphaIdx ? 0.4 : isBoss ? 3 : 1) / Math.max(0.3, d * d) * (isBoss ? 4 : 1); // 越近权重越大；要打的那只推力小一点；首领推力大得多
        rx += dx * w; rz += dz * w; danger += w;
      }
    }
    info.danger = danger; info.close = close;
    // 怪群空间网格（5m 一格）：crowd/crowdBox 只查周围格子，避免每个候选目标都扫一遍全部敌人
    foeGrid.clear();
    for (let j = 0; j < foes.length; j += 2) {
      const gk = Math.floor(foes[j] / FOE_GRID) * 65536 + Math.floor(foes[j + 1] / FOE_GRID);
      let arr = foeGrid.get(gk);
      if (!arr) { arr = []; foeGrid.set(gk, arr); }
      arr.push(foes[j], foes[j + 1]);
    }
    const crowd = (x, z) => {                    // 某点 5 米内有几只怪
      let c = 0;
      const gx = Math.floor(x / FOE_GRID), gz = Math.floor(z / FOE_GRID);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const arr = foeGrid.get((gx + dx) * 65536 + (gz + dz));
        if (!arr) continue;
        for (let j = 0; j < arr.length; j += 2) if (Math.hypot(arr[j] - x, arr[j + 1] - z) < 5) c++;
      }
      return c;
    };
    const crowdBox = (x, z, r) => {              // 以 (x,z) 为中心、边长 2r 的方形内几只怪（大招冲怪群用）
      let c = 0;
      const gx0 = Math.floor((x - r) / FOE_GRID), gx1 = Math.floor((x + r) / FOE_GRID);
      const gz0 = Math.floor((z - r) / FOE_GRID), gz1 = Math.floor((z + r) / FOE_GRID);
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        const arr = foeGrid.get(gx * 65536 + gz);
        if (!arr) continue;
        for (let j = 0; j < arr.length; j += 2) if (Math.abs(arr[j] - x) < r && Math.abs(arr[j + 1] - z) < r) c++;
      }
      return c;
    };
    const hp = run.player.hp / run.player.maxHp;
    const lowHp = hp < 0.35;                     // 残血
    const hurt = hp < 0.45;                      // 受伤了：打法保守一点（离怪远些、不进怪堆捡东西）

    // ---- 刚召唤完首领：首领会出现在召唤点，4 秒内直接往反方向跑开 ----
    if (state.escapeFrom && performance.now() < state.escapeFrom.until) {
      const ex = p.x - state.escapeFrom.x, ez = p.z - state.escapeFrom.z, ed = Math.hypot(ex, ez) || 1;
      let ux = ex / ed, uz = ez / ed;
      if (ed < 0.5) { ux = -p.x / (Math.hypot(p.x, p.z) || 1); uz = -p.z / (Math.hypot(p.x, p.z) || 1); } // 正站在召唤点上：往地图中心跑
      info.escaping = true; state.target = state.escapeFrom.label || '召唤后跑开';
      return [ux, uz];
    }

    // ---- 大探险撤离点已开启：按撤离策略决定是否进圈（游戏在圈内自动累积 channel，离开会按 25%/s 衰减）----
    if (exp && !expLeaving && exp.openExit && !expShouldExtract(run, exp)) {
      if (performance.now() - (state.expSkipExitLogAt || 0) > 15000) {
        state.expSkipExitLogAt = performance.now();
        log(`大探险：撤离点已开启，按策略（${cfg.expExtract || 'smart'}）继续搜刮，暂不撤离`);
      }
    }
    if (exp && !expLeaving && exp.openExit && expShouldExtract(run, exp)) {
      const oe = exp.openExit, ring = oe.r || 6;
      if (performance.now() - (state.lastExpExitLog || 0) > 5000) {
        state.lastExpExitLog = performance.now();
        log(`大探险：撤离点已开启，进圈读条 ${Math.round(exp.channelNeed || 15)} 秒撤离`);
      }
      const dx = oe.x - p.x, dz = oe.z - p.z, d = Math.hypot(dx, dz) || 1;
      let gx = 0, gz = 0;
      if (d > 1.2) { gx = dx / d * 1.5; gz = dz / d * 1.5; }
      const av = Math.hypot(rx, rz);             // 圈中心附近允许小幅躲怪
      if (av > 1e-3) { const kk = Math.min(1, av) * (d > ring * 0.5 ? 0.2 : 0.55); gx += rx / av * kk; gz += rz / av * kk; }
      if (d > ring * 0.55) {                     // 快被推/拉出圈：强行往中心拉回
        const k2 = (d - ring * 0.55) * 2.2;
        gx += dx / d * k2; gz += dz / d * k2;
      }
      const ch = Math.min(1, (exp.channel || 0) / (exp.channelNeed || 15));
      state.target = `撤离点（${Math.round(ch * 100)}%）`;
      const gl = Math.hypot(gx, gz);
      return gl > 0.05 ? [gx / gl, gz / gl] : null;
    }
    // ---- 大探险：没有开放定时撤离点时，可利用免费的越野车/小船条件撤离点（付费出口跳过）----
    if (exp && !expLeaving && !exp.openExit && expShouldExtract(run, exp)) {
      let bestC = null, bestD = Infinity;
      for (const c of exp.ext?.conds || []) {
        if (!c || (c.via !== 'jeep' && c.via !== 'boat')) continue; // 仅免费条件；xpaid 不碰
        if (c.spent || c.jammed || !c.it || c.it.used) continue;
        let ok = false;
        try { ok = !!exp.ext.condOk?.(c)?.ok; } catch {}
        if (!ok) continue;
        const d = Math.hypot(c.it.x - p.x, c.it.z - p.z);
        if (d < bestD) { bestD = d; bestC = c; }
      }
      if (bestC) {
        const o = bestC.it, ring = 6; // 游戏 activeCond 判定半径 TO=6
        if (performance.now() - (state.lastExpCondLog || 0) > 10000) {
          state.lastExpCondLog = performance.now();
          log(`大探险：利用免费撤离点（${bestC.via === 'jeep' ? '越野车' : '小船'}）撤离`);
        }
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
        let gx = 0, gz = 0;
        if (d > 1.2) { gx = dx / d * 1.5; gz = dz / d * 1.5; }
        const av = Math.hypot(rx, rz);
        if (av > 1e-3) { const kk = Math.min(1, av) * (d > ring * 0.5 ? 0.2 : 0.55); gx += rx / av * kk; gz += rz / av * kk; }
        if (d > ring * 0.55) { const k2 = (d - ring * 0.55) * 2.2; gx += dx / d * k2; gz += dz / d * k2; }
        const ch = Math.min(1, (exp.channel || 0) / (exp.channelNeed || 15));
        state.target = `撤离点：${bestC.via === 'jeep' ? '越野车' : '小船'}（${Math.round(ch * 100)}%）`;
        const gl = Math.hypot(gx, gz);
        return gl > 0.05 ? [gx / gl, gz / gl] : null;
      }
    }
    // ---- 死亡保护：血量低于设定值、附近有怪 → 放下所有目标，只管回血和逃跑 ----
    const lim0 = run.terrain?.walkLim || 1e9;
    const fleeAt = bossIdx >= 0 ? Math.max(cfg.fleeHp, 45) : cfg.fleeHp; // 首领在场时至少 45% 就开始逃
    if (cfg.flee && hp < fleeAt / 100 && nearD < 15) {
      info.fleeing = true;
      if (state.altar) banAltar(state.altar.o, '血量低，先逃跑');  // 正在充祭坛也放弃
      // 1) 25 米内有“周围没怪”的回血（回血球 / 浆果）→ 去吃
      let hx = 0, hz = 0, hd = Infinity;
      const tryHeal = (x, z) => { const d = Math.hypot(x - p.x, z - p.z); if (d < 25 && d < hd && crowd(x, z) === 0) { hd = d; hx = x; hz = z; } };
      const pk0 = run.pickups;
      if (pk0) for (let i = 0; i < pk0.n; i++) if (pk0.alive[i] && PICKUP_KINDS[pk0.kind[i]] === 'heal') tryHeal(pk0.x[i], pk0.z[i]);
      for (const o of run.interactables?.list || []) if (o.kind === 'berry' && !o.used) tryHeal(o.x, o.z);
      let fx, fz;
      if (hd < Infinity) {
        const rt = cfg.pathfind ? nav.routeDir(p.x, p.z, hx, hz, performance.now(), '回血') : null;
        if (rt) { fx = rt[0]; fz = rt[1]; } else { fx = (hx - p.x) / hd; fz = (hz - p.z) / hd; }
        state.target = '残血：去回血';
      }
      else {
        // 2) 没有安全的回血 → 在 16 个方向里找怪最少、离边缘最远的方向逃
        let bestT = Infinity; fx = 0; fz = 0;
        for (let a = 0; a < 16; a++) {
          const ux = Math.cos(a * Math.PI / 8), uz = Math.sin(a * Math.PI / 8);
          let t = 0;
          for (let j = 0; j < foes.length; j += 2) {
            const ex = foes[j] - p.x, ez = foes[j + 1] - p.z, d = Math.hypot(ex, ez);
            if (d > 15 || d < 1e-3) continue;
            const c = (ex * ux + ez * uz) / d;   // 这个方向上有没有怪（1 = 正对着怪）
            if (c > 0) t += c * c / Math.max(1, d);
          }
          for (const ahead of [10, 25]) {                                  // 往这个方向走 10 米 / 25 米会不会撞到地图边
            const ax = p.x + ux * ahead, az = p.z + uz * ahead;
            if (Math.abs(ax) > 0.85 * lim0 || Math.abs(az) > 0.85 * lim0) t += ahead === 10 ? 6 : 3;
          }
          if (cfg.pathfind) {                                              // 已知障碍格方向降权
            if (nav.blockedAt(p.x + ux * 2.5, p.z + uz * 2.5)) t += 6;
            else if (nav.blockedAt(p.x + ux * 6, p.z + uz * 6)) t += 2;
          }
          const pr = Math.hypot(p.x, p.z) / lim0;                          // 已经靠边了：越靠边越偏向往地图中心跑
          if (pr > 0.6) t -= ((-p.x * ux - p.z * uz) / (Math.hypot(p.x, p.z) || 1)) * (pr - 0.6) * 8;
          if (t < bestT) { bestT = t; fx = ux; fz = uz; }
        }
        state.target = '残血：逃跑';
      }
      let dx = fx + rx * 2, dz = fz + rz * 2;    // 再叠加两倍的躲怪推力
      if (cfg.pathfind) { const av = nav.avoidBlocked(p.x, p.z, dx, dz); dx = av[0]; dz = av[1]; }
      const len = Math.hypot(dx, dz);
      return len > 1e-3 ? [dx / len, dz / len] : null;
    }

    // ---- 大探险：宝箱/密室/房间开启读条中 → 待在范围内别走开（离开会被取消并清零）----
    if (exp && !expLeaving && !capturing) {
      let op = null;
      try { op = exp.opening?.() || null; } catch {}
      if (op?.it && !op.it.used) {
        const o = op.it, ro = o.r || 2.2;
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
        let gx = 0, gz = 0;
        if (d > Math.max(0.8, ro * 0.35)) { gx = dx / d * 1.5; gz = dz / d * 1.5; }
        const av = Math.hypot(rx, rz);
        if (av > 1e-3) { const kk = Math.min(1, av) * (d > ro * 0.6 ? 0.2 : 0.55); gx += rx / av * kk; gz += rz / av * kk; }
        if (d > ro * 0.7) { const k2 = (d - ro * 0.7) * 2.5; gx += dx / d * k2; gz += dz / d * k2; }
        state.target = `开启${EXP_SUB_CN[o.data?.sub] || '宝箱'}（${Math.round((op.k || 0) * 100)}%）`;
        const gl = Math.hypot(gx, gz);
        return gl > 0.05 ? [gx / gl, gz / gl] : null;
      }
    }

    // 第 2 优先：剩 3 分钟开首领 / 首领打完进传送门 —— 这时不冲大招、不充祭坛
    const billObj = cfg.useNpc && (run.stageTime || 0) < 560 && fuseReady(run) ?
      (run.interactables?.list || []).find((o) => o.kind === 'bill' && objectWeight(run, o) > 0) : null; // 招式够级了、地图上有融合机
    const urgent = !!billObj || (cfg.bossAt3 && bossTime(run) && !run.bossSpawned) ||
      (cfg.portal && run.stageCleared && state.clearedAt && performance.now() - state.clearedAt > 15000);

    // ---- 第 3 优先：终极技冲脸：大招好了、血够 → 冲到怪最密的地方（放大招在 frame 里做），放完跑开 ----
    const u0 = run.ult, nowD = performance.now();
    if (!capturing && !urgent && cfg.autoUlt && cfg.ultDive && u0?.ready && u0.active <= 0 && hp >= 0.5 && nowD > (state.diveBanUntil || 0) &&
        !(info.bossD != null && info.bossD < 16) && (exp || (run.stageTime || 0) < 570)) {
      let bx = 0, bz = 0, bc = 0;                // 找 30 米内“周围 8 米怪最多”的那只怪的位置
      for (let a = 0; a < foes.length; a += 2) {
        if (Math.hypot(foes[a] - p.x, foes[a + 1] - p.z) > 30) continue;
        const c = crowdBox(foes[a], foes[a + 1], 8);
        if (c > bc) { bc = c; bx = foes[a]; bz = foes[a + 1]; }
      }
      if (bc >= Math.max(5, Math.min(cfg.ultMin, 15))) {       // 那里的怪够多才冲
        if (!state.diveSince) state.diveSince = nowD;
        if (nowD - state.diveSince > 7000) { state.diveSince = 0; state.diveBanUntil = nowD + 10000; } // 冲了 7 秒还没放出去 → 放弃 10 秒
        else {
          const dx = bx - p.x, dz = bz - p.z, dd = Math.hypot(dx, dz) || 1;
          info.diving = true; info.diveFrom = [bx, bz]; info.diveD = dd; state.target = `大招冲怪群（${bc} 只）`;
          return [dx / dd, dz / dd];
        }
      } else state.diveSince = 0;
    } else state.diveSince = 0;


    // ---- 第 4 优先：祭坛：进了圈就坚持充到 100%；失败（被迫逃跑 / 60 秒没充满 / 12 秒没进度）→ 这个祭坛 2 分钟内不管 ----
    const nowA = performance.now(), iaList = run.interactables?.list || [];
    if (capturing && state.altar) state.altar = null;  // 有宝可梦要抓：先不充祭坛（不算失败）
    const prePurple = state.purpleTarget && !run.bossSpawned && bossTime(run);    // 正在开首领前的紫色祭坛
    if (urgent && state.altar && !(prePurple && state.altar.o === state.purpleTarget)) banAltar(state.altar.o, '先去开首领/传送门');
    if (!state.altar && cfg.useMisc && !capturing && (!urgent || prePurple)) {           // 走进了某个祭坛的圈 → 锁定它
      for (const o of iaList) {
        if (o.kind !== 'altar' || o.used || o.data?.sealed || (state.altarBan.get(o) || 0) > nowA) continue;
        if (isPurple(o) && !purpleOk(run)) continue;                          // 紫色祭坛 7 分钟前不充
        if (Math.hypot(o.x - p.x, o.z - p.z) < (o.r || 3) + 0.5) { state.altar = { o, since: nowA, best: o.charge ?? 0, bestAt: nowA }; log('开始充祭坛'); break; }
      }
    }
    if (state.altar && !capturing) {
      const A = state.altar, o = A.o, ch = o.charge ?? 0, st0 = run.stageTime || 0;
      if (ch > A.best + 0.005) { A.best = ch; A.bestAt = nowA; }
      if (o.used || ch >= 1 || !iaList.includes(o)) { state.altar = null; if (o.used || ch >= 1) log('祭坛充满'); }
      else if (nowA - A.since > 60000) banAltar(o, '60 秒没充满');
      else if (nowA - A.bestAt > 12000) banAltar(o, '12 秒没进度');
      else if (st0 >= 565 || (cfg.bossAt3 && bossTime(run) && !run.bossSpawned && st0 >= 540)) banAltar(o, '时间不够了');
      else {
        const r0 = o.r || 3, dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) || 1;
        let gx = 0, gz = 0;
        if (d > r0 * 0.45) { gx = dx / d * 1.5; gz = dz / d * 1.5; }   // 离圈中心远了就拉回来
        const av = Math.hypot(rx, rz);                                  // 圈中心附近可以小幅躲怪
        if (av > 1e-3) { const k = Math.min(1, av) * (d < r0 * 0.45 ? 0.8 : 0.3); gx += rx / av * k; gz += rz / av * k; }
        state.target = `祭坛充能 ${Math.round(ch * 100)}%`;
        const gl = Math.hypot(gx, gz);
        return gl > 0.05 ? [gx / gl, gz / gl] : null;
      }
    }

    // ---- 选目标：所有候选里“路径距离 ÷ 权重 × 怪物惩罚”最小的 ----
    // 2026-12-21：开启 pathfind 时先按欧氏代价保留前 10 个候选（同类目标最多 4 个，避免金币/经验球把互动物/战斗挤出候选），
    //   再用路径距离（直线可达=欧氏，被挡=A*）重算代价；不可达目标被导航层短时拉黑，避免反复选中。
    let best = null, bestCost = Infinity, bestReason = '';
    const prevT = state.curTarget;               // 上一帧选中的目标
    const selNow = performance.now();
    topCands.length = 0; candCount.clear();
    const TOPCAND_N = 10, LABEL_CAP = 4;          // 候选池上限 10，同类目标最多 4 个（避免大量金币/经验球把互动物/战斗目标挤出候选）
    const consider = (x, z, w, label, stay, keep, crowdK = 0.6, maxD = 110, next = 0) => { // keep = 要打的目标保持的距离（风筝）；crowdK = 附近有怪时降权多少；next = 到下一站的距离
      if (!(w > 0)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > maxD) return;                      // 太远的不考虑（地图互动点不限距离）
      if (cfg.pathfind && nav.isBanned(x, z, label, selNow)) return;
      let mul = 1 + crowdK * crowd(x, z);        // 怪物惩罚
      if (prevT && prevT.label === label && Math.hypot(prevT.x - x, prevT.z - z) < 1.5) mul *= 0.7; // 还是上一个目标：打七折
      const baseCost = (d + 2 + 0.5 * next) / w * mul; // 走过去的距离 + 一半“下一站”的距离：顺路的一串优先，少走回头路
      if (!cfg.pathfind) {
        if (baseCost < bestCost) { bestCost = baseCost; best = { x, z, d, label, stay, keep }; bestReason = '评分'; }
        return;
      }
      const lbl = label || '';
      const cnt = candCount.get(lbl) || 0;
      if (cnt >= LABEL_CAP) return;
      if (topCands.length >= TOPCAND_N && baseCost >= topCands[topCands.length - 1].baseCost) return;
      // 插入排序（最多 10 项）：原先每来一个候选就 sort 一次
      const cand = { x, z, d, w, label, stay, keep, next, mul, baseCost };
      let at = topCands.length;
      while (at > 0 && topCands[at - 1].baseCost > baseCost) at--;
      topCands.splice(at, 0, cand);
      candCount.set(lbl, cnt + 1);
      if (topCands.length > TOPCAND_N) {
        const out = topCands.pop();
        const ol = out.label || '';
        candCount.set(ol, Math.max(0, (candCount.get(ol) || 1) - 1));
      }
    };
    const pickCands = () => {                    // 对前 10 个候选按路径距离重新打分
      const trace = state.devTrace ? [] : null; // 仅调试时记录候选最终代价
      for (const c of topCands) {
        let cost = c.baseCost;
        let pd = c.d;
        if (cfg.pathfind) {
          const r = nav.pathLen(p.x, p.z, c.x, c.z, selNow, c.label);
          if (r === Infinity) {                  // 完全到不了 → 跳过（导航层已记录失败）
            if (trace) trace.push({ label: c.label || '', x: +c.x.toFixed(1), z: +c.z.toFixed(1), d: +c.d.toFixed(1), base: +c.baseCost.toFixed(2), cost: null, note: '不可达' });
            continue;
          }
          if (typeof r === 'number') { pd = r; cost = (r + 2 + 0.5 * c.next) / c.w * c.mul; }
        }
        if (trace) trace.push({ label: c.label || '', x: +c.x.toFixed(1), z: +c.z.toFixed(1), d: +pd.toFixed(1), base: +c.baseCost.toFixed(2), cost: +cost.toFixed(2) });
        if (cost < bestCost) { bestCost = cost; best = { x: c.x, z: c.z, d: pd, label: c.label, stay: c.stay, keep: c.keep }; bestReason = '评分'; }
      }
      if (trace) { trace.sort((a, b) => (a.cost == null ? Infinity : a.cost) - (b.cost == null ? Infinity : b.cost)); state.traceCands = trace; }
    };
    const ia = run.interactables;
    // ---- 强制目标：剩 3 分钟一定去召唤首领；首领打完一定去传送门 ----
    let forced = null; state.wantHeal = false;
    const nearestObj = (kinds) => {              // 地图上最近的某类互动物（不限距离）
      let o0 = null, d0 = Infinity;
      for (const o of ia?.list || []) if (kinds.includes(o.kind) && !o.used) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < d0) { d0 = d; o0 = o; } }
      return o0;
    };
    if (cfg.bossAt3 && bossTime(run) && !run.bossSpawned) {
      // 血量 ≥ 65% 才去召唤（不够就先正常捡回血）；区域时间到 540 秒不管血量都去
      let g = null;                              // 7 分钟：先去开紫色祭坛（520 秒前），再召唤首领
      if ((run.stageTime || 0) < 520 && !isFinal(run)) for (const o of ia?.list || []) if (isPurple(o) && !o.used && objectWeight(run, o) > 0 && (!g || Math.hypot(o.x - p.x, o.z - p.z) < Math.hypot(g.x - p.x, g.z - p.z))) g = o;
      state.purpleTarget = g;
      const o = nearestObj(['boss', 'shrine']);
      if (g) forced = { x: g.x, z: g.z, label: g.kind === 'greed' ? 'greed' : '紫色祭坛', stay: g.kind === 'altar' };
      // 2026-12-04：无条件召唤门槛 540→360，跟 bossTime 提前对齐（血量低也去召唤，boss 收益远高于回血捡东西）
      else if (o && (hp >= 0.65 || (run.stageTime || 0) >= 360)) forced = { x: o.x, z: o.z, label: o.kind };
      else if (o) state.wantHeal = true;
    } else if (cfg.portal && run.stageCleared) {
      const nowP = performance.now();
      if (!state.clearedAt) state.clearedAt = nowP;         // 首领刚倒下：先花 15 秒捡它掉的东西
      if (nowP - state.clearedAt > 15000) {
        // 2026-12-30 数据优化：10 局统计中有一局「portal」占 54%（29 分钟）、A* 5022 次（其它局约 600~1500）
        // —— 传送门不可进入时会一直作为强制目标。连续 90 秒仍未进入则暂停传送门目标 60 秒，让 bot 继续正常搜刮后再试。
        if (!state.portalSince) state.portalSince = nowP;
        if (nowP >= state.portalSkipUntil && nowP - state.portalSince > 90000) {
          state.portalSkipUntil = nowP + 60000;
          state.portalSince = nowP;
          log('传送门 90 秒未进入，暂时跳过（60 秒后重试）');
        }
        // 进门前先开掉 45 米内没开的免费球（不开的话游戏会拦一下）；区域时间到 570 秒就不管了，必须在 600 秒前出去
        const free = (ia?.list || []).filter((o) => !o.used && (o.kind === 'freechest' || (o.kind === 'chest' && o.data?.gift)) && Math.hypot(o.x - p.x, o.z - p.z) < 45)
          .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
        const o = free && (run.stageTime || 0) < 570 ? free : (nowP < state.portalSkipUntil ? null : nearestObj(['portal']));
        if (o) forced = { x: o.x, z: o.z, label: o.kind };
      }
    } else { state.clearedAt = 0; state.portalSince = 0; state.portalSkipUntil = 0; }

    // ===== 2026-12-02 boss 推进修复（0.10.51）=====
    // 现象：里程碑自动刷出的 boss（run.boss.alive）在场，但 target 一直是 coin/freechest，从不"打首领"，
    //       且 stageTime 到 1860s 都不推进下一关。根因两条：
    //   ① 0.10.51 把 run.endless/run.relay 从布尔改成对象 → bossTime() 的 !run.endless 恒 false → 不再主动开 boss；
    //   ② boss 只在 hunts 里权重 6，被脚边金币(权重高)/宝箱盖过 → 永远选不中。
    // 修法：场上 boss 存活时，直接把它设为 forced 目标（压过一切拾取/互动/融合），保持 11 米风筝距离输出。
    //       残血仍保命（下面的 forced 分支已有 lowHp 守卫）；boss 死了自然不再 forced。
    // ===== 2026-12-05 裂隙导航（0.11.5 两段式：use→撕裂口 entrance→走近按 E→弃牌卡→当场开场）=====
    //   0.11.5 源码实证（build mx9dj4qd buildplan.js）：use() 只生成 entrance（站玩家前方 8 米，
    //   30 秒 life 过期自动关闭）；nearEntrance() = 距 entrance < 3.4 米且 !busy；按 E → inspect() →
    //   弃牌卡（state=modal，选 0 = options[0]）→ openOnMap → startField 在当前地图开场。
    //   导航优先级低于 boss / 抓怪：boss 在场先打 boss。
    if (cfg.rifts !== false && state.wantRift && bossIdx < 0 && !capturing && !riftActive) {
      const rw = state.wantRift;
      const d = Math.hypot(rw.x - p.x, rw.z - p.z);
      if (d < 2.8) {
        // 走近裂隙口（游戏提示 [E] Ver la grieta）：先按 E 查看裂隙，打开裂隙卡面板。
        // 同时直接调 rf.inspect() 兜底：避免按键时序错过；面板打开后由 handleModal 等面板出现再按 E 开场。
        const nowS = performance.now();
        if (nowS - (state.lastRiftE || 0) > 300) {
          input.pressed.add('KeyE');
          state.lastRiftE = nowS;
          try { if (run.state === 'play' && typeof run.rifts?.inspect === 'function') run.rifts.inspect(); } catch {}
          if (!state.riftELogAt || nowS - state.riftELogAt > 1000) { state.riftELogAt = nowS; log('到达裂隙口，按 E 查看裂隙'); }
        }
        state.wantRift = null;
        state.target = '裂隙口交互（按 E 查看）';
      } else if (d > 22 && performance.now() - (state.riftGiveUpAt || 0) > 8000) {
        state.wantRift = null;  // 太远（口 30s 寿命内跑不到/已被消费）→ 放弃，8 秒冷却防刷屏
        state.riftGiveUpAt = performance.now();
        log('裂隙口太远/已过期，放弃导航');
      }
      else forced = { x: rw.x, z: rw.z, label: '走向裂隙口' };
    }
    if (bossIdx >= 0 && en.alive[bossIdx]) {
      forced = { x: en.x[bossIdx], z: en.z[bossIdx], label: '打首领（推进关卡）', keep: 11 };
    }
    // 第 2 优先：去融合机融合招式。2026-12-04：boss 召唤窗口内 + boss 活着时都让位给 boss。
    //   bossSpawned=true 后 bossWindow 会变 false，若只判窗口则 bill 又覆盖 line 446 的"打首领"→ boss 召唤出来却不去打。
    if (billObj && bossIdx < 0 && !(cfg.bossAt3 && bossTime(run) && !run.bossSpawned)) forced = { x: billObj.x, z: billObj.z, label: 'bill' };
    if (capturing) {                             // 抓宝可梦：压过所有其它目标
      if (capIdx >= 0) forced = { x: en.x[capIdx], z: en.z[capIdx], label: '抓宝可梦：扔精灵球', keep: 0 };
      else if (amigoIdx >= 0) forced = { x: en.x[amigoIdx], z: en.z[amigoIdx], label: '抓宝可梦：扔友友球', keep: 0 };
      else if (capFight >= 0) forced = { x: en.x[capFight], z: en.z[capFight], label: '抓宝可梦：打虚弱', keep: 2.5, noOrbit: true };
      else forced = { x: en.x[alphaIdx], z: en.z[alphaIdx], label: '抓宝可梦：打倒头目（友友球）', keep: 6 };
    }
    // ===== 大地图裂隙：Alpha 限时，出现时优先击杀；波次怪已在 hunts 里按普通目标顺路打 =====
    if (riftActive && !capturing && bossIdx < 0) {
      const aliveIdx = (i) => i >= 0 && i < en.n && en.alive?.[i] && !(en.dying?.[i] > 0) && !(en.charm?.[i] > 0);
      const sameGen = (i, g) => g == null || !en.gen || en.gen[i] === g;
      const fa = riftField.alpha;
      let faAlive = false;
      if (fa && fa.i != null && aliveIdx(fa.i) && sameGen(fa.i, fa.gen)) {
        faAlive = true;
        try { if (typeof run.minibosses?.alive === 'function' && !run.minibosses.alive(fa)) faAlive = false; } catch {}
      }
      if (faAlive) forced = { x: en.x[fa.i], z: en.z[fa.i], label: '裂隙 Alpha', keep: hurt ? 9 : 7 };
    }
    // ===== 大探险：下一次撤离窗口快到了 → 提前去计划撤离点等待（开着时上方分支会进圈读条）=====
    if (exp && !expLeaving && !exp.openExit && !forced) {
      let nw = null;
      try { if (typeof exp.nextWindow === 'function') nw = exp.nextWindow(); } catch {}
      if (!nw) {
        try {
          const at = exp.day?.windows?.[exp.win ?? 0];
          const k = exp.plan?.[exp.win ?? 0];
          const it = (exp.exits || []).find((e) => e?.data?.k === k);
          if (at != null && it) nw = { at, exit: it };
        } catch {}
      }
      if (nw?.exit && nw.at != null) {
        const mode = cfg.expExtract || 'smart';
        const night = exp.day?.night ?? 840;
        const willExtract = mode === 'fast' || expShouldExtract(run, exp) || nw.at >= night - 150;
        const dExit = Math.hypot(nw.exit.x - p.x, nw.exit.z - p.z);
        const eta = dExit / 8 + 12;              // 粗略跑图时间 + 提前量
        if (willExtract && nw.at - (run.time || 0) <= eta) {
          forced = { x: nw.exit.x, z: nw.exit.z, label: '前往撤离点等待', stay: true, stayR: 2.5 };
        }
      }
    }
    const lockIdx = capturing ? (capFight >= 0 ? capFight : alphaIdx >= 0 ? alphaIdx : -1) : -1;
    if (lockIdx >= 0) { run.lockTarget = lockIdx; state.lockSet = true; }           // 锁定要削弱的宝可梦（攻击集中打它）
    else if (state.lockSet) { if (run.lockTarget >= 0) run.lockTarget = -1; state.lockSet = false; } // 抓完解除脚本设的锁定
    if (forced && !(lowHp && danger > 0.15)) {   // 强制目标（残血又危险时先保命）
      best = forced; bestReason = '强制';
    } else {
      if (cfg.getMons && capIdx >= 0) consider(en.x[capIdx], en.z[capIdx], 10, '捕捉精灵'); // 虚弱的精灵：最优先，过去扔球
      if (!lowHp) for (const [i, w, label, keep] of hunts) consider(en.x[i], en.z[i], w, label, false, keep); // 要击杀的宝可梦（残血时不去）
      // 打怪升级：经验主要靠杀怪。附近有怪就靠过去，保持在攻击距离上绕着打（血量够时）
      if (cfg.fight && !lowHp && nearD < 30) consider(p.x + nx, p.z + nz, cfg.fightW, '打怪升级', false, hurt ? cfg.fightDist + 3 : cfg.fightDist); // nx/nz 指向最近的怪
      const iaW = new Map();                     // 先算出所有要去的互动点和它们的权重
      if (ia?.list) for (const o of ia.list) { const w = objectWeight(run, o); if (w) iaW.set(o, w); }
      const iaPts = [...iaW.keys()];
      const nextHop = (o) => { let m = Infinity; for (const q of iaPts) if (q !== o) { const dd = Math.hypot(q.x - o.x, q.z - o.z); if (dd < m) m = dd; } return m === Infinity ? 0 : Math.min(m, 60); };
      for (const o of iaPts) {                   // 地图互动物
        let w = iaW.get(o);
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        // 远处的东西降权：35 米外只有 1/3 权重（局外资源、首领、传送门、免费球不降），免得满地图乱跑不打怪
        w *= cfg.iaBoost;                        // 地图互动点整体加权（尽量多去拿；面板可调），远处也不降权
        // 免费的互动（不花钱）：越近权重越大，乘上 1 + 2 × (1 - 距离/30)，贴脸时 ×3，30 米外 ×1
        if (!PAID_KINDS.has(o.kind) || o.data?.gift) w *= 1 + 2 * Math.max(0, 1 - d / 30);
        consider(o.x, o.z, w, nvLabel(o), NEEDS_STAY.has(o.kind), 0, 0.3, Infinity, nextHop(o)); // 互动点：整张地图都去；考虑下一站，按最短路线一串串拿
      }
      const pk = run.pickups;                    // 地上拾取物
      if (cfg.getLoot && pk) for (let i = 0; i < pk.n; i++) {
        if (!pk.alive[i]) continue;
        const kind = PICKUP_KINDS[pk.kind[i]];
        let w = PICKUP_W[kind] ?? 2;
        if (kind === 'heal') w = lowHp ? 9 : state.wantHeal && hp < 0.65 ? 8 : hurt ? 7 : hp < 0.8 ? 3 : 0.5; // 回血：残血 / 召唤首领前血不够时最优先，满血不去
        if (kind === 'xp') w = cfg.xpW;          // 经验球：升级要靠它
        if (kind === 'coin') {                   // 2026-12-21：金币阈值衰减，后期金币很多时不再专门绕路捡金币/原地打转
          const gold = run.gold || 0;
          const g1 = cfg.meowthGold ?? 10000;
          const g2 = Math.max(g1, cfg.meowthAllGold ?? 50000);
          w = gold >= g2 ? 0 : gold >= g1 ? 0.5 : PICKUP_W.coin;
        }
        consider(pk.x[i], pk.z[i], w, kind, false, 0, (kind === 'xp' || kind === 'coin') && !hurt ? 0.2 : 0.5); // 经验和金币在怪堆里：血多时只稍微降权，受伤了就绕开怪堆
      }
      // ===== 大探险：地上战利品（容量感知：稀有度/闪光/装备加权，背包快满时只追高价值装备）=====
      if (exp && !expLeaving && Array.isArray(exp.ground)) {
        const shownFn = typeof exp.lootShown === 'function' ? (g) => { try { return exp.lootShown(g); } catch { return true; } } : null;
        const fitsFn = typeof exp.fits === 'function' ? (it) => { try { return exp.fits(it); } catch { return true; } } : null;
        let bagFree = null;
        try { if (typeof exp.bagFree === 'function') bagFree = exp.bagFree(); } catch {}
        // 背包全满时，仍可关注 6m 内能触发 expQuickPickTick 价值替换的高价值地面装备
        const lowBag = bagFree === 0 ? expBagLowItem(exp) : null;
        for (const g of exp.ground) {
          if (!g || !g.landed || g.keep || g.pack) continue;
          const it = g.inv?.it; if (!it) continue;
          if (shownFn && !shownFn(g)) continue;
          const isGear = it.d != null;
          const canFit = !fitsFn || fitsFn(it);
          let swapGain = 0;
          if (!canFit) {
            if (bagFree !== 0 || !lowBag) continue;
            swapGain = expSwapGain(it, lowBag);
            if (!swapGain) continue;
          }
          const r = it.r ?? 0, sh = !!it.sh;
          if (canFit && isGear && bagFree != null) { // 背包格子紧张：把最后 1-2 格留给高价值/闪光装备
            if (bagFree <= 1 && r < 2 && !sh) continue;
            if (bagFree === 2 && r < 1 && !sh) continue;
          }
          const baseW = r >= 4 ? 26 : r === 3 ? 18 : r === 2 ? 11 : r === 1 ? 4 : 1.5;
          const w = baseW * (sh ? 2 : 1) + (isGear ? 1 : 0);
          const maxD = swapGain ? (r >= 3 || sh ? 60 : r === 2 ? 40 : 22)
            : (r >= 3 || sh ? 75 : r === 2 ? 60 : r === 1 ? 32 : 14);
          consider(g.x, g.z, w, '探险战利品', false, 0, 0.4, maxD);
        }
      }
      if (cfg.pathfind) pickCands();             // 候选按路径距离重排（不可达已跳过）
      if (lowHp && best && best.label !== 'heal' && best.label !== 'berry' && danger > 0.15) best = null; // 残血又危险时只去回血
      // 怪多了（15 米内 ≥ 设定数量）：优先清怪。最安全的打法 = 在怪群外圈保持距离绕圈打，躲怪推力照常
      if (cfg.clearMob && !lowHp && hp >= 0.4) {
        let cx = 0, cz = 0, cn = 0;
        for (let j = 0; j < foes.length; j += 2) if (Math.hypot(foes[j] - p.x, foes[j + 1] - p.z) < 15) { cx += foes[j]; cz += foes[j + 1]; cn++; }
        if (cn >= cfg.clearMin) {
          cx /= cn; cz /= cn;
          let rad = 0; for (let j = 0; j < foes.length; j += 2) if (Math.hypot(foes[j] - p.x, foes[j + 1] - p.z) < 15) rad += Math.hypot(foes[j] - cx, foes[j + 1] - cz);
          rad /= cn;                             // 怪群的平均半径
          best = { x: cx, z: cz, label: `清怪（${cn} 只，外圈绕打）`, keep: rad + (hurt ? 7 : 5) }; // 离怪群边缘 5 米（受伤 7 米）绕着打
          bestReason = '清怪';
        }
      }
    }
    if (best) {                                  // 寻路决策日志：选中目标 / 原因 / 评分 / 直线距离 / 路径代价
      const sd0 = Math.hypot(best.x - p.x, best.z - p.z);
      const pathInfo = Number.isFinite(best.d) && best.d > sd0 + 0.5 ? `，路径 ${best.d.toFixed(1)}m` : '';
      const reason = bestReason || '自动';
      const scoreInfo = bestReason === '评分' && Number.isFinite(bestCost)
        ? `评分 ${(100 / Math.max(0.01, bestCost)).toFixed(1)}（代价 ${bestCost.toFixed(1)}）`
        : reason;
      nav.decision(best.label, best.x, best.z, `${scoreInfo}，直线 ${sd0.toFixed(1)}m${pathInfo}`);
    }
    state.curTarget = best ? { x: best.x, z: best.z, label: best.label } : null; // 给下一帧做“目标粘性”
    let gx = 0, gz = 0;                          // 目标吸引力
    state.target = best ? best.label : '';
    if (state.devTrace) {
      state.lastSteer = {
        at: Math.round(selNow), target: state.target || '',
        best: best ? {
          label: best.label || '', x: +best.x.toFixed(1), z: +best.z.toFixed(1),
          d: Number.isFinite(best.d) ? +best.d.toFixed(1) : null,
          cost: Number.isFinite(bestCost) ? +bestCost.toFixed(2) : null, reason: bestReason || '',
        } : null,
        forced: forced ? (forced.label || '') : '',
        candidates: state.traceCands || [],
      };
    }
    if (best) {
      const dx = best.x - p.x, dz = best.z - p.z, d = Math.hypot(dx, dz) || 1;
      // 2026-12-24 捡道具防“旁边晃”：地面拾取物已经贴近（<1.8m）但 2.5 秒内距离没有实质缩短 →
      //   多半是假障碍格/死角让它绕着道具转；清掉目标附近误标的障碍格并短时拉黑，避免原地打转。
      const isLootPick = isLootLabel(best.label);
      if (isLootPick && d < 1.8) {
        const ph = state.pickHover;
        if (ph && ph.label === best.label && Math.hypot(ph.x - best.x, ph.z - best.z) < 0.6) {
          if (d < ph.minD - 0.12) { ph.minD = d; ph.since = selNow; }
          else if (selNow - ph.since > 2500) {
            nav.ban(best.x, best.z, best.label, selNow);
            nav.clearAround(best.x, best.z, 2);
            logNav(`寻路：拾取「${cn(best.label)}」贴身后 2.5 秒没拿到，清理附近障碍并暂时放弃`);
            state.pickHover = null;
            state.curTarget = null;
            best = null;
          }
        } else state.pickHover = { x: best.x, z: best.z, label: best.label, since: selNow, minD: d };
      } else state.pickHover = null;
      if (best) {
        const route = cfg.pathfind && (!best.keep || d > best.keep + 3) ? nav.routeDir(p.x, p.z, best.x, best.z, selNow, best.label) : null;
        if (route) {                               // 前方受阻：沿 A* 路点绕行（进入战斗距离后交回风筝微操）
          gx += route[0] * 1.2; gz += route[1] * 1.2;
          state.target = best.label + '（寻路）';
        } else if (best.keep) {                    // 要打的宝可梦：保持在攻击距离上绕圈（风筝），让自动攻击打它
          const ux = dx / d, uz = dz / d;
          const radial = d > best.keep + (best.noOrbit ? 0.5 : 1.5) ? 1.2 : d < best.keep - 1.5 ? -1 : 0; // 远了靠近，近了后退
          const orbit = best.noOrbit ? 0 : 0.8;    // 捕捉目标：不绕圈，贴着打
          gx += ux * radial - uz * orbit; gz += uz * radial + ux * orbit;           // 再加一点侧向移动绕着它转
        } else {
          const pull = best.stay && d < (best.stayR ?? 2) ? 0 : 1.2; // 祭坛/撤离点到了圈中心就站着不动
          gx += dx / d * pull; gz += dz / d * pull;
        }
      } else state.target = '';
    } else if (nearD < Infinity && nearD > 7 && !lowHp) {   // 没东西可拿：靠近敌人让自动攻击打到它们
      const d = Math.hypot(nx, nz) || 1; gx += nx / d * 0.7; gz += nz / d * 0.7;
    } else if (nearD === Infinity) {             // 看不到敌人：随机游走
      wander += (Math.random() - 0.5) * 0.1;
      gx = Math.cos(wander) * 0.5; gz = Math.sin(wander) * 0.5;
    }
    // 金色、紫色祭坛的圈别踩进去（站在圈里游戏就会开始充能）；耿鬼祭坛是按 E 的一次性互动，不在此列
    if (!purpleOk(run)) for (const o of run.interactables?.list || []) {
      if (!isPurple(o) || o.kind === 'greed' || o.used) continue;
      const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz) || 1, rr = (o.r || 4.5) + 1.5;
      if (od < rr) { gx += ox / od * 2; gz += oz / od * 2; }
    }
    // 大探险：撤离条件圈（吉普车/小船/付费应急出口）不要误踩——进入且满足条件会自动开始读条甚至扣钱
    if (exp && !expLeaving && !exp.channeling) {
      for (const c of exp.ext?.conds || []) {
        const it = c?.it;
        if (!it || it.used || c.spent || c.jammed) continue;
        const ox = p.x - it.x, oz = p.z - it.z, od = Math.hypot(ox, oz) || 1, rr = 8.5;
        if (od < rr) { gx += ox / od * 2.5; gz += oz / od * 2.5; }
      }
    }
    // 远离地图边缘
    const lim = run.terrain?.walkLim;
    const edgeLim = lim ? (bossIdx >= 0 ? 0.7 : 0.85) * lim : 0; // 首领在场时离边远一点，免得被逼到角落
    // 2026-12-29：目标本身就在边缘带内（贴地图边的免费球/宝箱/拾取物，且在可走范围内）时，
    //   该轴关闭避边推力/贴边硬拐：否则拉力(1.2)与边缘推力会在 ~0.94*lim 处平衡，bot 停在边缘
    //   隔着 3 米够不到目标，反复触发「贴边被困，突围」。
    const tgtEdgeX = !!(edgeLim && best && Math.abs(best.x) > edgeLim && Math.abs(best.x) <= lim);
    const tgtEdgeZ = !!(edgeLim && best && Math.abs(best.z) > edgeLim && Math.abs(best.z) <= lim);
    if (lim) {
      if (!tgtEdgeX && Math.abs(p.x) > edgeLim) gx -= Math.sign(p.x) * (Math.abs(p.x) - edgeLim) / (lim - edgeLim) * 2;
      if (!tgtEdgeZ && Math.abs(p.z) > edgeLim) gz -= Math.sign(p.z) * (Math.abs(p.z) - edgeLim) / (lim - edgeLim) * 2;
    }
    // 躲怪：去拿东西的路上也一直叠加远离怪物的推力；残血时推力更大
    const k = lowHp ? 3 : capturing ? 0.4 : bossIdx >= 0 ? 1.8 : hurt ? 1.8 : best ? 1.2 : 1.6; // 首领在场时更怕挨打；去召唤首领的路上也照常躲怪
    let dx = gx + rx * k, dz = gz + rz * k;      // 最终方向 = 目标吸引力 + 躲避推力
    if (lim) {                                   // 已经贴边：往墙外走的分量去掉（沿墙滑），再加一点往里的力
      if (!tgtEdgeX && Math.abs(p.x) > 0.93 * lim && Math.sign(dx) === Math.sign(p.x)) dx = -Math.sign(p.x) * 0.3;
      if (!tgtEdgeZ && Math.abs(p.z) > 0.93 * lim && Math.sign(dz) === Math.sign(p.z)) dz = -Math.sign(p.z) * 0.3;
    }
    if (cfg.pathfind) {                          // 合成方向若指向已知障碍格 → 旋转到最近的空地
      // 2026-12-24：贴身捡地面道具（<1.8m）时不再把方向扭开，否则目标格被误标障碍时会绕着道具转圈；
      //   只对走过去即可拾取的地面物品生效（互动点/强制目标照常避障，避免顶着空气墙按不到）。
      const nearLoot = best && isLootLabel(best.label) && Math.hypot(best.x - p.x, best.z - p.z) < 1.8;
      if (!nearLoot) {
        const av = nav.avoidBlocked(p.x, p.z, dx, dz);
        dx = av[0]; dz = av[1];
      }
    }
    const len = Math.hypot(dx, dz);
    if (!(len > 1e-3)) return null;              // 几乎为零（或 NaN）就不动
    return [dx / len, dz / len];
  }

  // ==================== 每帧 ====================
  // 由游戏的玩家更新函数调用（条件断点，永不真正暂停）。run = 对局，input = 输入。
  // 投球方法名随游戏 build 变（0.11.5 是 $303d3r，新 build mxtfzndz 是 $1u79rhc）。
  // 候选名找不到时按源码特征动态定位：方法体里有 canThrow() 且会进入 throwing 状态的就是投球方法。
  function throwMethod(obj) {
    if (!obj) return null;
    for (const k of ['$303d3r', '$1u79rhc', 'throwBall']) {
      try { if (typeof obj[k] === 'function') return obj[k]; } catch {}
    }
    try {
      for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(obj) || {})) {
        if (k === 'constructor' || k === 'canThrow') continue;
        const fn = obj[k];
        if (typeof fn !== 'function') continue;
        const src = Function.prototype.toString.call(fn);
        if (src.includes('canThrow') && src.includes('throwing')) return fn;
      }
    } catch {}
    return null;
  }

  // ==================== 喵喵商店方法（混淆名随 build 变） ====================
  // build mxua1qy7：$10ygivh(item) 买一件 / $1ajgrm3() 刷新货架 / $mw83g() 当前刷新价
  // build mxvoz5gb：$h618va(item) / $t59oki() / $1t3n2lq()
  // 候选名都找不到时，按源码特征在 run 的原型方法里动态定位（和 throwMethod 同一思路）。
  function shopApi(run) {
    const pick = (cands, test) => {
      if (!run) return null;
      for (const k of cands) { try { if (typeof run[k] === 'function') return run[k]; } catch {} }
      try {
        const proto = Object.getPrototypeOf(run) || {};
        for (const k of Object.getOwnPropertyNames(proto)) {
          if (k === 'constructor') continue;
          const d = Object.getOwnPropertyDescriptor(proto, k);
          if (!d || typeof d.value !== 'function') continue;
          const src = Function.prototype.toString.call(d.value);
          if (test(src)) return d.value;
        }
      } catch {}
      return null;
    };
    return {
      buy: pick(['$h618va', '$10ygivh'], (s) => /\.sold\b/.test(s) && /\.price\b/.test(s) && /this\.gold\s*-=\s*[\w$]+\.price/.test(s)),
      reroll: pick(['$t59oki', '$1ajgrm3'], (s) => /this\.shop\.stock\s*=/.test(s) && /this\.gold\s*-=/.test(s)),
      cost: pick(['$1t3n2lq', '$mw83g'], (s) => /this\.shopRerolls/.test(s) && /Math\.round/.test(s)),
    };
  }

  function frame(run, input) {
    const frameT0 = performance.now();
    try {
      const now = performance.now();
      if (!cfg.enabled) return;                  // 2026-12-05 F8 总开关：关 → 整个 bot 挂起（frame 早退，只留面板和热键）
      state.lastFrame = now;                     // 面板用它判断“是否在对局中”
      // 运行诊断：帧间隔/steer 耗时滑动平均 + 1 秒窗口峰值（面板显示，优化前后对比用）
      const dg = state.diag;
      if (now - dg.maxAt > 1000) { dg.maxAt = now; dg.frameMax = 0; dg.steerMax = 0; dg.modalMax = 0; dg.tickMax = 0; } // longTaskMax 保留累计峰值
      if (dg.lastAt) {
        const gap = now - dg.lastAt;
        // 只统计连续对局中的真实帧间隔：>100ms 视为弹窗/切局/加载停顿（另有 longtask 统计主线程卡顿）
        if (gap > 0 && gap < 100) {
          dg.frameMs = dg.frameMs ? dg.frameMs * 0.92 + gap * 0.08 : gap;
          if (gap > dg.frameMax) dg.frameMax = gap;
        }
      }
      dg.lastAt = now;
      if (state.run !== run) {                   // 新的一局
        state.run = run;                         // 记下当前对局（自动下一局、面板用）
        state.billSkipSig = null;                // 2026-12-04：融合机签名跨局清零，否则新局能融合的招式被上一局的 MissingNo. 签名永久跳过
        state.pickHover = null;                  // 新局清零捡道具防绕圈状态
        nav.reset(run);                          // 2026-12-21：寻路占用网格/缓存/黑名单每局重置
        if (run.expedition) state.lastExpScav = !!run.expedition.scavRun; // 记住大探险上一局是否采集者模式
        const orig = run.dispose;                // 回主菜单时游戏会调用 dispose()：套一层，记下“这局已经没了”
        if (typeof orig === 'function' && !run.__pbWrapped) {
          run.__pbWrapped = true;
          run.dispose = function (...a) { this.__pbDisposed = true; return orig.apply(this, a); };
        }
      }
      if (state.holdSpace) { input.keys.delete('Space'); state.holdSpace = false; }   // 先松开上一帧脚本自己按住的空格（不管后面要不要继续）
      const [ok, why] = checkAllowed(run);       // 排名检测
      state.allowed = ok; state.reason = why; state.runAllowed = ok;
      if (!ok) return;                           // 不允许 → 本帧什么都不做
      if (run.state !== 'play' || run.player?.dead) return;  // 暂停/死亡中不操作

      const info = { danger: 0, close: 0, near10: 0, bossNear: false, bossD: null, fleeing: false, escaping: false };
      const steerAt = performance.now();
      let dir = steer(run, input, info);         // 算方向，同时统计周围情况（自动走位关了也要统计，终极技要用）
      const steerDt = performance.now() - steerAt;
      dg.steerMs = dg.steerMs ? dg.steerMs * 0.92 + steerDt * 0.08 : steerDt;
      if (steerDt > dg.steerMax) dg.steerMax = steerDt;
      state.lastInfo = info; state.lastDir = dir; // 开发调试快照用

      // --- 裂隙自动化（2026-12-19 适配大地图裂隙场：use→撕裂口 entrance→走近按 E→弃牌卡→openOnMap→startField 当场开场）---
      // 机制（build mxtfzndz buildplan.js 源码实证）：
      //   use(fused) → spotAhead() → openTear() → buildEntrance() 生成撕裂口 entrance（30 秒寿命）；
      //   玩家 3.4 米内按 E → inspect() → 弃牌卡 rc-modal → openOnMap() → startField(当前地图)：
      //   不再进入独立裂隙地图；field={tear, phase:'waves', waves, ...}，波次围绕玩家刷（spawnWave），
      //   Alpha 落在撕裂口（玩家离口 >40 米则落在玩家附近）；phase: waves→alpha-in→alpha→won/failed，
      //   打完才 endField。waves 阶段 wave>=1 且 waveAge>=minGap 时可 rf.callWaveNow() 提前叫下一波。
      // bot 策略：
      //   ① 没场、没口、有香 → rf.use(wantFused) 开撕裂口 → state.wantRift 导航过去按 E。
      //   ② 弃牌卡由 handleModal 点 .rc-go 当场开场（普通缝 .rc-opt 是展示 div，只认可点 button.rc-opt）。
      //   ③ 开场后不守在撕裂口：steer 照常按普通地图目标走，波次怪按普通战斗目标顺路打、Alpha 出现才优先；
      //      这里负责清完当前波次后提前叫下一波，并阻止再开新缝（裂隙未结束不能开新缝）。
      //   ④ entrance 已被消费/过期 → rf.entrance 为 null → 20 秒冷却后可重新开缝。
      const rf = run.rifts;
      // 2026-12-04 收益优化：boss 召唤窗口（stageTime≥360 且 boss 未出）不主动开新裂隙（先打 boss）；
      //   已经打开的裂隙场不会困住玩家，继续按普通目标走、顺手清场即可。
      const bossWindow = !!(cfg.bossAt3 && bossTime(run) && !run.bossSpawned);
      if (cfg.rifts !== false && rf && run.state === 'play') {
        const field = rf.field, insMap = rf.inside;
        const cur = field && field.phase ? field : insMap && insMap.phase ? insMap : null; // 大地图裂隙 or 旧独立地图
        const inField = !!cur;
        const activeField = !!cur && (cur.phase === 'waves' || cur.phase === 'alpha-in' || cur.phase === 'alpha');
        if (inField) {
          // 不覆盖 steer 选的普通地图目标，只在它没设（如残血逃跑）时补个标签
          if (activeField && !state.target) state.target = '裂隙场战斗中';
          state.wantRift = null;
          // 大地图裂隙：提前呼叫下一波 = 游戏内按 E 的 rf.callWaveNow()（build mxvoz5gb 源码实证）。
          //   canCallWave() 的判定只要求：!busy && phase==='waves' && wave>=1 && wave<waves && waveAge>=minGap(2s)，
          //   不要求清完当前波（游戏提示 [E] Adelantar la oleada 也是这时就出现）。之前额外要求 aliveMobs===0，
          //   结果几乎永远等不到（游戏 1.6s 后按 30% 残怪或清完 0.4s 自己就自动叫下一波了）→ 提前呼叫形同无效。
          //   现在只要 canCallWave() 为真就立刻叫。
          if (activeField && cur.phase === 'waves' && cur.tear && now - (state.lastCallWave || 0) > 800) {
            try {
              if (typeof rf.canCallWave === 'function' && rf.canCallWave()) {
                state.lastCallWave = now;
                const nextWave = (cur.wave || 0) + 1, totalWaves = cur.waves || '?';
                if (typeof rf.callWaveNow === 'function') rf.callWaveNow();
                log(`裂隙：提前召唤第 ${nextWave}/${totalWaves} 波`);
              }
            } catch {}
          }
        } else if (rf.entrance) {
          // 撕裂口已在地图上 → 导航过去按 E（steer 里 wantRift 分支处理）
          //   boss 窗口内不开新缝但已有口还是要去开（口 30 秒就过期，浪费 1 香）
          if (!state.wantRift) state.wantRift = { x: rf.entrance.x, z: rf.entrance.z, at: now };
          if (!bossWindow) state.target = (state.target === 'boss' || state.target === '裂隙头目') ? state.target : '走向裂隙口';
        } else if (!bossWindow && !rf.busy && now - (state.lastRift || 0) > 20000 && (run.stageTime || 0) > 55 &&
                   !run.sanctuary && !(run.stage >= 4 && !isEndless(run)) && !run.boss?.alive) {
          const incense = run.incense || 0;
          if (incense > 0) {
            // canFuse 是 getter 且新版依赖 fuseOn 内部状态（读取可能抛错）→ 直接用香数 ≥3 判断融合
            const wantFused = incense >= 3;
            try {
              rf.use(wantFused);          // use() 只开撕裂口（entrance），走近按 E 才开场
              state.lastRift = now;
              // use 成功后 entrance 立即在位（同帧 buildEntrance）→ 直接拿到坐标交给导航
              if (rf.entrance) state.wantRift = { x: rf.entrance.x, z: rf.entrance.z, at: now };
              log(wantFused ? `开融合撕裂口（${incense} 香）` : `开普通撕裂口（${incense} 香）`);
            } catch (e) { state.lastRift = now - 15000; }  // 失败 5 秒后可重试
          }
        }
      }

      // --- 自动终极技（R）：攒着，周围怪多的时候再放 ---
      // 放的条件（任一）：10 米内怪物数 ≥ 设定值；首领在 15 米内；快死了（血 < 30%）且身边至少 5 只
      const u = run.ult, hpR = run.player.hp / run.player.maxHp;
      if (cfg.autoUlt && u && u.ready && u.active <= 0 && now - state.lastUlt > 1000 &&
          (info.near10 >= cfg.ultMin || info.bossNear || (hpR < 0.3 && info.near10 >= 5) ||
           (info.diving && info.near10 >= 5 && (info.diveD < 4 || now - state.diveSince > 3500)))) { // 大招冲脸：冲到怪群中间（或冲了 3.5 秒）就放
        state.lastUlt = now;
        try { u.fire(); log(`释放终极技（周围 ${info.near10} 只${info.bossNear ? '，首领在旁' : ''}）`); } catch {}
        if (cfg.ultDive && !info.bossNear) {     // 放完大招：3 秒内往反方向跑出怪群（复用“召唤后跑开”的逻辑）
          const pp = run.player.pos, nb = info.diveFrom || [pp.x - (dir?.[0] || 0), pp.z - (dir?.[1] || 0)];
          state.escapeFrom = { x: nb[0], z: nb[1], until: now + 3000, label: '放完大招跑开' };
        }
        state.diveSince = 0;
      }

      // --- 极巨化（F / Forma Máxima）：boss 在场且有充能就变形，集中火力打 boss ---
      // 源码实证（0.11.1 dexmoves Ol 类）：
      //   get ready() = charges>0 && !on && !player.dead && !locked（on=active>0）
      //   game 在 input.hit('KeyF') 时 this.ready ? this.fire() : ...；fire() 直接变形、不检查 ready。
      //   所以这里自己判 ready 后直接调 forms.fire()（和 ult.fire() 一个路子，不模拟按键更稳）。
      // 触发条件：cfg.autoForm 开 + forms.ready + boss 存活在场 + 4 秒冷却（防变形结束立刻又变）。
      const fm = run.forms;
      const formBossIdx = run.boss?.alive ? run.boss.bossIndex : -1;
      const formBossAlive = formBossIdx >= 0 && run.enemies?.alive?.[formBossIdx];
      if (cfg.autoForm && fm && fm.ready && now - state.lastForm > 4000 && formBossAlive) {
        state.lastForm = now;
        try { fm.fire(); log('极巨化（boss 战，充能 ' + fm.charges + '）'); } catch {}
      }

      // --- 战斗功能宝珠自动使用（nv 系统 run.novel.orbs；build mxua1qy7 源码实证）---
      //   useOrb(i) 消耗第 i 个宝珠（等同按 B / 点 HUD 宝珠）：sleep 14m 催眠、stun 12m 眩晕 3s（都不影响 boss）、
      //   blast 10m 对兽群 25% 生命伤害、heal 回 40% 生命；light（地图标记）、magnet（吸经验）是探索拾取类，不自动用。
      const orbNv = run.novel, orbList = orbNv?.orbs;
      if (cfg.autoOrb && Array.isArray(orbList) && orbList.length && typeof orbNv.useOrb === 'function' &&
          now - state.lastOrb > 1000) {
        const hasOrb = (k) => orbList.includes(k);
        const useOrb = (k, why) => {
          const i = orbList.indexOf(k);
          if (i < 0) return;
          try { orbNv.useOrb(i); state.lastOrb = now; log(`宝珠：${ORB_CN[k] || k}（${why}）`); } catch {}
        };
        const crowd = info.near10, pressured = info.close > 0 || info.danger > 3;
        if (hpR < 0.4 && hasOrb('heal')) useOrb('heal', `残血 ${Math.round(hpR * 100)}%`);
        else if ((hpR < 0.5 || info.fleeing) && pressured && hasOrb('stun')) useOrb('stun', '残血/被围，控场逃跑');
        else if ((hpR < 0.5 || info.fleeing) && pressured && hasOrb('sleep')) useOrb('sleep', '残血/被围，催眠逃跑');
        else if (crowd >= 8 && hasOrb('blast')) useOrb('blast', `10 米内 ${crowd} 只`);
        else if (crowd >= 6 && hasOrb('sleep')) useOrb('sleep', `10 米内 ${crowd} 只`);
        else if (crowd >= 5 && hasOrb('stun')) useOrb('stun', `10 米内 ${crowd} 只`);
      }

      // --- 捕捉精灵：虚弱的精灵在 9 米内就扔球 ---
      // 2026-12-04 修复：0.11.1 里投掷方法从 throwBall 改成了混淆名 $303d3r（游戏内 t.hit('KeyE')&&capture.$303d3r()）。
      // 2026-12-19 修复：新 build mxtfzndz 又把方法名改成 $1u79rhc；KeyE 兜底因按键时序不生效 → 自动投球失效。
      //   现在用 throwMethod 按候选名 + 源码特征动态定位，混淆名再变也能投；真找不到才退回 KeyE。
      const cap = run.capture;
      if (cfg.getMons && cap?.state === 'weakened' && now - state.lastThrow > 1000) {
        try {
          if (cap.canThrow()) {
            state.lastThrow = now;
            const fn = throwMethod(cap);
            if (typeof fn === 'function') { fn.call(cap); log('扔精灵球捕捉'); }
            else { input.pressed.add('KeyE'); log('扔精灵球（KeyE）'); }
          }
        } catch {}
      }
      if (cfg.getMons && run.allies?.state === 'down' && !teamFull(run) && now - state.lastThrow > 1000) { // 队伍满了就不扔 // 打倒的头目：扔友友球收为队友
        try {
          if (run.allies.canThrow()) {
            state.lastThrow = now;
            const fn = throwMethod(run.allies);
            if (typeof fn === 'function') { fn.call(run.allies); log('扔友友球'); }
            else { input.pressed.add('KeyE'); log('扔友友球（KeyE）'); }
          }
        } catch {}
      }
      // --- 支援头目已满：不扔友友球，直接放生新头目（allies.dismiss → faint；build mxvoz5gb 源码实证）---
      //   游戏按 G 的处理在 run.simulate() 开头（state==='play' && t.hit('KeyG') && allies.dismiss()），
      //   而 frame 钩子在同帧稍后的 player.update 里；此时往 input.pressed 塞 KeyG 不会被本帧读取，
      //   帧尾 input.endFrame() 还会 pressed.clear() 清掉 → 下一帧也读不到，所以必须直接调 dismiss()。
      if (cfg.getMons && cfg.autoReleaseAlly && teamFull(run) && run.allies?.state === 'down' && now - state.lastAllyRelease > 500) {
        state.lastAllyRelease = now;
        try {
          if (typeof run.allies.dismiss === 'function') { run.allies.dismiss(); log('支援头目已满：放生新头目'); }
          else { input.pressed.add('KeyG'); log('支援头目已满：按 G 放生新头目'); }
        } catch { input.pressed.add('KeyG'); log('支援头目已满：按 G 放生新头目'); }
      }

      // --- 自动互动（E）：站到想要的东西旁边就用 ---
      const ia = run.interactables, near = ia?.nearest;     // nearest = 当前能按 E 的那个
      const busyForced = state.target === 'boss' || state.target === 'shrine' || state.target === 'portal'; // 正赶去召唤首领 / 进传送门
      const expCanUse = near?.kind !== 'exp' || EXP_E_SUBS.has(near.data?.sub); // 大探险：只有宝箱/密室/房间/线索/陨石坑按 E（巢穴/撤离点不按）
      if (near && expCanUse && !NEEDS_STAY.has(near.kind) && !WALK_ONLY.has(near.kind) && !(busyForced && NPC_KINDS.has(near.kind)) && objectWeight(run, near) > 0 && now - state.lastUse > 800) {
        state.lastUse = now;
        state.visited.set(near, now);            // 记下来，同一个东西不反复去
        state.session = { kind: near.kind, start: now, acted: false }; // 弹窗处理器要知道是谁打开的、选过没有
        if (near.kind === 'boss' || near.kind === 'shrine') state.escapeFrom = { x: near.x, z: near.z, until: now + 4000 }; // 召唤首领后跑开
        try {
          // 钻角犀兽（build mxvoz5gb 源码实证）：interact → Rhydon 的 jt(run, obj)：roars = ++run.roars，
          // 每次加 1 层（+30% 首领 HP、+12% 伤害、多精英随从、多 1 个超级球），第 3 次才置 used=true。
          // 游戏里每按一次 E 只响一声，bot 直接连调到第 3 层，不再一层一层来（绝不超 3 层）。
          if (near.kind === 'rhydon' && !near.used && !run.bossSpawned) {
            for (let k = 0; k < 3 && !near.used && (run.roars || 0) < 3; k++) ia.interact(near);
            log(`互动：钻角犀兽（直接开到 ${Math.min(3, run.roars || 0)} 层）`);
          } else if (near.kind === 'snorlax') {
            // 卡比兽的祝福：interactNow 会同步调用 $xwhll3 → showBlessing，而 frame 钩子本身在
            // 条件断点求值中运行，V8 在断点条件求值期间不会再次命中断点 → showBlessing 钩子被吞掉，
            // 弹窗落到通用逻辑默认点第一张。延迟到本次求值结束（setTimeout 0）再 interact，
            // 祝福选择钩子就能正常触发并按方案评分。
            log('互动：' + cn(nvLabel(near)));
            setTimeout(() => { try { if (!near.used && ia.list?.includes(near)) ia.interact(near); } catch {} }, 0);
          } else {
            ia.interact(near);
            log('互动：' + cn(nvLabel(near)));
          }
        } catch {}
      }

      // --- 大探险：低血量自动喝药（quickUse(1) 会从布袋/背包选 potion/super-potion/max-potion）---
      const expMed = run.expedition;
      if (expMed && !expMed.out && (expMed.lifting || 0) <= 0 && !run.player.dead && now - (state.lastExpPotion || 0) > 1500) {
        const hpR = run.player.hp / run.player.maxHp;
        const potTh = Math.min(0.7, Math.max(0.3, (cfg.fleeHp || 30) / 100 + 0.15));
        if (hpR < potTh) {
          let hasPotion = false;
          try {
            const keys = new Set(['potion', 'super-potion', 'max-potion']);
            if ((expMed.pouch || []).some((p) => p && keys.has(p.b))) hasPotion = true;
            if (!hasPotion && (expMed.bag || []).some((x) => x && x.it && keys.has(x.it.b))) hasPotion = true;
            if (!hasPotion && expMed.pocket?.it && keys.has(expMed.pocket.it.b)) hasPotion = true;
          } catch {}
          if (hasPotion && typeof expMed.quickUse === 'function') {
            state.lastExpPotion = now;
            try {
              expMed.quickUse(1);
              if (now - (state.lastExpPotionLog || 0) > 3000) {
                state.lastExpPotionLog = now;
                log(`大探险：血量 ${Math.round(hpR * 100)}%，自动使用药水`);
              }
            } catch {}
          }
        }
      }
      // --- 大探险：首领/怪潮压力大时使用强化道具（quickUse(2)；确认首个非药水/非复活道具是增益类才用，避免误用驱虫/逃生绳）---
      if (expMed && !expMed.out && (expMed.lifting || 0) <= 0 && !run.player.dead && now - (state.lastExpBuff || 0) > 15000) {
        const hpR = run.player.hp / run.player.maxHp;
        const tough = (info.bossNear || (info.bossD != null && info.bossD < 12) || info.near10 >= 12 || info.fleeing) && hpR > 0.25;
        if (tough && typeof expMed.quickUse === 'function') {
          const USE_KEYS = new Set(['potion', 'super-potion', 'max-potion', 'x-attack', 'x-speed', 'revive', 'x-defense', 'dire-hit',
            'full-heal', 'escape-rope', 'repel', 'super-repel', 'safari-bait', 'safari-rock', 'poke-flute', 'ether', 'elixir', 'honey']);
          const BUFF_KEYS = new Set(['x-attack', 'x-speed', 'x-defense', 'dire-hit']);
          let firstUse = '';
          try {
            for (const p of expMed.pouch || []) if (p && USE_KEYS.has(p.b)) { firstUse = p.b; break; }
            if (!firstUse) for (const x of expMed.bag || []) if (x && x.it && USE_KEYS.has(x.it.b)) { firstUse = x.it.b; break; }
            if (!firstUse && expMed.pocket?.it && USE_KEYS.has(expMed.pocket.it.b)) firstUse = expMed.pocket.it.b;
            if (!BUFF_KEYS.has(firstUse)) firstUse = '';
          } catch {}
          if (firstUse) {
            state.lastExpBuff = now;
            try {
              expMed.quickUse(2);
              if (now - (state.lastExpBuffLog || 0) > 3000) {
                state.lastExpBuffLog = now;
                log(`大探险：战斗压力大，使用强化道具（${firstUse}）`);
              }
            } catch {}
          }
        }
      }

      // --- 大探险：背包快速拾取 6 米内道具 + 背包满时按价值替换低价值装备 ---
      try { expQuickPickTick(run, now); } catch {}

      // --- 大探险：靠近地面战利品 → 直接调用游戏 pickUp（等同于按 E「Recoger」）---
      const expRun = run.expedition;
      if (expRun && !expRun.out && (expRun.lifting || 0) <= 0 && now - (state.lastExpLoot || 0) > 250) {
        let loot = null;
        try { if (typeof expRun.nearLoot === 'function') loot = expRun.nearLoot(); } catch {}
        if (loot?.inv?.it) {
          let can = true;
          try { if (typeof expRun.fits === 'function') can = expRun.fits(loot.inv.it); } catch {}
          if (can) {
            state.lastExpLoot = now;
            let ok = false;
            try { ok = typeof expRun.pickUp === 'function' && expRun.pickUp(loot); } catch {}
            if (ok && (!state.expLootLogAt || now - state.expLootLogAt > 2000)) {
              state.expLootLogAt = now;
              log(`大探险：拾取战利品（稀有度 ${loot.inv.it.r ?? 0}）`);
            }
          }
        }
      }

      // --- 看门狗：watchMin 分钟里一直没离开 3 米范围 → 真卡死了，重开这一局 ---
      // 2026-12-04：从 autoMove 开关之后移到这里，看门狗独立于走位开关（面板里是两个独立 toggle）
      const wp = run.player.pos;
      if (!state.wdAt || Math.hypot(wp.x - state.wdX, wp.z - state.wdZ) > 3) { state.wdX = wp.x; state.wdZ = wp.z; state.wdAt = now; }
      else if (cfg.watchdog && now - state.wdAt > cfg.watchMin * 60000) { state.wdAt = now; restartRun(run, `${cfg.watchMin} 分钟没移动`); return; }

      if (!cfg.autoMove) return;                 // 自动走位关闭 → 不接管移动
      if (input.stickX || input.stickY) return;  // 手柄/触屏摇杆在用 → 让给玩家

      // --- 自动闪避（Shift 滑铲）：被贴身包围时 ---
      const nearBoss = info.bossD != null && info.bossD < 7;            // 首领贴近了
      const dodgeCd = info.fleeing || nearBoss || info.escaping ? 1200 : 2000;  // 逃跑 / 首领贴近 / 召唤后跑开时滑铲更频繁
      if (cfg.autoDodge && run.player.grounded && (nearBoss || info.escaping || (info.fleeing ? info.close >= 1 : info.close >= 3 || info.danger > 4)) && now - state.lastDodge > dodgeCd) {
        state.lastDodge = now;
        input.pressed.add('ShiftLeft');          // 等同于按一下左 Shift，游戏在同一帧稍后读取
      }

      // --- 自动跳跃 + 防卡墙 ---
      let moveDir = dir;
      const pl = run.player, pos = pl.pos;
      if (now - state.stuckAt > 500) {           // 每 0.5 秒看一次走了多远
        const moved = Math.hypot(pos.x - state.stuckX, pos.z - state.stuckZ);
        state.stuckFor = dir && moved < 0.4 ? state.stuckFor + 0.5 : 0; // 想走却几乎没动 → 卡住了
        state.stuckX = pos.x; state.stuckZ = pos.z; state.stuckAt = now;
        const limE = run.terrain?.walkLim || 1e9;
        const atEdge = Math.abs(pos.x) > 0.88 * limE || Math.abs(pos.z) > 0.88 * limE;   // 在地图边上
        if (atEdge && state.stuckFor >= 1 && dir) {  // 贴边卡住 1 秒：突围
          // 2026-12-29：贴边卡住同样在教学网格里标记正前方接触面为障碍（之前只有下方"卡墙"分支标记，
          //   贴边时永远学不到边/空气墙 → 寻路一直认为边缘目标"直线可达"，突围完又顶着边推）。
          //   同时把当前目标短时拉黑（6 秒），别刚突围就立刻回头追同一个够不到的位置。
          if (cfg.pathfind) {
            const md = state.sidestep && now < state.sidestep.until ? [state.sidestep.x, state.sidestep.z] : dir;
            let bx = pos.x + md[0] * 0.7, bz = pos.z + md[1] * 0.7;
            if (Math.floor(bx) === Math.floor(pos.x) && Math.floor(bz) === Math.floor(pos.z)) { bx = pos.x + md[0] * 1.15; bz = pos.z + md[1] * 1.15; }
            nav.noteBlocked(bx, bz, true);
            const tgt = state.curTarget;
            if (tgt) nav.ban(tgt.x, tgt.z, tgt.label, now);
          }
          const b = breakoutDir(run);
          state.sidestep = { x: b[0], z: b[1], until: now + 2500 };
          state.stuckFor = 0; logNav('贴边被困，突围');
          if (cfg.autoDodge && pl.grounded && now - state.lastDodge > 800) { state.lastDodge = now; input.pressed.add('ShiftLeft'); } // 滑铲冲出去
        } else if (state.stuckFor >= 2 && dir) { // 不在边上、卡了 2 秒还没跳过去：标记障碍并绕路
          let sd = null;
          if (cfg.pathfind) {                     // 2026-12-21：标记正前方为 blocked → 立即 A* 重算，沿新路点脱困
            // 标在正前方接触面附近（0.7m）；若仍在自己所在格则前移到 1.15m，避免把自己封住
            let bx = pos.x + dir[0] * 0.7, bz = pos.z + dir[1] * 0.7;
            if (Math.floor(bx) === Math.floor(pos.x) && Math.floor(bz) === Math.floor(pos.z)) { bx = pos.x + dir[0] * 1.15; bz = pos.z + dir[1] * 1.15; }
            nav.noteBlocked(bx, bz, true);
            const tgt = state.curTarget;
            if (tgt) sd = nav.routeDir(pos.x, pos.z, tgt.x, tgt.z, now, tgt.label, true);
            if (!sd) for (const s of [1, -1]) {   // 无路点：选前方无阻挡的侧向
              const vx = -dir[1] * s, vz = dir[0] * s;
              if (!nav.blockedAt(pos.x + vx * 1.5, pos.z + vz * 1.5)) { sd = [vx, vz]; break; }
            }
          }
          if (!sd) {                              // 兜底：随机侧向绕 1.2 秒（原逻辑）
            const s = Math.random() < 0.5 ? 1 : -1;
            sd = [-dir[1] * s, dir[0] * s];
          }
          state.sidestep = { x: sd[0], z: sd[1], until: now + 1200 };
          state.stuckFor = 0; logNav('卡墙，绕路');
        }
      }
      if (state.sidestep && now < state.sidestep.until) moveDir = [state.sidestep.x, state.sidestep.z];
      const stuck = state.stuckFor >= 0.5;
      if (cfg.autoJump && moveDir && (cfg.jumpMode === 'always' || stuck)) {
        if (pl.grounded) input.pressed.add('Space');                                 // 在地上：跳
        else if (stuck && pl.jumpsLeft > 0 && pl.vel?.y < 0) input.pressed.add('Space'); // 卡住且在下落：用二段跳
        if (stuck && !pl.grounded && (pl.floats || pl.types?.includes?.('flying')) && !input.keys.has('Space')) {
          input.keys.add('Space'); state.holdSpace = true;                           // 会飞/浮空的：按住空格滑翔上高台
        }
      }

      if (!moveDir) return;
      dir = moveDir;
      if (cfg.pathfind) nav.observe(pos, dir[0], dir[1], now);  // 2026-12-21：移动反馈学习障碍格
      const yaw = run.camYaw || 0;               // 相机水平朝向；移动输入是相对相机的
      // 游戏里：前 = (-sin yaw, -cos yaw)，右 = (cos yaw, -sin yaw)
      const fwd = dir[0] * -Math.sin(yaw) + dir[1] * -Math.cos(yaw);
      const right = dir[0] * Math.cos(yaw) + dir[1] * -Math.sin(yaw);
      input.stickX = right; input.stickY = fwd;  // 写入虚拟摇杆；键盘方向键优先于它
    } catch (e) {
      noteError('frame', e);
      // 不影响游戏，但留一条带节流的错误指纹：外部守护/面板能发现版本漂移导致的静默停摆
      try {
        const t = performance.now();
        if (t - (state.lastErrLog || 0) > 30000) { state.lastErrLog = t; state.lastError = String(e?.message || e).slice(0, 120); }
      } catch {}
    } finally {
      recordBotOp('frame', frameT0, performance.now());
    }
  }

  // ==================== 自动选择 ====================
  const FARM = { xpGain: 6, gold: 6, luck: 4, pickupRange: 2 };        // 刷奖励：经验、金钱优先，其次幸运、拾取范围
  const BAD = { difficulty: -30, eliteSpawn: -20, enemyAmount: -30, eliteDamage: -10 }; // 让游戏变难的属性卡：大幅扣分，基本不会选
  const DPS = { damage: 5, attackSpeed: 5, area: 3, projectiles: 4, critChance: 3, critDamage: 2, special: 3, physical: 3, maxHp: 2, armor: 2 }; // 输出和保命属性的加分
  const farmBonus = (stats) => Math.max(0, ...(stats || []).map((s) => FARM[s] || 0));
  // 升级日志用的中文名：卡片种类 + 维生素属性
  const OFFER_KIND_CN = { newMove: '新招式', upMove: '升级招式', newVit: '新维生素', upVit: '升级维生素' };
  const STAT_CN = {
    damage: '伤害', physical: '物攻', special: '特攻', attackSpeed: '攻速', area: '范围', projectiles: '弹幕',
    critChance: '暴击率', critDamage: '暴击伤害', duration: '持续时间', statusChance: '异常概率', statusDamage: '异常伤害',
    eliteDamage: '精英伤害', maxHp: '生命上限', armor: '护甲', regen: '回复', lifesteal: '吸血', healing: '治疗',
    evasion: '闪避', shieldMax: '护盾上限', overheal: '过量治疗', moveSpeed: '移速', speed: '移速',
    pickupRange: '拾取范围', luck: '幸运', gold: '金币', xpGain: '经验', difficulty: '难度', eliteSpawn: '精英数量', enemyAmount: '敌人数量',
  };
  function offerLog(o, stat, run, name) {        // 一张升级卡的中文描述（招式带名字，维生素带属性）
    let s = OFFER_KIND_CN[o.kind] || o.kind || '未知卡';
    if (o.kind === 'newMove' || o.kind === 'upMove') {
      const nm = name || (o.kind === 'upMove' ? run?.player?.moves?.[o.slot]?.def?.name : '');
      if (nm) s += `「${nm}」`;
    } else if (stat) s += `·${STAT_CN[stat] || stat}`;
    if (o.rarity) s += '★' + o.rarity;
    if (inPlan(run, o)) s += '[方案]';
    else if (isFav(run, o)) s += '[收藏]';
    return s;
  }

  // 选卡优先级（farm 模式）：学新技能 3000 > 金钱/经验 1000 > 稀有度每星 100 > 伤害类 50 > 速度 20 > 保命 10；变难的卡 -2000
  const ECO = new Set(['gold', 'xpGain']);
  const DMG = new Set(['damage', 'attackSpeed', 'critChance', 'critDamage', 'area', 'projectiles', 'special', 'physical', 'duration', 'statusChance', 'pierce', 'cooldown']);
  const SPD = new Set(['moveSpeed', 'speed']);
  const LIVE = new Set(['maxHp', 'armor', 'regen', 'shieldMax', 'overheal', 'lifesteal', 'evasion', 'heal']);
  function tier(stats, noBad = false) {          // noBad = true：不扣“变难”的分（祭坛祝福用）                         // 一组属性里最好的那一档
    let t = 0;
    for (const st of stats || []) t = Math.max(t, ECO.has(st) ? 1000 : DMG.has(st) ? 50 : SPD.has(st) ? 20 : LIVE.has(st) ? 10 : st === 'luck' || st === 'pickupRange' ? 5 : 0);
    if (!noBad && (stats || []).some((st) => BAD[st])) t -= 2000;
    return t;
  }
  // ===== 招式卡评估（升级自动选招式方案，build mxvoz5gb 源码实证）=====
  //   新招式：launcher 用游戏 offerCard 的招式查询函数（let n=ne(t.id)）传入 infos[i]（level 1 归一化数值）；
  //   升级招式：run.player.moves[slot]（def + mods）。升级卡稀有度倍率 [1, 1.2, 1.45, 1.75, 2.1]（高稀有升级幅度更大）。
  //   质量 q = 每秒基础伤害 dmg×count×范围系数/实际冷却 + 状态/吸血/功能加分（常见 4~30）。
  const MOVE_RAR_MUL = [1, 1.2, 1.45, 1.75, 2.1];
  function moveQuality(def, mods) {
    if (!def) return 0;
    const cd = Math.max(0.3, (def.cd ?? 1) * (mods?.cd ?? 1));   // 最小冷却 0.3s（同游戏 Nn）
    const dmg = Math.max(0, def.dmg ?? 0) * Math.max(0.1, mods?.dmg ?? 1);
    const count = Math.max(1, (def.count ?? 1) + (mods?.count ?? 0));
    const area = Math.max(1, def.area ?? 1);
    const areaK = 1 + Math.min(0.8, (area - 1) * 0.06);        // 范围越大清群越好，封顶 1.8×
    let q = dmg * count * areaK / cd;
    const sc = def.statusChance ?? 0;
    if (def.status || sc > 0) q += (sc || 0.12) * 6;            // 异常/控制
    q += Math.max(0, def.drain ?? 0) * 12;                      // 吸血
    if ((def.pierce ?? 0) >= 3) q += 2;
    if (def.buff || def.weather || def.arch === 'buff' || def.arch === 'weather') q += 8; // 功能/天气招式
    return q;
  }
  function typeSynergy(run, def) {               // 与已有招式的类型共鸣：同类型招式越多越值得补
    if (!def || !run?.player?.moves) return 0;
    const n = (run.player.moves || []).filter((m) => m?.def && (m.def.type === def.type || (def.type2 && (m.def.type === def.type2 || m.def.type2 === def.type2)))).length;
    return Math.min(450, n * 150);
  }
  // ===== 多边兽祭坛（Porygon，build mxvoz5gb 源码实证）=====
  //   Mt 里 12 项可重构属性，tc/Nt() 随机生成 3 组 {key:`gain>loss`, boon, bane}：
  //   强化 gain 属性、削弱 loss 属性（例：damage>damage +30% 伤害 / −15% 伤害等，一局一次）。
  //   方案：净收益 = 属性权重×增益幅度 − 属性权重×损失幅度，选 >0 最高的一组；全负则点「Ahora no」跳过。
  const PORYGON_STAT_W = {
    damage: 100, attackSpeed: 96, xpGain: 92, area: 84, critChance: 78, maxHp: 68,
    armor: 60, regen: 56, duration: 52, statusChance: 46, moveSpeed: 40, luck: 26,
  };
  const PORYGON_GAIN = { damage: 30, attackSpeed: 25, maxHp: 25, moveSpeed: 20, critChance: 15, area: 30, xpGain: 40, regen: 15, armor: 20, duration: 40, statusChance: 40, luck: 25 };
  const PORYGON_LOSS = { damage: 15, attackSpeed: 12, maxHp: 15, moveSpeed: 10, critChance: 8, area: 15, xpGain: 20, regen: 30, armor: 25, duration: 20, statusChance: 20, luck: 0 };
  function cardOffer(info) {                    // 游戏 offerCard 渲染招式卡时记录归一化数值（卡名 → info），供引梦貘人课程选卡
    try {
      if (!info || !info.name) return;
      if (state.cardInfos.size > 300) state.cardInfos.clear();
      state.cardInfos.set(info.name, info);
    } catch {}
  }
  function moveCardScore(run, o, info) {
    const pl = run?.player;
    const freeSlot = pl ? pl.moves.filter((m, i) => i < (pl.moveSlots ?? pl.moves.length) && !m).length > 0 : true;
    if (o.kind === 'newMove') {
      if (!info) return freeSlot ? 2600 : 0;                    // 读不到招式表：退回旧规则
      const q = moveQuality(info, null);
      return (freeSlot ? 1500 : 300) + Math.min(1400, q * 40) + typeSynergy(run, info);
    }
    if (o.kind === 'upMove') {
      const mv = pl?.moves?.[o.slot];
      if (!mv?.def) return (o.rarity ?? 0) * 100 + 50;
      const q = moveQuality(mv.def, mv.mods);
      const rm = MOVE_RAR_MUL[Math.max(0, Math.min(4, o.rarity ?? 0))] ?? 1;
      return 200 + Math.min(1700, q * 40 * rm);
    }
    return 0;
  }
  function score(o, stat, run, info) {           // 升级卡打分；stat = 属性卡加的属性；info = 新招式数值
    const r = (o.rarity ?? 0);
    const move = o.kind === 'newMove' || o.kind === 'upMove';
    const isStat = o.kind === 'newVit' || o.kind === 'upVit';
    const mvS = move ? moveCardScore(run, o, info) : 0;
    if (cfg.prefer === 'farm') {                 // 刷奖励：金币/经验 1000+稀有度，招式按质量评分竞争
      if (move) return mvS;
      return r * 100 + tier([stat]);
    }
    if (cfg.prefer === 'moves') return (move ? 100 + mvS : 0) + r * 10 + (o.kind === 'upMove' ? 5 : 0);
    if (cfg.prefer === 'stats') return (isStat ? 100 : 0) + r * 10 + farmBonus([stat]) + (move ? Math.round(mvS * 0.25) : 0);
    return r * 10 + (move ? Math.round(mvS * 0.1) : 0) + (o.kind === 'upMove' ? 3 : 0) + (o.kind === 'newMove' ? 2 : 0);
  }

  function clickCard(selector, index, tries = 20) { // 点击弹窗里的第 index 张卡；还没渲染出来就重试
    const cards = document.querySelectorAll(selector);
    if (cards[index]) { cards[index].click(); return; }
    if (tries > 0) setTimeout(() => clickCard(selector, index, tries - 1), 100);
  }
  // 2026-12-30 性能：升级/道具/祝福的钩子打在游戏渲染函数入口，原本统一等 400ms 再点卡。
  // 改为 setTimeout(0) 让游戏函数体先跑完，再每 20ms 轮询卡片（最多 ~500ms）出现后立即回调。
  function whenCards(selector, fn, tries = 25) {
    const cards = document.querySelectorAll(selector);
    if (cards.length) { fn(cards); return; }
    if (tries > 0) setTimeout(() => whenCards(selector, fn, tries - 1), 20);
  }
  const pickBest = (arr, f) => { let b = 0, bs = -Infinity; arr.forEach((x, i) => { const s = f(x, i); if (s > bs) { bs = s; b = i; } }); return b; };

  // ---- 方案（游戏里的“配置计划”）：方案里的招式 / 维生素 / 道具最优先 ----
  // 和游戏自己判断“这张卡在你的方案里”的规则一样：run.planSnap = { moves, vits, items }
  function getPlan(run) {
    try { if (!run.planSnap && typeof run.snapPlan === 'function') run.snapPlan(); } catch {}
    return run.planSnap || null;
  }
  function inPlan(run, o) {                      // 升级卡是不是在方案里
    const plan = getPlan(run);
    if (!plan || !cfg.usePlan) return false;
    if (o.kind === 'newVit' || o.kind === 'upVit') return !!plan.vits?.includes(o.vit);
    const id = o.kind === 'newMove' ? o.id : run.player?.moves?.[o.slot]?.def?.id;
    // 收藏招式已独立成层（见 isFav），不再混进方案层，保证「方案 > 收藏 > 品质」顺序
    return id != null && !!plan.moves?.includes(id);
  }
  // 收藏标识：favs 里的招式 id（新招式 o.id / 升级招式取当前槽位的 def.id）
  function isFav(run, o) {
    const favs = run?.favs;
    if (!Array.isArray(favs) || !favs.length) return false;
    const id = o.kind === 'newMove' ? o.id : o.kind === 'upMove' ? run.player?.moves?.[o.slot]?.def?.id : null;
    return id != null && favs.some((f) => (f?.id ?? f) === id);
  }
  const itemInPlan = (run, id) => cfg.usePlan && !!getPlan(run)?.items?.includes(id); // 道具是不是在方案里

  // 垃圾卡：普通稀有度、加的属性对刷奖励没用的属性卡（招式卡永远不算垃圾）
  const isJunk = (o, stat, run) => (o.kind === 'newVit' || o.kind === 'upVit') && (o.rarity ?? 0) === 0 && farmBonus([stat]) === 0 && !(run && inPlan(run, o)); // 方案里的卡永远不算垃圾
  const seenOffers = new WeakMap();              // 每局：卡的 key → 出现过几次

  function levelUp(run, offers, stats, cb, infos) { // 升级界面；cb = 游戏的选择回调，能“重抽 / 放逐”；infos = 新招式数值（launcher 传入）
    try {
      const [ok] = checkAllowed(run);            // 排名检测
      if (!ok || !cfg.autoPick || !offers?.length) return;
      if (!seenOffers.has(run)) seenOffers.set(run, new Map());
      const seen = seenOffers.get(run);
      offers.forEach((o) => o.key && seen.set(o.key, (seen.get(o.key) || 0) + 1)); // 记录每张卡出现的次数

      if (typeof cb === 'function') {
        // 放逐：同一张垃圾卡已经出现 3 次以上，而且还有放逐次数（留 cfg.keepBanish 次不用）→ 放逐它，这局不再出现
        const bi = offers.findIndex((o, i) => o.key && isJunk(o, stats?.[i], run) && seen.get(o.key) >= 3);
        if (cfg.autoBanish && bi >= 0 && (run.banishes || 0) > cfg.keepBanish) {
          log(`放逐第 ${bi + 1} 张（总是出现的垃圾卡）`);
          setTimeout(() => cb(offers[bi], 'banish'), 0);   // 等本次渲染函数体执行完再回调（游戏会马上给一组新卡，这个函数会被再调用一次）
          return;
        }
        // 重抽：三张全是垃圾卡，而且还有重抽次数 → 换一批
        if (cfg.autoReroll && (run.rerolls || 0) > cfg.keepReroll && offers.every((o, i) => isJunk(o, stats?.[i], run))) {
          log('三张都不好，重抽');
          setTimeout(() => cb(null, 'reroll'), 0);
          return;
        }
      }
      // 选卡三层优先级：方案内(20000) > 收藏(10000) > 品质(score 里 rarity×100 + 属性档位)
      //   层级间距拉大到 10000，确保压过 score 内部的 newMove+3000 等差异，不串层。
      const best = pickBest(offers, (o, i) => {
        let bonus = 0;
        if (inPlan(run, o)) bonus = 20000;            // 第一层：方案（配置计划）内的卡
        else if (isFav(run, o)) bonus = 10000;        // 第二层：收藏标识的招式
        return score(o, stats?.[i], run, infos?.[i]) + bonus; // 第三层：品质（招式质量 / 稀有度 + 属性档位）
      });
      setTimeout(() => whenCards('.cards .card.offer', (cards) => {   // 卡片渲染好立即记日志并点击（不再固定等 400ms）
        const desc = offers.map((o, i) => offerLog(o, stats?.[i], run,
          o.kind === 'newMove' ? (cards[i]?.querySelector('h3')?.textContent || '').trim() : ''));
        log(`升级选第 ${best + 1} 张：` + desc.join(' '));
        clickCard('.cards .card.offer', best);
      }), 0);
    } catch {}
  }

  // ===== 道具自动选择方案（build mxvoz5gb 源码实证）=====
  //   showItemChoice(e,t,n)：t = 候选道具 key 列表；卡片展示名称/描述/影响属性 mods/持有数 n/max。
  //   评分 = 稀有度×90 + mods 实际收益（mul → (mul-1)×100% × 权重；add 小数按 %×100、整数按值×1.5 × 权重）
  //        + 无 mods 特殊道具效果表 ITEM_SPECIAL_W（复活/招式上限/糖果等）；方案内道具额外 +5000 最优先；
  //        已拿满（have>=max）降权 500，避免点了一个拿不了的。
  const ITEM_STAT_W = {
    damage: 8, attackSpeed: 8, projectiles: 7, area: 5, critChance: 5, critDamage: 4.5, special: 4, physical: 4,
    eliteDamage: 3, superEffective: 3, statusChance: 3, statusDamage: 2.5, gold: 6, xpGain: 6, luck: 4, pickupRange: 3,
    maxHp: 2, armor: 2, regen: 2, lifesteal: 3, evasion: 3, healing: 3, moveSpeed: 2, projSpeed: 2, duration: 2,
    thorns: 1.5, extraJumps: 4, jumpHeight: 1, bounces: 2, enemyAmount: -2, eliteSpawn: 0,
  };
  const ITEM_SPECIAL_W = {
    'max-revive': 240, revive: 150, 'tm-case': 220, 'ss-ticket': 170, 'rare-candy': 120, 'old-amber': 160,
    'max-ether': 130, 'focus-sash': 160, 'focus-band': 120, 'friend-ball': 90, 'up-grade': 80, 'poke-flute': 140,
    'poke-doll': 80, 'dowsing-machine': 90, 'card-key': 120, 'exp-share': 50, 'macho-brace': 40, 'gold-teeth': 60,
    'max-repel': 80, 'coin-case': 50, 'shed-shell': 100, 'life-orb': 30, 'choice-band': 20, 'choice-specs': 20,
    'choice-scarf': 30, 'thick-club': 60, 'rage-candy-bar': 60, 'eviolite': 60, 'iron-ball': 60, 'bicycle': 30,
    'dome-fossil': 80, 'griseous-orb': 60, 'reaper-cloth': 60, 'silph-scope': 60, 'lum-berry': 40, 'guard-spec': 70,
    'cell-battery': 50, 'smooth-rock': 30, 'white-herb': 30, 'power-herb': 30, 'light-clay': 40, 'shell-bell': 60,
  };
  function itemScore(o, key) {
    if (!o) return 0;
    let s = (o.rarity ?? 0) * 90;
    const mods = Array.isArray(o.mods) ? o.mods : [];
    let modScore = 0;
    for (const m of mods) {
      const w = ITEM_STAT_W[m?.stat] ?? 2;
      if (m?.mul != null && Number.isFinite(+m.mul)) modScore += (+m.mul - 1) * 100 * w;
      else if (m?.add != null && Number.isFinite(+m.add)) {
        const a = +m.add;
        modScore += (Math.abs(a) < 1 ? a * 100 : a * 1.5) * w;
      }
    }
    s += Math.round(modScore);
    const bonus = ITEM_SPECIAL_W[key];
    if (bonus) s += bonus;
    else if (!mods.length) s += (o.rarity ?? 0) * 60;            // 纯特殊效果道具兜底：越稀有越可能强力
    if (o.max != null && (o.have ?? 0) >= o.max) s -= 500;       // 已经拿满
    return s;
  }
  function itemChoice(run, items, info) {        // 精灵球/道具选择：按道具选择方案
    try {
      const [ok] = checkAllowed(run);            // 排名检测
      if (!ok || !cfg.autoItem || !items?.length) return;
      // 2026-12-04 修复：info 缺失/长度不匹配时不再盲选第一个（可能选错道具）
      if (!info || !Array.isArray(info) || info.length !== items.length) return;
      const scores = info.map((d, i) => (itemInPlan(run, items[i]) ? 5000 : 0)
        + (d?.mods?.length ? itemScore(d, items[i]) : (d?.rarity ?? 0) * 100 + tier(d?.stats))); // 方案里的道具最优先
      const best = pickBest(scores, (s) => s);
      setTimeout(() => whenCards('.cards button.card', (cards) => { // 卡片渲染好立即选（不再固定等 400ms）
        const name = (cards[best]?.querySelector('h3')?.textContent || '').trim();
        log(`道具选第 ${best + 1} 个${name ? `「${name}」` : ''}（评分 ${Math.round(scores[best])}）`);
        clickCard('.cards button.card', best);
      }), 0);
    } catch {}
  }

  // ===== 喵喵商店智能购买（2026-12-21，build mxx4lhb2 源码实证）=====
  //   showShop 渲染 .cards button.card（顺序 = run.shop.stock）：.cap「Tienes n/max」、.rar 稀有度、
  //   .price.ok/.sold/.no；道具真实定义在游戏道具表（rarity/mods/max/name），库存项只有 {key,price,sold}。
  //   launcher「喵喵商店」hook 在 showShop 时把整张道具表与库存 have/max/can 传给 shopInfo()；
  //   没有 hook 数据时退化用 DOM 的 .cap/.rar/名称兜底。评分 = itemScore + 方案内 5000 最优先。
  const SHOP_PLAN_BONUS = 5000;
  const shopRarityText = (txt) => {
    const s = String(txt || '').toLowerCase();
    if (/legend|传说|傳奇/.test(s)) return 4;
    if (/épic|epic|史诗|史詩/.test(s)) return 3;
    if (/raro|rare|稀有/.test(s)) return 2;
    if (/poco com|uncommon|少见|少見|不常见/.test(s)) return 1;
    return 0;
  };
  function shopInfo(info) {                      // launcher showShop hook 回调：缓存道具表定义
    try {
      if (!info) return;
      if (info.defs && typeof info.defs === 'object') {
        state.shopDefs = state.shopDefs && typeof state.shopDefs === 'object' ? { ...state.shopDefs, ...info.defs } : info.defs;
      }
      if (Array.isArray(info.stock)) state.shopInfoStock = info.stock;
      state.shopInfoAt = performance.now();
    } catch {}
  }
  function shopEvaluate(run, m) {                // 评估当前货架：分值/方案/可购买/价格/名称
    const stock = run?.shop?.stock || [];
    const allCards = [...(m?.querySelectorAll?.('.cards button.card') || [])];
    const sig = stock.map((x) => x?.key).join(',');
    const domOk = !state.shopStockSig || sig === state.shopStockSig; // 刷新后 DOM 卡片已过期，改用缓存的道具定义
    const defs = state.shopDefs || {};
    const itemsMap = run?.player?.items;
    const list = [];
    for (let i = 0; i < stock.length; i++) {
      const it = stock[i];
      if (!it || it.sold) continue;
      const key = it.key;
      const card = domOk ? (allCards[i] || null) : null;
      const capTxt = card?.querySelector?.('.cap')?.textContent || '';
      const capM = /(\d+)\s*\/\s*(\d+)/.exec(capTxt);
      const domHave = capM ? +capM[1] : null, domMax = capM ? +capM[2] : null;
      const domName = (card?.querySelector?.('h3')?.textContent || '').trim();
      const domRarRaw = card?.querySelector?.('.rar')?.textContent || '';
      const domRar = domRarRaw ? shopRarityText(domRarRaw) : null;
      const def = defs[key] || null;
      let have = 0;
      try { have = itemsMap && typeof itemsMap.get === 'function' ? (itemsMap.get(key) ?? 0) : 0; } catch {}
      if (!itemsMap || (def == null && have === 0 && domHave != null)) have = domHave ?? have;
      const max = def?.max ?? domMax ?? 10;
      const info = (state.shopInfoStock || []).find((x) => x && x.key === key);
      const plan = itemInPlan(run, key);
      const known = !!def || domRar != null || (key in ITEM_SPECIAL_W) || plan;
      const defObj = def
        ? { rarity: def.rarity ?? 0, mods: def.mods || [], max, have }
        : { rarity: domRar ?? 0, mods: [], max, have };
      const score = (plan ? SHOP_PLAN_BONUS : 0) + itemScore(defObj, key);
      list.push({
        it, key, price: it.price || 0, card,
        name: def?.name || domName || key,
        rarity: def?.rarity ?? domRar ?? 0,
        score, plan, known, have, max,
        canTake: have < max && info?.can !== false,
      });
    }
    return list;
  }
  function runShopSmart(run, m, api) {           // 方案内必买；其余按评分筛选；高金币保留批量购买 + 刷新循环
    const buyFn = api.buy, rerollFn = api.reroll, rerollCostFn = api.cost;
    const startGold = run.gold || 0;
    const minScore = Math.max(0, Math.floor(+cfg.shopMinScore || 0));
    const bulk = startGold > (cfg.meowthAllGold ?? 50000);
    const want = (c) => c.plan || minScore <= 0 || c.score >= minScore;
    const bought = [];
    let rerolls = 0, guard = 0;
    const tryBuy = (c) => {
      if (!c || !c.canTake || (run.gold || 0) < c.price) return false;
      let ok = false;
      try { ok = !!buyFn.call(run, c.it); } catch {}
      if (ok) bought.push(c);
      return ok;
    };
    try {
      if (bulk) {
        while (guard++ < 300) {
          const picks = shopEvaluate(run, m)
            .filter((c) => want(c) && c.canTake && (run.gold || 0) >= c.price)
            .sort((a, b) => (b.plan - a.plan) || (b.score - a.score) || (a.price - b.price));
          for (const c of picks) tryBuy(c);
          let cost = Infinity;
          try { cost = rerollCostFn.call(run); } catch {}
          if (!((run.gold || 0) >= cost)) break;
          let ok = false;
          try { ok = !!rerollFn.call(run); } catch {}
          if (!ok) break;
          rerolls++;
        }
      } else {
        const all = shopEvaluate(run, m);
        const affordable = all.filter((c) => c.canTake && c.price <= startGold);
        const plans = affordable.filter((c) => c.plan).sort((a, b) => b.score - a.score || a.price - b.price);
        const others = affordable.filter((c) => !c.plan && want(c)).sort((a, b) => b.score - a.score || a.price - b.price);
        const chosen = [...plans];
        if (others.length) chosen.push(others[0]);  // 方案内全买 + 评分最高的非方案一件
        if (!chosen.length) {
          const best = affordable.slice().sort((a, b) => b.score - a.score)[0];
          log(`喵喵商店：没有评分 ≥ ${minScore} 的道具，这次不买` + (best ? `（最高「${best.name}」${Math.round(best.score)} 分）` : ''));
        } else {
          for (const c of chosen) tryBuy(c);
        }
      }
    } catch {}
    if (bought.length || rerolls) {
      const desc = bought.slice(0, 12).map((c) => `「${c.name}」${c.plan ? '[方案]' : ''}(${Math.round(c.score)})`).join('、');
      const more = bought.length > 12 ? ` 等 ${bought.length} 件` : '';
      log(`喵喵商店：${bulk ? '批量购买' : '按评分购买'} ${bought.length} 件、刷新 ${rerolls} 次${desc ? '：' + desc + more : ''}，花 ${startGold - (run.gold || 0)} ₽（剩 ${Math.floor(run.gold || 0)} ₽）`);
    }
    m.querySelector('.shop-exit')?.click();      // 离开商店，恢复对局
  }

  // ==================== 大探险：基地自动修理装备（build mxx4lhb2 源码实证）====================
  // 基地「工坊 → Reforja」页有 .ex-repair.ex-card：列出 stash + 4 个已穿戴槽位里 d<100 的装备，
  // 有磨损时显示 button.btn.primary「Reparar todo / 全部修理 · 费用」，点击执行 expAct({a:'repairAll'})。
  // 流程：切工坊页 → 切第一个子页（Reforja）→ 找 .ex-repair 的主按钮 → 对比顶栏 .ex-cur.coins 福币
  // （不足则跳过并打日志）→ 点击修理 → 等待按钮消失/超时，日志记录结果。回城后每基地会话一次。
  // 仅修已穿戴 4 槽：依次点击装备槽 → 详情卡「Reparar / 修理」按钮；全部完成才 idle，福币不足/失败记录日志并跳过
  // 大探险基地是否有可见弹窗/遮罩（含游戏通用 .modal）：基地自动化期间不抢操作
  function expHubModalOpen() {
    for (const sel of ['.modal', '.season-modal', '.sm-modal']) {
      let list = [];
      try { list = [...document.querySelectorAll(sel)]; } catch { continue; }
      for (const m of list) {
        if (!m) continue;
        let vis = true;
        try { if (m.getClientRects && m.getClientRects().length === 0) vis = false; } catch {}
        if (vis) return true;
      }
    }
    return false;
  }
  // 大探险基地界面是否正在显示（build mxzznuqh 源码实证）：结算「Volver al PC de Bill」会先 toMenu()
  // 再 Kw() 打开基地独立屏幕 `.screen.exb`（`.exb-frame`）；切屏过渡约 300ms 内旧主菜单屏幕仍留在
  // DOM 里（含 `button.mm-item.play`），主菜单自动开局必须跳过基地，否则会抢点「开始游戏 → 经典模式」
  // 把大探险下一局开成普通模式。
  function expHubVisible() {
    try { return !!document.querySelector('.screen.exb, .exb-frame, .exb-nav, .exb-body'); } catch { return false; }
  }
  // 2026-12-30 性能：多个 expHub tick 共用同一份可见性检查结果（同一 now 只在第一次读 getClientRects）。
  // 读布局在游戏每帧改 DOM 时可能触发同步回流；不在基地时 1 秒才复查一次，进一步降低普通局布局开销。
  let expHubVisCache = { at: -1, el: null, next: 0 };
  function expHubCheck(now) {
    if (now === expHubVisCache.at || now < expHubVisCache.next) return expHubVisCache.el;
    const hubEl = document.querySelector('.exb-frame, .exb-body, .exb-nav');
    const el = hubEl && hubEl.getClientRects && hubEl.getClientRects().length ? hubEl : null;
    expHubVisCache = { at: now, el, next: el ? now : now + 1000 };
    return el;
  }
  function expHubRepairEquippedTick(now) {
    const reset = () => {
      state.expRepairEqStep = 'idle'; state.expRepairEqAt = 0; state.expRepairEqStartAt = 0; state.expRepairEqSlot = '';
      state.expRepairEqName = ''; state.expRepairEqCost = 0; state.expRepairEqTries = 0; state.expRepairEqDone = 0; state.expRepairEqTried = [];
      state.expRepairIdle = false;
    };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expRepairEqStep !== 'idle' || state.expRepairIdle || state.expRepairEqStartAt) reset(); else state.expRepairIdle = false; return; }
    if (!cfg.enabled || !cfg.expRepair) { if (state.expRepairEqStep !== 'idle' || state.expRepairIdle || state.expRepairEqStartAt) reset(); state.expRepairIdle = false; return; }
    if (state.expRepairIdle) return;
    if (!state.expRepairEqStartAt) state.expRepairEqStartAt = now;
    if (expHubModalOpen()) return;
    const step = state.expRepairEqStep;
    if (step === 'idle' && document.querySelector('.exb-pop')) return; // 用户详情卡开着，等关闭
    // 确保切到「装备」页及准备子页（.ex-doll）
    if (!document.querySelector('.ex-doll')) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expRepairEqAt > 500) { state.expRepairEqAt = now; try { gear.click(); } catch {} }
        return;
      }
      const views = [...document.querySelectorAll('.exb-views button')];
      if (views.length && !views[0].classList.contains('on')) {
        if (now - state.expRepairEqAt > 400) { state.expRepairEqAt = now; try { views[0].click(); } catch {} }
        return;
      }
      if (now - state.expRepairEqStartAt > 6000) { reset(); state.expRepairIdle = true; }
      return;
    }
    if (step === 'idle') {
      const slots = [...document.querySelectorAll('.ex-doll .ex-slot')];
      let nextSlot = '', nextCell = null;
      for (const slot of EXP_GEAR_SLOTS) {
        if ((state.expRepairEqTried || []).includes(slot)) continue;
        const el = document.querySelector('.ex-doll .ex-slot.' + slot + ' .gcell');
        if (!el || el.classList.contains('empty')) continue;
        if (!el.querySelector('.gcell-dur')) continue; // 耐久 100，无需修理
        nextSlot = slot; nextCell = el; break;
      }
      if (!nextCell) {
        if (state.expRepairEqDone) log(`大探险：已穿戴装备修理完成 ${state.expRepairEqDone} 件`);
        else log('大探险：已穿戴装备耐久已满，无需修理');
        const done = state.expRepairEqDone;
        reset(); state.expRepairIdle = true; state.expRepairEqDone = done;
        return;
      }
      state.expRepairEqSlot = nextSlot;
      state.expRepairEqName = nextCell.getAttribute('title') || nextCell.title || EXP_GEAR_CN[nextSlot] || nextSlot;
      state.expRepairEqCost = 0; state.expRepairEqTries = 0;
      if (now - state.expRepairEqAt > 200) {
        state.expRepairEqAt = now; state.expRepairEqStep = 'opening';
        try { nextCell.click(); } catch {}
      }
      return;
    }
    if (step === 'opening') {
      const pop = document.querySelector('.exb-pop');
      if (pop) {
        const btn = [...pop.querySelectorAll('.gc-act button')].find((b) => !b.disabled && /Reparar|Repair|修理|修復/i.test(b.textContent || ''));
        if (!btn) {
          state.expRepairEqTried.push(state.expRepairEqSlot);
          state.expRepairEqAt = now; state.expRepairEqStep = 'closing';
          try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
          return;
        }
        const txt = btn.textContent || '';
        const nums = txt.match(/\d[\d.,\s]*/g) || [];
        const cost = nums.length ? +(nums[nums.length - 1].replace(/[^\d]/g, '')) : 0;
        let coins = null;
        const curTxt = document.querySelector('.ex-cur.coins, .ex-cur.coins b')?.textContent || '';
        if (curTxt) { const cm = curTxt.match(/\d[\d.,\s]*/); if (cm) coins = +(cm[0].replace(/[^\d]/g, '')); }
        if (coins != null && cost > coins) {
          log(`大探险：福币不足，跳过修理${EXP_GEAR_CN[state.expRepairEqSlot] || state.expRepairEqSlot}「${state.expRepairEqName}」（需要 ${cost} 枚，当前 ${coins} 枚）`);
          state.expRepairEqTried.push(state.expRepairEqSlot);
          state.expRepairEqAt = now; state.expRepairEqStep = 'closing';
          try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
          return;
        }
        state.expRepairEqCost = cost; state.expRepairEqAt = now; state.expRepairEqStep = 'waiting';
        log(`大探险：修理已穿戴${EXP_GEAR_CN[state.expRepairEqSlot] || state.expRepairEqSlot}「${state.expRepairEqName}」${cost ? `（花费 ${cost} 枚福币）` : ''}`);
        try { btn.click(); } catch {}
        return;
      }
      if (now - state.expRepairEqAt > 1500) {
        log(`大探险：打开装备详情失败，跳过修理「${state.expRepairEqName}」`);
        state.expRepairEqTried.push(state.expRepairEqSlot);
        state.expRepairEqAt = now; state.expRepairEqStep = 'idle';
      }
      return;
    }
    if (step === 'waiting') {
      const cell = document.querySelector('.ex-doll .ex-slot.' + state.expRepairEqSlot + ' .gcell');
      const fixed = !!cell && !cell.classList.contains('empty') && !cell.querySelector('.gcell-dur');
      if (fixed || now - state.expRepairEqAt > 4000) {
        if (fixed) {
          state.expRepairEqDone++;
          log(`大探险：修理完成${EXP_GEAR_CN[state.expRepairEqSlot] || state.expRepairEqSlot}「${state.expRepairEqName}」${state.expRepairEqCost ? `（花费 ${state.expRepairEqCost} 枚福币）` : ''}`);
        } else {
          log(`大探险：修理「${state.expRepairEqName}」未完成/超时`);
        }
        state.expRepairEqTried.push(state.expRepairEqSlot);
        state.expRepairEqAt = now; state.expRepairEqStep = 'closing';
      }
      return;
    }
    if (step === 'closing') {
      const pop = document.querySelector('.exb-pop');
      if (!pop) {
        state.expRepairEqStep = 'idle'; state.expRepairEqAt = now; state.expRepairEqTries = 0;
        return;
      }
      if (now - state.expRepairEqAt > 300) {
        state.expRepairEqAt = now;
        state.expRepairEqTries = (state.expRepairEqTries || 0) + 1;
        if (state.expRepairEqTries > 6) {          // 详情卡关不掉：结束本轮，避免永远卡在 closing 挡住建/卖
          log('大探险：无法关闭装备详情卡，跳过剩余修理');
          if (state.expRepairEqDone) log(`大探险：已穿戴装备修理完成 ${state.expRepairEqDone} 件`);
          state.expRepairEqStep = 'idle'; state.expRepairEqTries = 0; state.expRepairIdle = true;
          return;
        }
        try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
      }
      return;
    }
  }
  function expHubRepairTick(now) {
    const reset = () => { state.expRepairStep = 'idle'; state.expRepairAt = 0; state.expRepairCost = 0; state.expRepairStartAt = 0; state.expRepairIdle = false; };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expRepairStep !== 'idle' || state.expRepairIdle || state.expRepairStartAt || state.expRepairMode) reset(); state.expRepairIdle = false; state.expRepairMode = ''; return; }
    if (!cfg.enabled || !cfg.expRepair) { if (state.expRepairStep !== 'idle' || state.expRepairIdle || state.expRepairStartAt || state.expRepairMode) reset(); state.expRepairIdle = false; state.expRepairMode = ''; return; }
    const scope = (cfg.expRepairScope || 'equipped') === 'all' ? 'all' : 'equipped';
    if (state.expRepairMode !== scope) {           // 首次进入或中途切换修理范围：清掉旧模式状态并重新执行
      if (state.expRepairMode) {
        reset();
        state.expRepairEqStep = 'idle'; state.expRepairEqAt = 0; state.expRepairEqStartAt = 0; state.expRepairEqSlot = '';
        state.expRepairEqName = ''; state.expRepairEqCost = 0; state.expRepairEqTries = 0; state.expRepairEqDone = 0; state.expRepairEqTried = [];
        state.expRepairIdle = false;
      }
      state.expRepairMode = scope;
    }
    if (scope === 'equipped') { expHubRepairEquippedTick(now); return; }
    if (state.expRepairIdle) return;
    if (!state.expRepairStartAt) state.expRepairStartAt = now;
    if (expHubModalOpen()) return;
    if (state.expRepairStep === 'idle' && document.querySelector('.exb-pop')) return; // 用户详情卡开着，等关闭
    let sec = document.querySelector('.ex-repair');
    if (!sec) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const forge = tabs.find((b) => /工坊|Taller|Workshop|Forge/i.test(b.textContent || '')) || tabs[3];
      if (forge && !forge.classList.contains('on')) {
        if (now - state.expRepairAt > 500) { state.expRepairAt = now; try { forge.click(); } catch {} }
        return;
      }
      const views = [...document.querySelectorAll('.exb-views button')];
      const reforja = views[0];                  // 工坊第一个子页 = Reforja / 重铸
      if (reforja && !reforja.classList.contains('on')) {
        if (now - state.expRepairAt > 400) { state.expRepairAt = now; try { reforja.click(); } catch {} }
        return;
      }
      if (now - state.expRepairStartAt > 6000) { reset(); state.expRepairIdle = true; }
      return;
    }
    const btn = sec.querySelector('button.btn.primary');
    if (state.expRepairStep === 'waiting') {
      if (!btn) {
        const cost = state.expRepairCost || 0;
        log(`大探险：装备修理完成${cost ? `（花费 ${cost} 枚福币）` : ''}`);
        reset(); state.expRepairIdle = true;
        return;
      }
      if (now - state.expRepairAt > 6000) {
        log('大探险：装备修理未完成（可能福币不足或服务端超时）');
        reset(); state.expRepairIdle = true;
      }
      return;
    }
    if (!btn) {                                  // 没有磨损装备
      log('大探险：装备耐久已满，无需修理');
      reset(); state.expRepairIdle = true;
      return;
    }
    if (now - state.expRepairAt < 200) return;
    const txt = btn.textContent || '';
    const nums = txt.match(/\d[\d.,\s]*/g) || [];
    const cost = nums.length ? +(nums[nums.length - 1].replace(/[^\d]/g, '')) : 0;
    let coins = null;
    const curTxt = document.querySelector('.ex-cur.coins, .ex-cur.coins b')?.textContent || '';
    if (curTxt) { const cm = curTxt.match(/\d[\d.,\s]*/); if (cm) coins = +(cm[0].replace(/[^\d]/g, '')); }
    if (coins != null && cost > 0 && coins < cost) {
      log(`大探险：需要修理装备（${cost} 枚福币），当前只有 ${coins} 枚，跳过修理`);
      reset(); state.expRepairIdle = true;
      return;
    }
    state.expRepairCost = cost;
    state.expRepairAt = now;
    state.expRepairStep = 'waiting';
    log(`大探险：发现磨损装备，点击「全部修理」${cost ? `（花费 ${cost} 枚福币）` : ''}`);
    try { btn.click(); } catch {}
  }

  // ==================== 大探险：基地自动化完成后自动开启下一局（build mxx4lhb2 源码实证）====================
  // 撤离结算弹窗 .sm-modal 的 .btn.green.big 只回到比尔 PC 基地；之前的自动下一局只认
  // 主菜单 button.mm-item.play / 经典模式，所以大探险停在基地不会开下一局。
  // 这里在修理/设施/扩容/穿戴/售卖全部完成后，切回「探险」主页签：
  //   - 上一局为采集者模式（run.expedition.scavRun）→ 点 .exb-scav-go button.btn.primary；
  //     若弹出借用宝可梦选择框(.season-modal .exb-loan)则点第一个；
  //   - 否则点 .ex-go（非 .off）进入山谷；不可用时回退采集者按钮。
  function expHubNextTick(now) {
    const reset = () => { state.expNextStep = 'idle'; state.expNextAt = 0; state.expNextStableAt = 0; state.expNextScav = false; state.expNextMapTries = 0; };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expNextStep !== 'idle') reset(); state.expNextStableAt = 0; return; }
    if (!cfg.enabled || !cfg.autoRestart) { if (state.expNextStep !== 'idle') reset(); return; }
    if ((cfg.expRepair && !state.expRepairIdle) || (cfg.expRefuge && !state.expRefugeIdle) ||
        (cfg.expExpand && !state.expExpandIdle) || (cfg.expEquip && !state.expEquipIdle) ||
        (cfg.expSell && !state.expSellIdle) || (cfg.expSell && cfg.expOverflowSell && !state.expOverflowIdle) ||
        (cfg.expOverflowPack && !state.expOverflowPackIdle)) {
      state.expNextStableAt = 0;                 // 等基地自动化全部完成
      return;
    }
    if (state.expNextStep === 'starting') {
      const modal = document.querySelector('.season-modal');
      if (modal) {
        if (state.expNextScav) {
          // 采集者模式点击 .exb-scav-go 后会弹出借用宝可梦选择框（.season-modal .exb-loan）
          const loans = [...modal.querySelectorAll('.exb-loan')].filter((b) => !b.disabled);
          if (loans.length && now - state.expNextAt > 300) {
            const loan = loans[0];
            state.expNextAt = now;
            const nm = (loan.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24);
            log(`大探险：选择借用宝可梦${nm ? '「' + nm + '」' : '（第 1 只）'}，开启下一局（采集者模式）`);
            try { loan.click(); } catch {}
          }
        }
        return;
      }
      if (now - state.expNextAt > 12000) {
        log('大探险：开启下一局超时，稍后重试');
        reset(); state.expNextLogAt = now;
      }
      return;
    }
    if (expHubModalOpen() || document.querySelector('.exb-pop')) return;
    if (!state.expNextStableAt) state.expNextStableAt = now;
    if (now - state.expNextStableAt < 600) return;
    const tabs = [...document.querySelectorAll('.exb-tab')];
    if (!tabs.length) return;
    const homeTab = tabs.find((b) => /探险|Expedición|Expedition/i.test(b.textContent || '')) || tabs[0];
    if (homeTab && !homeTab.classList.contains('on')) {
      if (now - state.expNextAt > 500) { state.expNextAt = now; try { homeTab.click(); } catch {} }
      return;
    }
    // 可选：自动切换下一局地图（野性山谷 / 狩猎地带）
    const wantMap = cfg.expStartMap || 'current';
    if (wantMap !== 'current') {
      const mapCards = [...document.querySelectorAll('.exb-mapcard')];
      const mapCard = mapCards.find((b) => wantMap === 'safari'
        ? /狩猎地带|Safari/i.test(b.textContent || '')
        : /野性山谷|Salvaje|Wilds?/i.test(b.textContent || ''));
      if (mapCard && !mapCard.classList.contains('on')) {
        if ((state.expNextMapTries || 0) < 3) {    // 最多点 3 次，避免选中样式不是 .on 时永远卡在地图选择
          if (now - state.expNextAt > 400) {
            state.expNextAt = now;
            state.expNextMapTries = (state.expNextMapTries || 0) + 1;
            try { mapCard.click(); } catch {}
            if (state.expNextMapTries === 3) log('大探险：地图卡片点击后未检测到选中样式，先继续开启下一局');
          }
          return;
        }
        if (now - state.expNextAt < 450) return;   // 第 3 次点击后稍等地图切换生效再开局
      }
    }
    const normal = document.querySelector('.ex-go');
    const scavWrap = document.querySelector('.exb-scav-go');
    const scav = scavWrap && scavWrap.querySelector('button');
    const scavOk = !!(scav && scav.classList.contains('primary') && !scav.disabled);
    const normalOk = !!(normal && !normal.classList.contains('off') && !normal.disabled);
    const modeCfg = cfg.expStartMode || 'auto';
    const wantScav = modeCfg === 'scav' || (modeCfg === 'auto' && state.lastExpScav);
    let target = null, mode = '';
    if (wantScav && scavOk) { target = scav; mode = '采集者模式'; }
    else if (normalOk) { target = normal; mode = '进入山谷'; }
    else if (scavOk) { target = scav; mode = '采集者模式'; }
    if (!target) {
      if (now - (state.expNextLogAt || 0) > 10000) {
        state.expNextLogAt = now;
        const why = (normal?.querySelector('small')?.textContent || '').trim();
        log('大探险：当前无法开启下一局' + (why ? `（${why}）` : '') + '，稍后重试');
      }
      return;
    }
    state.expNextStep = 'starting'; state.expNextAt = now;
    state.expNextScav = target === scav;
    log(`大探险：基地自动化完成，自动开启下一局（${mode}）`);
    try { target.click(); } catch {}
  }

  // ==================== 大探险：避难所设施自动升级（build mxx4lhb2 源码实证）====================
  // 工坊第 4 个子页「Refugio / 避难所」(#exr5)：.exr5-grid 里 4 张 .exr5-card 对应
  // Ld = [storage 仓库, bench 工作台, garden 果园, radio 电台]；每张卡 .exr5-pips i.on = 当前等级(0-3)，
  // .exr5-up 内是 .exr5-cost（福币+材料，可负担时 li.ok/按钮 btn.primary，不足时 btn.off）
  // 与升级按钮（文本「Construir / Mejorar al nivel N」），点击触发 expAct({a:'rup', s:key})；
  // 满级时无 .exr5-up 而是 .exr5-max。自动逻辑：每次基地会话按「等级低优先、同级按 仓库→工作台→果园→电台」
  // 反复升级所有按钮为 primary（可负担）的设施，直到没有可负担升级或达到上限/次数保护。
  function expHubRefugeTick(now) {
    const reset = () => {
      state.expRefugeStep = 'idle'; state.expRefugeAt = 0; state.expRefugeStartAt = 0;
      state.expRefugeIdx = -1; state.expRefugeOldLv = 0; state.expRefugePending = null; state.expRefugeCount = 0;
    };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expRefugeStep !== 'idle' || state.expRefugeIdle || state.expRefugeStartAt) reset(); state.expRefugeIdle = false; return; }
    if (!cfg.enabled || !cfg.expRefuge) { if (state.expRefugeStep !== 'idle') reset(); state.expRefugeIdle = false; return; }
    if (state.expRefugeIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return; // 先修理，再升级设施
    if (!state.expRefugeStartAt) state.expRefugeStartAt = now;
    if (expHubModalOpen()) return;
    if (state.expRefugeStep === 'idle' && document.querySelector('.exb-pop')) return;
    const grid = document.querySelector('.exr5-grid');
    if (!grid) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const forge = tabs.find((b) => /工坊|Taller|Workshop|Forge/i.test(b.textContent || '')) || tabs[3];
      if (forge && !forge.classList.contains('on')) {
        if (now - state.expRefugeAt > 500) { state.expRefugeAt = now; try { forge.click(); } catch {} }
        return;
      }
      const views = [...document.querySelectorAll('.exb-views button')];
      const refuge = views.find((b) => /避难所|庇护所|Refugio|Refuge/i.test(b.textContent || '')) || views[3];
      if (refuge && !refuge.classList.contains('on')) {
        if (now - state.expRefugeAt > 400) { state.expRefugeAt = now; try { refuge.click(); } catch {} }
        return;
      }
      if (now - state.expRefugeStartAt > 6000) { reset(); state.expRefugeIdle = true; }
      return;
    }
    const cards = [...grid.querySelectorAll('.exr5-card')];
    if (!cards.length) return;
    if (state.expRefugeStep === 'collecting') { // 果园收获完成等待（优先顺手收掉成熟作物）
      if (!document.querySelector('.exr5-grid .exr5-garden button.primary')) { state.expRefugeStep = 'idle'; state.expRefugeAt = now; return; }
      if (now - state.expRefugeAt > 5000) { log('大探险：收获避难所果园超时'); state.expRefugeStep = 'idle'; state.expRefugeAt = now; }
      return;
    }
    if (state.expRefugeStep === 'waiting') {
      const p = state.expRefugePending;
      const card = cards[state.expRefugeIdx];
      const lvNow = card ? card.querySelectorAll('.exr5-pips i.on').length : 0;
      if (p && card && lvNow > state.expRefugeOldLv) {
        log(`大探险：避难所设施「${p.name}」升级完成 Lv.${p.from}→Lv.${p.to}${p.cost ? `（花费 ${p.cost} 枚福币${p.mats ? ` + ${p.mats} 种材料` : ''}）` : ''}`);
        state.expRefugeCount++;
        state.expRefugeStep = 'idle'; state.expRefugeAt = now; state.expRefugePending = null; state.expRefugeIdx = -1;
        if (state.expRefugeCount >= 12) { reset(); state.expRefugeIdle = true; } // 4 设施 × 3 级上限保护
        return;
      }
      if (now - state.expRefugeAt > 5000) {
        log(`大探险：避难所设施「${p?.name || '设施'}」升级未完成（可能材料/福币不足或服务端超时）`);
        reset(); state.expRefugeIdle = true;
      }
      return;
    }
    const harvestBtn = grid.querySelector('.exr5-garden button.primary'); // 果园有可收获作物
    if (harvestBtn && !harvestBtn.disabled && now - state.expRefugeAt > 250) {
      state.expRefugeAt = now; state.expRefugeStep = 'collecting';
      log('大探险：收获避难所果园作物');
      try { harvestBtn.click(); } catch {}
      return;
    }
    const cands = [];
    cards.forEach((card, idx) => {
      if (card.querySelector('.exr5-max') || !card.querySelector('.exr5-up')) return; // 已满级
      const btn = card.querySelector('.exr5-up > button');
      if (!btn || btn.disabled || !btn.classList.contains('primary')) return;       // 不可负担（btn off）
      const lv = card.querySelectorAll('.exr5-pips i.on').length;
      cands.push({ idx, lv, name: (card.querySelector('h3')?.textContent || '').trim() || `设施${idx + 1}`, btn, card });
    });
    if (!cands.length) {
      const maxed = cards.every((c) => !!c.querySelector('.exr5-max'));
      log(maxed ? '大探险：避难所设施已全部满级' : '大探险：避难所设施材料/福币不足，暂无可升级项');
      reset(); state.expRefugeIdle = true;
      return;
    }
    cands.sort((a, b) => (a.lv - b.lv) || (a.idx - b.idx)); // 低等级优先；同级：仓库→工作台→果园→电台
    const pick = cands[0];
    const costLi = pick.card.querySelector('.exr5-cost li');
    const costText = costLi?.textContent || '';
    const cm = costText.match(/\d[\d.,\s]*/);
    const cost = cm ? +(cm[0].replace(/[^\d]/g, '')) : 0;
    const mats = Math.max(0, pick.card.querySelectorAll('.exr5-cost li').length - 1);
    if (now - state.expRefugeAt < 250) return;
    state.expRefugeIdx = pick.idx;
    state.expRefugeOldLv = pick.lv;
    state.expRefugePending = { name: pick.name, from: pick.lv, to: pick.lv + 1, cost, mats };
    state.expRefugeAt = now;
    state.expRefugeStep = 'waiting';
    log(`大探险：升级避难所设施「${pick.name}」Lv.${pick.lv}→Lv.${pick.lv + 1}（花费 ${cost} 枚福币${mats ? ` + ${mats} 种材料` : ''}）`);
    try { pick.btn.click(); } catch {}
  }

  // ==================== 大探险：PC 格子满自动扩容（build mxx4lhb2 源码实证）====================
  // 装备页比尔 PC 的 .ex-pc .ex-cap：b 显示 "stash/slots"，第二个按钮（非 .ex-tidy）即
  // 「+{step} huecos · 费用」扩容按钮（expAct({a:'expand'})，有次数/上限，按钮不存在=已达上限）。
  // 当 .ex-over 有等待物品或 stash 数量 >= slots 视为格子已满；先比较 .ex-cur.coins 福币，
  // 足够则点击一次扩容（每基地会话最多一次），等待 b 的 slots 增加后记录日志。
  function expHubExpandTick(now) {
    const reset = () => { state.expExpandStep = 'idle'; state.expExpandAt = 0; state.expExpandStartAt = 0; state.expExpandOldSlots = 0; state.expExpandCost = 0; };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expExpandStep !== 'idle' || state.expExpandIdle || state.expExpandStartAt) reset(); state.expExpandIdle = false; return; }
    if (!cfg.enabled || !cfg.expExpand) { if (state.expExpandStep !== 'idle') reset(); state.expExpandIdle = false; return; }
    if (state.expExpandIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return; // 先修理，再扩容
    if (cfg.expRefuge && !state.expRefugeIdle) return; // 再升级避难所设施
    if (cfg.expEquip && !state.expEquipIdle) return; // 先穿装备
    if (cfg.expSell && !state.expSellIdle) return;   // 先售卖腾出格子，只有卖完仍满才扩容
    if (!state.expExpandStartAt) state.expExpandStartAt = now;
    if (expHubModalOpen()) return;
    const cap = document.querySelector('.ex-pc .ex-cap');
    if (!cap) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expExpandAt > 500) { state.expExpandAt = now; try { gear.click(); } catch {} }
        return;
      }
      const views = [...document.querySelectorAll('.exb-views button')];
      if (views.length && !views[0].classList.contains('on')) {
        if (now - state.expExpandAt > 400) { state.expExpandAt = now; try { views[0].click(); } catch {} }
        return;
      }
      if (now - state.expExpandStartAt > 6000) { reset(); state.expExpandIdle = true; }
      return;
    }
    const parseCap = () => {
      const txt = cap.querySelector('b')?.textContent || '';
      const rm = /(\d+)\s*\/\s*(\d+)/.exec(txt);
      const dm = txt.match(/\d+/g) || [];
      const have = rm ? +rm[1] : +(dm[0] || 0);
      const total = rm ? +rm[2] : +(dm[1] || 0);
      return { have, total, txt };
    };
    if (state.expExpandStep === 'waiting') {
      const c = parseCap();
      if (c.total > state.expExpandOldSlots) {
        log(`大探险：PC 扩容完成 ${c.have}/${state.expExpandOldSlots} → ${c.have}/${c.total}（花费 ${state.expExpandCost} 枚福币）`);
        reset(); state.expExpandIdle = true;
        return;
      }
      if (now - state.expExpandAt > 6000) {
        log('大探险：PC 扩容未完成（可能福币不足或服务端超时）');
        reset(); state.expExpandIdle = true;
      }
      return;
    }
    const c = parseCap();
    const hasOver = !!document.querySelector('.ex-pc .ex-over');
    const full = hasOver || (c.total > 0 && c.have >= c.total);
    if (!full) { reset(); state.expExpandIdle = true; return; } // 格子没满：无需扩容
    const expandBtn = [...cap.querySelectorAll('button')].find((b) => !b.classList.contains('ex-tidy')) || null;
    if (!expandBtn) {
      log(`大探险：PC 格子已满（${c.have}/${c.total}）且已达扩容上限，无法继续扩容`);
      reset(); state.expExpandIdle = true;
      return;
    }
    const txt = expandBtn.textContent || '';
    const nums = txt.match(/\d[\d.,\s]*/g) || [];
    const step = nums.length >= 2 ? +(nums[0].replace(/[^\d]/g, '')) : 10;
    const cost = nums.length ? +(nums[nums.length - 1].replace(/[^\d]/g, '')) : 0;
    let coins = null;
    const curTxt = document.querySelector('.ex-cur.coins, .ex-cur.coins b')?.textContent || '';
    if (curTxt) { const cm = curTxt.match(/\d[\d.,\s]*/); if (cm) coins = +(cm[0].replace(/[^\d]/g, '')); }
    if (coins != null && cost > 0 && coins < cost) {
      log(`大探险：PC 格子已满（${c.have}/${c.total}），扩容需要 ${cost} 枚福币，当前只有 ${coins} 枚，跳过扩容`);
      reset(); state.expExpandIdle = true;
      return;
    }
    if (now - state.expExpandAt < 200) return;
    state.expExpandOldSlots = c.total;
    state.expExpandCost = cost;
    state.expExpandStepN = step;
    state.expExpandAt = now;
    state.expExpandStep = 'waiting';
    log(`大探险：PC 格子已满（${c.have}/${c.total}），点击扩容 +${step} 格${cost ? `（花费 ${cost} 枚福币）` : ''}`);
    try { expandBtn.click(); } catch {}
  }

  // 大探险基地 PC 列表受分类筛选（.ex-filters .pill 第一个 = Todo/全部，状态存 pb.expfilter.v1 的 slot）
  // 与隐藏筛选（图鉴/闪光/等级 .pcf-legend/.pcf-shiny/.pcf-lv）影响：分类不是「全部」时，
  // .pc-prow / Lo vendible 只会看到当前分类（曾导致只穿/只卖「增益/道具」而漏掉头带/护符/宝藏）。
  // 自动穿戴/售卖前先切回「全部」并清掉隐藏筛选；返回 true 表示本 tick 已点击、需等重绘。
  function expHubAllFilterReady(now) {
    const filters = document.querySelector('.ex-filters');
    if (filters) {
      const allBtn = filters.querySelector('button'); // 第一个 = Todo / 全部
      if (allBtn && !allBtn.classList.contains('on')) {
        if (now - (state.expFilterAt || 0) > 350) { state.expFilterAt = now; try { allBtn.click(); } catch {} }
        return true;
      }
    }
    const viewbar = document.querySelector('.ex-viewbar');
    if (viewbar) {
      for (const sel of ['.pcf-legend', '.pcf-shiny']) {
        const b = viewbar.querySelector(sel);
        if (b && (b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true')) {
          if (now - (state.expFilterAt || 0) > 350) { state.expFilterAt = now; try { b.click(); } catch {} }
          return true;
        }
      }
      const hidden = viewbar.querySelector('.pcf-hidden'); // 「N 隐藏 · 显示全部」重置 minLv/best
      if (hidden) {
        if (now - (state.expFilterAt || 0) > 350) { state.expFilterAt = now; try { hidden.click(); } catch {} }
        return true;
      }
    }
    return false;
  }

  // ==================== 大探险：基地自动穿戴装备（build mxx4lhb2 源码实证）====================
  // 基地「装备」页 4 槽位 held/band/charm/gem；PC 物品在「多选 + 显示属性」下渲染为 .pc-prow 行，
  // .pc-pval 显示游戏道具价值 Ud(item)（由稀有度/等级/词条品质/耐久/闪光综合计算，与装备强度正相关）。
  // 点击已穿戴槽位弹出 .exb-pop 详情卡（.gc-val 同价值）；正常网格模式下点击 PC 物品弹详情卡，
  // 卡片 .gc-act 中 primary 按钮 = 「Equipar / 穿戴」。
  // 穿戴方案：按图标 key 识别槽位（含 set-*-槽位 套装）→ 词条按中/西/英属性权重算战力分（传说 +40，
  // 多词条行按分隔符拆开分别计分）→ 通过 .gcell-dur 读耐久百分比做温和降权（满耐久 1 / 0 耐久 0.9）
  // → 逐槽读取当前装备（锁定槽不替换，已损坏装备按 0 分）→ 生成升级计划按提升幅度降序应用 →
  // 关闭多选恢复网格 → 逐件点击候选并点穿戴 → 成功后触发已穿戴耐久复检 → 日志汇总。
  const EXP_GEAR_SLOTS = ['held', 'band', 'charm', 'gem'];
  const EXP_GEAR_CN = { held: '道具', band: '头带', charm: '护符', gem: '增益' };
  const EXP_GEAR_SLOT = (() => {
    const m = {};
    const add = (slot, keys) => { for (const k of keys.split(' ')) m[k] = slot; };
    add('held', 'choice-band choice-specs quick-claw scope-lens wide-lens life-orb muscle-band razor-claw zoom-lens expert-belt kings-rock metronome loaded-dice razor-fang wise-glasses grip-claw power-bracer blunder-policy leg-moltres leg-gyarados leg-kabutops leg-alakazam leg-aerodactyl leg-gengar');
    add('band', 'focus-band assault-vest rocky-helmet leftovers shell-bell bright-powder metal-powder eviolite protector big-root light-clay safety-goggles heavy-boots shed-shell leg-articuno leg-lapras leg-rhydon leg-snorlax leg-cloyster');
    add('charm', 'amulet-coin lucky-egg soothe-bell smoke-ball dowsing-machine exp-share silph-scope choice-scarf poke-radar coin-case safari-boots explorer-map rocket-compass cleanse-tag leg-zapdos leg-mew leg-chansey leg-arcanine');
    add('gem', 'leg-mewtwo leg-dragonite leg-ditto silk-scarf charcoal mystic-water miracle-seed magnet never-melt-ice black-belt poison-barb soft-sand sharp-beak twisted-spoon silver-powder hard-stone spell-tag dragon-fang');
    return m;
  })();
  // 装备属性中/西/英关键字权重（用于把详情卡 / 属性列表里的词条换算成评分/战力分）
  const EXP_STAT_RULES = [
    [/冷却|enfriamiento|recarga|cooldown/i, 7],
    [/属性伤害|daño de tipo|daño tipo|type\s*damage/i, 3],
    [/暴击伤害|daño crítico|crit damage/i, 4.5],
    [/暴击率|probabilidad de cr[ií]tico|prob\.?\s*cr[ií]tico|crit chance/i, 5],
    [/攻速|攻击速度|vel\.?\s*de ataque|velocidad de ataque|attack speed/i, 8],
    [/弹丸|弹幕|proyectil|projectile/i, 6],
    [/分裂|split/i, 4],
    [/爆炸|explosi[oó]n|explosion/i, 4],
    [/弹射|rebote|ricochet|bounce/i, 3.5],
    [/范围|área|\barea\b/i, 5],
    [/特殊伤害|特攻|daño especial|special/i, 4],
    [/物理伤害|物攻|daño físico|physical/i, 4],
    [/精英|élite|elite/i, 3],
    [/效果绝佳|muy eficaz|super effective/i, 3],
    [/冰冻|冻结|ralentiza|slow/i, 3],
    [/燃烧|quemadura|burn/i, 3],
    [/异常状态|异常|daño de estado|status damage/i, 2.5],
    [/状态几率|estado|status/i, 2.5],
    [/击退|retroceso|knockback/i, 2],
    [/持续|duración|duration/i, 2],
    [/生命偷取|吸血|robo de vida|lifesteal/i, 3],
    [/再生|回复|regeneración|regen|recovery/i, 2],
    [/护甲|armadura|armor/i, 2],
    [/护盾|escudo|shield/i, 2],
    [/最大\s*HP|最大生命|生命|vida\s*m[aá]xima|ps m[aá]x|max hp|max health/i, 2],
    [/闪避|evasión|evasion/i, 2],
    [/撤离速度|提取|haste|extracci/i, 1.5],
    [/移速|速度|velocidad|move speed/i, 2],
    [/拾取|rango de recogida|pickup/i, 2],
    [/宝可币|金币|pokédolar|dinero|\bgold\b/i, 6],
    [/经验|experiencia|\bxp\b/i, 6],
    [/招财猫|幸运|suerte|luck/i, 2],
    [/发现|hallazgo|find/i, 2],
    [/搜刮|saqueo|scav/i, 1.5],
    [/额外跳跃|saltos extra|extra jumps/i, 2],
    [/伤害|daño|damage/i, 8],
  ];
  function expStatTextScore(txt) {
    if (!txt) return { score: 0, matched: 0 };
    let score = 0, matched = 0;
    const segs = String(txt).split(/[,，;；/|·•]+/).map((s) => s.trim()).filter(Boolean);
    for (const seg of (segs.length > 1 ? segs : [txt])) {
      if (!/\d/.test(seg)) continue;
      const rule = EXP_STAT_RULES.find(([re]) => re.test(seg));
      const w = rule ? rule[1] : 2;
      const m = seg.match(/([+\-−]?)\s*(\d+(?:[.,]\d+)?)/);
      if (!m) continue;
      let val = parseFloat(m[2].replace(',', '.'));
      if (!Number.isFinite(val)) continue;
      if (m[1] === '-' || m[1] === '−') val = -val;
      score += val * w;
      matched++;
    }
    return { score, matched };
  }
  function expGearStatScore(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return null;
    const lis = root.querySelectorAll('.pc-pstats li, .gc-imp li, .gc-aff li');
    if (!lis.length) return null;
    let score = 0, matched = 0;
    for (const li of lis) {
      const txt = (li.textContent || '').replace(/\u00a0/g, ' ').trim();
      const r = expStatTextScore(txt);
      score += r.score; matched += r.matched;
    }
    return matched ? score : null;
  }
  // 装备槽位识别：普通装备查表；套装 key 形如 set-<套装名>-<槽位>（如 set-silph-gem）按后缀识别
  function expGearSlotOfKey(key) {
    if (!key) return '';
    if (EXP_GEAR_SLOT[key]) return EXP_GEAR_SLOT[key];
    if (/^set-/.test(key)) {
      const m = /(?:^|-)(held|band|charm|gem)$/i.exec(key);
      if (m) return m[1].toLowerCase();
    }
    return '';
  }
  // 读取 .gcell-dur（耐久条）：无此元素=满耐久 100%；有则尝试从文本/标题/style width/scaleX 读百分比
  function expGearDurInfo(root) {
    if (!root || typeof root.querySelector !== 'function') return { worn: false, pct: 100 };
    const el = root.querySelector('.gcell-dur');
    if (!el) return { worn: false, pct: 100 };
    let pct = null;
    const attrs = [el.textContent, el.getAttribute?.('title'), el.getAttribute?.('aria-label'), el.getAttribute?.('data-dur'), el.getAttribute?.('data-value')];
    for (const t of attrs) {
      if (!t) continue;
      const m = /(\d+(?:[.,]\d+)?)\s*%/.exec(String(t));
      if (m) { pct = parseFloat(m[1].replace(',', '.')); break; }
    }
    if (pct == null) {
      const els = [el, ...(el.querySelectorAll ? [...el.querySelectorAll('*')] : [])];
      for (const e of els) {
        const st = String(e.getAttribute?.('style') || e.style?.cssText || e.style?.width || '');
        const m = /width\s*:\s*(\d+(?:\.\d+)?)\s*%/i.exec(st);
        if (m) { pct = +m[1]; break; }
        const sm = /scaleX\(\s*(0?\.\d+)\s*\)/i.exec(st);
        if (sm) { pct = +sm[1] * 100; break; }
      }
    }
    if (pct == null) pct = 60;          // 有磨损条但读不出数值：保守按 60% 估计
    pct = Math.max(0, Math.min(100, pct));
    return { worn: true, pct };
  }
  // 耐久只做温和加权（满耐久 1，0 耐久 0.9）：磨损装备需明显更强才会替换健康装备
  function expGearDurFactor(pct) { return 0.9 + 0.1 * Math.max(0, Math.min(100, pct)) / 100; }
  function expGearDurText(fromPct, toPct) {
    if (toPct == null) return '';
    if (toPct >= 100 && (fromPct == null || fromPct >= 100)) return '';
    return `，耐久 ${fromPct == null ? '?' : Math.round(fromPct)}%→${Math.round(toPct)}%`;
  }
  function expHubGearCellInfo(cell, row) {
    if (!cell || cell.classList.contains('empty')) return null;
    const cls = cell.className || '';
    if (/\bloot\b|\buse\b/.test(cls) || cell.classList.contains('broken')) return null; // 普通消耗品/宝藏/已损坏不是候选
    let key = expGearImgKey(cell);
    const slot = expGearSlotOfKey(key);
    if (!slot) return null;
    const rm = /\br(\d)\b/.exec(cls);
    const lvEl = cell.querySelector('.gcell-lv');
    const lv = lvEl ? (+String(lvEl.textContent).replace(/[^\d]/g, '') || 0) : 0;
    const val = row ? (+(row.querySelector?.('.pc-pval')?.textContent || '').replace(/[^\d]/g, '') || 0) : 0;
    const durCell = expGearDurInfo(cell);
    const dur = durCell.worn ? durCell : expGearDurInfo(row);
    const st = expGearStatScore(row);
    const rawStat = st == null ? null : st + (key.startsWith('leg-') ? 40 : 0); // 传说装备被动额外加权
    const statScore = rawStat == null ? null : rawStat * expGearDurFactor(dur.pct); // 磨损装备温和降权
    return {
      slot, key, val, statScore, rawStat, lv, durPct: dur.pct, worn: dur.worn, isSet: /^set-/.test(key),
      name: cell.getAttribute('title') || cell.title || '',
      r: rm ? +rm[1] : 0,
      sh: cell.classList.contains('shiny'),
      locked: !!cell.querySelector('.gcell-lock'),
    };
  }
  // 两件装备哪件更好：双方都有词条战力分时先比战力（同分再比游戏价值/耐久）；否则退回比价值
  function expGearBetter(a, b) {
    if (!b) return true;
    if (a.statScore != null && b.statScore != null) {
      if (a.statScore > b.statScore + 0.5) return true;
      if (Math.abs(a.statScore - b.statScore) <= 0.5 && a.val > b.val) return true;
      return false;
    }
    if (a.statScore != null && b.statScore == null && !(b.val > 0)) return true;
    return a.val > b.val;
  }
  function expHubEquipTick(now) {
    const reset = () => {
      state.expEquipStep = 'idle'; state.expEquipAt = 0; state.expEquipSlot = 0; state.expEquipIdx = 0;
      state.expEquipCand = null; state.expEquipCur = null; state.expEquipPlan = null; state.expEquipApplied = null;
      state.expEquipTries = 0; state.expEquipStartAt = 0;
    };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expEquipStep !== 'idle' || state.expEquipIdle || state.expEquipStartAt) reset(); state.expEquipIdle = false; return; }
    if (!cfg.enabled || !cfg.expEquip) { if (state.expEquipStep !== 'idle') reset(); state.expEquipIdle = false; return; }
    if (state.expEquipIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return; // 先修理，再穿戴
    if (cfg.expRefuge && !state.expRefugeIdle) return; // 再升级设施
    if (!state.expEquipStartAt) state.expEquipStartAt = now;
    if (expHubModalOpen()) return; // 其它弹窗不抢
    const step = state.expEquipStep;
    // 确保处于「装备」页
    if (!document.querySelector('.ex-doll')) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expEquipAt > 500) { state.expEquipAt = now; try { gear.click(); } catch {} }
        return;
      }
      if (now - state.expEquipStartAt > 6000) { reset(); state.expEquipIdle = true; }
      return;
    }
    // 装备页正常网格模式才有可点击的 .gcell；读取阶段需要先进入多选+显示属性列表
    const needScan = step === 'idle';
    const batch = document.querySelector('.ex-batch');
    if (needScan) {
      if (document.querySelector('.exb-pop')) return; // 用户打开了详情卡，等其关闭
      if (!batch) {
        const multi = document.querySelector('.pcf-multi');
        if (multi && !(multi.classList.contains('on') || multi.getAttribute('aria-pressed') === 'true')) {
          if (now - state.expEquipAt > 450) { state.expEquipAt = now; try { multi.click(); } catch {} }
          return;
        }
        if (now - state.expEquipStartAt > 8000) { reset(); state.expEquipIdle = true; }
        return;
      }
      if (expHubAllFilterReady(now)) return;    // 先切回「全部」分类并清掉隐藏筛选，才能看到所有槽位装备
      if (document.querySelector('.ex-pc .picked, .pc-prow.picked')) { reset(); state.expEquipIdle = true; return; } // 用户已有勾选：不打扰
      const sws = [...batch.querySelectorAll('.pcb-sw')];
      const statsSw = sws.find((b) => /显示属性|Ver estadísticas|Show stats/i.test((b.textContent || '') + (b.title || ''))) || sws[0];
      if (statsSw) {
        const isOn = statsSw.classList.contains('on') || statsSw.getAttribute('aria-pressed') === 'true';
        if (!isOn) {
          if (now - state.expEquipAt > 400) { state.expEquipAt = now; try { statsSw.click(); } catch {} }
          return;
        }
      }
      const rows = [...document.querySelectorAll('.ex-pc .pc-prow')];
      if (!rows.length) {
        if (now - state.expEquipStartAt > 6000) { reset(); state.expEquipIdle = true; }
        return;
      }
      if (rows.some((r) => r.classList.contains('picked'))) { reset(); state.expEquipIdle = true; return; }
      const cand = {};
      let gearCount = 0, wornCount = 0, setCount = 0;
      for (const row of rows) {
        const info = expHubGearCellInfo(row.querySelector('.gcell'), row);
        if (!info || (info.val <= 0 && info.statScore == null)) continue;
        gearCount++;
        if (info.worn) wornCount++;
        if (info.isSet) setCount++;
        if (expGearBetter(info, cand[info.slot])) cand[info.slot] = info;
      }
      log(`大探险：自动穿戴开始扫描 PC（装备候选 ${gearCount} 件${wornCount ? `，磨损 ${wornCount}` : ''}${setCount ? `，套装 ${setCount}` : ''}）`);
      state.expEquipCand = cand; state.expEquipCur = {}; state.expEquipSlot = 0;
      state.expEquipStep = 'slot'; state.expEquipAt = now;
      return;
    }
    if (step === 'slot') {
      if (document.querySelector('.exb-pop')) return; // 详情卡已开着：等关闭，避免误读
      const slot = EXP_GEAR_SLOTS[state.expEquipSlot];
      if (!slot) { state.expEquipStep = 'plan'; state.expEquipAt = now; return; }
      const cell = document.querySelector('.ex-doll .ex-slot.' + slot + ' .gcell');
      if (!cell || cell.classList.contains('empty')) {
        state.expEquipCur[slot] = { val: 0 };
        state.expEquipSlot++; state.expEquipAt = now;
        if (state.expEquipSlot >= EXP_GEAR_SLOTS.length) state.expEquipStep = 'plan';
        return;
      }
      if (cell.querySelector('.gcell-lock')) {        // 锁定中的当前装备不替换
        state.expEquipCur[slot] = { val: Infinity, locked: true };
        state.expEquipSlot++; state.expEquipAt = now;
        if (state.expEquipSlot >= EXP_GEAR_SLOTS.length) state.expEquipStep = 'plan';
        return;
      }
      if (now - state.expEquipAt > 250) {
        state.expEquipAt = now; state.expEquipTries = 0;
        try { cell.click(); } catch {}
        state.expEquipStep = 'opening';
      }
      return;
    }
    if (step === 'opening') {
      const slot = EXP_GEAR_SLOTS[state.expEquipSlot];
      const pop = document.querySelector('.exb-pop');
      if (pop) {
        const valTxt = pop.querySelector('.gc-val')?.textContent || '';
        const val = +valTxt.replace(/[^\d]/g, '') || 0;
        const slotCell0 = document.querySelector('.ex-doll .ex-slot.' + slot + ' .gcell');
        const curInfo = expHubGearCellInfo(slotCell0, null);
        const st0 = expGearStatScore(pop);
        const dPop = expGearDurInfo(pop);
        const dSlot = dPop.worn ? dPop : expGearDurInfo(slotCell0);
        const durPct = dSlot.worn ? dSlot.pct : 100;
        const broken = !!(slotCell0 && slotCell0.classList.contains('broken'));
        let rawStat = st0 == null ? null : st0 + (curInfo?.key?.startsWith('leg-') ? 40 : 0);
        let statScore = rawStat == null ? null : rawStat * expGearDurFactor(durPct);
        let curVal = val;
        if (broken) { rawStat = 0; statScore = 0; curVal = 0; } // 已损坏装备视为 0 分，尽快替换
        state.expEquipCur[slot] = { val: curVal, statScore, rawStat, durPct, broken };
        try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
        state.expEquipStep = 'closing'; state.expEquipAt = now; state.expEquipTries = 0;
        return;
      }
      if (now - state.expEquipAt > 1500) {            // 详情未弹出：保守跳过该槽
        log(`大探险：读取当前${EXP_GEAR_CN[slot] || slot}装备价值失败，跳过该槽位`);
        state.expEquipCur[slot] = { val: Infinity, locked: true };
        state.expEquipSlot++; state.expEquipAt = now;
        if (state.expEquipSlot >= EXP_GEAR_SLOTS.length) state.expEquipStep = 'plan';
      }
      return;
    }
    if (step === 'closing') {
      const pop = document.querySelector('.exb-pop');
      if (!pop) {
        state.expEquipSlot++; state.expEquipAt = now;
        state.expEquipStep = state.expEquipSlot >= EXP_GEAR_SLOTS.length ? 'plan' : 'slot';
        return;
      }
      state.expEquipTries++;
      if (now - state.expEquipAt > 400) {
        state.expEquipAt = now;
        if (state.expEquipTries > 6) { reset(); state.expEquipIdle = true; return; } // 关不掉详情卡：放弃本次
        try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
      }
      return;
    }
    if (step === 'plan') {
      const cand = state.expEquipCand || {}, cur = state.expEquipCur || {};
      const plan = [];
      for (const slot of EXP_GEAR_SLOTS) {
        const c = cand[slot], k = cur[slot];
        if (!c || (k && k.locked)) continue;
        const from = (k && k.val) || 0;
        const better = expGearBetter(c, k);
        if (better) {
          const gain = (c.statScore != null && k?.statScore != null)
            ? (c.statScore - k.statScore) : ((c.val - from) / 10);
          plan.push({
            slot, cand: c, from, gain,
            empty: !k || from <= 0,
            statFrom: k?.statScore ?? null, statTo: c.statScore ?? null,
            durFrom: k?.durPct ?? null, durTo: c.durPct ?? null, broken: !!k?.broken,
          });
        }
      }
      plan.sort((a, b) => b.gain - a.gain);         // 优先应用提升最大的装备，中途失败也能先拿到最大收益
      state.expEquipPlan = plan; state.expEquipIdx = 0; state.expEquipApplied = [];
      state.expEquipAt = now;
      if (!plan.length) {
        log('大探险：当前已穿戴装备无需更换（PC 无更高评分/价值装备）');
        state.expEquipStep = 'finish';
        return;
      }
      const scoreTxt = (p) => {
        let s = p.statTo != null
          ? `，评分 ${p.statFrom != null ? Math.round(p.statFrom) : (p.empty ? '空槽' : '?')}→${Math.round(p.statTo)}`
          : `，评分 未解析（按价值 ${p.empty ? '空槽' : p.from}→${p.cand.val}）`;
        if (p.broken) s += '，当前已损坏';
        return s + expGearDurText(p.durFrom, p.durTo);
      };
      log(`大探险：检测到 ${plan.length} 件可升级装备：` + plan.map((p) =>
        `${EXP_GEAR_CN[p.slot] || p.slot}「${p.cand.name}」（价值 ${p.empty ? '空槽' : p.from}→${p.cand.val}${scoreTxt(p)}）`).join('、'));
      state.expEquipStep = 'unmulti';                 // 关闭多选恢复网格，才能点物品弹详情/穿戴
      return;
    }
    if (step === 'unmulti') {
      if (!document.querySelector('.ex-batch')) { state.expEquipStep = 'apply'; state.expEquipAt = now; return; }
      // .ex-batch 存在即处于多选模式；点击 .pcf-multi 关闭（不要依赖 on class，避免重绘不同步）
      const multi = document.querySelector('.pcf-multi') ||
        [...document.querySelectorAll('.ex-viewbar .pill')].find((b) => /选择|Seleccionar|Select/i.test(b.textContent || ''));
      if (multi && now - state.expEquipAt > 500) { state.expEquipAt = now; try { multi.click(); } catch {} return; }
      if (now - state.expEquipAt > 3500) { log('大探险：无法退出多选模式，跳过剩余装备'); reset(); state.expEquipIdle = true; }
      return;
    }
    if (step === 'apply') {
      const plan = state.expEquipPlan || [];
      if (state.expEquipIdx >= plan.length) { state.expEquipStep = 'finish'; return; }
      const p = plan[state.expEquipIdx];
      const cells = [...document.querySelectorAll('.ex-pc .ex-grid .gcell:not(.empty)')];
      let target = null;
      for (const cell of cells) {
        const info = expHubGearCellInfo(cell, null);
        if (!info) continue;
        if (info.slot === p.cand.slot && info.lv === p.cand.lv && info.r === p.cand.r && info.sh === p.cand.sh &&
            (info.key === p.cand.key) && (!p.cand.name || info.name === p.cand.name)) { target = cell; break; }
      }
      if (!target) {
        log(`大探险：未在 PC 网格找到候选装备「${p.cand.name}」，跳过`);
        state.expEquipIdx++; state.expEquipAt = now;
        return;
      }
      if (now - state.expEquipAt > 200) {
        state.expEquipAt = now;
        try { target.click(); } catch {}
        state.expEquipStep = 'equipPop';
      }
      return;
    }
    if (step === 'equipPop') {
      const pop = document.querySelector('.exb-pop');
      if (pop) {
        const equipBtn = pop.querySelector('.gc-act button.primary') || [...pop.querySelectorAll('.gc-act button')].find((b) => !b.classList.contains('ghost') && !b.disabled);
        if (equipBtn) {
          state.expEquipAt = now;
          try { equipBtn.click(); } catch {}
          state.expEquipStep = 'waiting';
          return;
        }
        if (now - state.expEquipAt > 1000) {          // 没有穿戴按钮（可能不可装备）：关闭并跳过
          const p0 = (state.expEquipPlan || [])[state.expEquipIdx];
          log(`大探险：装备详情卡未找到穿戴按钮，跳过「${p0?.cand?.name || '装备'}」`);
          try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
          state.expEquipIdx++; state.expEquipAt = now; state.expEquipStep = 'apply';
        }
        return;
      }
      if (now - state.expEquipAt > 1500) {
        const p0 = (state.expEquipPlan || [])[state.expEquipIdx];
        log(`大探险：点击装备「${p0?.cand?.name || '装备'}」后详情卡未弹出，跳过`);
        state.expEquipIdx++; state.expEquipAt = now; state.expEquipStep = 'apply';
      }
      return;
    }
    if (step === 'waiting') {
      const plan = state.expEquipPlan || [];
      const p = plan[state.expEquipIdx];
      if (!p) { state.expEquipStep = 'finish'; return; }
      const slotCell = document.querySelector('.ex-doll .ex-slot.' + p.slot + ' .gcell');
      const title = slotCell ? (slotCell.getAttribute('title') || slotCell.title || '') : '';
      const lvTxt = slotCell ? String(slotCell.querySelector('.gcell-lv')?.textContent || '').replace(/[^\d]/g, '') : '';
      const rTxt = slotCell ? (/\br(\d)\b/.exec(slotCell.className || '')?.[1] ?? '') : '';
      const ok = !!slotCell && !slotCell.classList.contains('empty') && title === p.cand.name &&
        lvTxt === String(p.cand.lv) && rTxt === String(p.cand.r);
      if (ok || now - state.expEquipAt > 4000) {
        if (ok) {
          state.expEquipApplied.push({ slot: p.slot, name: p.cand.name, val: p.cand.val });
          const sc = p.statTo != null
            ? `，评分 ${p.statFrom != null ? Math.round(p.statFrom) : (p.empty ? '空槽' : '?')}→${Math.round(p.statTo)}`
            : '，评分 未解析';
          log(`大探险：穿戴 ${EXP_GEAR_CN[p.slot] || p.slot}「${p.cand.name}」（价值 ${p.empty ? '空槽' : p.from}→${p.cand.val}${sc}${expGearDurText(p.durFrom, p.durTo)}）`);
        } else {
          log(`大探险：穿戴「${p.cand.name}」后等待槽位更新超时，跳过`);
        }
        state.expEquipTries = 0;
        state.expEquipAt = now;
        state.expEquipStep = 'cleanup';
      }
      return;
    }
    if (step === 'cleanup') {
      const pop = document.querySelector('.exb-pop');
      if (pop) {
        state.expEquipTries++;
        if (now - state.expEquipAt > 350) {
          state.expEquipAt = now;
          try { pop.querySelector('.exb-pop-x')?.click(); } catch {}
          if (state.expEquipTries > 5) { state.expEquipIdx++; state.expEquipTries = 0; state.expEquipStep = 'apply'; }
        }
        return;
      }
      state.expEquipTries = 0; state.expEquipIdx++; state.expEquipAt = now;
      state.expEquipStep = state.expEquipIdx >= (state.expEquipPlan || []).length ? 'finish' : 'apply';
      return;
    }
    if (step === 'finish') {
      const ap = state.expEquipApplied || [];
      if (ap.length) log(`大探险：自动穿戴完成 ${ap.length} 件装备`);
      if (ap.length && cfg.expRepair && (cfg.expRepairScope || 'equipped') !== 'all') {
        state.expRepairIdle = false; // 新换上的装备可能带磨损：让「只修已穿戴」流程在下一轮复检
      }
      reset(); state.expEquipIdle = true;
      return;
    }
  }

  // ==================== 大探险：PC 满且无法扩容时出售腾格 ====================
  // 当 PC 已达容量且扩容按钮不存在（达上限）或福币不足时，游戏批量「可出售」已卖掉低价值普通/稀有物品，
  // 剩余可批量出售的只有非锁定、非闪光的史诗/传说装备（cw=false，需要红色确认）。这里切多选+显示属性，
  // 在 .pc-prow 行里按价值从低到高选择足够腾出空位的史诗/传说装备，出售并确认；若没有可卖项则记录建议。
  function expHubOverflowSellTick(now) {
    const reset = () => {
      state.expOverflowStep = 'idle'; state.expOverflowAt = 0; state.expOverflowStartAt = 0;
      state.expOverflowNeed = 1; state.expOverflowPicked = []; state.expOverflowSeal = false;
    };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expOverflowStep !== 'idle' || state.expOverflowIdle || state.expOverflowStartAt) reset(); state.expOverflowIdle = false; return; }
    if (!cfg.enabled || !cfg.expSell || !cfg.expOverflowSell) { if (state.expOverflowStep !== 'idle') reset(); state.expOverflowIdle = false; return; }
    if (state.expOverflowIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return;
    if (cfg.expRefuge && !state.expRefugeIdle) return;
    if (cfg.expEquip && !state.expEquipIdle) return;
    if (cfg.expSell && !state.expSellIdle) return;
    if (cfg.expExpand && !state.expExpandIdle) return; // 先尝试扩容
    if (!state.expOverflowStartAt) state.expOverflowStartAt = now;
    const step = state.expOverflowStep;
    const modal = document.querySelector('.season-modal');
    if (step === 'selling') {
      if (modal) {
        const err = (modal.querySelector('.err')?.textContent || '').trim();
        if (err || now - state.expOverflowAt > 6000) {
          log(`大探险：出售腾格失败${err ? '：' + err.slice(0, 60) : '（等待超时）'}`);
          try { modal.querySelector('.cl-mbtns button.btn.ghost')?.click(); } catch {}
          reset(); state.expOverflowIdle = true;
        }
        return;
      }
      if (now - state.expOverflowAt < 350) return;
      const n = (state.expOverflowPicked || []).length;
      if (n) log(`大探险：PC 已满且无法扩容，已出售 ${n} 件低价值史诗/传说装备腾出格子`);
      reset(); state.expOverflowIdle = true;
      return;
    }
    if (step === 'confirming') {
      if (!modal) {
        if (now - state.expOverflowAt > 2500) { log('大探险：出售腾格确认框未出现（超时）'); reset(); state.expOverflowIdle = true; }
        return;
      }
      const ok = modal.querySelector('.cl-mbtns button.btn.red, .cl-mbtns button.btn.primary') || [...modal.querySelectorAll('.cl-mbtns button')].find((b) => !b.classList.contains('ghost'));
      if (ok && now - state.expOverflowAt > 150) {
        state.expOverflowStep = 'selling'; state.expOverflowAt = now;
        try { ok.click(); } catch {}
      } else if (now - state.expOverflowAt > 2500) { log('大探险：出售腾格未找到确认按钮（超时）'); reset(); state.expOverflowIdle = true; }
      return;
    }
    if (modal || expHubModalOpen()) return;
    if (step === 'idle' && document.querySelector('.exb-pop')) return;
    // 检查 PC 是否满 & 是否无法扩容
    const cap = document.querySelector('.ex-pc .ex-cap');
    if (!cap) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expOverflowAt > 500) { state.expOverflowAt = now; try { gear.click(); } catch {} }
        return;
      }
      if (now - state.expOverflowStartAt > 6000) { reset(); state.expOverflowIdle = true; }
      return;
    }
    if (step === 'idle') {
      const capTxt = cap.querySelector('b')?.textContent || '';
      const cm = /(\d+)\s*\/\s*(\d+)/.exec(capTxt);
      const have = cm ? +cm[1] : 0, total = cm ? +cm[2] : 0;
      const overCount = document.querySelectorAll('.ex-pc .ex-over .gcell:not(.empty)').length;
      const full = !!document.querySelector('.ex-pc .ex-over') || (total > 0 && have >= total);
      if (!full) { reset(); state.expOverflowIdle = true; return; }
      const expandBtn = [...cap.querySelectorAll('button')].find((b) => !b.classList.contains('ex-tidy')) || null;
      let canExpand = false;
      if (expandBtn && !expandBtn.disabled) {
        const nums = (expandBtn.textContent || '').match(/\d[\d.,\s]*/g) || [];
        const cost = nums.length ? +(nums[nums.length - 1].replace(/[^\d]/g, '')) : 0;
        let coins = null;
        const curTxt = document.querySelector('.ex-cur.coins, .ex-cur.coins b')?.textContent || '';
        if (curTxt) { const m2 = curTxt.match(/\d[\d.,\s]*/); if (m2) coins = +(m2[0].replace(/[^\d]/g, '')); }
        canExpand = coins == null || cost <= coins;
      }
      if (canExpand) { reset(); state.expOverflowIdle = true; return; } // 能扩容则走扩容逻辑
      state.expOverflowNeed = Math.max(1, Math.min(8, overCount || 1));
      state.expOverflowPicked = [];
      state.expOverflowAt = now; state.expOverflowStep = 'prep';
      log(`大探险：PC 已满（${have}/${total}）且无法扩容，准备出售低价值史诗/传说装备腾出 ${state.expOverflowNeed} 格`);
      return;
    }
    if (step === 'prep' || step === 'selecting') {
      const batch = document.querySelector('.ex-batch');
      if (step === 'prep') {
        if (!batch) {
          const multi = document.querySelector('.pcf-multi');
          if (multi && !(multi.classList.contains('on') || multi.getAttribute('aria-pressed') === 'true')) {
            if (now - state.expOverflowAt > 400) { state.expOverflowAt = now; try { multi.click(); } catch {} }
            return;
          }
          if (now - state.expOverflowStartAt > 8000) { reset(); state.expOverflowIdle = true; }
          return;
        }
        if (document.querySelector('.ex-pc .picked, .pc-prow.picked')) { reset(); state.expOverflowIdle = true; return; } // 用户勾选不打扰
        if (expHubAllFilterReady(now)) return;
        const sws = [...batch.querySelectorAll('.pcb-sw')];
        const statsSw = sws.find((b) => /显示属性|Ver estadísticas|Show stats/i.test((b.textContent || '') + (b.title || ''))) || sws[0];
        if (statsSw) {
          const isOn = statsSw.classList.contains('on') || statsSw.getAttribute('aria-pressed') === 'true';
          if (!isOn) {
            if (now - state.expOverflowAt > 400) { state.expOverflowAt = now; try { statsSw.click(); } catch {} }
            return;
          }
        }
        state.expOverflowStep = 'selecting'; state.expOverflowAt = now;
        return;
      }
      if (!batch) { if (now - state.expOverflowAt > 1500) { reset(); state.expOverflowIdle = true; } return; }
      const rows = [...document.querySelectorAll('.ex-pc .pc-prow')];
      if (!rows.length) return;
      const pickedCount = rows.filter((r) => r.classList.contains('picked')).length;
      if (pickedCount < state.expOverflowNeed) {
        const cands = [];
        for (const row of rows) {
          if (row.classList.contains('picked') || row.classList.contains('prot')) continue;
          const g = row.querySelector('.gcell'); if (!g) continue;
          const cls = g.className || '';
          if (/\bloot\b|\buse\b/.test(cls) || g.classList.contains('shiny') || g.querySelector('.gcell-lock') || expIsSetGearCell(g)) continue; // 套装不自动出售
          const rm = /\br([34])\b/.exec(cls);
          if (!rm) continue; // 仅史诗/传说装备可批量卖（普通/稀有高价值 ui 会拒绝）
          const valTxt = row.querySelector('.pc-pval')?.textContent || '';
          const val = +valTxt.replace(/[^\d]/g, '') || 0;
          const lvTxt = (g.querySelector('.gcell-lv')?.textContent || '').replace(/[^\d]/g, '');
          cands.push({ row, val, rarity: +rm[1], lv: lvTxt || '', name: g.getAttribute('title') || g.title || '' });
        }
        cands.sort((a, b) => a.val - b.val); // 优先卖最低价值
        if (!cands.length) {
          // 提供出售方案提示：找最低价值的受保护普通/稀有或锁定物品
          let tip = null;
          for (const row of rows) {
            const g = row.querySelector('.gcell'); if (!g) continue;
            if (g.classList.contains('shiny') || g.querySelector('.gcell-lock') || expIsSetGearCell(g)) continue;
            if (/\bloot\b|\buse\b/.test(g.className || '')) continue;
            const val = +(row.querySelector('.pc-pval')?.textContent || '').replace(/[^\d]/g, '') || 0;
            if (!tip || val < tip.val) tip = { name: g.getAttribute('title') || g.title || '装备', val, r: (/\br(\d)\b/.exec(g.className || '') || [0, 0])[1] };
          }
          log(`大探险：PC 已满且无法扩容，没有可批量出售的低价值史诗/传说装备` +
            (tip ? `；建议手动出售最低价值装备「${EXP_RAR_CN[Math.min(4, +tip.r || 0)]} ${tip.name}」（价值 ${tip.val}）` : ''));
          reset(); state.expOverflowIdle = true;
          return;
        }
        const pick = cands[0];
        if (now - state.expOverflowAt > 250) {
          state.expOverflowAt = now;
          state.expOverflowPicked.push({ name: pick.name, val: pick.val });
          log(`大探险：出售方案：选择低价值「${EXP_RAR_CN[pick.rarity] || '史诗'}${pick.lv ? ` Lv.${pick.lv}` : ''} ${pick.name}」（价值 ${pick.val}）`);
          try { pick.row.click(); } catch {}
        }
        return;
      }
      // 已选够 → 打开出售并确认
      const firstRow = batch.querySelector('.pcb-row:not(.pcb-picks)');
      const sellBtn = (firstRow && firstRow.querySelector('button.primary')) || [...(firstRow?.querySelectorAll('button') || [])].find((b) => /出售|Vender|Sell/i.test(b.textContent || '') && !b.classList.contains('off') && !b.disabled);
      if (sellBtn && !sellBtn.disabled && now - state.expOverflowAt > 200) {
        state.expOverflowStep = 'confirming'; state.expOverflowAt = now;
        try { sellBtn.click(); } catch {}
      } else if (now - state.expOverflowAt > 1800) { log('大探险：出售腾格未找到出售按钮（超时）'); reset(); state.expOverflowIdle = true; }
      return;
    }
  }

  // ==================== 大探险：清空 PC 溢出（临时背包）物品 ====================
  // build mxx4lhb2 源码实证：撤离后战利品先存入比尔 PC（stash）；PC 满时多出的物品进入 overflow(over)，
  // 渲染为 .ex-pc .ex-over。游戏用 Dd(e)=ln(e) 阻止开局：over.length>0 时 .ex-go 带 .off，
  // 提示「Tu PC está desbordado: vende, recicla o guarda {n} objetos antes de salir.」。
  // 出售/扩容腾出 PC 格后 over 会回到 PC；若仍剩溢出且没有可卖的低价值史诗/传说装备，
  // 切到「装备 → 准备」页（PC、Mochila、安全口袋、溢出区同屏），逐件点 .ex-over 物品打开详情卡，
  // 点击 .gc-act 里的「A la mochila / 放入背包」（{a:'pack'}）把溢出物品移入背包；
  // 背包满时优先用空的「Al bolsillo seguro / 安全口袋」（{a:'pocket'}，永久安全，容量 1）兜底。
  // 清空 over 后游戏不再阻止开局；套装(set-*)不自动出售/丢弃。
  function expHubOverflowPackTick(now) {
    const reset = () => {
      state.expOverflowPackStep = 'idle'; state.expOverflowPackAt = 0; state.expOverflowPackStartAt = 0;
      state.expOverflowPackDone = 0; state.expOverflowPackTries = 0; state.expOverflowPackOverCount = 0;
      state.expOverflowPackToPocket = false; state.expOverflowPackName = '';
    };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expOverflowPackStep !== 'idle' || state.expOverflowPackIdle || state.expOverflowPackStartAt) reset(); state.expOverflowPackIdle = false; return; }
    if (!cfg.enabled || !cfg.expOverflowPack) { if (state.expOverflowPackStep !== 'idle') reset(); state.expOverflowPackIdle = false; return; }
    if (state.expOverflowPackIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return;
    if (cfg.expRefuge && !state.expRefugeIdle) return;
    if (cfg.expEquip && !state.expEquipIdle) return;
    if (cfg.expSell && !state.expSellIdle) return;
    if (cfg.expExpand && !state.expExpandIdle) return;
    if (cfg.expSell && cfg.expOverflowSell && !state.expOverflowIdle) return; // 先尝试扩容 / 出售腾格
    if (!state.expOverflowPackStartAt) state.expOverflowPackStartAt = now;
    if (expHubModalOpen()) return;
    const step = state.expOverflowPackStep;
    if (step === 'opening') {
      const pop = document.querySelector('.exb-pop');
      const actRoot = pop || document.querySelector('.ex-stage.prep');
      const btns = actRoot ? [...actRoot.querySelectorAll('.gc-act button')] : [];
      if (!btns.length) {
        if (now - state.expOverflowPackAt > 1500) {
          log(`大探险：点击溢出物品「${state.expOverflowPackName || '物品'}」后详情卡未出现，无法移入背包`);
          try { document.querySelector('.exb-pop-x')?.click(); } catch {}
          reset(); state.expOverflowPackIdle = true;
        }
        return;
      }
      const wantPocket = !!state.expOverflowPackToPocket;
      const pocketRe = /bolsillo|pocket|口袋/i;
      const bagRe = /mochila|backpack|\bbag\b|背包/i;
      const btn = btns.find((b) => {
        if (b.disabled || b.classList.contains('off')) return false;
        const tx = ((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim();
        if (wantPocket) return pocketRe.test(tx);
        return !pocketRe.test(tx) && bagRe.test(tx);
      });
      if (!btn) {
        log(`大探险：溢出物品详情卡没有「${wantPocket ? '放入安全口袋' : '放入背包'}」按钮，跳过`);
        try { document.querySelector('.exb-pop-x')?.click(); } catch {}
        reset(); state.expOverflowPackIdle = true;
        return;
      }
      if (now - state.expOverflowPackAt > 150) {
        state.expOverflowPackAt = now;
        try { btn.click(); } catch {}
        state.expOverflowPackStep = 'waiting'; state.expOverflowPackAt = now;
      }
      return;
    }
    if (step === 'waiting') {
      const overCount = document.querySelectorAll('.ex-over .gcell:not(.empty)').length;
      if (overCount < (state.expOverflowPackOverCount || 0)) {
        state.expOverflowPackDone = (state.expOverflowPackDone || 0) + 1;
        log(`大探险：PC 溢出物品「${state.expOverflowPackName || '物品'}」放入${state.expOverflowPackToPocket ? '安全口袋' : '背包'}（剩余溢出 ${overCount} 件）`);
        try { document.querySelector('.exb-pop-x')?.click(); } catch {}
        state.expOverflowPackStep = 'idle'; state.expOverflowPackAt = now;
        return;
      }
      if (now - state.expOverflowPackAt > 4000) {
        log(`大探险：移动溢出物品「${state.expOverflowPackName || '物品'}」超时（可能背包已满或操作未生效）`);
        try { document.querySelector('.exb-pop-x')?.click(); } catch {}
        reset(); state.expOverflowPackIdle = true;
      }
      return;
    }
    // idle：先确保处于「装备 → 准备」页（.ex-packs / .ex-pocket / .ex-over 同屏）
    if (!document.querySelector('.ex-packs')) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipamiento|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expOverflowPackAt > 500) { state.expOverflowPackAt = now; try { gear.click(); } catch {} }
        return;
      }
      const views = [...document.querySelectorAll('.exb-views button')];
      if (views.length) {
        const prepV = views.find((b) => /准备|Preparación|Prep/i.test(b.textContent || '')) || views[0];
        if (prepV && !prepV.classList.contains('on')) {
          if (now - state.expOverflowPackAt > 500) { state.expOverflowPackAt = now; try { prepV.click(); } catch {} }
          return;
        }
      }
      if (now - state.expOverflowPackStartAt > 8000) {
        log('大探险：未找到「装备 → 准备」页面，无法处理 PC 溢出物品');
        reset(); state.expOverflowPackIdle = true;
      }
      return;
    }
    // 出售腾格可能留下多选模式：先退出多选恢复普通网格
    if (document.querySelector('.ex-batch')) {
      const multi = document.querySelector('.pcf-multi') ||
        [...document.querySelectorAll('.ex-viewbar .pill')].find((b) => /选择|Seleccionar|Select/i.test(b.textContent || ''));
      if (multi && now - state.expOverflowPackAt > 500) { state.expOverflowPackAt = now; try { multi.click(); } catch {} return; }
      if (now - state.expOverflowPackAt > 3500) {
        log('大探险：无法退出多选模式，跳过溢出物品转移');
        reset(); state.expOverflowPackIdle = true;
      }
      return;
    }
    if (document.querySelector('.exb-pop')) return; // 用户详情卡开着：不抢操作
    const overCells = [...document.querySelectorAll('.ex-over .gcell:not(.empty)')];
    if (!overCells.length) {
      if (state.expOverflowPackDone > 0) log(`大探险：PC 溢出物品已清空（共移入 ${state.expOverflowPackDone} 件），可正常开启下一局`);
      reset(); state.expOverflowPackIdle = true;
      return;
    }
    // 读背包/安全口袋空位
    const hdr = document.querySelector('.ex-packs header small')?.textContent || '';
    const bm = /(\d+)\s*\/\s*(\d+)/.exec(hdr);
    const bagFree = bm ? Math.max(0, +bm[2] - +bm[1])
      : [...document.querySelectorAll('.ex-packs .ex-grid.bag .gcell.empty')].length;
    const pocketCell = document.querySelector('.ex-pocket .gcell');
    const pocketFree = !!pocketCell && pocketCell.classList.contains('empty');
    if (bagFree <= 0 && !pocketFree) {
      if (now - (state.expOverflowPackLogAt || 0) > 15000) {
        state.expOverflowPackLogAt = now;
        log(`大探险：PC 溢出 ${overCells.length} 件物品，但背包和安全口袋都已满，无法移入；请手动出售/回收/整理后重试`);
      }
      return;
    }
    if ((state.expOverflowPackTries || 0) >= 30) {
      log('大探险：溢出物品转移次数达到上限，停止本次转移');
      reset(); state.expOverflowPackIdle = true;
      return;
    }
    const rarityOf = (cell) => {
      const m = /\br(\d)\b/.exec(cell.className || '');
      return (m ? +m[1] : 0) + (cell.classList.contains('shiny') ? 10 : 0);
    };
    // 背包放不下全部溢出时才用安全口袋（优先放最高稀有度/闪光物品，剩余继续放背包）
    const usePocket = pocketFree && (bagFree <= 0 || overCells.length > bagFree);
    let pick = overCells[0];
    if (usePocket) {
      pick = overCells.reduce((a, b) => (rarityOf(b) > rarityOf(a) ? b : a), overCells[0]);
    }
    const rawTitle = (pick.getAttribute('title') || pick.title || '').trim();
    const name = rawTitle.split(/\n/)[0].slice(0, 48) || '物品';
    state.expOverflowPackToPocket = usePocket;
    state.expOverflowPackName = name;
    state.expOverflowPackOverCount = overCells.length;
    if (now - state.expOverflowPackAt > 200) {
      state.expOverflowPackAt = now;
      state.expOverflowPackTries = (state.expOverflowPackTries || 0) + 1;
      try { pick.click(); } catch {}
      state.expOverflowPackStep = 'opening';
    }
  }

  // ==================== 大探险：基地 PC 自动售卖（build mxx4lhb2 源码实证）====================
  // 基地「装备」页（exb-tab）里比尔的电脑 stash 支持多选批量出售：.pcf-multi 开启多选后
  // .pcb-picks 第一个按钮 = 「Lo vendible / 可出售」，按游戏官方安全规则筛选（非锁定/非闪光/
  // 非史诗传说，且普通稀有价值 <150 代币），.pcb-picks 最后一个按钮 = 「Ninguno / 无」清空选择，
  // .pcb-sw 最后一个开关 = 「Conservar materiales / 保留材料」；点出售按钮 → .season-modal 确认框。
  // 逻辑：进入基地（.exb-frame/.exb-body）后每会话执行一次：切装备页 → 开多选 → 设置保留材料
  // → 清空旧选择 → 选「可出售」→ 出售 → 确认，完成后日志记录数量；不抢用户其它弹窗。
  function expHubSellTick(now) {
    const reset = () => { state.expSellStep = 'idle'; state.expSellAt = 0; state.expSellPending = 0; state.expSellCount = 0; state.expSellPrune = 0; };
    const hub = expHubCheck(now);
    if (!hub) { if (state.expSellStep !== 'idle' || state.expSellIdle) reset(); state.expSellIdle = false; return; }
    if (!cfg.enabled || !cfg.expSell) { if (state.expSellStep !== 'idle') reset(); state.expSellIdle = false; return; }
    if (state.expSellIdle) return;
    if (cfg.expRepair && !state.expRepairIdle) return; // 等修理/设施/穿戴完成后再卖
    if (cfg.expRefuge && !state.expRefugeIdle) return;
    if (cfg.expEquip && !state.expEquipIdle) return; // 等自动穿戴先完成（避免争用多选/装备页）
    const modal = document.querySelector('.season-modal');
    if (state.expSellStep === 'selling') {
      if (modal) {
        const err = (modal.querySelector('.err')?.textContent || '').trim();
        if (err || now - state.expSellAt > 6000) {
          if (now - (state.expSellLogAt || 0) > 5000) { state.expSellLogAt = now; log('大探险：自动售卖失败' + (err ? '：' + err.slice(0, 60) : '（等待超时）')); }
          try { modal.querySelector('.cl-mbtns button.btn.ghost')?.click(); } catch {}
          reset(); state.expSellIdle = true;
        }
        return;
      }
      if (now - state.expSellAt < 350) return;
      const cnt = state.expSellCount || 0;
      if (cnt && now - (state.expSellLogAt || 0) > 800) {
        state.expSellLogAt = now;
        log(`大探险：自动售卖完成 ${cnt} 件可出售战利品（${cfg.expSellMats ? '含材料' : '保留材料'}；自动保留锁定/闪光/史诗+）`);
      }
      reset(); state.expSellIdle = true;         // 本次进入基地处理完毕，避免反复切页/抢操作
      return;
    }
    if (state.expSellStep === 'confirming') {
      if (!modal) {
        if (now - state.expSellAt > 2500) { state.expSellLogAt = now; log('大探险：自动售卖确认框未出现（超时）'); reset(); state.expSellIdle = true; }
        return;
      }
      const ok = modal.querySelector('.cl-mbtns button.btn.primary, .cl-mbtns button.btn.red') || [...modal.querySelectorAll('.cl-mbtns button')].find((b) => !b.classList.contains('ghost'));
      if (ok && now - state.expSellAt > 150) {
        const m = /\d+/.exec(ok.textContent || '');
        state.expSellCount = state.expSellPending || (m ? +m[0] : 0);
        state.expSellStep = 'selling'; state.expSellAt = now;
        log(`大探险：确认出售 ${state.expSellCount} 件（${cfg.expSellMats ? '含材料' : '保留材料'}）`);
        try { ok.click(); } catch {}
      } else if (now - state.expSellAt > 2500) {
        log('大探险：自动售卖未找到确认按钮（超时）');
        reset(); state.expSellIdle = true;
      }
      return;
    }
    if (modal || expHubModalOpen()) return; // 用户打开了其它弹窗/结算界面：不抢操作
    const batch = document.querySelector('.ex-batch');
    const hasPicked = () => !!document.querySelector('.ex-pc .picked, .pc-prow.picked'); // 选中标记在 PC 网格/列表里，不在 .ex-batch 内
    if (state.expSellStep === 'selecting') {
      if (!batch) { if (now - state.expSellAt > 1500) { log('大探险：自动售卖选择后界面未就绪（超时）'); reset(); state.expSellIdle = true; } return; }
      const picked = document.querySelector('.ex-pc .picked, .pc-prow.picked');
      if (!picked) {
        if (now - state.expSellAt > 1500) { log('大探险：点击「可出售」后未选中任何物品（超时）'); reset(); state.expSellIdle = true; }
        return;
      }
      // 「Lo vendible / 可出售」会选中低价值钥匙与路线卡牌，自动售卖前把它们取消勾选保留下来
      const pickedEls = [...document.querySelectorAll('.ex-pc .picked')];
      const isKeepKind = (el) => {
        const g = el.matches?.('.gcell') ? el : el.querySelector?.('.gcell');
        if (!g) return false;
        return /\bk-(key|card)\b/.test(g.className || '') || expIsSetGearCell(g);
      };
      const keepEl = pickedEls.find(isKeepKind);
      if (keepEl) {
        if ((state.expSellPrune || 0) >= 200) { // 取消勾选次数上限，绝不在仍勾选关键物品时自动出售
          log('大探险：仍有钥匙/路线卡牌/套装被选中，取消本次自动售卖');
          reset(); state.expSellIdle = true;
          return;
        }
        if (now - state.expSellAt > 150) {
          state.expSellAt = now; state.expSellPrune = (state.expSellPrune || 0) + 1;
          if (state.expSellPrune === 1) log('大探险：保留钥匙 / 路线卡牌 / 套装装备，不自动出售');
          try { keepEl.click(); } catch {}
        }
        return;
      }
      const row = batch.querySelector('.pcb-row:not(.pcb-picks)');
      const sellBtn = (row && row.querySelector('button.primary')) || [...(row?.querySelectorAll('button') || [])].find((b) => /出售|Vender|Sell/i.test(b.textContent || '') && !b.classList.contains('off') && !b.disabled);
      if (sellBtn && !sellBtn.disabled && !sellBtn.classList.contains('off') && now - state.expSellAt > 150) {
        const m = /\d+/.exec(sellBtn.textContent || '');
        state.expSellPending = m ? +m[0] : (state.expSellPending || 1);
        state.expSellStep = 'confirming'; state.expSellAt = now;
        log(`大探险：已选中可出售物品，点击出售 ${state.expSellPending} 件`);
        try { sellBtn.click(); } catch {}
        return;
      }
      if (now - state.expSellAt > 1800) { log('大探险：已选中物品但未找到出售按钮（超时）'); reset(); state.expSellIdle = true; }
      return;
    }
    if (!batch) {
      const tabs = [...document.querySelectorAll('.exb-tab')];
      if (!tabs.length) return;
      const gear = tabs.find((b) => /装备|Equipo|Gear|Equip/i.test(b.textContent || '')) || tabs[1];
      if (gear && !gear.classList.contains('on')) {
        if (now - state.expSellAt > 500) { state.expSellAt = now; try { gear.click(); } catch {} }
        return;
      }
      const multi = document.querySelector('.pcf-multi');
      if (multi && !(multi.classList.contains('on') || multi.getAttribute('aria-pressed') === 'true')) {
        if (now - state.expSellAt > 500) { state.expSellAt = now; try { multi.click(); } catch {} }
        return;
      }
      return;
    }
    if (expHubAllFilterReady(now)) return;       // 先切回「全部」分类并清掉隐藏筛选，才能把所有类别一起卖
    const sws = [...batch.querySelectorAll('.pcb-sw')];
    if (sws.length) {                            // 保留材料开关：默认开启，expSellMats=true 时关闭
      const keep = sws.find((b) => /保留材料|Conservar materiales|Keep materials/i.test((b.textContent || '') + (b.title || ''))) || sws[sws.length - 1];
      const isOn = keep.classList.contains('on') || keep.getAttribute('aria-pressed') === 'true';
      if (isOn !== !cfg.expSellMats) {
        if (now - state.expSellAt > 350) { state.expSellAt = now; try { keep.click(); } catch {} }
        return;
      }
    }
    if (hasPicked()) {                           // 用户自己已勾选物品：不打扰、不误卖
      reset(); state.expSellIdle = true;
      return;
    }
    const picks = batch.querySelector('.pcb-picks');
    const sellPick = picks && picks.querySelector('button:not(.pcb-r)'); // 第一个按钮 = 可出售 / Lo vendible
    if (!sellPick) return;
    const m = /\d+/.exec(sellPick.textContent || '');
    const nSellable = m ? +m[0] : 0;
    if (sellPick.disabled || sellPick.classList.contains('off') || nSellable <= 0) {
      log('大探险：PC 没有可出售物品（自动售卖结束）');
      reset(); state.expSellIdle = true;         // 本次进入基地没有可出售物品
      return;
    }
    if (now - state.expSellAt > 400) {
      state.expSellPending = nSellable;
      state.expSellStep = 'selecting';
      state.expSellAt = now;
      log(`大探险：自动售卖开始，可出售 ${nSellable} 件（${cfg.expSellMats ? '含材料' : '保留材料'}）`);
      try { sellPick.click(); } catch {}
    }
  }

  // ===== 卡比兽 / 祭坛祝福自动选择方案（build mxvoz5gb 源码实证）=====
  //   Snorlax 互动 → $xwhll3('Bendición de Snorlax') → showBlessing，offer = { label, mods:[{stat,add|mul}], rarity }；
  //   rarity 0-4 对应倍率 [1, 1.2, 1.45, 1.75, 2.1]（祝福池 Fd 的 22 种属性祝福）。
  //   方案：属性基础权重 × 稀有度倍率（刷资源 > 输出 > 生存 > 功能），同分取靠前。
  const BLESS_W = {
    gold: 100, xpGain: 100,                                    // 刷资源：金币/经验
    damage: 92, attackSpeed: 88, projectiles: 84, area: 78,    // 输出
    critChance: 74, critDamage: 70, special: 66, physical: 66,
    eliteDamage: 60, duration: 56, statusChance: 50, projSpeed: 46,
    maxHp: 40, armor: 38, regen: 36, lifesteal: 34, evasion: 32, // 生存
    moveSpeed: 28,                                             // 机动
    luck: 18, pickupRange: 16,                                 // 幸运/拾取
  };
  const BLESS_RAR_MUL = [1, 1.2, 1.45, 1.75, 2.1];
  function blessScore(o) {
    const r = Math.max(0, Math.min(4, Math.round(o?.rarity ?? 0)));
    const stats = (o?.mods || []).map((m) => m?.stat ?? m?.mod?.stat ?? m).filter(Boolean);
    const w = Math.max(15, ...stats.map((st) => BLESS_W[st] || 0)); // 未知属性兜底 15
    return w * (BLESS_RAR_MUL[r] ?? 1);
  }
  function blessing(run, opts) {                 // 卡比兽 / 祭坛祝福：按方案自动选一张
    try {
      const [ok] = checkAllowed(run);            // 排名检测
      if (!ok || !cfg.autoBless || !opts?.length) return;
      const best = pickBest(opts, blessScore);
      const o = opts[best];
      const stat = (o?.mods || []).map((m) => m?.stat ?? m?.mod?.stat ?? m).find(Boolean);
      const statCn = stat ? (STAT_CN[stat] || stat) : '';
      log(`祝福选第 ${best + 1} 个：${statCn || (o?.label || '祝福')}${o?.rarity ? '★' + o.rarity : ''}（评分 ${Math.round(blessScore(o))}）`);
      setTimeout(() => whenCards('.cards button.card', () => clickCard('.cards button.card', best)), 0);
    } catch {}
  }

  // ==================== 道场（Dojo Karate）识别辅助 ====================
  // build mxua1qy7 源码实证：试炼列表 il 的 key/名称；offers 来自 run.interactables 里 dojo 互动物 data.offers（[{key,belt}]，同 .dj-trial 顺序）。
  const DOJO_TRIAL_CN = { wave: '百拳', rush: '连射', circle: '圈内套路', chain: '连击链', elites: '精英猎手', statue: '树木站姿', race: '道馆竞速', untouched: '毫发无伤', master: '与师父决斗' };
  const DOJO_BELT_CN = { 1: '绿带', 2: '棕带', 3: '黑带' };
  // 排除：道馆竞速 race（按顺序跑光柱，黑带 10 根）、树木站姿 statue（站着不动）、毫发无伤 untouched（不能被碰到）
  const DOJO_BAD = new Set(['race', 'statue', 'untouched']);
  // 道场祝福的 .dj-stat 选项：build mxvoz5gb 源码实证 —— 选项来自同一祝福池 Fd(e)（ml(e, belt) → Id(e, key, Gc[belt])，
  //   带位 1/2/3 → 稀有度 2/3/4，同带位稀有度相同），图标由 iM 表把属性映射到道具图标（aM(t) → cc，img src 含 items/<icon>.png）。
  //   反查图标拿属性 key，复用 BLESS_W 的同一套祝福权重方案（不再写死 pickupRange）。
  const DOJO_ICON_STAT = {
    'muscle-band': 'damage', 'quick-claw': 'attackSpeed', 'sitrus-berry': 'maxHp', 'choice-scarf': 'moveSpeed',
    'scope-lens': 'critChance', 'wide-lens': 'area', 'lucky-egg': 'xpGain', 'leftovers': 'regen',
    'assault-vest': 'armor', 'lucky-punch': 'luck', 'light-clay': 'duration', 'toxic-orb': 'statusChance',
    'razor-claw': 'critDamage', 'choice-band': 'physical', 'choice-specs': 'special', 'honey': 'pickupRange',
    'x-speed': 'projSpeed', 'big-root': 'lifesteal', 'cleanse-tag': 'eliteDamage', 'bright-powder': 'evasion',
    'amulet-coin': 'gold', 'pp-max': 'projectiles',
  };
  function dojoStatKey(el) {
    if (!el) return '';
    const src = el.querySelector('img')?.getAttribute('src') || '';
    const m = /([a-z0-9-]+)\.png/i.exec(src);
    if (m && DOJO_ICON_STAT[m[1]]) return DOJO_ICON_STAT[m[1]];
    for (const [icon, stat] of Object.entries(DOJO_ICON_STAT)) if (src.includes(icon)) return stat;
    const txt = el.textContent || '';
    if (/拾取范围|rango de recogida|pickup range/i.test(txt)) return 'pickupRange';
    if (/金币|Pokédólares|Pokédollar/i.test(txt)) return 'gold';
    if (/经验|experiencia/i.test(txt)) return 'xpGain';
    if (/攻速|velocidad de ataque|attack speed/i.test(txt)) return 'attackSpeed';
    if (/伤害|daño/i.test(txt)) return 'damage';
    if (/生命|PS máx|max HP/i.test(txt)) return 'maxHp';
    return '';
  }
  const dojoTrialKeyFromText = (txt) => /百拳|Cien Pu|Hundred Fists/i.test(txt) ? 'wave'
    : /连射|Ráfaga/i.test(txt) ? 'rush'
    : /圈内套路|Kata del c|Circle kata/i.test(txt) ? 'circle'
    : /连击链|Cadena de golpes|Combo chain/i.test(txt) ? 'chain'
    : /精英猎手|Cazaélites|Elite hunter/i.test(txt) ? 'elites'
    : /树木站姿|Postura del árbol|Tree stance/i.test(txt) ? 'statue'
    : /道馆竞速|Carrera del dojo|Dojo dash/i.test(txt) ? 'race'
    : /毫发无伤|Sin un rasgu|Not a scratch/i.test(txt) ? 'untouched'
    : /与师父决斗|Duelo con el maestro|Duel with the master/i.test(txt) ? 'master' : '';
  const dojoBeltFromText = (txt) => /黑带|negro|black/i.test(txt) ? 3 : /棕带|marr[oó]n|brown/i.test(txt) ? 2 : 1;

  // ===== 招式风格自动选择方案（build mxvoz5gb 源码实证）=====
  //   招式到 4 级弹 Estilo de {move} → cardsWindow 两张卡：
  //     敏捷 agile：cd×0.8、dmg×0.9、status×1（-20% 冷却 -10% 伤害，出手更频繁）
  //     强力 strong：dmg×1.3、status×1.15、cd×1.2（+30% 伤害 +15% 异常几率，但 +20% 冷却）
  //   实际冷却 = max(0.3s, def.cd × mods.cd × styleCd / attackSpeed)（machine.js Nn，最小冷却常量 0.3）。
  //   方案：按有效输出 = 每击伤害 / 实际冷却比较（纯功能招式 dmg=0 → 选冷却更短的敏捷）：
  //     通常敏捷持续输出/状态触发更高（1.125× vs 1.083×；状态频率 1.25× vs 0.958×）；
  //     只有等效基础冷却 def.cd×mods.cd/attackSpeed 低于 ~0.36s 时，敏捷的 -20% 冷却撞到 0.3s 下限被吃掉，
  //     强力的 +30% 伤害白赚 → 选强力。
  const STYLE_MIN_CD = 0.3;
  function pickMoveStyle(run, nvCards, title) {
    const cText = (c) => (c.textContent || '').replace(/\s+/g, ' ');
    const agileCard = nvCards.find((c) => /敏捷风格|敏捷風格|Estilo Ágil|Agile Style|素早い|敏捷/i.test(cText(c)) || /−20\s*%|−10\s*%/.test(cText(c)))
      || nvCards[0];
    const strongCard = nvCards.find((c) => /强力风格|強力風格|强攻|Estilo Fuerte|Strong Style|パワー|强力/i.test(cText(c)) || /\+30\s*%/.test(cText(c)))
      || nvCards[1] || nvCards[0];
    const moves = run?.player?.moves || [];
    const t = (title || '').toLowerCase();
    const move = moves.find((m) => m && !m.style && (m.level || 0) >= 4 && m.def?.name && t.includes(String(m.def.name).toLowerCase()))
      || moves.find((m) => m && !m.style && (m.level || 0) >= 4)
      || null;
    if (!move?.def || agileCard === strongCard) return { card: agileCard, key: 'agile', why: '未匹配到招式，默认敏捷' };
    const as = Math.max(0.2, run?.player?.stats?.attackSpeed || 1);
    const base = Math.max(0, (move.def.cd ?? 1) * (move.mods?.cd ?? 1) / as); // 未算风格前的等效冷却
    const agileDps = base > 0 ? 0.9 / Math.max(STYLE_MIN_CD, base * 0.8) : 0;
    const strongDps = base > 0 ? 1.3 / Math.max(STYLE_MIN_CD, base * 1.2) : 0;
    const hasDmg = (move.def.dmg ?? 0) > 0;
    if (hasDmg && strongDps > agileDps + 1e-6) {
      return { card: strongCard, key: 'strong', why: `冷却 ${base.toFixed(2)}s 撞下限，强力输出 ${strongDps.toFixed(2)} > 敏捷 ${agileDps.toFixed(2)}` };
    }
    return { card: agileCard, key: 'agile', why: `冷却 ${base.toFixed(2)}s，敏捷持续输出更高` };
  }

  // ==================== 其它弹窗：最简单的处理方式 ====================
  // 第 1 步（弹窗出现 2.5 秒后）：选第一个能选的——
  //   商店：第一个买得起的；老虎机：转一次；其它卡片弹窗（遗物、百变怪、多边兽、道场、契约…）：第一张能点的卡。
  //   催眠貘不选（选了会忘掉招式）。
  // 第 2 步（再过 2.5 秒还开着）：点退出按钮（完成 / 离开 / 现在不要）。只关脚本自己互动打开的弹窗，你自己打开的不关。
  // 2026-12-30：单件道具拾取提示（「你发现了一件道具！」：一张卡片 + 绿色大按钮「拾取」/ 幽灵按钮「出售」）
  // 技能只点「拾取」绝不出售；可由 500ms 弹窗定时器或 50ms 快速轮询调用，同一弹窗只点一次。
  function takeItemPrompt(m) {
    if (!m || !cfg.enabled || !cfg.autoItem || state.modalEl === m) return false;
    if (m.querySelector('.cards') || m.querySelector('.sl-msg') || m.querySelector('.sl-max')) return false;  // 卡牌选择/老虎机不走拾取捷径
    const take = m.querySelector('.actions button.btn.green.big');
    if (!take || !take.isConnected) return false;
    const run = state.run;
    if (!run || run.state === 'over' || !checkAllowed(run)[0]) return false;
    state.modalEl = m;
    take.click();
    log('拿取道具');
    return true;
  }
  function handleModal(run, now) {
    if (!cfg.enabled) return;
    const m = document.querySelector('.modal');  // 游戏所有弹窗都用 .modal 外壳
    if (state.modalEl && state.modalEl !== m && state.modalOurs) state.oursGoneAt = now; // 脚本打开的弹窗刚消失（商店买完会马上换一个新的）
    if (!m || !run || run.state === 'over' || m.classList.contains('sm-modal') || !checkAllowed(run)[0]) { // 排名检测
      state.modalEl = m || null; if (!m) state.modalOurs = false; return;
    }
    if (m.querySelector('.card.offer') && !m.classList.contains('hy-modal')) return;  // 升级弹窗交给 levelUp()（引梦貘人课程卡由下面处理）
    if (m.querySelector('.pz-end')) return;      // 暂停菜单：永远不碰
    // ===== 引梦貘人（Hypno，.hy-modal，中文名「引梦貘人」，build mxvoz5gb 源码实证）=====
    //   showForget 视图切换都是新建 .modal：
    //   ① list 视图（.hy-panel）：.hy-lesson.ready 且有空招式槽时显示「Aprender ahora」按钮 →
    //      点击进入 lesson 视图（3 张 .card.offer 免费课程，由 offerCard 直接渲染，不走 showLevelUp 钩子）；
    //      若无空槽但课程就绪，先忘掉一个伤害占比 ≤8% 的弱招式（.hy-list:not(.hy-vits) .hy-row，
    //      跳过融合/合并/方案/收藏）即可触发免费课程（df(e) && f()，普通招式单击即确认）。
    //   ② lesson 视图（.cards .card.offer）：按方案/收藏徽标（.bp-badge/.bp-on）优先 + 招式质量评分选最优卡。
    //   ③ 无课可学/无弱招可换时直接点 .shop-exit「就绪/Listo」关闭；开关 autoHypno 关掉则不进入此分支。
    if (m.classList.contains('hy-modal') && cfg.autoHypno !== false) {
      const hy = m;
      if (state.hypnoEl !== hy) { state.hypnoEl = hy; state.hypnoAt = now; state.hypnoActed = false; return; } // 新视图等渲染稳定
      if (now - state.hypnoAt < 500) return;
      if (state.hypnoActed) {                        // 操作后界面没切走 → 不再重复点，直接关闭
        if (now - (state.hypnoActAt || 0) > 700) {
          (hy.querySelector('.shop-exit') || hy.querySelector('.actions button.btn.ghost'))?.click();
        }
        return;
      }
      const hyCards = [...hy.querySelectorAll('.cards .card.offer')];
      if (hyCards.length) {                          // 免费课程 3 选 1：方案 > 收藏 > 招式质量
        const scored = hyCards.map((c, i) => {
          const name = (c.querySelector('h3')?.textContent || '').trim();
          const badge = c.querySelector('.bp-badge');
          const fav = !!(badge && badge.classList.contains('fav'));
          let sc = (c.classList.contains('bp-on') || badge) ? (fav ? 10000 : 20000) : 0;
          const inf = state.cardInfos.get(name);
          if (inf) sc += Math.min(1400, moveQuality(inf, null) * 40) + typeSynergy(run, inf);
          return { c, i, name, sc, tag: badge ? (fav ? '[收藏]' : '[方案]') : '' };
        });
        const best = scored.reduce((a, b) => (b.sc > a.sc ? b : a));
        state.hypnoActed = true; state.hypnoActAt = now;
        best.c.click();
        log(`引梦貘人：免费课程选第 ${best.i + 1} 个${best.name ? `「${best.name}」` : ''}${best.tag}${best.sc ? `（评分 ${Math.round(best.sc)}）` : ''}`);
        return;
      }
      const learnBtn = hy.querySelector('.hy-lesson.ready button.btn.purple');   // 有空槽且课程就绪：直接领免费课程
      if (learnBtn && !learnBtn.disabled) {
        state.hypnoActed = true; state.hypnoActAt = now;
        learnBtn.click();
        log('引梦貘人：领取免费课程');
        return;
      }
      // 无空槽但课程就绪：用伤害占比 ≤8% 的弱招式换一次免费课程（融合/合并/方案/收藏不动）
      if (hy.querySelector('.hy-lesson.ready')) {
        const slots = (run.player?.moves || []).map((mv, i) => ({ mv, i })).filter((x) => x.mv);
        const rows = [...hy.querySelectorAll('.hy-list:not(.hy-vits) .hy-row')];
        let weak = null;
        rows.forEach((row, j) => {
          const sl = slots[j]; if (!sl) return;
          const mv = sl.mv;
          const btn = row.querySelector('button.btn.red.small');
          if (!btn || btn.disabled) return;
          if (row.querySelector('.hy-mem.warn') || mv.def?.fusion || mv.link) return; // 融合/合并跳过
          const oLike = { kind: 'upMove', slot: sl.i };
          if (inPlan(run, oLike) || isFav(run, oLike)) return;
          const shareTxt = row.querySelector('.hy-share span')?.textContent || '';
          const mt = /(\d+(?:[.,]\d+)?)\s*%/.exec(shareTxt);
          const pct = mt ? +mt[1].replace(',', '.') : 0;                        // 「Aún sin daño」→ 0%
          if (pct > 8) return;
          if (!weak || pct < weak.pct) weak = { btn, pct, name: mv.def?.name || '' };
        });
        if (weak) {
          state.hypnoActed = true; state.hypnoActAt = now;
          weak.btn.click();
          log(`引梦貘人：遗忘「${weak.name}」（伤害占比 ${weak.pct}%），换免费课程`);
          return;
        }
      }
      state.hypnoActed = true; state.hypnoActAt = now;
      hy.querySelector('.shop-exit')?.click();       // 没课可学/没有值得换的弱招式 → 直接关闭
      log('引梦貘人：暂不需要学习或遗忘，关闭');
      return;
    }
    // ===== 多边兽祭坛（Porygon，showTrade：.card.pact.trade，build mxvoz5gb 源码实证）=====
    //   interactNow case porygon → $jmt6rc → ui.showTrade(title 'Altar de Porygon / 多边兽祭坛')，
    //   e.data.offers = Nt() 生成的 3 组 {key:`gain>loss`, name, boon, bane, item}；卡片顺序 = offers 顺序。
    //   选中后 hs/Pt 写入 run.recompiled 并 dim 祭坛（一局一次）；跳过则点「Ahora no」不消耗。
    if (cfg.useNpc && cfg.autoPorygon !== false && m.querySelector('.card.pact.trade') &&
        /Porygon|多边兽/i.test(m.querySelector('h1')?.textContent || '')) {
      if (state.porygonEl !== m) { state.porygonEl = m; state.porygonAt = now; return; }
      if (now - state.porygonAt < 250) return;
      const po = (run.interactables?.list || []).find((o) => o.kind === 'porygon' && Array.isArray(o.data?.offers));
      const offers = po?.data?.offers || [];
      const cards = [...m.querySelectorAll('.card.pact.trade')];
      let bestIdx = -1, bestScore = 0;
      for (let i = 0; i < cards.length; i++) {
        const of = offers[i], key = of?.key || '';
        if (!of || of.off || cards[i].classList.contains('off')) continue;
        const [g, l] = key.split('>');
        const gw = PORYGON_STAT_W[g] ?? 20, lw = PORYGON_STAT_W[l] ?? 20;
        const score = gw * (PORYGON_GAIN[g] ?? 20) - lw * (PORYGON_LOSS[l] ?? 20);
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        const of = offers[bestIdx];
        cards[bestIdx].click();
        log(`多边兽：重构 ${of.key}（${of.boon}，${of.bane}，评分 ${Math.round(bestScore)}）`);
      } else {
        (m.querySelector('.actions button.btn.ghost') || m.querySelector('button.btn.ghost'))?.click();
        log('多边兽：没有正收益交换，跳过');
      }
      return;
    }
    // ===== 2026-12-05：裂隙弃牌卡（rc-modal，0.11.5 两段式的第二步）=====
    //   inspect() 弹出 rc-modal：普通缝=直接"Abrir la grieta"（rc-go 绿钮）；mythic 缝=多个 rc-opt 选项。
    //   这是脚本自己开的缝（wantRift 流程），必须立刻开（口 30 秒就过期）：
    //   mythic → 选第一个 .rc-opt（options[0]）→ 点 .rc-go；普通缝直接点 .rc-go。
    //   "Ahora no"（Esc）永远不点——点了缝就白开了（香已扣）。
    //   玩家靠近裂隙口出现 [E] 查看裂隙提示 → 先按 E 查看 → 等裂隙卡面板出现 → 再按 E 开启裂隙。
    //   第一次按 E 在 steer 里做（同时 direct inspect 兜底）；面板出现后在这里等 700ms 再合成按 E，
    //   若合成 E 没生效，450ms 后兜底点击 .rc-go 按钮开场。
    if (m.classList.contains('rc-modal')) {
      if (cfg.rifts === false) return;                             // 裂隙自动化/交互开关关掉：不碰裂隙卡
      if (state.modalEl !== m) {
        state.modalEl = m; state.modalSeen = now;
        state.riftCardStep = 0; state.riftConfirmAt = 0;
        return;
      }
      if (now - state.modalSeen < 700) return;                     // 等渲染稳定 + 游戏 350ms 按键锁
      // 2026-12-19 修复：普通裂隙的 .rc-opt 是纯展示 div（无 onclick、无 .on），
      //   旧逻辑反复点它导致永远走不到确认。只有可点的 button.rc-opt 才需要先选（多选项裂隙）。
      const opt = m.querySelector('button.rc-opt');
      if (opt && !opt.classList.contains('on')) {
        opt.click(); log('裂隙卡：选第 1 个词缀');
        state.modalSeen = now;                                     // 选完再等一轮，再按 E 开启
        return;
      }
      if (state.riftCardStep === 0) {
        state.riftCardStep = 1; state.riftConfirmAt = now;
        log('裂隙卡：按 E 开启裂隙');
        try {
          const ev = new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', keyCode: 69, which: 69, bubbles: true, cancelable: true });
          window.dispatchEvent(ev);
        } catch {}
        return;
      }
      if (state.riftCardStep === 1 && now - state.riftConfirmAt > 450) {  // 合成 E 没生效 → 兜底点确认按钮
        state.riftCardStep = 2;
        const go = m.querySelector('.rc-go');
        if (go && !go.disabled) { go.click(); log('裂隙卡：点确认按钮开场'); }
      }
      return;
    }
    // ===== 挑战封印（普通模式挑战守护者前弹出：Sellos del Desafío）=====
    //   源码实证（showSeals build mxtfzndz）：.seal-modal 里 .seal-cards button.card.seal 是 0-3 个可选封印，
    //   点卡片只是切换 .on（添加/取消选择），不会关闭弹窗；选好后必须按回车确认（或点红色「Despertar ...」按钮）。
    //   这里按面板设置 sealCount（0-3）点选对应数量，校验实际选中的卡片数量一致后再模拟按回车确认；
    //   450ms 后弹窗还开着就兜底点红色确认按钮（按按钮 class 找，不依赖西语文字，切中文/英文也能用）。
    if (m.classList.contains('seal-modal')) {
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; state.sealStep = 0; state.sealConfirmAt = 0; return; }
      if (now - state.modalSeen < 700) return;                  // 等渲染 + 游戏 350ms 监听/600ms 按键锁
      if (state.sealStep === 0) {
        const want = Math.max(0, Math.min(3, Math.floor(+cfg.sealCount || 0)));
        const cards = [...m.querySelectorAll('.seal-cards button.card.seal')];
        const target = Math.min(want, cards.length);
        for (let i = 0; i < cards.length; i++) {
          const on = cards[i].classList.contains('on');
          if ((i < target) !== on) cards[i].click();            // 点成恰好 target 个（0 = 一个都不选）
        }
        const picked = cards.filter((c) => c.classList.contains('on')).length;
        if (picked !== target) return;                          // 点击未生效时下个周期重试，避免确认错数量
        state.sealStep = 1; state.sealConfirmAt = now;
        log(`挑战封印：选 ${picked} 个，按回车确认`);
        try {
          const ev = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true });
          window.dispatchEvent(ev);
        } catch {}
        return;
      }
      if (state.sealStep === 1 && now - state.sealConfirmAt > 450) {  // 回车没生效（如浏览器合成事件被拦）→ 点确认按钮
        state.sealStep = 2;
        const go = m.querySelector('.actions button.btn.red.big');
        if (go) { go.click(); log('挑战封印：点确认按钮'); }
      }
      return;
    }
    // ===== 空手道馆（Dojo Karate，build mxua1qy7 源码实证）=====
    //   openDojo → ui.showDojo(.dj-modal)：左侧 .dj-trial 挑战（offers 按 belt 升序），右侧 .dj-stat 祝福效果，
    //   右下 .dj-go 确认。面板开关沿用 useNpc；等级门槛在 objectWeight（>100 级才去）。
    //   策略：优先最高带位（黑带 > 棕带 > 绿带）；排除 race(光柱) / statue(站着不动) / untouched(不能被碰到)；
    //   祝福效果按 BLESS_W 方案（与卡比兽/祭坛祝福同一套权重）选最高分；没有合适的挑战就点「Ahora no」并跳过这个道场。
    if (m.classList.contains('dj-modal') || m.querySelector('.dj')) {
      if (!cfg.useNpc) return;
      if (state.dojoEl !== m) { state.dojoEl = m; state.dojoAt = now; state.dojoStep = 0; state.dojoChoice = null; return; }
      if (now - state.dojoAt < 250) return;
      const trialEls = [...m.querySelectorAll('.dj-trial')];
      if (!trialEls.length) return;
      if (state.dojoStep === 0) {
        const int = state.run?.interactables?.list?.find((o) => o.kind === 'dojo');
        const offers = Array.isArray(int?.data?.offers) ? int.data.offers : [];
        const list = trialEls.map((el, i) => {
          const txt = (el.textContent || '').replace(/\s+/g, ' ');
          const key = offers[i]?.key || dojoTrialKeyFromText(txt);
          const belt = offers[i]?.belt || dojoBeltFromText(el.querySelector('.dj-belt')?.textContent || txt);
          return { i, el, key, belt };
        });
        const ok = list.filter((x) => x.key && !DOJO_BAD.has(x.key));
        if (!ok.length) {
          if (int) state.dojoSkip.add(int);
          state.dojoStep = 3;
          m.querySelector('.dj-acts button.btn.ghost')?.click();
          log('道场：没有合适的挑战（已排除光柱/站桩/无伤），暂不参加');
          return;
        }
        const best = ok.reduce((a, b) => (b.belt > a.belt ? b : a));
        state.dojoChoice = best;
        if (!best.el.classList.contains('on')) best.el.click();   // 切换挑战会重建右侧 .dj-stat 列表
        state.dojoStep = 1; state.dojoAt = now;
        return;
      }
      if (state.dojoStep === 1) {
        const stats = [...m.querySelectorAll('.dj-stat')];
        // 同一带位里稀有度相同 → 直接按 BLESS_W 属性权重选最高分（和卡比兽/祭坛祝福同一套方案）
        let pick = null, pickStat = '', pickScore = -1;
        for (const b of stats) {
          const st = dojoStatKey(b);
          if (!st) continue;                                     // 图标/文字都认不出的不选
          const sc = BLESS_W[st] || 15;
          if (sc > pickScore) { pick = b; pickScore = sc; pickStat = st; }
        }
        if (pick && !pick.classList.contains('on')) pick.click(); // 点祝福会再次重建 .dj-stat
        state.dojoStatPick = pickStat || dojoStatKey(stats.find((b) => b.classList.contains('on')) || stats[0]);
        state.dojoStep = 2; state.dojoAt = now;
        return;
      }
      if (state.dojoStep === 2) {
        const ch = state.dojoChoice, go = m.querySelector('.dj-go');
        if (go && ch) {
          state.dojoStep = 3;
          go.click();
          const statKey = state.dojoStatPick || dojoStatKey(m.querySelector('.dj-stat.on'));
          const statCn = statKey ? (STAT_CN[statKey] || statKey) : (m.querySelector('.dj-stat.on')?.textContent || '').trim();
          log(`道场：选${DOJO_BELT_CN[ch.belt] || ch.belt + '带'}「${DOJO_TRIAL_CN[ch.key] || ch.key}」，祝福选${statCn || '当前祝福'}`);
        }
        return;
      }
      return;
    }
    // ===== 喵喵商店（kind=meowth，build mxvoz5gb 源码实证）=====
    //   ===== 喵喵商店（kind=meowth，2026-12-21 智能购买升级，build mxx4lhb2 源码实证）=====
    //   showShop → .modal.shop-modal：.cards button.card 商品（.price.ok / .sold / .no）、.shop-all、.shop-reroll、.shop-exit；
    //   run.shop = {stage, stock:[{key,price,sold}], rerolls}；道具真实定义在游戏道具表（rarity/mods/max/name），
    //   由 launcher「喵喵商店」hook 在 showShop 时传给 shopInfo()；run 上方法混淆名用 shopApi() 动态找。
    //   源码机制：超过 2+floor(chestsBought/3) 的每次购买会按稀有度抬高后续商店价格（$5q3q4i），刷新价按
    //   1.5^shopRerolls 递增（$zla06b），持有数上限由 $ci206r 检查 → 不能无脑全买/只买第一件。
    //   策略：autoMeowth 开 + 金币 > meowthGold 才去互动；到店后：
    //     评分 = 方案内 5000 优先 + itemScore（稀有度/属性 mods/特殊道具表）；低于 shopMinScore（默认 160）不买；
    //     金币 > meowthAllGold（默认 5 万）→ 批量模式：每轮买「方案/评分达标且买得起」的道具（按评分降序），
    //       买得起就刷新继续找，直到刷新不起或 300 轮保护，最后离开商店；
    //     未达批量阈值 → 方案内道具全买 + 评分最高的非方案一件；都不值得直接离开（不刷新）。
    if (m.classList.contains('shop-modal')) {
      const api = shopApi(run);
      if (state.shopEl !== m) {
        state.shopEl = m; state.shopAt = now; state.shopDone = null;
        state.shopOurs = !!(state.session && state.session.kind === 'meowth' && now - state.session.start < 5000);
        state.shopStockSig = (run?.shop?.stock || []).map((x) => x?.key).join(',');
        const canManage = state.shopOurs && cfg.useNpc && cfg.autoMeowth;
        const bulk = (run?.gold || 0) > (cfg.meowthAllGold ?? 50000);
        const hasBuy = typeof api.buy === 'function';
        const hasReroll = typeof api.reroll === 'function' && typeof api.cost === 'function';
        state.shopSmart = canManage && hasBuy;
        if (canManage && !hasBuy) log('喵喵商店：未找到购买方法（游戏可能更新了），本次不自动购买');
        else if (canManage && bulk && !hasReroll) log('喵喵商店：未找到刷新方法（游戏可能更新了），本次只买不刷新');
      }
      if (state.shopDone === m) return;
      if (state.shopSmart) {
        if (now - state.shopAt < 500) return;                    // 等弹窗渲染/库存稳定
        state.shopSmart = false; state.shopDone = m;
        runShopSmart(run, m, api);
        return;
      }
    }
    const visible = (b) => !b.disabled && b.style.opacity !== '0.45';  // 灰掉的（买不起/已满）不点
    const isShop = !!m.querySelector('.price'), isSlots = !!m.querySelector('.sl-msg');
    // ===== 招式风格 / 太晶水晶 / 招式变体 / 路线之径（nv-cards 卡片弹窗，共用 dM 渲染）=====
    //   源码实证（build mxtfzndz）：卡片 .rl-card.r2.nv-card，标题 .rl-title；游戏会按语言翻译标题：
    //   风格：ES “Estilo de {招式}” / EN “{招式} Style” / ZH “{招式}的风格”（两张卡，无取消按钮，卡片角标相同）；
    //   太晶：ES “Cristal Tera” / EN “Tera Crystal” / ZH “太晶水晶”；变体：ES “Variante de {招式}” / EN “{招式} Variant” / ZH “{招式}的变体”；
    //   路线：ES “Caminos de la Ruta” / EN “Route Paths” / ZH “路线之径”。
    //   风格兜底按结构识别：2 张卡、无取消按钮、两张卡角标文字相同。
    //   各自有开关，打开时自动选第一张（风格默认就是敏捷风格）。
    const nvCards = [...m.querySelectorAll('.nv-card')].filter(visible);
    const nvTitle = m.querySelector('.rl-title')?.textContent || '';
    const nvWrapEl = m.querySelector('.rl-wrap.nv-wrap');
    const nvHasCancel = !!(nvWrapEl && nvWrapEl.querySelector('.actions'));
    const nvTags = nvCards.map((c) => (c.querySelector ? (c.querySelector('.rl-rar')?.textContent || '').trim() : ''));
    const nvSameTag2 = nvCards.length === 2 && !!nvTags[0] && nvTags[0] === nvTags[1];
    const nvStyle = nvCards.length > 0 && (/Estilo de|\bStyle\b|的风格/i.test(nvTitle) || (nvSameTag2 && !nvHasCancel));
    const nvTera = nvCards.length > 0 && (/Cristal Tera|Tera Crystal|太晶水晶/i.test(nvTitle) ||
      (nvHasCancel && nvCards.every((c, i) => /^\d+\s*(?:s|秒)$/i.test(nvTags[i] || ''))));
    const nvZoneCards = nvCards.length === 2 && nvCards.every((c, i) => /^(?:Zona|Zone|区域|區域|ゾーン|구역)\s*\d+/i.test(nvTags[i] || ''));
    const nvVariant = nvCards.length > 0 && /Variante de|的变体|\bVariant\b/i.test(nvTitle);
    const nvRoute = nvCards.length > 0 && (/Caminos de la Ruta|路线之径|路線之徑|Route Paths/i.test(nvTitle) ||
      (nvHasCancel && nvZoneCards));
    const nvCardText = (c) => (c.textContent || '').replace(/\s+/g, ' ').trim();
    const isLeave = (c) => /继续赶路|繼續趕路|Seguir tu camino|Go on your way/i.test(nvCardText(c));
    // ===== 维生素进化（nv 弹窗，build mxvoz5gb 源码实证）=====
    //   两种维生素都满级时 askVitEvo → dM 弹窗：标题「Evolución de vitaminas / Vitamin evolution / 维生素进化」，
    //   2 张 .nv-card：第 1 张「进化」(yes，获得合成效果)，第 2 张「Ahora no / 以后再说」(no，本局不再询问)，无取消按钮。
    //   方案：进化纯增益（两种维生素照常生效 + 额外合成效果，无消耗/无代价）→ 永远选进化卡、不选「以后再说」；
    //   按效果价值评分识别并选择（星雨 100 > 超力 92 > 精神回响 90 > 致命一击 86 > 活力 84 > 活体甲壳 80 > 顺风 76 >  Fortuna 70），
    //   若将来同屏出现多张进化卡取最高分；拒绝卡评分 -1。
    const VIT_EVO_PLAN = [
      { key: 'starry', w: 100, re: /pulso de estrellas|星星脉冲|星雨|star pulse/i },
      { key: 'force', w: 92, re: /golpes físicos.*aturd|物理攻击.*眩晕|physical.*stun/i },
      { key: 'echo', w: 90, re: /golpes especiales.*repite|特殊攻击.*重复|special.*repeat/i },
      { key: 'sharp', w: 86, re: /críticos.*esquirla|暴击.*碎片|critical.*shard|crit.*shard/i },
      { key: 'vital', w: 84, re: /30\s*%.*20\s*%|低于 30%|below 30.*(?:heal|recuper|recover)|recuperas un 20/i },
      { key: 'bulwark', w: 80, re: /escudo.*PS|护盾|shield.*max.*HP|shield.*5\s*%/i },
      { key: 'gale', w: 76, re: /ráfaga|劲风|gust/i },
      { key: 'fortune', w: 70, re: /élites.*Pokédólares|精英.*宝可币|elites.*money|élites.*dinero/i },
    ];
    const nvIsVitEvo = nvCards.length > 0 && (
      /维生素进化|Evolución de vitaminas|Vitamin evolution/i.test(nvTitle) ||
      (nvCards.length === 2 && !nvHasCancel &&
        nvCards.some((c) => /本局内不会再询问|No volverá a preguntarse|won't be asked again/i.test(nvCardText(c))))
    );
    if (nvIsVitEvo) {
      if (!cfg.autoVitEvo) return;                                               // 开关关掉：不碰这个弹窗
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 250) return;
      if (state.vitEvoPicked === m) return;                                      // 已经点过，等它关
      const opts = nvCards.filter((c) => !c.classList.contains('off'));
      if (!opts.length) return;
      const isDecline = (c) => /以后再说|Ahora no|No volverá a preguntarse|本局内不会再询问|won't be asked again/i.test(nvCardText(c));
      const evoInfo = new Map(opts.map((c) => {
        const txt = nvCardText(c);
        const hit = !isDecline(c) ? VIT_EVO_PLAN.find((p) => p.re.test(txt)) : null;
        return [c, { decline: isDecline(c), hit, w: isDecline(c) ? -1 : (hit?.w ?? 50) }];
      }));
      const pick = opts[pickBest(opts, (c) => evoInfo.get(c).w)];
      state.vitEvoPicked = m;
      if (pick) {
        const meta = evoInfo.get(pick), name = (pick.querySelector('h3')?.textContent || '').trim() || '进化';
        pick.click();
        log(`维生素进化：接受「${name}」${meta.hit ? `（${meta.hit.key}，评分 ${meta.w}）` : ''}`);
      }
      return;
    }
    // ===== 神秘商人（nv 遭遇 scene=rocket，build mxua1qy7 源码实证）=====
    //   interact → cardsWindow → dM 渲染 .rl-wrap.nv-wrap：3 张 .nv-card = 史诗交易(epic) /
    //   传说交易(legend) / 继续赶路(leave，HT() 卡片)，外加取消按钮「继续赶路」。
    //   史诗交易 = 一件史诗或更好的道具（本局最大 HP -15%）；传说交易 = 一件传说道具（本局最大 HP -30%）。
    //   按开关 autoMerchant：优先选最高品质的可选交易（传说 > 史诗），没有可选交易才选「继续赶路」。
    const nvIsMerchant = nvCards.length > 0 && (
      /神秘商人|mercader sombrío|shady merchant/i.test(nvTitle) ||
      nvCards.some((c) => /史诗交易|传说交易|Trato épico|Trato legendario|Epic deal|Legendary deal/i.test(nvCardText(c)))
    );
    if (nvIsMerchant) {
      if (!cfg.autoMerchant) return;                                            // 开关关掉：不碰这个弹窗
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 250) return;
      if (state.merchantPicked === m) return;                                   // 已经点过，等它关
      const quality = (c) => {
        const t = nvCardText(c);
        if (/传说|傳說|legendar|legendary/i.test(t)) return 3;                  // 传说交易（最高品质）
        if (/史诗|史詩|épic|epic/i.test(t)) return 2;                           // 史诗交易
        return 0;
      };
      const deals = nvCards.filter((c) => !c.classList.contains('off') && !isLeave(c));
      state.merchantPicked = m;
      if (deals.length) {
        const scores = deals.map(quality);
        const best = scores.some((q) => q > 0) ? scores.indexOf(Math.max(...scores)) : 0;
        deals[best].click();
        log(`神秘商人：选择${scores[best] >= 3 ? '传说交易' : scores[best] === 2 ? '史诗交易' : '第 1 个交易'}（优先高品质）`);
      } else {
        const leave = nvCards.find(isLeave) || m.querySelector('.actions button.btn.ghost');
        leave?.click();
        log('神秘商人：没有可选的交易，继续赶路');
      }
      return;
    }
    // ===== 井边的呆呆兽（nv 遭遇 scene=slowpoke，build mxua1qy7 源码实证）=====
    //   3 张 .nv-card：叫醒它(第 1 张，缺对应属性招式时带 .off) / 在它身边等待(第 2 张) / 继续赶路(leave)。
    //   按开关 autoSlowpoke：默认选第 1 张；第 1 张不可选（.off/不存在）就选第 2 张；都不可选才继续赶路。
    const nvIsSlowpoke = nvCards.length > 0 && (
      /井边的呆呆兽|Slowpoke junto al pozo|Slowpoke by the well/i.test(nvTitle) ||
      nvCards.some((c) => /叫醒它|在它身边等待|Despertarlo|Esperar a su lado|Wake it up|Wait by its side/i.test(nvCardText(c)))
    );
    if (nvIsSlowpoke) {
      if (!cfg.autoSlowpoke) return;                                             // 开关关掉：不碰这个弹窗
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 250) return;
      if (state.slowpokePicked === m) return;                                    // 已经点过，等它关
      const opts = nvCards.filter((c) => !c.classList.contains('off') && !isLeave(c)); // 跳过不可选和「继续赶路」
      state.slowpokePicked = m;
      if (opts.length) {
        const pick = opts[0];
        pick.click();
        const idx = nvCards.indexOf(pick);
        log(idx === 0 ? '井边的呆呆兽：选择第 1 个（叫醒它）' : '井边的呆呆兽：第 1 个不可选，改选第 2 个（在它身边等待）');
      } else {
        const leave = nvCards.find(isLeave) || m.querySelector('.actions button.btn.ghost');
        leave?.click();
        log('井边的呆呆兽：没有可选的选项，继续赶路');
      }
      return;
    }
    // ===== 信使鸟的快递（nv 遭遇 scene=delibird，build mxvoz5gb 源码实证）=====
    //   addNovel(225, data={nv:'enc', scene:'delibird'}) → 标题「La entrega de Delibird / 信使鸟的快递」；
    //   nv-cards 弹窗只有 1 张卡「打开礼物」(gift，外加取消「继续赶路」)。点它 → novel.giveOrb()：
    //   宝珠槽未满（<2）给随机战斗宝珠，满了给 Pokédólares，随后 used=true。
    //   按开关 autoDelibird：自动点「打开礼物」，没有可点的才继续赶路。
    const nvIsDelibird = nvCards.length > 0 && (
      /信使鸟的快递|La entrega de Delibird|Delibird's delivery|デリバードの配達/i.test(nvTitle) ||
      nvCards.some((c) => /打开礼物|Abrir el regalo|Open the gift|プレゼントを開ける/i.test(nvCardText(c)))
    );
    if (nvIsDelibird) {
      if (!cfg.autoDelibird) return;                                             // 开关关掉：不碰这个弹窗
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 250) return;
      if (state.delibirdPicked === m) return;                                    // 已经点过，等它关
      const gift = nvCards.find((c) => !c.classList.contains('off') && !isLeave(c) && /打开礼物|Abrir el regalo|Open the gift|プレゼントを開ける/i.test(nvCardText(c)))
        || nvCards.find((c) => !c.classList.contains('off') && !isLeave(c));
      state.delibirdPicked = m;
      if (gift) {
        gift.click();
        log('信使鸟的快递：打开礼物');
      } else {
        const leave = nvCards.find(isLeave) || m.querySelector('.actions button.btn.ghost');
        leave?.click();
        log('信使鸟的快递：没有可领的礼物，继续赶路');
      }
      return;
    }
    if (nvStyle || nvTera || nvVariant || nvRoute) {
      if (nvStyle && !cfg.autoStyle) return;                                   // 开关关掉：不碰这个弹窗
      if (nvTera && !cfg.autoTera) return;
      if (nvVariant && !cfg.autoVariant) return;
      if (nvRoute && !cfg.autoRoute) return;
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 250) return;
      const picked = nvStyle ? state.stylePicked : nvTera ? state.teraPicked : nvVariant ? state.variantPicked : state.routePicked;
      if (picked === m) return;                                                // 已经点过，等它关
      if (nvStyle) state.stylePicked = m; else if (nvTera) state.teraPicked = m; else if (nvVariant) state.variantPicked = m; else state.routePicked = m;
      let pickCard, pickLog = '';
      if (nvStyle) {                              // 招式风格：按有效输出方案选敏捷/强力
        const st = pickMoveStyle(run, nvCards, nvTitle);
        pickCard = st.card;
        pickLog = `招式风格：选${st.key === 'strong' ? '强力风格' : '敏捷风格'}（${st.why}）`;
      } else if (nvRoute) pickCard = nvCards.find((c) => !c.classList.contains('off')); // 路线之径跳过不可选项
      else pickCard = nvCards[0];
      if (!pickCard) return;
      pickCard.click();
      log(pickLog || (nvTera ? '太晶水晶：自动选第一个属性' : nvVariant ? '招式变体：自动选第一个变体' : '路线之径：自动选第 1 个'));
      return;
    }
    // ===== 裂隙遗物选择（g_ / Reliquias de la grieta / Botín del jefe）=====
    //   选项卡 .rl-cards .rl-card.r0~r4（r4 最高）；收藏/方案里的遗物带 .rl-plan。
    //   1) 选：优先 .rl-plan（收藏/方案），同类里取品质最高；否则取品质最高。
    //   2) 栏位满（3 个）时点完选项会进入替换界面，已有遗物变成 .rl-card.rl-swap：
    //      挑品质最低的换掉；若新遗物既非收藏/方案、品质又不高于最低，则点“Quedarme con las mías”放弃。
    const rlWrap = m.querySelector('.rl-wrap:not(.nv-wrap)');
    if (rlWrap && rlWrap.querySelector('.rl-cards')) {
      if (!cfg.autoRelic) return;                                              // 开关关掉：不碰这个弹窗
      if (state.relicEl !== m) { state.relicEl = m; state.relicAt = now; state.relicStep = 0; state.relicChoice = null; return; }
      if (now - state.relicAt < 250) return;                                   // 等渲染稳定
      const rlTier = (el) => { const mt = /\br([0-4])\b/.exec(el.className || ''); return mt ? +mt[1] : -1; };
      const swaps = [...rlWrap.querySelectorAll('.rl-card.rl-swap')];
      if (swaps.length) {                                                      // 替换阶段：已有遗物
        if (state.relicStep !== 1) return;
        state.relicStep = 2; state.relicAt = now;
        let worst = swaps[0], wt = rlTier(worst);
        for (let i = 1; i < swaps.length; i++) { const t = rlTier(swaps[i]); if (t < wt) { worst = swaps[i]; wt = t; } }
        const ch = state.relicChoice || { plan: false, rarity: -1 };
        if (!ch.plan && ch.rarity <= wt) {                                     // 新的不更好：不换，避免降级
          const skip = [...rlWrap.querySelectorAll('.actions button.btn.ghost')].reverse().find((b) => /Quedarme|No llevarme/i.test(b.textContent || ''))
            || [...rlWrap.querySelectorAll('.actions button.btn.ghost')].pop();
          skip?.click();
          log(`裂隙遗物：新的 r${ch.rarity} 不高于最低 r${wt}，放弃替换`);
          return;
        }
        worst.click();
        log(`裂隙遗物：栏位已满，用 r${ch.rarity} 替换最低品质 r${wt}`);
        return;
      }
      if (state.relicStep === 0) {                                             // 选择阶段：选最优的一份
        const cards = [...rlWrap.querySelectorAll('.rl-cards .rl-card')];
        let best = null, bestScore = -Infinity, bestTier = -1, bestPlan = false;
        for (const card of cards) {
          const tier = rlTier(card), plan = card.classList.contains('rl-plan');
          const score = (plan ? 100 : 0) + tier;                               // 收藏/方案优先，其次品质
          if (score > bestScore) { best = card; bestScore = score; bestTier = tier; bestPlan = plan; }
        }
        if (best) {
          state.relicStep = 1; state.relicAt = now;
          state.relicChoice = { plan: bestPlan, rarity: bestTier };
          best.click();
          log(`裂隙遗物：选择${bestPlan ? '收藏/方案' : '最高品质'} r${bestTier}`);
        }
        return;
      }
      return;
    }
    // 单件道具（免费球/超级球开出来的）：“拿取”（绿色大按钮）+“出售”。直接拿，绝不出售
    const take = !isSlots && !m.querySelector('.cards') && m.querySelector('.actions button.btn.green.big');
    if (take) { takeItemPrompt(m); return; }
    // ===== 满员“想加入队伍”换人弹窗（showParty，build mxvoz5gb 源码实证）=====
    //   来源：allies.caught()（友友球）和 allies.recruit()（巢穴蛋孵化 / 化石 / 事件招募）在
    //   team.length >= cap 时都会弹 showParty：标题「¡{name} quiere unirse a tu equipo!」，
    //   .cards button.card 里最后一张是新来的（.sub = Déjalo marchar / Let it go / 放它走 / 見逃す…，
    //   .key = Liberar al nuevo / Release the new one / 放生新来的…）；点它 = 放走新来的、保留现有队伍，
    //   且蛋孵化等 recruit 回调会走补偿奖励（放走新来的才给）。不点的话 run.state 一直是 modal，
    //   frame 早退 → 整个 bot 卡住不动（之前这里直接 return 交给玩家，导致蛋孵化后卡死）。
    {
      const cards = [...m.querySelectorAll('.cards button.card')];
      const subOf = (c) => c.querySelector('.sub')?.textContent || '';
      const h1 = m.querySelector('h1')?.textContent || '';
      const joinNew = cards.find((c) => /Déjalo marchar|Let it go|Laisse-le partir|Lascialo andare|Deixe-o ir|Lass es ziehen|見逃す|놓아주기|Отпусти его|放它走/i.test(subOf(c)));
      const isJoin = !!cards.length && (!!joinNew ||
        /quiere unirse a tu equipo|wants to join your team|veut rejoindre ton équipe|vuole unirsi alla tua squadra|quer se juntar à sua equipe|möchte sich deinem Team anschließen|チームに加わりたそうだ|팀에 들어오고 싶어|хочет присоединиться к твоей команде|想加入你的队伍|想加入你的隊伍/i.test(h1));
      if (isJoin) {
        if (!cfg.autoReleaseAlly) return;                           // 开关关掉：留给玩家自己选
        const newCard = joinNew
          || cards.find((c) => /Liberar al nuevo|Release the new one|Libérer le nouveau|Libera il nuovo|Libertar o novo|Das neue freilassen|新しい方を逃がす|새 포켓몬 놓아주기|Отпустить нового|放生新来的|放生新來的/i.test(c.querySelector('.key')?.textContent || ''))
          || cards[cards.length - 1];
        if (!newCard) return;
        if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; state.partyPicked = null; return; } // 等渲染稳定
        if (state.partyPicked === m) return;                        // 已点过，等弹窗关闭
        if (now - state.modalSeen < 250) return;
        state.partyPicked = m;
        newCard.click();
        log('队伍已满：自动放生新来的（保留现有队伍）');
        return;
      }
    }
    if (!cfg.autoModal) return;
    if (m.classList.contains('bm-modal')) {      // Bill 融合机
      if (state.billModal === m) return;
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }
      if (now - state.modalSeen < 1200) return;
      state.billModal = m;
      const close = (why) => { [...m.querySelectorAll('button.btn.ghost')].pop()?.click(); log(why); };
      const rows = [...m.querySelectorAll('.bm-row:not(.off)')];  // 所有“已经可以融合”的组合
      if (!rows.length) {
        // 全满级但融合机没有任何可融合组合（例如被排掉的强化/天气招式、只剩已融合/已合并招式等）：
        // 记下这套招式指纹，本赛季这套招式不再反复来 Bill（招式变化/升级后指纹变了才会再试）。
        state.billSkipSig = state.run ? moveSig(state.run) : null;
        close('融合机：当前招式没有可融合组合，不再尝试');
        return;
      }
      // ===== 融合选择方案（build mxvoz5gb 源码实证）=====
      //   TM() 详情面板 .bm-nums 由 ud=L_ 生成：第 1 项「伤害」（含 ×命中数 count）、第 2 项「冷却」、第 3 项范围/射程，
      //   数值按融合后的 base def + 两个母招式的合并 mods（dmg/cd/area…相加）实时算好；第 1 个 .bm-tab 是「融合」页签，
      //   已拥有（dup）或不可融合时该页签 disabled；glitch 结果在详情里是 MissingNo.。
      //   计划优先：TM() 里计划内融合（plan.links 里的招式对 → a={why:'plan',link:true}；或 plan.fus 含结果 key →
      //   Vu/oc 返回 {why:'plan'}）会在 .bm-res 里渲染 .bp-badge（「Unión de tu plan / En tu plan」）。
      //   选择顺序：有方案标记的优先；同类里看 .bm-nums 计算的 每秒伤害 = 伤害×命中数 / 冷却 最高；
      //   跳过 MissingNo / 已拥有（融合页签 disabled）。
      const selectRow = (idx) => {
        const el = m.querySelector(`.bm-row[data-i="${idx}"]`);
        if (!el) return false;
        if (!el.classList.contains('sel')) el.click();
        return true;
      };
      const fuseTab = () => m.querySelector('.bm-tabs .bm-tab'); // 页签顺序固定：第 1 个「融合」，第 2 个「Unir/合并」
      const probeRow = (idx) => {
        const row = m.querySelector(`.bm-row[data-i="${idx}"]`);
        if (!selectRow(idx)) return null;
        const plan = !!row?.querySelector('.bm-res .bp-badge');     // 方案内的融合（计划配对 / 计划结果）
        const tab = fuseTab();
        if (!tab || tab.disabled) return null;                      // 只能合并/已拥有这个融合
        if (!tab.classList.contains('on')) tab.click();             // 切到「融合」页签
        const detail = m.querySelector('.bm-detail');
        if (!detail) return null;
        const txt = detail.textContent || '';
        if (/missings*no/i.test(txt)) return null;                  // 结果是 MissingNo. → 不要
        const title = (detail.querySelector('.bm-card.fuse h3')?.textContent || '').trim();
        const kind = (detail.querySelector('.bm-card.fuse .bm-kind')?.textContent || '').trim();
        const spans = [...detail.querySelectorAll('.bm-nums span')];
        const num = (el) => { const mt = (el?.textContent || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)/); return mt ? +mt[1] : 0; };
        let dmg = num(spans[0]), cnt = 1, cd = num(spans[1]);
        const mc = (spans[0]?.textContent || '').match(/[×x]\s*(\d+)/i);
        if (mc) cnt = Math.max(1, +mc[1]);
        const score = dmg > 0 && cd > 0 ? dmg * cnt / Math.max(0.2, cd) : -1;
        return { idx, title, kind, plan, dmg: dmg * cnt, cd, score };
      };
      const attempts = [];
      for (const r of rows) {
        const idx = r.dataset.i;
        if (idx == null) continue;
        const info = probeRow(idx);
        if (info) attempts.push(info);
      }
      if (!attempts.length) {
        state.billSkipSig = state.run ? moveSig(state.run) : null;
        close('融合机：没有可用的新融合（MissingNo./已拥有），不再尝试');
        return;
      }
      const best = attempts.reduce((a, b) => {
        if (b.plan !== a.plan) return b.plan ? b : a;               // 计划中的融合招式最优先
        return b.score > a.score || (b.score === a.score && b.dmg > a.dmg) ? b : a;
      });
      const commit = () => {
        if (!m.isConnected) return;
        if (!selectRow(best.idx)) return;
        if (!probeRow(best.idx)) return;                            // 再次确认仍可融合
        setTimeout(() => {
          if (!m.isConnected) return;
          const go = m.querySelector('.bm-go');
          if (go && !go.disabled) {
            go.click();
            log(`融合招式：选「${best.title || best.kind || best.idx}」${best.plan ? '·方案优先' : ''}${best.score >= 0 ? `（每秒伤害 ${best.score.toFixed(1)}）` : ''}`);
          } else {
            state.billSkipSig = state.run ? moveSig(state.run) : null;
            close('融合机：融合按钮不可用，不再尝试');
          }
        }, 400);
      };
      commit();
      return;
    }
    const ses = state.session;                   // 最近一次脚本互动
    if (state.modalEl !== m) {                   // 新弹窗：重新开始计时
      // 算“脚本打开的”：互动后 3 秒内出现，或者紧接着上一个脚本弹窗出现（商店买完重新生成）
      const ours = !!ses && (now - ses.start < 3000 || now - (state.oursGoneAt || 0) < 1500);
      state.modalEl = m; state.modalSeen = now; state.modalStep = 0; state.modalOurs = ours; state.exitTry = 0;
    }
    const ours = state.modalOurs;
    const age = now - state.modalSeen;
    // 2026-12-30：圣地路线 / 离开圣地、化石这类结构固定且能当场识别的通用弹窗不再固定等 2.5s
    // （实测每次卡片出现后要等 2.5~3s 才点；识别后 300ms 即可，其它未知通用弹窗仍保守等 2.5s）
    const quickCards = [...m.querySelectorAll('.cards button.card')].filter(visible);
    const quickPaths = quickCards.filter((c) => c.className.includes('path'));
    const quickSanct = quickPaths.length === 2;
    const quickFossil = ours && ses && ses.kind === 'fossil' && quickCards.length >= 2;
    const genericWaitMs = (quickSanct || quickFossil) ? 300 : 2500;
    if (state.modalStep === 0 && age > genericWaitMs) {
      state.modalStep = 1;
      if (ours && ses && (ses.acted || ses.kind === 'hypno')) return;  // 这次互动已经选过一次 / 催眠貘 → 不再选，等着关（ses 可能为空：继发弹窗）
      if (!ours && (isShop || isSlots)) return;                       // 你自己打开的商店、老虎机不碰
      if (ours && ses) ses.acted = true;                               // 每次互动只买一样 / 只转一次
      if (isSlots) {
        // ===== 2026-12-05 最大赌博（0.11.5 Casino Rocket）：Máximo → ×N → 单次 =====
        //   0.11.5 弹窗实证：.sl-max（红钮）= 所有钱梭哈，两段确认（点一下 class 加 .armed、
        //   文案变"¿Gastar X ₽?"，再点才执行）；.sl-x10（蓝钮）= ×N 连拉（r.n<2 时 disabled）；
        //   button.btn.green.big = 单次 Tirar。价格每拉 +8%，连拉/梭哈是官方摊平涨价的手段，
        //   保底保险（pity）按次数累计 → 梭哈期望收益最高。
        const maxBtn = m.querySelector('.sl-max');
        const x10Btn = m.querySelector('.sl-x10');
        if (maxBtn && !maxBtn.disabled && maxBtn.style.display !== 'none') {
          if (!maxBtn.classList.contains('armed')) {
            maxBtn.click();                                   // 第一段：进入 armed 确认态
            setTimeout(() => { if (maxBtn.isConnected) { maxBtn.click(); log('老虎机：Máximo 梭哈执行'); } }, 700);
          } else {
            maxBtn.click(); log('老虎机：Máximo 确认（已 armed，补第二下）');
          }
          return;
        }
        if (x10Btn && !x10Btn.disabled) { x10Btn.click(); log('老虎机：×N 连拉'); return; }
        const spin = m.querySelector('button.btn.green.big');
        if (spin) { spin.click(); log('老虎机：钱不够连拉，转一次'); }
        return;
      }
      const ok = m.querySelector('.price.ok');                         // 商店：标着“买得起”的价格
      const cards = quickCards;
      const fossil = quickFossil;                                     // 化石（翼龙）：选第二个选项
      // ===== 2026-12-04 修复：圣地两个弹窗卡片顺序相反，不能无脑选第二张 =====
      // 用户口径：打完 boss 后"点离开/结束"，绝不进加时赛（加时=无限刷怪，收益低又拖时间，还会卡循环）。
      // 0.11.1 源码实证（main-w9TWcdXP）：
      //   showLeaveSanctuary 标题"不进行加时赛就结束吗？"  cards[0]=ot(开始加时) cards[1]=leave(结束对局) → 选 cards[1]
      //   showSanctuaryPath  标题"圣坛传送门"              cards[0]=sanct(圣地/打传说) cards[1]=direct(直接加时) → 选 cards[0]
      // 旧代码无脑选 pathCards[1]，在 showSanctuaryPath 上正好选到"直接加时赛"→ 卡循环。
      // 改为按标题区分两个弹窗，各自选正确的那张；标题读不到时按卡片文字兜底。
      const pathCards = quickPaths;
      const isSanctuaryChoice = quickSanct;
      const title = m.querySelector('h1')?.textContent || '';
      let sanctPick = 1;  // 默认按 showLeaveSanctuary：选第二张（结束）
      if (isSanctuaryChoice) {
        if (/圣坛传送门|portal del santuario|el legendario/i.test(title)) sanctPick = 0;  // 圣地路线弹窗：选第一张（圣地/打传说），第二张是直接加时
        else {
          // 标题读不到时按卡片文字判断：含"直接加时/directo"的是错误项，选另一张
          const txt = pathCards.map((c) => c.textContent || '');
          const otIdx = txt.findIndex((x) => /直接加时|directo|加时赛|prórroga|prorroga/i.test(x));
          if (otIdx === 1) sanctPick = 0;
          else if (otIdx === 0) sanctPick = 1;
        }
      }
      let shopCard = null;
      if (isShop) {                                // API 不可用/兜底：也按评分选最优的买得起卡片
        const cands = shopEvaluate(run, m)
          .filter((c) => c.card && visible(c.card) && c.canTake && c.card.querySelector('.price.ok'))
          .sort((a, b) => (b.plan - a.plan) || (b.score - a.score) || (a.price - b.price));
        shopCard = cands[0]?.card || ok?.closest('button.card');
      }
      const card = isShop ? shopCard
        : fossil ? cards[1]
        : isSanctuaryChoice ? pathCards[sanctPick]
        : cards[0];
      if (card) {
        card.click();
        if (isShop) {
          const nm = (card.querySelector('h3')?.textContent || '').trim();
          log('商店买' + (nm ? `「${nm}」` : '一样'));
        } else log(fossil ? '化石选第二个' : isSanctuaryChoice ? `圣地选择：选第${sanctPick + 1}张（避开加时赛）` : '弹窗选第一个');
      }
      return;
    }
    // 还开着、是脚本打开的 → 关掉；每 2 秒试一次（老虎机转动时“离开”点不动），最多试 20 秒
    if (state.modalStep >= 1 && age > 5000 && ours && age < 25000 && now - (state.exitTry || 0) > 2000) {
      state.modalStep = 2; state.exitTry = now;
      const exit = m.querySelector('.shop-exit') ||                    // 商店/催眠貘的“完成”
        [...m.querySelectorAll('button.btn.ghost')].filter((b) => visible(b) && !/₽/.test(b.textContent)).pop(); // “离开 / 现在不要”；带 ₽ 的是“卖掉换钱”，不点
      if (exit) { exit.click(); log('关闭弹窗'); }
    }
  }

  // ==================== 宝可梦培育屋（主菜单 · 每小时自动全部拾取） ====================
  // 游戏机制（daycare chunk 源码实证）：
  //   主菜单 .mm-item.tile 的培育屋磁贴（图标 assets/ui/icons/daycare.png）→ .screen.daycare（dc3d valle）。
  //   打开时游戏自动执行 daycareAct({op:'visit'}) 结算离线进度；底部按钮 .dc-dock-btn.main 在可领取时带
  //   .ready（住客累计收获 Mr()>=1 或成熟田垄 K()>0），点击即「全部拾取」：op:'collect' + 有成熟作物时 op:'harvest'，
  //   完成后 .ready 移除，<small> 变为「暂时没有」；最后点 .back-btn 返回主菜单。
  // 自动逻辑：主菜单可见且距上次收取 ≥1 小时 → 打开培育屋 → 有 .ready 时点一次（最多重试 2 次直到 .ready 消失）
  //   → 记录时间并持久化 localStorage['pbBot.daycare.v1'] → 返回主菜单。在自动开局之前拦截，不会抢跑。
  const DAYCARE_KEY = 'pbBot.daycare.v1';
  const DAYCARE_INTERVAL_MS = 3600 * 1000;
  const saveDaycare = () => { try { localStorage.setItem(DAYCARE_KEY, JSON.stringify(state.daycare)); } catch {} };
  const dcVisible = (el) => !!el && el.getClientRects().length > 0;
  function daycareTick(now) {
    if (!cfg.enabled) { if (state.daycareStep !== 'idle') state.daycareStep = 'idle'; return false; }
    const mmScreen = [...document.querySelectorAll('.screen.mm')].find(dcVisible);
    const dcScreen = [...document.querySelectorAll('.screen.daycare, .screen.dc3d.daycare')].find(dcVisible);
    if (state.daycareStep === 'idle') {
      if (!cfg.autoDaycare || !mmScreen) return false;
      if (document.querySelector('.modal') || document.querySelector('.season-modal')) return false; // 主菜单弹窗留给其它逻辑先处理
      if (Date.now() - (state.daycare.lastAt || 0) < DAYCARE_INTERVAL_MS) return false;
      const tile = [...mmScreen.querySelectorAll('.mm-item')].find((el) =>
        el.querySelector('img[src*="daycare"]') ||
        /培育屋|育成|保育|Guarder[ií]a|Day\s*Care|Daycare/i.test((el.textContent || '') + ' ' + (el.title || '')));
      if (!tile) {
        state.daycare.lastAt = Date.now(); state.daycare.lastResult = '未找到入口'; saveDaycare();
        if (now - (state.daycareLogAt || 0) > 60000) { state.daycareLogAt = now; log('培育屋：主菜单未找到入口，1 小时后再试'); }
        return false;
      }
      tile.click();
      state.daycareStep = 'opening'; state.daycareAt = now;
      state.daycareClickAt = 0; state.daycareTries = 0; state.daycareReadyBefore = ''; state.daycareBackAt = 0;
      return true;
    }
    // --- 正在进行：每一步都返回 true，阻止主菜单自动开局在同一 tick 抢点开始游戏 ---
    if (state.daycareStep === 'opening') {
      if (dcScreen) { state.daycareStep = 'collect'; state.daycareAt = now; return true; }
      if (now - state.daycareAt > 6000) { log('培育屋：打开超时，稍后重试'); state.daycareStep = 'idle'; return false; }
      return true;
    }
    if (state.daycareStep === 'collect') {
      if (!dcScreen) {
        if (mmScreen) { state.daycareStep = 'idle'; return false; }
        if (now - state.daycareAt > 5000) state.daycareStep = 'idle';
        return state.daycareStep !== 'idle';
      }
      const btn = dcScreen.querySelector('.dc-dock-btn.main') || document.querySelector('.dc-dock-btn.main');
      if (!btn) {
        if (now - state.daycareAt > 5000) {
          log('培育屋：未找到「全部拾取」按钮，返回主菜单');
          state.daycareStep = 'back'; state.daycareAt = now; state.daycareBackAt = 0;
        }
        return true;
      }
      if (!state.daycareClickAt) {
        const small = (btn.querySelector('small')?.textContent || '').trim();
        if (btn.classList.contains('ready')) {
          state.daycareReadyBefore = small;
          state.daycareClickAt = now;
          btn.click();
          log('培育屋：点击「全部拾取」' + (small ? `（${small}）` : ''));
        } else {
          // 没有可领取的东西：本次访问仍已结算离线进度，记为完成，1 小时后再来
          state.daycare.lastAt = Date.now(); state.daycare.lastResult = '暂无可领取'; saveDaycare();
          log('培育屋：暂无可领取' + (small ? `（${small}）` : ''));
          state.daycareStep = 'back'; state.daycareAt = now; state.daycareBackAt = 0;
        }
        return true;
      }
      if (now - state.daycareClickAt < 400) return true;          // 等游戏刷新按钮状态
      if (!btn.classList.contains('ready')) {
        state.daycare.lastAt = Date.now(); state.daycare.lastResult = '已全部拾取'; saveDaycare();
        log('培育屋：全部拾取完成' + (state.daycareReadyBefore ? `（${state.daycareReadyBefore}）` : ''));
        state.daycareStep = 'back'; state.daycareAt = now; state.daycareBackAt = 0;
        return true;
      }
      if (state.daycareTries < 2) {                               // 仍可领取（收获后又有新成熟等）→ 再点一次
        state.daycareTries++; state.daycareClickAt = now;
        btn.click();
        return true;
      }
      state.daycare.lastAt = Date.now(); state.daycare.lastResult = '部分收取'; saveDaycare();
      log('培育屋：全部拾取后仍显示可领取，先返回主菜单');
      state.daycareStep = 'back'; state.daycareAt = now; state.daycareBackAt = 0;
      return true;
    }
    if (state.daycareStep === 'back') {
      if (mmScreen) { state.daycareStep = 'idle'; return false; }  // 已回主菜单，后续 tick 可正常自动开局
      const back = dcScreen?.querySelector('.back-btn') || document.querySelector('.screen.daycare .back-btn');
      if (back && now - (state.daycareBackAt || 0) > 600) { state.daycareBackAt = now; back.click(); }
      if (now - state.daycareAt > 6000) { log('培育屋：返回主菜单超时'); state.daycareStep = 'idle'; }
      return state.daycareStep !== 'idle';
    }
    state.daycareStep = 'idle';
    return false;
  }
  // ==================== 看门狗 ====================
  // 重开这一局：和暂停菜单里点“重新开始”一样（run.ui 就是游戏的 HUD）。60 秒内最多一次。
  function restartRun(run, why) {
    const now = performance.now();
    if (!cfg.enabled || !cfg.watchdog || now - (state.wdLast || 0) < 60000 || !checkAllowed(run)[0]) return; // 总开关/排名检测
    state.wdLast = now; state.wdRestarts = (state.wdRestarts || 0) + 1;
    log(`看门狗：${why}，重开这一局`);
    try { // 先尽量关掉挡着的弹窗（带 ₽ 的是“卖掉换钱”，不点）
      const b = document.querySelector('.modal .shop-exit') || [...document.querySelectorAll('.modal .actions button.btn.ghost')].find((x) => !/₽/.test(x.textContent));
      b?.click();
    } catch {}
    setTimeout(() => { if (cfg.enabled) try { run.ui?.onRestart?.(); } catch {} }, 500);
  }
  // 弹窗卡住：对局停在某个弹窗（不是你按的暂停菜单）超过 watchMin 分钟 → 重开
  function watchModal(run, now) {
    if (!cfg.enabled) return;
    const m = document.querySelector('.modal');
    const stuckModal = run && run.state !== 'play' && run.state !== 'over' && !run.__pbDisposed && m && !m.querySelector('.pz-end') && !m.classList.contains('sm-modal');
    if (!stuckModal) { state.wdModalSince = 0; return; }
    if (!state.wdModalSince) state.wdModalSince = now;
    else if (now - state.wdModalSince > cfg.watchMin * 60000) { state.wdModalSince = 0; restartRun(run, `弹窗卡了 ${cfg.watchMin} 分钟`); }
  }
  // 对局收益统计：目标名归一（去掉动态数字/括号后缀，便于按类别聚合）
  const normTargetLabel = (s) => {
    if (!s) return '无目标';
    return String(s).replace(/（寻路）$/, '').replace(/\s*[（(][^）)]*[）)]\s*$/, '').replace(/\s*\d+(?:\.\d+)?%?$/, '') || '无目标';
  };
  // 非游玩时间归因：按弹窗类型 / 对局状态分类（用于定位 duration - gameTime 的 ~17% 等待）
  function classifyIdle(run) {
    const m = typeof document !== 'undefined' ? document.querySelector('.modal') : null;
    if (m) {
      const cl = [...m.classList];
      if (cl.includes('hy-modal')) return 'modal:hypno';
      if (cl.includes('shop-modal')) return 'modal:shop';
      if (cl.includes('rc-modal')) return 'modal:rc';
      if (cl.includes('seal-modal')) return 'modal:seal';
      if (cl.includes('bm-modal')) return 'modal:bill';
      if (cl.includes('dj-modal')) return 'modal:dojo';
      if (cl.includes('rl-wrap')) return 'modal:relic';
      if (cl.includes('sm-modal')) return 'modal:summary';
      if (m.querySelector('.nv-card')) return 'modal:nv';
      if (m.querySelector('.rl-wrap:not(.nv-wrap)')) return 'modal:relic';
      if (m.querySelector('.card.offer')) return 'modal:cards';
      if (m.querySelector('.sl-msg') || m.querySelector('.sl-max')) return 'modal:slots';
      if (m.querySelector('.price')) return 'modal:shop';
      if (m.querySelector('.pz-end')) return 'modal:pause';
      if (m.querySelector('.actions button.btn.green.big') && !m.querySelector('.cards')) return 'modal:pickup';
      const titleFull = m.querySelector('h1')?.textContent || '';
      const paths = m.querySelectorAll('.cards .card.path');
      if (paths.length) {
        if (/portal del santuario|圣坛传送门|el legendario/i.test(titleFull)) return 'modal:sanctuary-path';
        if (/加时|prórroga|prorroga|overtime/i.test(titleFull)) return 'modal:leave-sanctuary';
        return 'modal:path-choice';
      }
      if (/Porygon|多边兽/i.test(titleFull) && m.querySelector('.card.pact.trade')) return 'modal:porygon';
      if (/化石|f[oó]sil|fossil/i.test(titleFull) && m.querySelector('.cards button.card')) return 'modal:fossil';
      const extra = cl.filter((c) => c !== 'modal').slice(0, 2).join('.');
      if (extra) return 'modal:' + extra;
      // 未识别的普通弹窗：带标题/卡片数，便于继续定位（如残留的过渡弹窗、新版本弹窗）
      const title = titleFull.replace(/\s+/g, ' ').trim().slice(0, 16);
      const nc = m.querySelectorAll('.cards button.card').length;
      return 'modal:plain' + (title ? '[' + title + ']' : '') + (nc ? '{' + nc + '}' : '');
    }
    if (run && run.state && run.state !== 'play') return 'state:' + run.state;
    return 'no-frame';
  }
  function finalizeRunStats(tr, why) {
    if (!tr || tr.reported) return;
    tr.reported = true;
    const r = tr.run, safe = (f, d) => { try { return f(); } catch { return d; } };
    const endGold = safe(() => Math.floor(r.gold || 0), tr.startGold);
    const endKills = safe(() => r.stats?.kills ?? tr.startKills, tr.startKills);
    const endLevel = safe(() => r.player?.level ?? tr.startLevel, tr.startLevel);
    const gameTime = safe(() => +(r.time || 0), 0);
    const navEnd = safe(() => nav.stats(), tr.navStart);
    const durationSec = Math.max(1, Math.round((tr.lastAt - tr.startAt) / 1000));
    const perMin = (v) => Math.round(v * 60 / durationSec);
    const goldDelta = endGold - tr.startGold, killDelta = endKills - tr.startKills, lvlDelta = endLevel - tr.startLevel;
    const top = [...tr.targets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([label, n]) => `${label} ${Math.round(n * 100 / Math.max(1, tr.samples))}%`);
    const idleTotal = Math.max(1, tr.playMs + tr.idleMs);
    const topIdle = [...tr.idle.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([k, ms]) => `${k} ${Math.round(ms * 100 / idleTotal)}%`);
    const summary = {
      index: tr.index, endReason: why, durationSec, gameTime,
      playMs: Math.round(tr.playMs), idleMs: Math.round(tr.idleMs), topIdle,
      goldStart: tr.startGold, goldEnd: endGold, goldDelta,
      killsStart: tr.startKills, killsEnd: endKills, killDelta,
      levelStart: tr.startLevel, levelEnd: endLevel, levelDelta: lvlDelta,
      targetSwitches: tr.switches, targetSamples: tr.samples, topTargets: top,
      astarCalls: navEnd.astarCalls - tr.navStart.astarCalls, astarFails: navEnd.astarFails - tr.navStart.astarFails,
      astarBudgetFails: navEnd.astarBudgetFails - tr.navStart.astarBudgetFails,
      errors: (state.errCount || 0) - tr.errStart, at: Date.now(),
    };
    state.lastRunSummary = summary;
    state.runSummaries.unshift(summary);
    if (state.runSummaries.length > 10) state.runSummaries.length = 10;
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    log(`第 ${summary.index} 局统计（${why}）：用时 ${fmt(durationSec)}（游戏 ${Math.round(gameTime)}s，游玩 ${Math.round(tr.playMs * 100 / idleTotal)}%）· 金币 ${goldDelta >= 0 ? '+' : ''}${goldDelta}（${perMin(goldDelta)}/分）· 击杀 +${killDelta}（${perMin(killDelta)}/分）· 等级 +${lvlDelta} · 目标切换 ${tr.switches} 次${top.length ? ' · 主要目标：' + top.join(' / ') : ''}${topIdle.length ? ' · 非操作：' + topIdle.join(' / ') : ''} · A* ${summary.astarCalls} 次/失败 ${summary.astarFails}（预算 ${summary.astarBudgetFails}）· 异常 ${summary.errors}`);
  }
  function trackRunStats(run, now) {
    let tr = state.runTrack;
    if (tr && tr.run !== run) { finalizeRunStats(tr, '切换对局'); tr = null; state.runTrack = null; }
    if (!run) return;
    if (!tr) {
      const safe = (f, d) => { try { return f(); } catch { return d; } };
      tr = state.runTrack = {
        run, index: ++state.runTrackIndex, startAt: now, lastAt: now, lastSampleAt: now,
        startGold: safe(() => Math.floor(run.gold || 0), 0),
        startKills: safe(() => run.stats?.kills ?? 0, 0),
        startLevel: safe(() => run.player?.level ?? 0, 0),
        navStart: nav.stats(), errStart: state.errCount || 0,
        targets: new Map(), lastTarget: '', switches: 0, samples: 0, reported: false,
        playMs: 0, idleMs: 0, idle: new Map(),
      };
    }
    if (tr.reported) return;
    const dt = Math.min(5000, Math.max(0, now - tr.lastSampleAt));
    tr.lastSampleAt = now; tr.lastAt = now;
    if (run.state === 'over' || run.__pbDisposed) { finalizeRunStats(tr, run.__pbDisposed ? '已离开对局' : '对局结束'); return; }
    const modalNow = typeof document !== 'undefined' ? !!document.querySelector('.modal') : false;
    if (run.state === 'play' && !modalNow && now - (state.lastFrame || 0) < 1500) { // 实际在玩的时段
      tr.playMs += dt;
      const label = normTargetLabel(state.target);
      tr.targets.set(label, (tr.targets.get(label) || 0) + 1);
      tr.samples++;
      if (tr.lastTarget && tr.lastTarget !== label) tr.switches++;
      tr.lastTarget = label;
    } else {
      const reason = classifyIdle(run);
      tr.idle.set(reason, (tr.idle.get(reason) || 0) + dt);
      tr.idleMs += dt;
    }
  }
  // ==================== 定时检查：卡住的弹窗、自动下一局 ====================
  every(() => {
    try {
      const run = state.run, now = performance.now();
      if (!cfg.enabled) {                        // F8 总开关挂起：弹窗处理/看门狗/自动开局/自动下一局全部暂停
        if (state.restartTimer) { clearTimeout(state.restartTimer); state.restartTimer = null; }
        state.catchAt = 0; state.wdModalSince = 0; state.restartAt = 0;
        return;
      }
      const modalAt = performance.now();
      trackRunStats(run, now);                   // 对局收益统计（金币/击杀/等级/目标分布/寻路/异常）
      handleModal(run, now);                     // 其它弹窗：用最简单的方式处理
      const modalDt = performance.now() - modalAt;
      recordBotOp('modal', modalAt, modalAt + modalDt);
      const dgm = state.diag;
      dgm.modalMs = dgm.modalMs ? dgm.modalMs * 0.9 + modalDt * 0.1 : modalDt;
      if (modalDt > dgm.modalMax) dgm.modalMax = modalDt;
      if (modalDt > 5 && modalAt - (state.lastSlowModalLog || 0) > 3000) {
        state.lastSlowModalLog = modalAt;
        logNav(`性能：弹窗处理耗时 ${modalDt.toFixed(1)}ms`);
      }
      if (run) {                                 // 精灵球抓到了没有：这一局“已抓到”的数量变多 = 抓到了
        const n = (run.stats?.captured?.length || 0) + (run.stats?.shinies?.length || 0);
        const cs = run.capture?.state, thrownOk = state.capWas === 'throwing' && cs === 'done'; // 扔出去的球 → done = 抓到（逃跑是从别的状态变 done）
        state.capWas = cs;
        if (state.catchRun !== run) { state.catchRun = run; state.catchCount = n; }   // 新的一局：记下起始数量
        else if (n > state.catchCount || thrownOk) {   // 已经在联盟里的宝可梦再抓到不会记数，所以两种判断都用
          state.catchCount = n; state.caughtN = (state.caughtN || 0) + 1; log('抓到了！');
          if (cfg.enabled && cfg.restartOnCatch && !state.catchAt) state.catchAt = now;             // 5 秒后自动重开
        }
      }
      if (state.catchAt && now - state.catchAt > 5000) {                // 抓到 5 秒后：重开这一局
        state.catchAt = 0;
        if (cfg.enabled && cfg.restartOnCatch && run && checkAllowed(run)[0]) {       // 排名检测
          log('抓到宝可梦，自动重开这一局'); state.catchRestarts = (state.catchRestarts || 0) + 1;
          try { const b = document.querySelector('.modal .shop-exit') || [...document.querySelectorAll('.modal .actions button.btn.ghost')].find((x) => !/₽/.test(x.textContent)); b?.click(); } catch {}
          setTimeout(() => { if (cfg.enabled) try { run.ui?.onRestart?.(); } catch {} }, 500);
        }
      }
      watchModal(run, now);                      // 看门狗：弹窗卡太久就重开

      // 宝可梦培育屋：在主菜单且距上次收取满 1 小时 → 进入并「全部拾取」，完成后自动返回主菜单；
      // 进行中返回 true，阻止下面的主菜单自动开局在同一 tick 抢点开始游戏。
      const daycareBusy = daycareTick(now);

      // 2026-12-04：主菜单自动开局。崩溃/重建后页面停在主菜单，没有 run → frame 不会被调用，
      //   state.run 一直为空。这里用独立定时器检测菜单按钮，按 开始游戏→经典模式→选初始宝可梦→出发
      //   顺序点进游戏（经典模式=自由不计排名，符合挂机刷日常）。每步 800ms 节流防连点。
      if (cfg.enabled && !run && cfg.autoRestart && !state.restartTimer && !daycareBusy && state.daycareStep === 'idle' && now - (state.autoStartAt || 0) > 800 && !expHubVisible()) {
        const flow = [
          ['button.mm-item.play', null],                 // 开始游戏
          ['.mh-pill', /经典模式/],                       // 经典模式（自由，不计排名）
          ['button.ls-go', null],                        // 我选你了（选初始宝可梦）
          ['button.btn.big.red', /^出发/],               // 出发
        ];
        for (const [sel, re] of flow) {
          const el = [...document.querySelectorAll(sel)].find((b) => !re || re.test((b.innerText || '').replace(/\n/g, '')));
          if (el) { el.click(); state.autoStartAt = now; log('主菜单自动开局：' + (el.innerText || '').replace(/\n/g, ' ').slice(0, 12)); break; }
        }
      }

      // 离线确认框：自动下一局刚点完、服务器连不上时——选“离线游玩（不计）”
      if (cfg.enabled && now - state.restartAt < 20000) {
        const btns = document.querySelectorAll('.season-modal .cl-mbtns button'); // 顺序：取消 / 离线游玩 / 重试
        if (btns.length === 3) { btns[1].click(); log('离线游玩'); state.restartAt = 0; }
      }
      if (!cfg.enabled || !cfg.autoRestart || !run || run.state !== 'over' || state.restartTimer) return;
      if (!state.runAllowed) return;             // 刚结束的这局权限不允许（checkAllowed 判定）→ 不自动开下一局
      const again = document.querySelector('.sm-modal button.btn.green.big'); // 结算界面的“再来一局”
      if (!again) return;
      if (cfg.maxRuns > 0 && state.runsDone >= cfg.maxRuns) { cfg.autoRestart = false; save(); log('已达局数上限，停止'); return; }
      state.runsDone++;
      state.totalKills += run.stats?.kills || 0;
      log(`第 ${state.runsDone} 局结束，${cfg.restartDelay} 秒后开始下一局`);
      state.restartTimer = setTimeout(() => {
        state.restartTimer = null;
        const btn = document.querySelector('.sm-modal button.btn.green.big');
        if (cfg.enabled && cfg.autoRestart && btn) { state.restartAt = performance.now(); state.run = null; btn.click(); }
      }, cfg.restartDelay * 1000);
    } catch (e) { noteError('timer500', e); }
  }, 500);
  // 2026-12-30：单件道具拾取提示 50ms 快速轮询（原本等 500ms 定时器 + 400ms 延迟，实测每次平均 ~0.67s，2 分钟 22 次）
  every(() => {
    if (!cfg.enabled || !cfg.autoItem) return;
    try {
      const m = document.querySelector('.modal');
      if (m && !m.classList.contains('sm-modal') && m !== state.modalEl && !m.querySelector('.cards')) takeItemPrompt(m);
    } catch (e) { noteError('pickupFast', e); }
  }, 50);

  // ==================== 面板 UI ====================
  const TOGGLES = [                              // [分区, [[设置名, 显示文字, 快捷键], …]]
    ['总开关', [['enabled', 'F8：挂起 / 恢复整个 bot（自动化全停，局面保持）', 'F8'], ['logPanel', '独立日志面板：显示 / 隐藏（半透明，可拖动位置/大小）']]],
    ['移动', [['autoMove', '自动走位 + 收集'], ['autoDodge', '被包围时滑铲'], ['autoJump', '自动跳跃（防卡墙）', 'F6']]],
    ['优先收集', [['getMeta', '局外资源（Bonk、线索）'], ['getMons', '捕捉虚弱的精灵'], ['autoReleaseAlly', '队伍已满时：自动放生新头目 / 自动关满员换人弹窗（不扔友友球）'], ['freeCage', '解救笼中精灵（花钱）'],
      ['openFree', '免费精灵球'], ['getLoot', '金币 / 道具 / 经验'], ['openPaid', '付费精灵球（钱够时）']]],
    ['互动', [['useMisc', 'Magnemite / 浆果 / 岩石 / 祭坛'], ['autoTablet', '未知图腾石板：主动拾取（4 块开密室）'], ['autoPorygon', '多边兽：主动交互并自动选最优属性交换（净收益>0）'], ['autoHypno', '引梦貘人：自动领免费课程并选最优招式（≤8% 弱招换课；不花钱）'], ['risky', '诅咒/耿鬼/钻角犀兽（变难换奖励）'],
      ['useNpc', '商店/老虎机/百变怪/道场等（道场 >100 级选最高带+拾取范围）'], ['autoMeowth', '喵喵商店自动购物（超阈值才去；超全买阈值全部购买+刷新）'], ['rifts', '裂隙自动化（开缝 / 按 E 查看 / 弃牌卡开场 / 提前叫波次）'], ['bossAt3', '剩 3 分钟召唤首领'], ['portal', '有传送门就进']]],
    ['战斗', [['fight', '打怪升级优先（靠近绕着打）'], ['autoUlt', '自动终极技 (R)，怪多再放'], ['autoForm', '极巨化 (F)：boss 战有充能就用'], ['autoOrb', '战斗宝珠自动使用（沉眠/石化/爆裂/治愈）'], ['ultDive', '大招好了冲进怪群放，放完跑开'], ['clearMob', '怪多时优先清怪（外圈绕打）'], ['hunt', '主动击杀：捕捉目标/闪光/宝藏/精英/首领']]],
    ['保命', [['flee', '残血时逃跑 + 找回血']]],
    ['选择', [['autoPick', '自动选升级卡', 'F9'], ['autoStyle', '招式风格（精神利刃等）自动选第一个'], ['autoTera', '太晶水晶：主动前往交互，自动选第一个（太晶属性）'], ['autoVariant', '招式满级变体自动选第一个'], ['autoVitEvo', '维生素进化：自动接受最高评分进化（不选以后再说）'], ['autoRoute', '路线之径（守护者后）自动选第 1 个'], ['autoMerchant', '神秘商人：优先选高品质道具（传说 > 史诗）'], ['autoSlowpoke', '井边的呆呆兽：默认选第 1 个，不可选则选第 2 个'], ['autoDelibird', '信使鸟的快递：主动前往并打开礼物（宝珠/金币）'], ['autoRelic', '裂隙遗物自动选（高品质/收藏，满了换最低）'], ['usePlan', '方案里的卡/道具最优先'], ['autoReroll', '三张都是垃圾卡时重抽'], ['autoBanish', '总出现的垃圾卡放逐'], ['autoItem', '精灵球里的东西自动选'], ['autoBless', '祝福自动选'], ['autoModal', '其它弹窗自动选/关闭']]],
    ['刷局', [['autoRestart', '结束后自动下一局', 'F10'], ['autoDaycare', '宝可梦培育屋：每 1 小时自动进入并「全部拾取」（主菜单时执行）'], ['expRepair', '大探险：回城后自动修理装备（默认只修已穿戴 4 槽，福币不足则跳过）'], ['expRefuge', '大探险：工坊·避难所设施自动升级（仓库/工作台/果园/电台）'], ['expExpand', '大探险：PC 格子满时自动扩容（+10 格，福币不足/达上限则跳过）'], ['expEquip', '大探险：基地自动穿戴装备（按词条战力/耐久/价值选最优填充 4 槽位，保留锁定）'], ['expSell', '大探险：基地 PC 自动售卖可出售战利品（保留材料/锁定/闪光/史诗+）'], ['expSellMats', '大探险：自动售卖时连材料一起卖'], ['expOverflowSell', '大探险：PC 满且无法扩容时自动出售低价值史诗/传说装备腾格子'], ['expOverflowPack', '大探险：PC 溢出物品自动移入背包/安全口袋（清空后才能开局）'], ['expQuickPick', '大探险：附近道具快速拾取（背包满时按价值替换低价值装备）'], ['watchdog', '看门狗：卡死时自动重开'], ['restartOnCatch', '精灵球抓到宝可梦后自动重开']]],
  ];
  function panel() {
    if (document.getElementById('pb-bot')) return;
    const el = document.createElement('div');
    el.id = 'pb-bot';
    // 样式：深色毛玻璃卡片 + 渐变头部 + 卡片式统计；.on 绿 = 运行，.off 红 = 暂停
    el.innerHTML = `
      <style>
        #pb-bot{position:fixed;top:12px;right:12px;z-index:2147483647;width:368px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;
          background:linear-gradient(180deg,rgba(23,27,39,.97),rgba(13,15,23,.97));color:#e8eaf2;
          font:13px/1.5 system-ui,"Microsoft YaHei",sans-serif;border-radius:14px;
          box-shadow:0 14px 40px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.06);
          border:1px solid rgba(255,255,255,.1);user-select:none;backdrop-filter:blur(8px)}
        #pb-bot::-webkit-scrollbar{width:6px;height:6px}
        #pb-bot::-webkit-scrollbar-thumb{background:rgba(255,255,255,.16);border-radius:3px}
        #pb-bot .hd{display:flex;align-items:center;gap:8px;padding:10px 12px 10px 14px;cursor:move;position:sticky;top:0;z-index:2;
          background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.03));border-bottom:1px solid rgba(255,255,255,.08);
          border-radius:14px 14px 0 0;backdrop-filter:blur(8px)}
        #pb-bot .hd b{flex:1;font-size:14px;letter-spacing:.02em;display:flex;align-items:center;gap:8px}
        #pb-bot .hd b::before{content:"";width:8px;height:8px;border-radius:50%;background:#3ad17a;box-shadow:0 0 9px rgba(58,209,122,.75)}
        #pb-bot .hd button{width:24px;height:24px;display:grid;place-items:center;background:rgba(255,255,255,.06);
          border:1px solid rgba(255,255,255,.1);border-radius:7px;color:#aab2c8;font-size:15px;line-height:1;cursor:pointer;padding:0;transition:.15s}
        #pb-bot .hd button:hover{background:rgba(255,255,255,.15);color:#fff}
        #pb-bot .st{margin:12px 12px 4px;padding:7px 12px;border-radius:9px;font-weight:700;font-size:12px;text-align:center;
          display:flex;align-items:center;justify-content:center;gap:6px}
        #pb-bot .st::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.9}
        #pb-bot .st.on{background:linear-gradient(180deg,rgba(47,158,90,.28),rgba(29,94,54,.38));color:#a8f0c2;border:1px solid rgba(74,222,128,.28)}
        #pb-bot .st.off{background:linear-gradient(180deg,rgba(140,42,42,.32),rgba(107,37,37,.4));color:#ffc9c9;border:1px solid rgba(248,113,113,.25)}
        #pb-bot .tg{margin:2px 14px 4px;font-size:11.5px;color:#8fa4c8;text-align:center;min-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #pb-bot .body{padding:4px 10px 10px}
        #pb-bot .sec{padding:8px 4px 10px;border-top:1px solid rgba(255,255,255,.07);margin-top:4px}
        #pb-bot .sec h4{margin:4px 4px 6px;font-size:10px;letter-spacing:.12em;color:#7f89a6;font-weight:700}
        #pb-bot .tb{display:flex;justify-content:flex-end;gap:5px;padding:2px 2px 5px}
        #pb-bot .mini{background:rgba(255,255,255,.06);color:#9aa6c2;border:1px solid rgba(255,255,255,.1);border-radius:6px;
          font:11px system-ui,"Microsoft YaHei",sans-serif;padding:3px 9px;cursor:pointer;transition:.15s}
        #pb-bot .mini:hover{background:rgba(255,255,255,.14);color:#fff}
        #pb-bot .grp{border-top:1px solid rgba(255,255,255,.06)}
        #pb-bot .grp:first-of-type{border-top:0}
        #pb-bot .grp>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:7px;padding:8px 6px;border-radius:8px;
          font-size:11px;letter-spacing:.1em;color:#7f89a6;font-weight:700;transition:background .12s}
        #pb-bot .grp>summary::-webkit-details-marker{display:none}
        #pb-bot .grp>summary::before{content:"▸";font-size:11px;color:#6d7894;transition:transform .15s;width:10px}
        #pb-bot .grp[open]>summary::before{transform:rotate(90deg)}
        #pb-bot .grp>summary:hover{background:rgba(255,255,255,.055)}
        #pb-bot .grp>summary .cnt{margin-left:auto;font-style:normal;font-weight:600;font-size:10.5px;letter-spacing:0;color:#65718f;
          background:rgba(255,255,255,.06);border-radius:9px;padding:1px 8px}
        #pb-bot .grp>summary .cnt.any{color:#8fe0ae;background:rgba(47,158,90,.18)}
        #pb-bot .grp>.sec{padding:0 4px 8px;border-top:0;margin-top:0}
        #pb-bot .row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 6px;border-radius:8px;cursor:pointer;transition:background .12s}
        #pb-bot .row:hover{background:rgba(255,255,255,.055)}
        #pb-bot .row span{flex:1;line-height:1.4;font-size:12.2px}
        #pb-bot .row kbd{font:600 10px ui-monospace,Consolas,monospace;color:#8fa0c0;background:rgba(255,255,255,.06);
          border:1px solid rgba(255,255,255,.14);border-radius:4px;padding:1px 5px;margin-left:5px}
        #pb-bot .sw{position:relative;width:34px;height:19px;border-radius:10px;background:#343a4d;flex:none;transition:background .18s;border:1px solid rgba(0,0,0,.25)}
        #pb-bot .sw::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:#c8cede;
          transition:left .18s,background .18s;box-shadow:0 1px 2px rgba(0,0,0,.35)}
        #pb-bot .sw.y{background:linear-gradient(180deg,#36b86a,#248b4f)}
        #pb-bot .sw.y::after{left:17px;background:#fff}
        #pb-bot select,#pb-bot input[type=number]{background:rgba(255,255,255,.06);color:#e8eaf2;border:1px solid rgba(255,255,255,.14);
          border-radius:6px;padding:3px 7px;font:inherit;font-size:12px;outline:none;transition:.15s}
        #pb-bot select:focus,#pb-bot input[type=number]:focus{border-color:rgba(90,170,255,.65);box-shadow:0 0 0 2px rgba(90,170,255,.18)}
        #pb-bot input[type=number]{width:56px;text-align:right}
        #pb-bot select{max-width:150px}
        #pb-bot .adv{margin-top:2px}
        #pb-bot .adv>summary{list-style:none;cursor:pointer;padding:7px 6px;border-radius:8px;font-size:11px;letter-spacing:.12em;
          color:#7f89a6;font-weight:700;display:flex;align-items:center;justify-content:space-between;transition:background .12s}
        #pb-bot .adv>summary::-webkit-details-marker{display:none}
        #pb-bot .adv>summary::after{content:"▸";font-size:11px;color:#6d7894;transition:transform .15s}
        #pb-bot .adv[open]>summary::after{transform:rotate(90deg)}
        #pb-bot .adv>summary:hover{background:rgba(255,255,255,.05)}
        #pb-bot .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
        #pb-bot .stats>div{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.06);border-radius:8px;padding:5px 8px;
          display:flex;flex-direction:column;gap:1px;min-width:0}
        #pb-bot .stats span{color:#7f89a6;font-size:10px}
        #pb-bot .stats b{color:#f2f4fb;font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #pb-bot .log{font:11.5px/1.6 ui-monospace,Consolas,"Microsoft YaHei",monospace;color:#9aa6c2;white-space:pre-line;min-height:14px;
          background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.05);border-radius:8px;padding:7px 9px;max-height:130px;overflow:auto}
        #pb-bot .foot{color:#6f7b99;font-size:11px;text-align:center;line-height:1.6;padding:10px 4px 2px}
        #pb-bot.min .body{display:none}
        @media (max-width:420px){#pb-bot{width:calc(100vw - 24px)}#pb-bot .stats{grid-template-columns:1fr 1fr}}
      </style>
      <div class="hd"><b>PokéBonk 辅助</b><button id="pb-min" title="折叠 (F7)">–</button><button id="pb-hide" title="隐藏主面板（F4 显示/隐藏）">×</button></div>
      <div class="st off" id="pb-st">等待对局开始…</div>
      <div class="tg" id="pb-tg"></div>
      <div class="body">
        <div class="tg" id="pb-diag" style="color:#6f7b99;white-space:normal;line-height:1.5" title="运行诊断：帧率/帧间隔、steer 耗时、A* 寻路次数与耗时、挂钩状态（launcher 注入时显示）"></div>
        <div class="sec"><h4>统计</h4><div class="stats" id="pb-stats"></div></div>
        <div id="pb-toggles"></div>
        <details class="adv">
          <summary>策略参数</summary>
          <div class="sec">
            <label class="row">终极技：10 米内至少几只怪 <input type="number" id="pb-ult" min="1" max="60"></label>
            <label class="row">清怪：15 米内至少几只 <input type="number" id="pb-clr" min="5" max="200"></label>
            <label class="row">互动点倍率（1-5）<input type="number" id="pb-iab" min="1" max="5"></label>
            <label class="row">打怪优先级（0-10）<input type="number" id="pb-fw" min="0" max="10"></label>
            <label class="row">经验球优先级（0-10）<input type="number" id="pb-xpw" min="0" max="10"></label>
            <label class="row">血量低于 % 开始逃跑 <input type="number" id="pb-flee" min="5" max="90"></label>
            <label class="row">重抽留几次不用 <input type="number" id="pb-kr" min="0" max="20"></label>
            <label class="row">放逐留几次不用 <input type="number" id="pb-kb" min="0" max="20"></label>
            <label class="row">挑战封印选几个（0-3） <input type="number" id="pb-sealn" min="0" max="3"></label>
            <label class="row">看门狗：卡住几分钟重开 <input type="number" id="pb-wd" min="1" max="30"></label>
            <label class="row">跳跃方式 <select id="pb-jump">
              <option value="always">一直跳</option><option value="stuck">只在卡住时跳</option></select></label>
            <label class="row">大探险撤离策略 <select id="pb-expx">
              <option value="fast">最快撤离（第一班）</option><option value="smart">智能撤离（满包/高价值/红夜前）</option><option value="safe">红夜前最后一班（约 690s）</option></select></label>
            <label class="row">大探险修理范围 <select id="pb-exrepair">
              <option value="equipped">只修已穿戴 4 个装备槽</option><option value="all">全部磨损装备（工坊）</option></select></label>
            <label class="row">大探险下一局模式 <select id="pb-exmode">
              <option value="auto">沿用上一局</option><option value="normal">普通山谷</option><option value="scav">采集者（不可用回退普通）</option></select></label>
            <label class="row">大探险下一局地图 <select id="pb-exmap">
              <option value="current">保持当前选择</option><option value="wilds">野性山谷</option><option value="safari">狩猎地带</option></select></label>
            <label class="row">升级卡优先 <select id="pb-pref">
              <option value="farm">刷奖励（稀有+经验/金钱）</option><option value="rarity">只看稀有度</option>
              <option value="moves">招式优先</option><option value="stats">属性优先</option></select></label>
            <label class="row">下一局前等待（秒）<input type="number" id="pb-delay" min="0" max="60"></label>
            <label class="row">最多刷几局（0=不限）<input type="number" id="pb-max" min="0" max="999"></label>
            <label class="row">喵喵互动金币阈值 <input type="number" id="pb-mgold" min="0" max="99999999" step="1000"></label>
            <label class="row">喵喵批量购买阈值 <input type="number" id="pb-mall" min="0" max="99999999" step="1000"></label>
            <label class="row">喵喵只买评分≥（0=不限） <input type="number" id="pb-smin" min="0" max="9999"></label>
          </div>
        </details>
        <div class="sec"><h4>记录</h4><div class="log" id="pb-log"></div></div>
        <div class="foot">WASD / 方向键随时手动接管<br>离线 / 排名 / 合作 / 对战均支持自动操作 · F4 隐藏或显示主面板</div>
      </div>`;
    document.documentElement.appendChild(el);
    const $ = (id) => el.querySelector('#' + id);

    // ===== 独立游戏日志面板（半透明背景；拖动标题栏移动、拖右下角调大小；显示开关在主面板）=====
    let logWin = null, logBody = null;
    function placeLog() {
      if (!logWin) return;
      cfg.logW = Math.max(180, Math.min(Math.max(200, innerWidth - 16), Math.floor(+cfg.logW || 300)));
      cfg.logH = Math.max(90, Math.min(Math.max(100, innerHeight - 16), Math.floor(+cfg.logH || 170)));
      if (cfg.logX == null || cfg.logY == null) { cfg.logX = 12; cfg.logY = Math.max(8, innerHeight - cfg.logH - 12); }
      cfg.logX = Math.max(0, Math.min(innerWidth - 80, +cfg.logX));
      cfg.logY = Math.max(0, Math.min(innerHeight - 36, +cfg.logY));
      logWin.style.left = cfg.logX + 'px'; logWin.style.top = cfg.logY + 'px';
      logWin.style.width = cfg.logW + 'px'; logWin.style.height = cfg.logH + 'px';
    }
    logWin = document.createElement('div');
    logWin.id = 'pb-logwin';
    logWin.innerHTML = `
      <style>
        #pb-logwin{position:fixed;z-index:2147483646;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;
          background:rgba(18,20,28,.58);color:#e8eaf2;font:12px/1.45 ui-monospace,Consolas,"Microsoft YaHei",monospace;
          border-radius:8px;border:1px solid rgba(255,255,255,.12);box-shadow:0 6px 24px rgba(0,0,0,.35);
          backdrop-filter:blur(4px);user-select:none}
        #pb-logwin .lwh{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;cursor:move;flex:none;
          background:rgba(255,255,255,.07);font:600 11.5px system-ui,"Microsoft YaHei",sans-serif;color:#dfe3ee;white-space:nowrap;touch-action:none}
        #pb-logwin .lwh small{font-weight:400;opacity:.65;font-size:10.5px}
        #pb-logwin .lwtools{display:flex;align-items:center;gap:6px}
        #pb-logwin .lwlock{background:rgba(255,255,255,.12);color:#dfe3ee;border:1px solid rgba(255,255,255,.22);border-radius:4px;
          font:600 10.5px system-ui,"Microsoft YaHei",sans-serif;padding:1px 6px;cursor:pointer;line-height:1.4}
        #pb-logwin .lwlock:hover{background:rgba(255,255,255,.22)}
        #pb-logwin .lwlock.on{background:rgba(255,180,60,.28);border-color:rgba(255,190,80,.65);color:#ffe1a6}
        #pb-logwin .lwcopy{background:rgba(255,255,255,.12);color:#dfe3ee;border:1px solid rgba(255,255,255,.22);border-radius:4px;
          font:600 10.5px system-ui,"Microsoft YaHei",sans-serif;padding:1px 6px;cursor:pointer;line-height:1.4}
        #pb-logwin .lwcopy:hover{background:rgba(255,255,255,.22)}
        #pb-logwin .lwcopy.ok{background:rgba(80,200,120,.28);border-color:rgba(100,220,140,.65);color:#c8f7d6}
        #pb-logwin .lwtabs{display:flex;align-items:center;gap:2px}
        #pb-logwin .lwtab{background:transparent;color:#9aa6c2;border:1px solid transparent;border-radius:4px;
          font:600 10.5px system-ui,"Microsoft YaHei",sans-serif;padding:1px 6px;cursor:pointer;line-height:1.4}
        #pb-logwin .lwtab:hover{background:rgba(255,255,255,.12);color:#e8eaf2}
        #pb-logwin .lwtab.on{background:rgba(90,170,255,.24);border-color:rgba(120,190,255,.55);color:#d6e9ff}
        #pb-logwin.locked{background:transparent;border-color:transparent;box-shadow:none;backdrop-filter:none;pointer-events:none}
        #pb-logwin.locked .lwlock{pointer-events:auto}
        #pb-logwin.locked .lwcopy{pointer-events:auto}
        #pb-logwin.locked .lwh{background:transparent;cursor:default}
        #pb-logwin.locked .lwh small{display:none}
        #pb-logwin.locked .lwtab{background:transparent;border-color:transparent;color:#9aa6c2;pointer-events:auto;opacity:.75}
        #pb-logwin.locked .lwtab.on{color:#dfe3ee;opacity:1}
        #pb-logwin.locked .rs{display:none}
        #pb-logwin.locked .logbody{text-shadow:0 1px 2px rgba(0,0,0,.9),0 0 3px rgba(0,0,0,.7);scrollbar-width:none}
        #pb-logwin.locked .logbody::-webkit-scrollbar{width:0;height:0;display:none}
        #pb-logwin .logbody{flex:1;min-height:0;overflow:auto;padding:5px 8px;white-space:pre-wrap;word-break:break-all;color:#cfd4e2;user-select:text}
        #pb-logwin .logbody::-webkit-scrollbar{width:6px;height:6px}
        #pb-logwin .logbody::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22);border-radius:3px}
        #pb-logwin .rs{position:absolute;right:0;bottom:0;width:14px;height:14px;cursor:nwse-resize;touch-action:none;
          background:linear-gradient(135deg,transparent 0 55%,rgba(255,255,255,.35) 55% 62%,transparent 62% 70%,rgba(255,255,255,.35) 70% 77%,transparent 77%)}
      </style>
      <div class="lwh" title="拖动标题栏移动；拖右下角调整大小"><span class="lwtools"><button class="lwlock" type="button" title="锁定：禁止拖动/缩放并把背景变为完全透明">锁定</button><button class="lwcopy" type="button" title="复制当前页签最后 15 条日志（最新的在前）">复制末15条</button><span class="lwtabs"><button class="lwtab" type="button" data-tab="main" title="显示原来的游戏日志">游戏日志</button><button class="lwtab" type="button" data-tab="nav" title="显示寻路 / 卡墙绕路日志">寻路日志</button></span></span><small>可拖动/缩放</small></div>
      <div class="logbody" id="pb-logwin-body"></div>
      <div class="rs" title="拖动调整大小"></div>`;
    document.documentElement.appendChild(logWin);
    logBody = logWin.querySelector('#pb-logwin-body');
    const logLockBtn = logWin.querySelector('.lwlock');
    logLockBtn.onclick = () => { cfg.logLocked = !cfg.logLocked; save(); sync(); if (cfg.logLocked && logBody) logBody.scrollTop = 0; }; // 锁定/解锁：禁止拖动缩放 + 背景完全透明
    const logTabs = [...logWin.querySelectorAll('.lwtab')];
    const tabOn = (t) => (t === 'nav' ? 'nav' : 'main');
    let logShownRev = -1, logShownTab = '';
    const renderLog = () => {
      if (!logBody) return;
      const tab = tabOn(cfg.logTab);
      if (logShownRev === logRev && logShownTab === tab) return; // 没有新日志/没切页签：不用 join 80 行再比较
      logShownRev = logRev; logShownTab = tab;
      const txt = (tab === 'nav' ? state.navLog : state.log).join('\n') || (tab === 'nav' ? '（暂无寻路记录）' : '（暂无记录）');
      if (logBody.textContent !== txt) {
        logBody.textContent = txt;
        if (cfg.logLocked) logBody.scrollTop = 0;  // 锁定模式：新日志始终显示在最顶端
      }
      if (cfg.logLocked && logBody.scrollTop !== 0) logBody.scrollTop = 0;
    };
    for (const b of logTabs) b.onclick = (e) => {
      e.stopPropagation();
      cfg.logTab = tabOn(b.dataset.tab); save(); sync(); renderLog(); // 切换页签并立即刷新
    };
    // 复制当前页签最后 15 条日志（最新在前，与面板显示顺序一致）；锁定模式下也可点
    const logCopyBtn = logWin.querySelector('.lwcopy');
    const COPY_LINES = 15;
    let logCopyTimer = 0;
    const copyToClipboard = async (txt) => {
      try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(txt); return true; } } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return !!ok;
      } catch { return false; }
    };
    logCopyBtn.onclick = async (e) => {
      e.stopPropagation();
      const list = tabOn(cfg.logTab) === 'nav' ? state.navLog : state.log;
      const lines = (Array.isArray(list) ? list : []).slice(0, COPY_LINES);
      if (!lines.length) {
        logCopyBtn.textContent = '暂无日志'; logCopyBtn.classList.remove('ok');
        clearTimeout(logCopyTimer); logCopyTimer = setTimeout(() => { logCopyBtn.textContent = `复制末${COPY_LINES}条`; }, 1200);
        return;
      }
      const ok = await copyToClipboard(lines.join('\n'));
      logCopyBtn.textContent = ok ? `已复制${lines.length}条` : '复制失败';
      logCopyBtn.classList.toggle('ok', ok);
      clearTimeout(logCopyTimer);
      logCopyTimer = setTimeout(() => { logCopyBtn.textContent = `复制末${COPY_LINES}条`; logCopyBtn.classList.remove('ok'); }, 1200);
    };
    placeLog();
    addEventListener('resize', placeLog);
    { // 拖动标题栏移动日志面板，位置会记住；锁定时禁止拖动
      const lh = logWin.querySelector('.lwh');
      lh.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button') || cfg.logLocked) return;
        const r = logWin.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
        try { lh.setPointerCapture(e.pointerId); } catch {}
        let done = false;
        const end = () => {
          if (done) return; done = true;
          lh.removeEventListener('pointermove', mv); lh.removeEventListener('pointerup', end);
          lh.removeEventListener('pointercancel', end); lh.removeEventListener('lostpointercapture', end);
          removeEventListener('blur', end);
          try { lh.releasePointerCapture(e.pointerId); } catch {}
          save();
        };
        const mv = (ev) => {
          if (!(ev.buttons & 1)) return end();
          cfg.logX = Math.max(0, Math.min(innerWidth - 80, ev.clientX - ox));
          cfg.logY = Math.max(0, Math.min(innerHeight - 36, ev.clientY - oy));
          logWin.style.left = cfg.logX + 'px'; logWin.style.top = cfg.logY + 'px';
        };
        lh.addEventListener('pointermove', mv); lh.addEventListener('pointerup', end);
        lh.addEventListener('pointercancel', end); lh.addEventListener('lostpointercapture', end);
        addEventListener('blur', end);
        e.preventDefault(); e.stopPropagation();
      });
    }
    { // 右下角拖动调整大小，大小会记住
      const rs = logWin.querySelector('.rs');
      rs.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || cfg.logLocked) return;
        const r = logWin.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, w0 = r.width, h0 = r.height;
        try { rs.setPointerCapture(e.pointerId); } catch {}
        let done = false;
        const end = () => {
          if (done) return; done = true;
          rs.removeEventListener('pointermove', mv); rs.removeEventListener('pointerup', end);
          rs.removeEventListener('pointercancel', end); rs.removeEventListener('lostpointercapture', end);
          removeEventListener('blur', end);
          try { rs.releasePointerCapture(e.pointerId); } catch {}
          save();
        };
        const mv = (ev) => {
          if (!(ev.buttons & 1)) return end();
          cfg.logW = Math.max(180, Math.min(innerWidth - r.left - 4, w0 + ev.clientX - sx));
          cfg.logH = Math.max(90, Math.min(innerHeight - r.top - 4, h0 + ev.clientY - sy));
          logWin.style.width = cfg.logW + 'px'; logWin.style.height = cfg.logH + 'px';
        };
        rs.addEventListener('pointermove', mv); rs.addEventListener('pointerup', end);
        rs.addEventListener('pointercancel', end); rs.addEventListener('lostpointercapture', end);
        addEventListener('blur', end);
        e.preventDefault(); e.stopPropagation();
      });
    }
    // 日志面板上的鼠标/滚轮/按键不传给游戏（滚轮可正常滚动日志）
    for (const ev of ['mousedown', 'mouseup', 'click', 'dblclick', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'wheel', 'contextmenu'])
      logWin.addEventListener(ev, (e) => e.stopPropagation());

    const sws = {}, groups = [];                 // 设置名 → 拨杆元素；可折叠分组列表
    const advEl = el.querySelector('details.adv');
    if (advEl) advEl.addEventListener('toggle', () => { cfg.advOpen = advEl.open; save(); });
    { // 开关分组工具条：展开 / 收起全部
      const tb = document.createElement('div'); tb.className = 'tb';
      tb.innerHTML = `<button class="mini" data-a="open">展开全部</button><button class="mini" data-a="close">收起全部</button>`;
      const setAll = (open) => {
        cfg.sectionOpen = {};
        for (const g of groups) { g.el.open = open; cfg.sectionOpen[g.title] = open; }
        save();
      };
      tb.querySelector('[data-a="open"]').onclick = () => setAll(true);
      tb.querySelector('[data-a="close"]').onclick = () => setAll(false);
      $('pb-toggles').appendChild(tb);
    }
    for (const [title, items] of TOGGLES) {      // 生成各分区的开关（可折叠 details 分组）
      const grp = document.createElement('details'); grp.className = 'grp';
      const sum = document.createElement('summary');
      sum.innerHTML = `<span>${title}</span><em class="cnt"></em>`;
      grp.appendChild(sum);
      const sec = document.createElement('div'); sec.className = 'sec';
      for (const [key, label, hot] of items) {
        const row = document.createElement('div'); row.className = 'row';
        row.innerHTML = `<span>${label}${hot ? `<kbd>${hot}</kbd>` : ''}</span><i class="sw"></i>`;
        row.onclick = () => {
          cfg[key] = !cfg[key]; save(); sync();      // 点一下切换并保存
          if ((key === 'enabled' || key === 'autoRestart') && !cfg[key] && state.restartTimer) {
            clearTimeout(state.restartTimer); state.restartTimer = null; // 关闭时取消等待中的下一局
          }
          if (key === 'enabled') {
            log('总开关 → ' + (cfg.enabled ? '开启（bot 全部恢复）' : '挂起（暂停一切自动化，局面保持现状）'));
            if (!cfg.enabled) { state.catchAt = 0; state.wdModalSince = 0; state.restartAt = 0; }
          }
        };
        sws[key] = row.querySelector('.sw');
        sec.appendChild(row);
      }
      grp.appendChild(sec);
      const openMap = cfg.sectionOpen && typeof cfg.sectionOpen === 'object' ? cfg.sectionOpen : {};
      grp.open = title in openMap ? !!openMap[title] : title === '总开关'; // 默认只展开总开关
      grp.addEventListener('toggle', () => {
        cfg.sectionOpen = { ...(cfg.sectionOpen && typeof cfg.sectionOpen === 'object' ? cfg.sectionOpen : {}), [title]: grp.open };
        save();
      });
      $('pb-toggles').appendChild(grp);
      groups.push({ title, el: grp, cnt: sum.querySelector('.cnt'), keys: items.map((x) => x[0]) });
    }
    { // 寻路方案切换（放在「移动」分组里）：原寻路 = 直线势场；新寻路 = A* 智能绕障
      const mv = groups.find((g) => g.title === '移动');
      const row = document.createElement('div'); row.className = 'row'; row.style.cursor = 'default';
      row.innerHTML = `<span>寻路方案</span><select id="pb-navmode"><option value="field">原寻路（直线势场）</option><option value="astar">新寻路（A* 智能绕障）</option></select>`;
      mv?.el.querySelector('.sec')?.appendChild(row);
    }
    const pref = $('pb-pref'), delay = $('pb-delay'), max = $('pb-max'), jump = $('pb-jump'), navMode = $('pb-navmode'), expSel = $('pb-expx'),
      exRepairSel = $('pb-exrepair'), exModeSel = $('pb-exmode'), exMapSel = $('pb-exmap');
    jump.onchange = () => { cfg.jumpMode = jump.value; save(); };   // 切换跳跃方式
    const ult = $('pb-ult');
    ult.onchange = () => { cfg.ultMin = Math.max(1, Math.min(60, Math.floor(+ult.value || 12))); save(); sync(); }; // 终极技门槛
    const num = (id, key, lo, hi, def) => { const e = $(id); e.onchange = () => { const v = Math.floor(+e.value); cfg[key] = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def; save(); sync(); }; return e; };
    const fleeIn = num('pb-flee', 'fleeHp', 5, 90, 30), krIn = num('pb-kr', 'keepReroll', 0, 20, 0),
      kbIn = num('pb-kb', 'keepBanish', 0, 20, 1), sealIn = num('pb-sealn', 'sealCount', 0, 3, 0),
      wdIn = num('pb-wd', 'watchMin', 1, 30, 2), xpIn = num('pb-xpw', 'xpW', 0, 10, 2), fwIn = num('pb-fw', 'fightW', 0, 10, 3), clrIn = num('pb-clr', 'clearMin', 5, 200, 30), iabIn = num('pb-iab', 'iaBoost', 1, 5, 2),
      mgIn = num('pb-mgold', 'meowthGold', 0, 99999999, 10000), maIn = num('pb-mall', 'meowthAllGold', 0, 99999999, 50000),
      smIn = num('pb-smin', 'shopMinScore', 0, 9999, 160);
    fwIn.addEventListener('change', () => { cfg.fightWSet = true; save(); });
    xpIn.addEventListener('change', () => { cfg.xpWSet = true; save(); });   // 记住是自己改过的 // 数字设置：超出范围自动夹回去
    function sync() {                            // 把设置同步到界面
      for (const k in sws) sws[k].classList.toggle('y', !!cfg[k]);
      for (const g of groups) {                  // 分组标题上的已开启数量
        const on = g.keys.filter((k) => !!cfg[k]).length;
        g.cnt.textContent = `${on}/${g.keys.length}`;
        g.cnt.classList.toggle('any', on > 0);
      }
      if (advEl) advEl.open = !!cfg.advOpen;
      pref.value = cfg.prefer; delay.value = cfg.restartDelay; max.value = cfg.maxRuns; jump.value = cfg.jumpMode; ult.value = cfg.ultMin;
      if (expSel) expSel.value = ['fast', 'smart', 'safe'].includes(cfg.expExtract) ? cfg.expExtract : 'smart';
      if (exRepairSel) exRepairSel.value = cfg.expRepairScope === 'all' ? 'all' : 'equipped';
      if (exModeSel) exModeSel.value = ['auto', 'normal', 'scav'].includes(cfg.expStartMode) ? cfg.expStartMode : 'auto';
      if (exMapSel) exMapSel.value = ['current', 'wilds', 'safari'].includes(cfg.expStartMap) ? cfg.expStartMap : 'current';
      if (navMode) navMode.value = cfg.pathfind === false ? 'field' : 'astar';
      fleeIn.value = cfg.fleeHp; krIn.value = cfg.keepReroll; kbIn.value = cfg.keepBanish; sealIn.value = Math.max(0, Math.min(3, Math.floor(+cfg.sealCount || 0))); wdIn.value = cfg.watchMin; xpIn.value = cfg.xpW; fwIn.value = cfg.fightW; clrIn.value = cfg.clearMin; iabIn.value = cfg.iaBoost;
      mgIn.value = cfg.meowthGold ?? 10000; maIn.value = cfg.meowthAllGold ?? 50000; smIn.value = cfg.shopMinScore ?? 160;
      if (logWin) {
        if (cfg.logPanel) { logWin.style.display = ''; placeLog(); } else logWin.style.display = 'none';
        logWin.classList.toggle('locked', !!cfg.logLocked);
        logLockBtn.textContent = cfg.logLocked ? '解锁' : '锁定';
        logLockBtn.classList.toggle('on', !!cfg.logLocked);
        logLockBtn.title = cfg.logLocked ? '已锁定：背景完全透明，禁止拖动/缩放（点此解锁）' : '锁定：禁止拖动/缩放并把背景变为完全透明';
        logWin.querySelector('.lwh').title = cfg.logLocked ? '已锁定（禁止拖动）；点「解锁」恢复' : '拖动标题栏移动；拖右下角调整大小';
        for (const b of logTabs) b.classList.toggle('on', tabOn(b.dataset.tab) === tabOn(cfg.logTab));
        renderLog();
      }
      el.classList.toggle('min', cfg.collapsed);
      el.style.display = cfg.panelHidden ? 'none' : '';
      $('pb-min').textContent = cfg.collapsed ? '+' : '–';
    }
    sync();
    if (navMode) navMode.onchange = () => {
      cfg.pathfind = navMode.value !== 'field'; save(); sync();
      const msg = cfg.pathfind ? '寻路方案：新寻路（A* 智能绕障）' : '寻路方案：原寻路（直线势场）';
      log(msg); logNav('决策：' + msg);
    };
    if (expSel) expSel.onchange = () => {
      cfg.expExtract = ['fast', 'smart', 'safe'].includes(expSel.value) ? expSel.value : 'smart'; save(); sync();
      log('大探险撤离策略：' + ({ fast: '最快撤离（第一班）', smart: '智能撤离（满包/高价值/红夜前）', safe: '红夜前最后一班' }[cfg.expExtract] || cfg.expExtract));
    };
    if (exRepairSel) exRepairSel.onchange = () => { cfg.expRepairScope = exRepairSel.value === 'all' ? 'all' : 'equipped'; save(); sync(); log('大探险修理范围：' + (cfg.expRepairScope === 'all' ? '全部磨损装备' : '只修已穿戴 4 槽')); };
    if (exModeSel) exModeSel.onchange = () => { cfg.expStartMode = ['auto', 'normal', 'scav'].includes(exModeSel.value) ? exModeSel.value : 'auto'; save(); sync(); log('大探险下一局模式：' + ({ auto: '沿用上一局', normal: '普通山谷', scav: '采集者' }[cfg.expStartMode] || cfg.expStartMode)); };
    if (exMapSel) exMapSel.onchange = () => { cfg.expStartMap = ['current', 'wilds', 'safari'].includes(exMapSel.value) ? exMapSel.value : 'current'; save(); sync(); log('大探险下一局地图：' + ({ current: '保持当前选择', wilds: '野性山谷', safari: '狩猎地带' }[cfg.expStartMap] || cfg.expStartMap)); };
    pref.onchange = () => { cfg.prefer = pref.value; save(); };
    delay.onchange = () => { cfg.restartDelay = Math.max(0, Math.min(60, +delay.value || 0)); save(); sync(); };
    max.onchange = () => { cfg.maxRuns = Math.max(0, Math.floor(+max.value || 0)); save(); sync(); };
    $('pb-min').onclick = () => { cfg.collapsed = !cfg.collapsed; save(); sync(); };
    $('pb-hide').onclick = () => { cfg.panelHidden = true; save(); sync(); };   // 隐藏主面板（F4 恢复）

    // 拖动：按住标题栏移动面板，位置会记住
    const hd = el.querySelector('.hd');
    const place = () => {
      if (cfg.x != null) {                       // 记住的位置超出窗口（比如换了窗口大小）→ 拉回屏幕内，至少露出标题栏
        cfg.x = Math.max(0, Math.min(innerWidth - 120, cfg.x)); cfg.y = Math.max(0, Math.min(innerHeight - 300, cfg.y));
        el.style.left = cfg.x + 'px'; el.style.top = cfg.y + 'px'; el.style.right = 'auto';
      }
      const top = el.getBoundingClientRect().top;  // 面板太长时在窗口内滚动，不会伸到屏幕外
      el.style.maxHeight = Math.max(120, innerHeight - top - 8) + 'px'; el.style.overflowY = 'auto';
    };
    place();
    addEventListener('resize', place);           // 窗口大小变了也重新摆
    // 拖动标题栏移动面板。以前在 window 上等 mouseup，但面板自己拦掉了 mouseup（不传给游戏），
    // 松手时收不到 → 面板一直跟着鼠标。现在用指针捕获：松手、取消、失焦、鼠标键已松开，任何一种都结束拖动。
    hd.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.tagName === 'BUTTON') return;  // 只认左键，按钮不算拖动
      const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; // 鼠标在面板里的偏移
      try { hd.setPointerCapture(e.pointerId); } catch {}           // 之后的移动/松开都发给标题栏，鼠标甩出去也不丢
      let done = false;
      const end = () => {                                           // 结束拖动：撤掉所有监听，保存位置
        if (done) return; done = true;
        hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', end);
        hd.removeEventListener('pointercancel', end); hd.removeEventListener('lostpointercapture', end);
        removeEventListener('blur', end);
        try { hd.releasePointerCapture(e.pointerId); } catch {}
        save();
      };
      const mv = (ev) => {
        if (!(ev.buttons & 1)) return end();                        // 保险：左键其实已经松开了 → 立刻停
        cfg.x = Math.max(0, Math.min(innerWidth - 60, ev.clientX - ox)); cfg.y = Math.max(0, Math.min(innerHeight - 30, ev.clientY - oy)); place();
      };
      hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', end);
      hd.addEventListener('pointercancel', end); hd.addEventListener('lostpointercapture', end);
      addEventListener('blur', end);                                // 切出窗口也停
      e.preventDefault();                                           // 拖动时不选中文字
    });

    // 面板上的点击/按键不传给游戏
    for (const ev of ['mousedown', 'mouseup', 'click', 'keydown', 'pointerdown', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());

    // 快捷键（捕获阶段，比游戏先收到）
    const onKey = (e) => {
      const map = { F4: 'panelHidden', F5: 'enabled', F6: 'autoJump', F7: 'collapsed', F9: 'autoPick', F10: 'autoRestart' };
      const k = map[e.code];
      if (!k) return;
      if ((k === 'enabled' || k === 'panelHidden') && e.repeat) return;   // F8/F4 长按防抖（用户肌肉记忆是 F8 → F5/F8 都认）
      cfg[k] = !cfg[k]; save(); sync(); e.preventDefault();
      if (k === 'enabled') {
        log('F8 总开关 → ' + (cfg.enabled ? '开启（bot 全部恢复）' : '挂起（暂停一切自动化，局面保持现状）'));
        if (!cfg.enabled && state.restartTimer) { clearTimeout(state.restartTimer); state.restartTimer = null; } // 挂起时取消正在等待的下一局
        if (!cfg.enabled) { state.catchAt = 0; state.wdModalSince = 0; state.restartAt = 0; }
      }
      if (k === 'autoRestart' && !cfg.autoRestart && state.restartTimer) { clearTimeout(state.restartTimer); state.restartTimer = null; } // 关掉时取消正在等待的下一局
    };
    addEventListener('keydown', onKey, true); keyHandlers.push(onKey);
    // 2026-12-05：F8 也切总开关（历史上 F8 = autoMove；YG 的肌肉记忆是 F8 停整个 bot）。F5 保留为同一开关。
    const onKey8 = (e) => {
      if (e.code !== 'F8' || e.repeat) return;
      cfg.enabled = !cfg.enabled; save(); sync(); e.preventDefault();
      log('F8 总开关 → ' + (cfg.enabled ? '开启（bot 全部恢复）' : '挂起（暂停一切自动化，局面保持现状）'));
      if (!cfg.enabled && state.restartTimer) { clearTimeout(state.restartTimer); state.restartTimer = null; }
      if (!cfg.enabled) { state.catchAt = 0; state.wdModalSince = 0; state.restartAt = 0; }
    };
    addEventListener('keydown', onKey8, true); keyHandlers.push(onKey8);

    // 每 0.3 秒刷新状态栏、当前目标、统计和记录
    let statsCells = null, lastMainLogRev = -1;
    // 2026-12-30：统计卡片按单元格只改变化的文本（之前本局时间/金币几乎每轮都变，innerHTML 整块重建等于白做比较）
    const updateStats = (rows) => {
      const wrap = $('pb-stats');
      if (!wrap) return;
      if (!statsCells || statsCells.length !== rows.length) {
        wrap.innerHTML = rows.map(() => '<div><span></span><b></b></div>').join('');
        statsCells = [...wrap.children].map((d) => [d.children[0], d.children[1]]);
      }
      for (let i = 0; i < rows.length; i++) {
        const k = String(rows[i][0]), v = String(rows[i][1]), [ks, vb] = statsCells[i];
        if (ks.textContent !== k) ks.textContent = k;
        if (vb.textContent !== v) vb.textContent = v;
      }
    };
    const hubTicks = [                          // 大探险基地自动化统一顺序（同一时间戳共享一次 hub 可见性检查）
      ['repair', expHubRepairTick], ['refuge', expHubRefugeTick], ['equip', expHubEquipTick], ['sell', expHubSellTick],
      ['expand', expHubExpandTick], ['overflowSell', expHubOverflowSellTick], ['overflowPack', expHubOverflowPackTick], ['next', expHubNextTick],
    ];
    every(() => {
      const tickStart = performance.now();
      try {
      const st = $('pb-st'), run = state.run;
      // 游戏开着弹窗（选道具、升级、商店）或暂停时不会调用每帧函数，所以不能只看“最近有没有帧”：
      // 对局对象还在、没结束，并且（1.5 秒内有帧 / 不是“进行中”状态 / 屏幕上有弹窗）都算在对局中
      const fresh = performance.now() - state.lastFrame < 1500;
      const inRun = !!run && run.state !== 'over' && !run.__pbDisposed && (fresh || run.state !== 'play' || !!document.querySelector('.modal'));
      const busy = inRun && !fresh;              // 对局中但游戏停着（选择中 / 暂停）
      const stTxt = state.restartTimer ? '准备下一局…' : inRun ? state.reason + (busy ? '（选择中）' : '') : '不在对局中';
      if (st.textContent !== stTxt) st.textContent = stTxt;
      const stCls = 'st ' + ((inRun && state.allowed) || state.restartTimer ? 'on' : 'off');
      if (st.className !== stCls) st.className = stCls;
      const tgTxt = inRun && state.allowed && state.target ? '正在去拿：' + cn(state.target) : '';
      const tgEl = $('pb-tg');
      if (tgEl.textContent !== tgTxt) tgEl.textContent = tgTxt;
      const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const expMode = !!run?.expedition;
      let left = '-';
      if (run && expMode) {                      // 大探险：显示本次撤离点剩余 / 下次撤离倒计时
        const e = run.expedition;
        if (e.out || (e.lifting || 0) > 0) left = '撤离中';
        else if (e.openExit) left = `撤离 ${Math.max(0, Math.ceil(e.openLeft || 0))}s`;
        else {
          let nw = null;
          try { nw = typeof e.nextWindow === 'function' ? e.nextWindow() : null; } catch {}
          if (nw?.at != null) left = `撤离 ${fmt(Math.max(0, nw.at - (run.time || 0)))}`;
          else left = e.night ? '红夜' : '无撤离';
        }
      } else if (run && !run.endless && !run.tower) left = fmt(Math.max(0, 600 - (run.stageTime || 0)));
      updateStats([
        ['本局时间', run ? fmt(run.time || 0) : '-'],
        [expMode ? (run.expedition.openExit ? '撤离窗口' : '下次撤离') : '区域剩余', left],
        ['等级', run?.player?.level ?? '-'],
        ['金钱', run ? Math.floor(run.gold || 0) : '-'],
        ['击杀', run?.stats?.kills ?? '-'],
        ['已刷局数', state.runsDone],
        ['累计击杀', state.totalKills],
      ]);
      if (logRev !== lastMainLogRev) { lastMainLogRev = logRev; $('pb-log').textContent = state.log.slice(0, 6).join('\n'); }
      if (logBody) renderLog();
      const dg = state.diag, ns = nav.stats();
      const fps = dg.frameMs > 1 ? Math.round(1000 / dg.frameMs) : '-';
      const hk = window.__pbHooks;
      const hkTxt = hk ? ` · 挂钩 ${Object.values(hk).filter(Boolean).length}/${Object.keys(hk).length}` : '';
      const diagTxt = `帧 ${fps} FPS（间隔 ${dg.frameMs.toFixed(1)}ms / 峰值 ${dg.frameMax.toFixed(1)}）· steer ${dg.steerMs.toFixed(2)}ms / 峰值 ${dg.steerMax.toFixed(2)} · A* ${ns.astarCalls} 次 ${ns.astarMs.toFixed(1)}ms 失败 ${ns.astarFails} 单次峰 ${ns.astarMaxMs.toFixed(1)}ms · 弹窗 ${dg.modalMs.toFixed(1)}/峰 ${dg.modalMax.toFixed(1)}ms · 刷新 ${dg.tickMs.toFixed(1)}/峰 ${dg.tickMax.toFixed(1)}ms · 长任 ${dg.longTaskN}/峰 ${dg.longTaskMax.toFixed(0)}ms · 异常 ${state.errCount}${hkTxt}`;
      const diagEl = $('pb-diag');
      if (diagEl.textContent !== diagTxt) diagEl.textContent = diagTxt;
      // 同一时间戳传给所有大探险 tick：它们共享一次 hub 可见性检查（见 expHubCheck）
      const t = performance.now();
      for (const [name, fn] of hubTicks) { try { fn(t); } catch (e) { noteError('expHub:' + name, e); } }
      } catch (e) { noteError('panelTick', e); }
      finally {
        const dt = performance.now() - tickStart, dgt = state.diag;
        recordBotOp('panel', tickStart, performance.now());
        dgt.tickMs = dgt.tickMs ? dgt.tickMs * 0.9 + dt * 0.1 : dt;
        if (dt > dgt.tickMax) dgt.tickMax = dt;
        if (dt > 5 && performance.now() - (state.lastSlowTickLog || 0) > 3000) {
          state.lastSlowTickLog = performance.now();
          logNav(`性能：面板刷新耗时 ${dt.toFixed(1)}ms`);
        }
      }
    }, 300);
  }

  // 开发调试：返回当前运行快照（JSON 安全），供 launcher.mjs 的本地调试接口 / debug.mjs 使用
  function debugInfo() {
    const safe = (f, d) => { try { return f(); } catch { return d; } };
    const r = state.run, dg = state.diag, ns = nav.stats();
    return {
      at: new Date().toISOString(),
      bot: {
        enabled: cfg.enabled, pathfind: cfg.pathfind, allowed: state.allowed, reason: state.reason,
        target: state.target, lastFrameAgeMs: state.lastFrame ? Math.round(performance.now() - state.lastFrame) : null,
        devTrace: !!state.devTrace,
      },
      diag: {
        frameMs: +dg.frameMs.toFixed(2), frameMax: +dg.frameMax.toFixed(2),
        steerMs: +dg.steerMs.toFixed(3), steerMax: +dg.steerMax.toFixed(3),
        modalMs: +dg.modalMs.toFixed(2), modalMax: +dg.modalMax.toFixed(2),
        tickMs: +dg.tickMs.toFixed(2), tickMax: +dg.tickMax.toFixed(2),
        longTasks: dg.longTaskN, longTaskMax: +dg.longTaskMax.toFixed(1),
        longTaskBy: dg.longTaskBy, longTaskMaxBy: dg.longTaskMaxBy,
        fps: dg.frameMs > 1 ? Math.round(1000 / dg.frameMs) : null,
        astar: { calls: ns.astarCalls, ms: +ns.astarMs.toFixed(2), fails: ns.astarFails, budgetFails: ns.astarBudgetFails, maxMs: +ns.astarMaxMs.toFixed(2) },
        errors: state.errCount,
      },
      errors: { count: state.errCount, last: state.lastErr },
      hooks: window.__pbHooks || null,
      player: r ? safe(() => ({
        x: +r.player.pos.x.toFixed(2), z: +r.player.pos.z.toFixed(2),
        hp: r.player.hp, maxHp: r.player.maxHp, level: r.player.level,
      }), null) : null,
      run: r ? safe(() => ({
        state: r.state, mode: r.expedition ? 'expedition' : r.endless ? 'endless' : 'normal',
        stage: r.stage, stageTime: +(r.stageTime || 0).toFixed(1), time: +(r.time || 0).toFixed(1),
        gold: Math.floor(r.gold || 0), kills: r.stats?.kills ?? null, bossAlive: !!r.boss?.alive,
      }), null) : null,
      expedition: r?.expedition ? safe(() => {
        const e = r.expedition;
        return {
          out: !!e.out, lifting: e.lifting || 0, night: !!e.night,
          openExit: e.openExit ? { x: +e.openExit.x.toFixed(1), z: +e.openExit.z.toFixed(1), left: +(e.openLeft || 0).toFixed(1) } : null,
          channel: +(e.channel || 0).toFixed(1), channelNeed: e.channelNeed ?? null,
        };
      }, null) : null,
      enemies: r ? safe(() => {
        const en = r.enemies; let alive = 0, near = 0;
        const px = r.player.pos.x, pz = r.player.pos.z;
        for (let i = 0; i < en.n; i++) {
          if (!en.alive[i] || (en.dying?.[i] > 0) || (en.charm?.[i] > 0)) continue;
          alive++;
          if (Math.hypot(en.x[i] - px, en.z[i] - pz) < 15) near++;
        }
        return { alive, near };
      }, null) : null,
      combat: state.lastInfo ? { ...state.lastInfo } : null,
      dir: state.lastDir ? [+state.lastDir[0].toFixed(3), +state.lastDir[1].toFixed(3)] : null,
      steer: state.lastSteer,
      runStats: state.runTrack && !state.runTrack.reported ? safe(() => {
        const tr = state.runTrack;
        return {
          index: tr.index, durationSec: Math.round((performance.now() - tr.startAt) / 1000),
          playMs: Math.round(tr.playMs), idleMs: Math.round(tr.idleMs),
          topIdle: [...tr.idle.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, ms]) => [k, Math.round(ms / 1000)]),
          samples: tr.samples, targetSwitches: tr.switches,
          topTargets: [...tr.targets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
        };
      }, null) : null,
      lastRunSummary: state.lastRunSummary || null,
      nav: safe(() => nav.debug(), null),
      logs: { main: state.log.slice(0, 12), nav: state.navLog.slice(0, 12) },
    };
  }
  function stop() {                              // 停掉这个版本：清定时器、热键、面板（热更新用）
    timers.forEach(clearInterval); keyHandlers.forEach((h) => removeEventListener('keydown', h, true));
    try { longTaskObs?.disconnect(); } catch {}
    if (state.restartTimer) clearTimeout(state.restartTimer);
    document.getElementById('pb-bot')?.remove();
    document.getElementById('pb-logwin')?.remove();
  }
  window.__pbBot = { frame, levelUp, itemChoice, blessing, cardOffer, shopInfo, cfg, state, stop,
    debug: debugInfo, setTrace: (v) => { state.devTrace = !!v; if (!v) { state.lastSteer = null; state.traceCands = null; } return state.devTrace; } }; // 给启动器的条件断点 / 调试接口调用
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', panel); else panel(); // 页面加载完再画面板
})();
