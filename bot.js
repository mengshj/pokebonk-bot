// PokéBonk 辅助脚本（页面端）。由 launcher.mjs 注入到游戏页面。
// 只在离线 / 非排名的单人局运行；检测到排名局、合作、对战时自动暂停（这一项不可关闭）。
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
    autoVitEvo: true,     // 维生素进化（两种维生素满级后弹窗）：默认选第一个（进化）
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
    meowthAllGold: 50000, // 喵喵商店全部购买金币阈值（超过才触发全部购买+刷新循环）
    getMeta: true,        // 局外资源（Bonk 代币、任务线索）
    getMons: true,        // 精灵：捕捉虚弱的野生精灵
    autoReleaseAlly: true, // 队伍已满时：不扔友友球、直接放生新头目；满员换人弹窗（蛋孵化/化石等）自动放生新来的
    autoPorygon: true,    // 多边兽：主动交互（交换道具）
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
    restartDelay: 5,      // 自动下一局前等待的秒数
    maxRuns: 0,           // 最多自动刷几局（0 = 不限）
    collapsed: false,     // 面板是否折叠
    panelHidden: false,   // 主面板隐藏开关（F4 或在面板上点 ×；隐藏后按 F4 恢复）
    x: null, y: null,     // 面板拖动后的位置
    logPanel: true,       // 独立游戏日志面板显示开关（半透明；可拖动位置、右下角调大小）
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
    target: '',                // 当前正在去拿的东西（面板显示）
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
    dojoEl: null,              // 当前正在处理的道场弹窗元素
    dojoAt: 0,                 // 上次操作道场弹窗的时间（等渲染/重绘）
    dojoStep: 0,               // 道场进度：0 未选挑战 / 1 已选挑战等选祝福 / 2 已选祝福待确认 / 3 已确认
    dojoChoice: null,          // 选中的道场挑战 { i, el, key, belt }
    dojoSkip: new WeakSet(),   // 弹窗里全是排除挑战的道场 → 这一区不再去
    shopEl: null,              // 当前正在处理的喵喵商店弹窗元素
    shopAt: 0,                 // 上次操作喵喵商店弹窗的时间
    shopOurs: false,           // 这个喵喵商店是不是脚本互动打开的
    shopAll: false,            // 这次喵喵商店是否进入「全部购买+刷新」循环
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
  };
  const log = (msg) => { state.log.unshift(new Date().toLocaleTimeString() + ' ' + msg); state.log.length = Math.min(state.log.length, 80); }; // 记一条动作日志，保留最近 80 条（主面板显示前 6 条，独立日志面板显示全部）

  // ==================== 【在线/排名模式检测】（始终开启，不可关闭） ====================
  // 返回 [是否允许运行, 面板上显示的状态文字]。
  // 数据来源：run.meta.ticket —— 开局时游戏向服务器 POST /runs 得到的“对局票据”：
  //   ticket.offline = true  → 连不上服务器、选择离线游玩（不计进度/排名）
  //   ticket.id 为空         → 同上，没有服务器端对局
  //   ticket.ranked          → 服务器判定这局是否进排行榜
  // 所有自动功能（走位、收集、互动、捕捉、首领、传送门、选卡、选道具、祝福、弹窗、自动下一局）都先经过这里。
  function checkAllowed(run) {
    const t = run?.meta?.ticket;                               // 取出这局的对局票据
    if (!t) return [true, '没有对局信息'];        // 读不到票据 → 保守暂停
    if (run.coop) return [true, '合作局'];         // 多人合作
    if (run.duel) return [true, '对战局'];         // 对战
    if (t.offline || !t.id) return [true, '离线局，运行中'];  // 离线局 → 允许
    if (t.ranked === false) return [true, '非排名局，运行中']; // 服务器明确不计排名 → 允许
    return [true, '排名局，已暂停'];                        // 其余（排名局）→ 暂停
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
  const isMerchant = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'rocket';
  const isTablet = (o) => o?.kind === 'nv' && o.data?.nv === 'tab';
  const isSlowpoke = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'slowpoke';
  const isTera = (o) => o?.kind === 'nv' && o.data?.nv === 'tera';
  // 信使鸟的快递（build mxvoz5gb 源码实证）：placeEncounter → addNovel 225，data={nv:'enc', scene:'delibird'}，
  //   按 E 弹 nv-cards：1 张「打开礼物/Abrir el regalo/Open the gift」+ 取消「继续赶路」；act → novel.giveOrb()
  //   （宝珠槽 <2 给随机战斗宝珠，满了给 Pokédólares），随后 used=true。
  const isDelibird = (o) => o?.kind === 'nv' && o.data?.nv === 'enc' && o.data?.scene === 'delibird';
  const nvLabel = (o) => isMerchant(o) ? '神秘商人' : isSlowpoke(o) ? '井边的呆呆兽' : isDelibird(o) ? '信使鸟的快递' : isTablet(o) ? '未知图腾石板' : isTera(o) ? '太晶水晶' : o.kind;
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
      case 'hypno': return cfg.useNpc ? 6 : 0;                                  // 催眠貘：打开后直接点“完成”，不忘招式
      case 'nv': return isMerchant(o) ? (cfg.autoMerchant ? 16 : 0)              // 神秘商人：主动前往（史诗/传说道具交易）
        : isSlowpoke(o) ? (cfg.autoSlowpoke ? 16 : 0)                            // 井边的呆呆兽：主动前往（默认选第 1 个，不可选则选第 2 个）
        : isDelibird(o) ? (cfg.autoDelibird ? 16 : 0)                            // 信使鸟的快递：主动前往（打开礼物领宝珠/金币）
        : isTablet(o) ? (cfg.autoTablet ? 16 : 0)                                // 未知图腾石板：主动拾取
        : isTera(o) ? (cfg.autoTera ? 14 : 0)                                    // 太晶水晶：主动前往按 E 交互（弹窗按 autoTera 选第 1 个属性）
        : 0;                                                                     // 其它 nv 不碰
      default: return 0;                         // 爬塔/远征模式专用的东西不碰
    }
  }
  const PAID_KINDS = new Set(['chest', 'cage', 'meowth', 'slots', 'boss', 'shrine', 'portal']); // 要花钱的（还有首领/传送门这种不算“免费互动”的）
  const NEEDS_STAY = new Set(['altar']);         // 这些要站在圈里等，不是按 E
  const WALK_ONLY = new Set(['bonk']);           // 这些走过去碰到就自动捡，不用按 E
  const NPC_KINDS = new Set(['meowth', 'slots', 'ditto', 'hypno', 'porygon', 'dojo', 'nest', 'bill', 'fossil']); // 用了不会消失的，一区只去一次

  // ==================== 自动走位（收集 + 躲怪） ====================
  let wander = Math.random() * Math.PI * 2;      // 附近没东西时随机游走的方向（弧度），初始随机
  function banAltar(o, why) {                   // 祭坛充失败：2 分钟内不再去这个祭坛
    state.altarBan.set(o, performance.now() + 120000); state.altar = null; log(`放弃祭坛（${why}），先不管它`);
  }
  function breakoutDir(run) {                    // 被困在地图边：找一个往里走、怪最少的方向
    const p = run.player.pos, en = run.enemies, lim = run.terrain?.walkLim || 1e9;
    const cl = Math.hypot(p.x, p.z) || 1;
    let best = null, bestT = Infinity;
    for (let a = 0; a < 16; a++) {
      const ux = Math.cos(a * Math.PI / 8), uz = Math.sin(a * Math.PI / 8);
      const inward = (-p.x * ux - p.z * uz) / cl;                       // 1 = 正对地图中心
      if (inward < 0.2) continue;                                       // 只考虑往里走的方向
      let t = -inward * 2;
      for (const ahead of [6, 14]) {                                    // 这个方向前面会不会又撞到边
        const ax = p.x + ux * ahead, az = p.z + uz * ahead;
        if (Math.abs(ax) > 0.92 * lim || Math.abs(az) > 0.92 * lim) t += 5;
      }
      if (en) for (let i = 0; i < en.n; i++) {                          // 这个方向上的怪：越近越正对越糟
        if (!en.alive[i] || en.dying?.[i] > 0 || en.charm?.[i] > 0) continue;
        const ex = en.x[i] - p.x, ez = en.z[i] - p.z, d = Math.hypot(ex, ez);
        if (d > 16 || d < 1e-3) continue;
        const c = (ex * ux + ez * uz) / d;
        if (c > 0.3) t += c * c * 4 / Math.max(1, d);
      }
      if (t < bestT) { bestT = t; best = [ux, uz]; }
    }
    return best || [-p.x / cl, -p.z / cl];
  }
  function steer(run, input, info) {            // 计算这一帧想走的方向，返回世界坐标里的单位向量 [x, z]，或 null（不动）
    const p = run.player?.pos;                   // 玩家位置（地面是 x-z 平面）
    const en = run.enemies;                      // 敌人池：一组按下标对齐的数组（x[i]、z[i]、alive[i]…）
    if (!p || !en) return null;                  // 还没加载好就不动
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
    const capturing = cfg.getMons && !bossInField && (capIdx >= 0 || capFight >= 0 || amigoIdx >= 0 || alphaIdx >= 0) && (run.stageTime || 0) < 565;
    const bossIdx = run.boss?.alive ? run.boss.bossIndex : -1;                      // 场上的首领
    let rx = 0, rz = 0, danger = 0, close = 0;   // rx/rz：躲避推力；danger：危险程度；close：贴身敌人数
    let nearD = Infinity, nx = 0, nz = 0;        // 最近敌人的距离，以及指向它的方向
    const R = 10;                                // 10 米内的敌人会产生躲避推力
    const foes = [];                             // 附近敌人坐标（给目标算“周围有多少怪”用）
    const hunts = [];                            // 值得主动去打的宝可梦：[下标, 权重, 名称, 保持距离]
    for (let i = 0; i < en.n; i++) {             // 遍历敌人池
      if (!en.alive[i] || en.dying?.[i] > 0 || en.charm?.[i] > 0) continue; // 跳过：空槽、正在死亡、被魅惑（友方）的
      const dx = p.x - en.x[i], dz = p.z - en.z[i];                         // 从敌人指向玩家
      const d = Math.hypot(dx, dz) - (en.radius?.[i] || 0.5);               // 到敌人边缘的距离
      if (d < 40) foes.push(en.x[i], en.z[i]);
      if (i === capIdx || i === amigoIdx) continue; // 要扔球的那只不躲
      // 要击杀的宝可梦（游戏给敌人打的标记）：捕捉目标 128、闪光 2048、宝藏怪 16384、精英 1 / 头目 2 / 图腾 4096
      const f = en.flags?.[i] || 0;
      if (cfg.hunt && i === capFight) hunts.push([i, 9.5, '打虚弱再抓', 5]);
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
    const hp = run.player.hp / run.player.maxHp;
    const lowHp = hp < 0.35;                     // 残血
    const hurt = hp < 0.45;                      // 受伤了：打法保守一点（离怪远些、不进怪堆捡东西）
    const crowd = (x, z) => { let c = 0; for (let j = 0; j < foes.length; j += 2) if (Math.hypot(foes[j] - x, foes[j + 1] - z) < 5) c++; return c; }; // 某点 5 米内有几只怪

    // ---- 刚召唤完首领：首领会出现在召唤点，4 秒内直接往反方向跑开 ----
    if (state.escapeFrom && performance.now() < state.escapeFrom.until) {
      const ex = p.x - state.escapeFrom.x, ez = p.z - state.escapeFrom.z, ed = Math.hypot(ex, ez) || 1;
      let ux = ex / ed, uz = ez / ed;
      if (ed < 0.5) { ux = -p.x / (Math.hypot(p.x, p.z) || 1); uz = -p.z / (Math.hypot(p.x, p.z) || 1); } // 正站在召唤点上：往地图中心跑
      info.escaping = true; state.target = state.escapeFrom.label || '召唤后跑开';
      return [ux, uz];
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
      if (hd < Infinity) { fx = (hx - p.x) / hd; fz = (hz - p.z) / hd; state.target = '残血：去回血'; }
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
          const pr = Math.hypot(p.x, p.z) / lim0;                          // 已经靠边了：越靠边越偏向往地图中心跑
          if (pr > 0.6) t -= ((-p.x * ux - p.z * uz) / (Math.hypot(p.x, p.z) || 1)) * (pr - 0.6) * 8;
          if (t < bestT) { bestT = t; fx = ux; fz = uz; }
        }
        state.target = '残血：逃跑';
      }
      const dx = fx + rx * 2, dz = fz + rz * 2;  // 再叠加两倍的躲怪推力
      const len = Math.hypot(dx, dz);
      return len > 1e-3 ? [dx / len, dz / len] : null;
    }

    // 第 2 优先：剩 3 分钟开首领 / 首领打完进传送门 —— 这时不冲大招、不充祭坛
    const billObj = cfg.useNpc && (run.stageTime || 0) < 560 && fuseReady(run) ?
      (run.interactables?.list || []).find((o) => o.kind === 'bill' && objectWeight(run, o) > 0) : null; // 招式够级了、地图上有融合机
    const urgent = !!billObj || (cfg.bossAt3 && bossTime(run) && !run.bossSpawned) ||
      (cfg.portal && run.stageCleared && state.clearedAt && performance.now() - state.clearedAt > 15000);

    // ---- 第 3 优先：终极技冲脸：大招好了、血够 → 冲到怪最密的地方（放大招在 frame 里做），放完跑开 ----
    const u0 = run.ult, nowD = performance.now();
    if (!capturing && !urgent && cfg.autoUlt && cfg.ultDive && u0?.ready && u0.active <= 0 && hp >= 0.5 && nowD > (state.diveBanUntil || 0) &&
        !(info.bossD != null && info.bossD < 16) && (run.stageTime || 0) < 570) {
      let bx = 0, bz = 0, bc = 0;                // 找 30 米内“周围 8 米怪最多”的那只怪的位置
      for (let a = 0; a < foes.length; a += 2) {
        if (Math.hypot(foes[a] - p.x, foes[a + 1] - p.z) > 30) continue;
        let c = 0;
        for (let j = 0; j < foes.length; j += 2) if (Math.abs(foes[j] - foes[a]) < 8 && Math.abs(foes[j + 1] - foes[a + 1]) < 8) c++;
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

    // ---- 选目标：所有候选里“距离 ÷ 权重 × 怪物惩罚”最小的 ----
    let best = null, bestCost = Infinity;
    const prevT = state.curTarget;               // 上一帧选中的目标
    const consider = (x, z, w, label, stay, keep, crowdK = 0.6, maxD = 110, next = 0) => { // keep = 要打的目标保持的距离（风筝）；crowdK = 附近有怪时降权多少；next = 到下一站的距离
      if (!(w > 0)) return;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d > maxD) return;                      // 太远的不考虑（地图互动点不限距离）
      let cost = (d + 2 + 0.5 * next) / w * (1 + crowdK * crowd(x, z)); // 走过去的距离 + 一半“下一站”的距离：顺路的一串优先，少走回头路
      if (prevT && prevT.label === label && Math.hypot(prevT.x - x, prevT.z - z) < 1.5) cost *= 0.7; // 还是上一个目标：打七折，别为了差不多的目标来回换方向
      if (cost < bestCost) { bestCost = cost; best = { x, z, d, label, stay, keep }; }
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
      if (!state.clearedAt) state.clearedAt = performance.now();         // 首领刚倒下：先花 15 秒捡它掉的东西
      if (performance.now() - state.clearedAt > 15000) {
        // 进门前先开掉 45 米内没开的免费球（不开的话游戏会拦一下）；区域时间到 570 秒就不管了，必须在 600 秒前出去
        const free = (ia?.list || []).filter((o) => !o.used && (o.kind === 'freechest' || (o.kind === 'chest' && o.data?.gift)) && Math.hypot(o.x - p.x, o.z - p.z) < 45)
          .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
        const o = free && (run.stageTime || 0) < 570 ? free : nearestObj(['portal']);
        if (o) forced = { x: o.x, z: o.z, label: o.kind };
      }
    } else state.clearedAt = 0;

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
        state.riftGiveUpAt = now;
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
    const lockIdx = capturing ? (capFight >= 0 ? capFight : alphaIdx >= 0 ? alphaIdx : -1) : -1;
    if (lockIdx >= 0) { run.lockTarget = lockIdx; state.lockSet = true; }           // 锁定要削弱的宝可梦（攻击集中打它）
    else if (state.lockSet) { if (run.lockTarget >= 0) run.lockTarget = -1; state.lockSet = false; } // 抓完解除脚本设的锁定
    if (forced && !(lowHp && danger > 0.15)) {   // 强制目标（残血又危险时先保命）
      best = forced;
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
        consider(pk.x[i], pk.z[i], w, kind, false, 0, (kind === 'xp' || kind === 'coin') && !hurt ? 0.2 : 0.5); // 经验和金币在怪堆里：血多时只稍微降权，受伤了就绕开怪堆
      }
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
        }
      }
    }
    state.curTarget = best ? { x: best.x, z: best.z, label: best.label } : null; // 给下一帧做“目标粘性”
    let gx = 0, gz = 0;                          // 目标吸引力
    state.target = best ? best.label : '';
    if (best) {
      const dx = best.x - p.x, dz = best.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (best.keep) {                           // 要打的宝可梦：保持在攻击距离上绕圈（风筝），让自动攻击打它
        const ux = dx / d, uz = dz / d;
        const radial = d > best.keep + (best.noOrbit ? 0.5 : 1.5) ? 1.2 : d < best.keep - 1.5 ? -1 : 0; // 远了靠近，近了后退
        const orbit = best.noOrbit ? 0 : 0.8;    // 捕捉目标：不绕圈，贴着打
        gx += ux * radial - uz * orbit; gz += uz * radial + ux * orbit;           // 再加一点侧向移动绕着它转
      } else {
        const pull = best.stay && d < 2 ? 0 : 1.2; // 祭坛到了圈中心就站着不动
        gx += dx / d * pull; gz += dz / d * pull;
      }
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
    // 远离地图边缘
    const lim = run.terrain?.walkLim;
    if (lim) {
      const edge = (bossIdx >= 0 ? 0.7 : 0.85) * lim; // 首领在场时离边远一点，免得被逼到角落
      if (Math.abs(p.x) > edge) gx -= Math.sign(p.x) * (Math.abs(p.x) - edge) / (lim - edge) * 2;
      if (Math.abs(p.z) > edge) gz -= Math.sign(p.z) * (Math.abs(p.z) - edge) / (lim - edge) * 2;
    }
    // 躲怪：去拿东西的路上也一直叠加远离怪物的推力；残血时推力更大
    const k = lowHp ? 3 : capturing ? 0.4 : bossIdx >= 0 ? 1.8 : hurt ? 1.8 : best ? 1.2 : 1.6; // 首领在场时更怕挨打；去召唤首领的路上也照常躲怪
    let dx = gx + rx * k, dz = gz + rz * k;      // 最终方向 = 目标吸引力 + 躲避推力
    if (lim) {                                   // 已经贴边：往墙外走的分量去掉（沿墙滑），再加一点往里的力
      if (Math.abs(p.x) > 0.93 * lim && Math.sign(dx) === Math.sign(p.x)) dx = -Math.sign(p.x) * 0.3;
      if (Math.abs(p.z) > 0.93 * lim && Math.sign(dz) === Math.sign(p.z)) dz = -Math.sign(p.z) * 0.3;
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
    try {
      const now = performance.now();
      if (!cfg.enabled) return;                  // 2026-12-05 F8 总开关：关 → 整个 bot 挂起（frame 早退，只留面板和热键）
      state.lastFrame = now;                     // 面板用它判断“是否在对局中”
      if (state.run !== run) {                   // 新的一局
        state.run = run;                         // 记下当前对局（自动下一局、面板用）
        state.billSkipSig = null;                // 2026-12-04：融合机签名跨局清零，否则新局能融合的招式被上一局的 MissingNo. 签名永久跳过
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
      let dir = steer(run, input, info);         // 算方向，同时统计周围情况（自动走位关了也要统计，终极技要用）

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
      if (near && !NEEDS_STAY.has(near.kind) && !WALK_ONLY.has(near.kind) && !(busyForced && NPC_KINDS.has(near.kind)) && objectWeight(run, near) > 0 && now - state.lastUse > 800) {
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
          } else {
            ia.interact(near);
            log('互动：' + cn(nvLabel(near)));
          }
        } catch {}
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
          const b = breakoutDir(run);
          state.sidestep = { x: b[0], z: b[1], until: now + 2500 };
          state.stuckFor = 0; log('贴边被困，突围');
          if (cfg.autoDodge && pl.grounded && now - state.lastDodge > 800) { state.lastDodge = now; input.pressed.add('ShiftLeft'); } // 滑铲冲出去
        } else if (state.stuckFor >= 2 && dir) { // 不在边上、卡了 2 秒还没跳过去：往左或右绕 1.2 秒
          const s = Math.random() < 0.5 ? 1 : -1;
          state.sidestep = { x: -dir[1] * s, z: dir[0] * s, until: now + 1200 };
          state.stuckFor = 0; log('卡墙，绕路');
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
      const yaw = run.camYaw || 0;               // 相机水平朝向；移动输入是相对相机的
      // 游戏里：前 = (-sin yaw, -cos yaw)，右 = (cos yaw, -sin yaw)
      const fwd = dir[0] * -Math.sin(yaw) + dir[1] * -Math.cos(yaw);
      const right = dir[0] * Math.cos(yaw) + dir[1] * -Math.sin(yaw);
      input.stickX = right; input.stickY = fwd;  // 写入虚拟摇杆；键盘方向键优先于它
    } catch (e) {
      // 不影响游戏，但留一条带节流的错误指纹：外部守护/面板能发现版本漂移导致的静默停摆
      try { if (now - (state.lastErrLog || 0) > 30000) { state.lastErrLog = now; state.lastError = String(e?.message || e).slice(0, 120); } } catch {}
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
  function score(o, stat) {                      // 升级卡打分；stat = 属性卡加的属性
    const r = (o.rarity ?? 0);
    const move = o.kind === 'newMove' || o.kind === 'upMove';
    const isStat = o.kind === 'newVit' || o.kind === 'upVit';
    if (cfg.prefer === 'farm') {                 // 刷奖励（也要打得过）：输出 > 稀有度 > 经验/金钱
      const pl = state.run?.player;
      const freeSlot = pl ? pl.moves.filter((m, i) => i < (pl.moveSlots ?? pl.moves.length) && !m).length > 0 : true; // 还有空的招式槽
      let s = r * 100 + tier([stat]);            // 金钱/经验 > 稀有度 > 伤害 > 速度 > 保命
      if (o.kind === 'newMove') s += freeSlot ? 3000 : 0;        // 学新技能：最优先（有空招式槽时），压过金钱/经验
      if (o.kind === 'upMove') s += 50;
      return s;
    }
    if (cfg.prefer === 'moves') return (move ? 100 : 0) + r * 10 + (o.kind === 'upMove' ? 5 : 0);
    if (cfg.prefer === 'stats') return (isStat ? 100 : 0) + r * 10 + farmBonus([stat]);
    return r * 10 + (o.kind === 'upMove' ? 3 : 0) + (o.kind === 'newMove' ? 2 : 0);
  }

  function clickCard(selector, index, tries = 20) { // 点击弹窗里的第 index 张卡；还没渲染出来就重试
    const cards = document.querySelectorAll(selector);
    if (cards[index]) { cards[index].click(); return; }
    if (tries > 0) setTimeout(() => clickCard(selector, index, tries - 1), 100);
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

  function levelUp(run, offers, stats, cb) {     // 升级界面；cb = 游戏的选择回调，能“重抽 / 放逐”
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
          setTimeout(() => cb(offers[bi], 'banish'), 400);   // 游戏会马上给一组新卡，这个函数会被再调用一次
          return;
        }
        // 重抽：三张全是垃圾卡，而且还有重抽次数 → 换一批
        if (cfg.autoReroll && (run.rerolls || 0) > cfg.keepReroll && offers.every((o, i) => isJunk(o, stats?.[i], run))) {
          log('三张都不好，重抽');
          setTimeout(() => cb(null, 'reroll'), 400);
          return;
        }
      }
      // 选卡三层优先级：方案内(20000) > 收藏(10000) > 品质(score 里 rarity×100 + 属性档位)
      //   层级间距拉大到 10000，确保压过 score 内部的 newMove+3000 等差异，不串层。
      const best = pickBest(offers, (o, i) => {
        let bonus = 0;
        if (inPlan(run, o)) bonus = 20000;            // 第一层：方案（配置计划）内的卡
        else if (isFav(run, o)) bonus = 10000;        // 第二层：收藏标识的招式
        return score(o, stats?.[i]) + bonus;          // 第三层：品质（稀有度 + 属性档位）
      });
      setTimeout(() => {                          // 等卡片渲染出来再记日志：新招式名字从卡片标题读取
        const cards = document.querySelectorAll('.cards .card.offer');
        const desc = offers.map((o, i) => offerLog(o, stats?.[i], run,
          o.kind === 'newMove' ? (cards[i]?.querySelector('h3')?.textContent || '').trim() : ''));
        log(`升级选第 ${best + 1} 张：` + desc.join(' '));
        clickCard('.cards .card.offer', best);
      }, 400);
    } catch {}
  }

  function itemChoice(run, items, info) {        // 精灵球/道具选择：最稀有的，同稀有度时经验/金钱优先
    try {
      const [ok] = checkAllowed(run);            // 排名检测
      if (!ok || !cfg.autoItem || !items?.length) return;
      // 2026-12-04 修复：info 缺失/长度不匹配时不再盲选第一个（可能选错道具）
      if (!info || !Array.isArray(info) || info.length !== items.length) return;
      const best = pickBest(info, (d, i) => (itemInPlan(run, items[i]) ? 5000 : 0) + (d?.rarity ?? 0) * 100 + tier(d?.stats)); // 方案里的道具最优先
      log(`道具选第 ${best + 1} 个`);
      setTimeout(() => clickCard('.cards button.card', best), 400);
    } catch {}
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
      setTimeout(() => clickCard('.cards button.card', best), 400);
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

  // ==================== 其它弹窗：最简单的处理方式 ====================
  // 第 1 步（弹窗出现 2.5 秒后）：选第一个能选的——
  //   商店：第一个买得起的；老虎机：转一次；其它卡片弹窗（遗物、百变怪、多边兽、道场、契约…）：第一张能点的卡。
  //   催眠貘不选（选了会忘掉招式）。
  // 第 2 步（再过 2.5 秒还开着）：点退出按钮（完成 / 离开 / 现在不要）。只关脚本自己互动打开的弹窗，你自己打开的不关。
  function handleModal(run, now) {
    const m = document.querySelector('.modal');  // 游戏所有弹窗都用 .modal 外壳
    if (state.modalEl && state.modalEl !== m && state.modalOurs) state.oursGoneAt = now; // 脚本打开的弹窗刚消失（商店买完会马上换一个新的）
    if (!m || !run || run.state === 'over' || m.classList.contains('sm-modal') || !checkAllowed(run)[0]) { // 排名检测
      state.modalEl = m || null; if (!m) state.modalOurs = false; return;
    }
    if (m.querySelector('.card.offer')) return;  // 升级弹窗交给 levelUp()
    if (m.querySelector('.pz-end')) return;      // 暂停菜单：永远不碰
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
      if (now - state.dojoAt < 500) return;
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
    //   showShop → .modal.shop-modal：.cards button.card 商品（.price.ok / .sold / .no）、.shop-all「Comprar todo」、
    //   .shop-reroll「Renovar surtido」、.shop-exit；run 上方法（混淆名每版会变，用 shopApi 动态找）：
    //   mxvoz5gb: $h618va(item) 买一件、$t59oki() 刷新货架、$1t3n2lq() 当前刷新价；
    //   mxua1qy7 旧名: $10ygivh / $1ajgrm3 / $mw83g。
    //   策略：autoMeowth 开时，金币 > meowthGold（默认 1 万）才去互动（objectWeight）。到店后：
    //     金币 > meowthAllGold（默认 5 万）→ 触发「全部购买」+ 刷新循环：每轮买光当前货架买得起的物品，
    //     不够刷新或买不到任何物品就停，最后离开商店（恢复对局）；
    //     未达全部购买阈值 → 交给通用弹窗逻辑（只买第一个买得起的再离开）。
    if (m.classList.contains('shop-modal')) {
      const api = shopApi(run);
      const buyFn = api.buy, rerollFn = api.reroll, rerollCostFn = api.cost;
      if (state.shopEl !== m) {
        state.shopEl = m; state.shopAt = now; state.shopDone = null;
        state.shopOurs = !!(state.session && state.session.kind === 'meowth' && now - state.session.start < 5000);
        const wantAll = state.shopOurs && cfg.useNpc && cfg.autoMeowth && (run?.gold || 0) > (cfg.meowthAllGold ?? 50000);
        if (wantAll && !(buyFn && rerollFn && rerollCostFn)) log('喵喵商店：未找到购买/刷新方法（游戏可能更新了），本次不全部购买');
        state.shopAll = wantAll &&
          typeof buyFn === 'function' && typeof rerollFn === 'function' && typeof rerollCostFn === 'function';
      }
      if (state.shopDone === m) return;
      if (state.shopAll) {
        if (now - state.shopAt < 500) return;                    // 等弹窗渲染稳定
        state.shopAll = false;                                    // 这次商店只跑一轮循环
        state.shopDone = m;
        const startGold = run.gold || 0;
        let bought = 0, rerolls = 0, guard = 0;
        try {
          while (guard++ < 300) {
            let n = 0;
            for (const it of run.shop?.stock || []) {            // 购买当前货架上所有买得起且拿得下的物品（全部购买）
              if (!it || it.sold || (run.gold || 0) < (it.price || 0)) continue;
              let ok = false;
              try { ok = buyFn.call(run, it); } catch {}
              if (ok) { n++; bought++; }
            }
            if (!n) break;                                        // 买不到任何物品（金币不够或已满）→ 停
            let cost = Infinity;
            try { cost = rerollCostFn.call(run); } catch {}
            if (!((run.gold || 0) >= cost)) break;                // 金币不够刷新货架 → 停
            let ok = false;
            try { ok = !!rerollFn.call(run); } catch {}
            if (!ok) break;
            rerolls++;
          }
        } catch {}
        log(`喵喵商店：全部购买 ${bought} 件、刷新 ${rerolls} 次，花 ${startGold - (run.gold || 0)} ₽（剩 ${Math.floor(run.gold || 0)} ₽）`);
        m.querySelector('.shop-exit')?.click();                   // 离开商店，恢复对局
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
    // ===== 维生素进化（nv 弹窗，build mxua1qy7 源码实证）=====
    //   两种维生素都满级时 askVitEvo → dM 弹窗：标题「Evolución de vitaminas / Vitamin evolution / 维生素进化」，
    //   2 张 .nv-card：第 1 张「进化」(yes，获得合成效果)，第 2 张「Ahora no / 以后再说」(no，本局不再询问)，无取消按钮。
    //   按开关 autoVitEvo：默认选第 1 张。
    const nvIsVitEvo = nvCards.length > 0 && (
      /维生素进化|Evolución de vitaminas|Vitamin evolution/i.test(nvTitle) ||
      (nvCards.length === 2 && !nvHasCancel &&
        nvCards.some((c) => /本局内不会再询问|No volverá a preguntarse|won't be asked again/i.test(nvCardText(c))))
    );
    if (nvIsVitEvo) {
      if (!cfg.autoVitEvo) return;                                               // 开关关掉：不碰这个弹窗
      if (state.modalEl !== m) { state.modalEl = m; state.modalSeen = now; return; }  // 等渲染稳定
      if (now - state.modalSeen < 700) return;
      if (state.vitEvoPicked === m) return;                                      // 已经点过，等它关
      const pick = nvCards.find((c) => !c.classList.contains('off'));
      state.vitEvoPicked = m;
      if (pick) { pick.click(); log('维生素进化：自动选第 1 个（进化）'); }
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
      if (now - state.modalSeen < 700) return;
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
      if (now - state.modalSeen < 700) return;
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
      if (now - state.modalSeen < 700) return;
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
      if (now - state.modalSeen < 700) return;
      const picked = nvStyle ? state.stylePicked : nvTera ? state.teraPicked : nvVariant ? state.variantPicked : state.routePicked;
      if (picked === m) return;                                                // 已经点过，等它关
      if (nvStyle) state.stylePicked = m; else if (nvTera) state.teraPicked = m; else if (nvVariant) state.variantPicked = m; else state.routePicked = m;
      const pickCard = nvRoute ? nvCards.find((c) => !c.classList.contains('off')) : nvCards[0]; // 路线之径跳过不可选项
      if (!pickCard) return;
      pickCard.click();
      log(nvStyle ? '招式风格：自动选第一个（敏捷风格）' : nvTera ? '太晶水晶：自动选第一个属性' : nvVariant ? '招式变体：自动选第一个变体' : '路线之径：自动选第 1 个');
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
      if (now - state.relicAt < 450) return;                                   // 等渲染稳定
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
    if (take) {
      if (cfg.autoItem && state.modalEl !== m) { state.modalEl = m; setTimeout(() => { if (take.isConnected) { take.click(); log('拿取道具'); } }, 400); }
      return;
    }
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
        if (now - state.modalSeen < 700) return;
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
      const rows = [...m.querySelectorAll('.bm-row:not(.off)')];  // 所有“已经可以融合”的组合
      const isMissingNo = () => /missings*no/i.test(m.querySelector('.bm-detail')?.textContent || ''); // 融合结果是 MissingNo. → 不要
      const close = (why) => { [...m.querySelectorAll('button.btn.ghost')].pop()?.click(); log(why); };
      if (!rows.length) {
        // 全满级但融合机没有任何可融合组合（例如被排掉的强化/天气招式、只剩已融合/已合并招式等）：
        // 记下这套招式指纹，本赛季这套招式不再反复来 Bill（招式变化/升级后指纹变了才会再试）。
        state.billSkipSig = state.run ? moveSig(state.run) : null;
        close('融合机：当前招式没有可融合组合，不再尝试');
        return;
      }
      const tryRow = (k) => {                    // 一个一个试：选中组合 → 切「融合」页签 → 看结果是不是 MissingNo. → 不是就融合
        if (!m.isConnected) return;
        if (k >= rows.length) {
          state.billSkipSig = state.run ? moveSig(state.run) : null;
          close('融合机：没有可用的新融合（MissingNo./已拥有），不再尝试');
          return;
        }
        rows[k].click();
        setTimeout(() => {
          if (!m.isConnected) return;
          const tabs = [...m.querySelectorAll('.bm-tab')];
          const fuseTab = tabs.find((b) => /Fusionar|Fuse|融合/i.test(b.textContent || '')) || tabs[0];
          if (!fuseTab || fuseTab.disabled) { tryRow(k + 1); return; }  // 只能合并/已拥有这个融合 → 不点合并，试下一组
          fuseTab.click();                        // 明确切到「融合」页签（不是“合并/Unir”）
          setTimeout(() => {
            if (!m.isConnected) return;
            if (isMissingNo()) { tryRow(k + 1); return; }
            const go = m.querySelector('.bm-go');
            if (go && !go.disabled) { go.click(); log('融合招式'); }
            else tryRow(k + 1);
          }, 400);
        }, 400);
      };
      tryRow(0);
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
    if (state.modalStep === 0 && age > 2500) {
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
      const cards = [...m.querySelectorAll('.cards button.card')].filter(visible);
      const fossil = ours && ses.kind === 'fossil' && cards.length >= 2;              // 化石（翼龙）：选第二个选项
      // ===== 2026-12-04 修复：圣地两个弹窗卡片顺序相反，不能无脑选第二张 =====
      // 用户口径：打完 boss 后"点离开/结束"，绝不进加时赛（加时=无限刷怪，收益低又拖时间，还会卡循环）。
      // 0.11.1 源码实证（main-w9TWcdXP）：
      //   showLeaveSanctuary 标题"不进行加时赛就结束吗？"  cards[0]=ot(开始加时) cards[1]=leave(结束对局) → 选 cards[1]
      //   showSanctuaryPath  标题"圣坛传送门"              cards[0]=sanct(圣地/打传说) cards[1]=direct(直接加时) → 选 cards[0]
      // 旧代码无脑选 pathCards[1]，在 showSanctuaryPath 上正好选到"直接加时赛"→ 卡循环。
      // 改为按标题区分两个弹窗，各自选正确的那张；标题读不到时按卡片文字兜底。
      const pathCards = cards.filter((c) => c.className.includes('path'));
      const isSanctuaryChoice = pathCards.length === 2;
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
      const card = isShop ? ok?.closest('button.card')
        : fossil ? cards[1]
        : isSanctuaryChoice ? pathCards[sanctPick]
        : cards[0];
      if (card) {
        card.click();
        log(isShop ? '商店买一样' : fossil ? '化石选第二个' : isSanctuaryChoice ? `圣地选择：选第${sanctPick + 1}张（避开加时赛）` : '弹窗选第一个');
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

  // ==================== 看门狗 ====================
  // 重开这一局：和暂停菜单里点“重新开始”一样（run.ui 就是游戏的 HUD）。60 秒内最多一次。
  function restartRun(run, why) {
    const now = performance.now();
    if (!cfg.watchdog || now - (state.wdLast || 0) < 60000 || !checkAllowed(run)[0]) return; // 排名检测
    state.wdLast = now; state.wdRestarts = (state.wdRestarts || 0) + 1;
    log(`看门狗：${why}，重开这一局`);
    try { // 先尽量关掉挡着的弹窗（带 ₽ 的是“卖掉换钱”，不点）
      const b = document.querySelector('.modal .shop-exit') || [...document.querySelectorAll('.modal .actions button.btn.ghost')].find((x) => !/₽/.test(x.textContent));
      b?.click();
    } catch {}
    setTimeout(() => { try { run.ui?.onRestart?.(); } catch {} }, 500);
  }
  // 弹窗卡住：对局停在某个弹窗（不是你按的暂停菜单）超过 watchMin 分钟 → 重开
  function watchModal(run, now) {
    const m = document.querySelector('.modal');
    const stuckModal = run && run.state !== 'play' && run.state !== 'over' && !run.__pbDisposed && m && !m.querySelector('.pz-end') && !m.classList.contains('sm-modal');
    if (!stuckModal) { state.wdModalSince = 0; return; }
    if (!state.wdModalSince) state.wdModalSince = now;
    else if (now - state.wdModalSince > cfg.watchMin * 60000) { state.wdModalSince = 0; restartRun(run, `弹窗卡了 ${cfg.watchMin} 分钟`); }
  }

  // ==================== 定时检查：卡住的弹窗、自动下一局 ====================
  every(() => {
    try {
      const run = state.run, now = performance.now();
      handleModal(run, now);                     // 其它弹窗：用最简单的方式处理
      if (run) {                                 // 精灵球抓到了没有：这一局“已抓到”的数量变多 = 抓到了
        const n = (run.stats?.captured?.length || 0) + (run.stats?.shinies?.length || 0);
        const cs = run.capture?.state, thrownOk = state.capWas === 'throwing' && cs === 'done'; // 扔出去的球 → done = 抓到（逃跑是从别的状态变 done）
        state.capWas = cs;
        if (state.catchRun !== run) { state.catchRun = run; state.catchCount = n; }   // 新的一局：记下起始数量
        else if (n > state.catchCount || thrownOk) {   // 已经在联盟里的宝可梦再抓到不会记数，所以两种判断都用
          state.catchCount = n; state.caughtN = (state.caughtN || 0) + 1; log('抓到了！');
          if (cfg.restartOnCatch && !state.catchAt) state.catchAt = now;             // 5 秒后自动重开
        }
      }
      if (state.catchAt && now - state.catchAt > 5000) {                // 抓到 5 秒后：重开这一局
        state.catchAt = 0;
        if (cfg.restartOnCatch && run && checkAllowed(run)[0]) {       // 排名检测
          log('抓到宝可梦，自动重开这一局'); state.catchRestarts = (state.catchRestarts || 0) + 1;
          try { const b = document.querySelector('.modal .shop-exit') || [...document.querySelectorAll('.modal .actions button.btn.ghost')].find((x) => !/₽/.test(x.textContent)); b?.click(); } catch {}
          setTimeout(() => { try { run.ui?.onRestart?.(); } catch {} }, 500);
        }
      }
      watchModal(run, now);                      // 看门狗：弹窗卡太久就重开

      // 2026-12-04：主菜单自动开局。崩溃/重建后页面停在主菜单，没有 run → frame 不会被调用，
      //   state.run 一直为空。这里用独立定时器检测菜单按钮，按 开始游戏→经典模式→选初始宝可梦→出发
      //   顺序点进游戏（经典模式=自由不计排名，符合挂机刷日常）。每步 800ms 节流防连点。
      if (!run && cfg.autoRestart && !state.restartTimer && now - (state.autoStartAt || 0) > 800) {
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
      if (now - state.restartAt < 20000) {
        const btns = document.querySelectorAll('.season-modal .cl-mbtns button'); // 顺序：取消 / 离线游玩 / 重试
        if (btns.length === 3) { btns[1].click(); log('离线游玩'); state.restartAt = 0; }
      }
      if (!cfg.autoRestart || !run || run.state !== 'over' || state.restartTimer) return;
      if (!state.runAllowed) return;             // 刚结束的这局不允许（排名局等）→ 不自动开下一局
      const again = document.querySelector('.sm-modal button.btn.green.big'); // 结算界面的“再来一局”
      if (!again) return;
      if (cfg.maxRuns > 0 && state.runsDone >= cfg.maxRuns) { cfg.autoRestart = false; save(); log('已达局数上限，停止'); return; }
      state.runsDone++;
      state.totalKills += run.stats?.kills || 0;
      log(`第 ${state.runsDone} 局结束，${cfg.restartDelay} 秒后开始下一局`);
      state.restartTimer = setTimeout(() => {
        state.restartTimer = null;
        const btn = document.querySelector('.sm-modal button.btn.green.big');
        if (cfg.autoRestart && btn) { state.restartAt = performance.now(); state.run = null; btn.click(); }
      }, cfg.restartDelay * 1000);
    } catch {}
  }, 500);

  // ==================== 面板 UI ====================
  const TOGGLES = [                              // [分区, [[设置名, 显示文字, 快捷键], …]]
    ['总开关', [['enabled', 'F8：挂起 / 恢复整个 bot（自动化全停，局面保持）', 'F8'], ['logPanel', '独立日志面板：显示 / 隐藏（半透明，可拖动位置/大小）']]],
    ['移动', [['autoMove', '自动走位 + 收集'], ['autoDodge', '被包围时滑铲'], ['autoJump', '自动跳跃（防卡墙）', 'F6']]],
    ['优先收集', [['getMeta', '局外资源（Bonk、线索）'], ['getMons', '捕捉虚弱的精灵'], ['autoReleaseAlly', '队伍已满时：自动放生新头目 / 自动关满员换人弹窗（不扔友友球）'], ['freeCage', '解救笼中精灵（花钱）'],
      ['openFree', '免费精灵球'], ['getLoot', '金币 / 道具 / 经验'], ['openPaid', '付费精灵球（钱够时）']]],
    ['互动', [['useMisc', 'Magnemite / 浆果 / 岩石 / 祭坛'], ['autoTablet', '未知图腾石板：主动拾取（4 块开密室）'], ['autoPorygon', '多边兽：主动交互（交换道具）'], ['risky', '诅咒/耿鬼/钻角犀兽（变难换奖励）'],
      ['useNpc', '商店/老虎机/百变怪/道场等（道场 >100 级选最高带+拾取范围）'], ['autoMeowth', '喵喵商店自动购物（超阈值才去；超全买阈值全部购买+刷新）'], ['rifts', '裂隙自动化（开缝 / 按 E 查看 / 弃牌卡开场 / 提前叫波次）'], ['bossAt3', '剩 3 分钟召唤首领'], ['portal', '有传送门就进']]],
    ['战斗', [['fight', '打怪升级优先（靠近绕着打）'], ['autoUlt', '自动终极技 (R)，怪多再放'], ['autoForm', '极巨化 (F)：boss 战有充能就用'], ['autoOrb', '战斗宝珠自动使用（沉眠/石化/爆裂/治愈）'], ['ultDive', '大招好了冲进怪群放，放完跑开'], ['clearMob', '怪多时优先清怪（外圈绕打）'], ['hunt', '主动击杀：捕捉目标/闪光/宝藏/精英/首领']]],
    ['保命', [['flee', '残血时逃跑 + 找回血']]],
    ['选择', [['autoPick', '自动选升级卡', 'F9'], ['autoStyle', '招式风格（精神利刃等）自动选第一个'], ['autoTera', '太晶水晶：主动前往交互，自动选第一个（太晶属性）'], ['autoVariant', '招式满级变体自动选第一个'], ['autoVitEvo', '维生素进化：默认选第 1 个（进化）'], ['autoRoute', '路线之径（守护者后）自动选第 1 个'], ['autoMerchant', '神秘商人：优先选高品质道具（传说 > 史诗）'], ['autoSlowpoke', '井边的呆呆兽：默认选第 1 个，不可选则选第 2 个'], ['autoDelibird', '信使鸟的快递：主动前往并打开礼物（宝珠/金币）'], ['autoRelic', '裂隙遗物自动选（高品质/收藏，满了换最低）'], ['usePlan', '方案里的卡/道具最优先'], ['autoReroll', '三张都是垃圾卡时重抽'], ['autoBanish', '总出现的垃圾卡放逐'], ['autoItem', '精灵球里的东西自动选'], ['autoBless', '祝福自动选'], ['autoModal', '其它弹窗自动选/关闭']]],
    ['刷局', [['autoRestart', '结束后自动下一局', 'F10'], ['watchdog', '看门狗：卡死时自动重开'], ['restartOnCatch', '精灵球抓到宝可梦后自动重开']]],
  ];
  const KIND_CN = { candy: '神奇糖果', chestkey: '宝箱钥匙', coin: '金币', xp: '经验', heal: '回血', magnet: '磁铁', bomb: '炸弹', repel: '喷雾',
    bonk: 'Bonk', freechest: '超级球', chest: '精灵球', cage: '笼中精灵', berry: '浆果', rock: '岩石', snorlax: '卡比兽', altar: '祭坛',
    challenge: '挑战祭坛', boss: '召唤首领', shrine: '召唤首领', portal: '传送门', cursed: '诅咒祭坛', cursedchest: '诅咒球', greed: '耿鬼祭坛', rhydon: '钻角犀兽',
    meowth: '喵喵商店', slots: '老虎机', ditto: '百变怪', hypno: '催眠貘', porygon: '多边兽', dojo: '道场', nest: '巢穴', bill: 'Bill', fossil: '化石', nv: '遭遇事件' };
  const cn = (k) => KIND_CN[k] || (k?.startsWith('tm-') ? '招式学习器' : k);

  function panel() {
    if (document.getElementById('pb-bot')) return;
    const el = document.createElement('div');
    el.id = 'pb-bot';
    // 样式：深色半透明卡片，分区标题，开关做成小拨杆；.on 绿 = 运行，.off 红 = 暂停
    el.innerHTML = `
      <style>
        #pb-bot{position:fixed;top:12px;right:12px;z-index:2147483647;width:260px;max-height:calc(100vh - 24px);overflow:auto;
          background:rgba(18,20,28,.92);color:#e8eaf2;font:12.5px/1.45 system-ui,"Microsoft YaHei",sans-serif;border-radius:10px;
          box-shadow:0 6px 24px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.08);user-select:none}
        #pb-bot .hd{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:move;background:rgba(255,255,255,.04);border-radius:10px 10px 0 0}
        #pb-bot .hd b{flex:1;font-size:13px}
        #pb-bot .hd button{background:none;border:0;color:#aab;font-size:15px;cursor:pointer;padding:0 4px}
        #pb-bot .st{margin:8px 10px 2px;padding:4px 8px;border-radius:6px;font-weight:600;text-align:center}
        #pb-bot .on{background:#1d5e36;color:#c9f7d8}#pb-bot .off{background:#6b2525;color:#ffd6d6}
        #pb-bot .tg{margin:2px 10px 4px;font-size:11.5px;color:#9aa1b8;text-align:center;min-height:16px}
        #pb-bot .sec{padding:4px 10px 6px;border-top:1px solid rgba(255,255,255,.06)}
        #pb-bot .sec h4{margin:4px 0 2px;font-size:11px;letter-spacing:.08em;color:#8f96b0;font-weight:600}
        #pb-bot .row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 0;cursor:pointer}
        #pb-bot .row kbd{font:10px monospace;color:#8f96b0;border:1px solid #444a5e;border-radius:3px;padding:0 3px;margin-left:4px}
        #pb-bot .sw{position:relative;width:30px;height:16px;border-radius:8px;background:#3a3f52;flex:none;transition:background .15s}
        #pb-bot .sw::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#cfd3e0;transition:left .15s}
        #pb-bot .sw.y{background:#2f9e5a}#pb-bot .sw.y::after{left:16px;background:#fff}
        #pb-bot select,#pb-bot input[type=number]{background:#262a39;color:#e8eaf2;border:1px solid #444a5e;border-radius:4px;padding:1px 4px;font:inherit}
        #pb-bot input[type=number]{width:52px}
        #pb-bot .stats{display:grid;grid-template-columns:1fr 1fr;gap:2px 10px}
        #pb-bot .stats span{color:#8f96b0}#pb-bot .stats b{float:right;color:#fff;font-weight:600}
        #pb-bot .log{font-size:11px;color:#9aa1b8;white-space:pre-line;min-height:14px}
        #pb-bot.min .body{display:none}
      </style>
      <div class="hd"><b>PokéBonk 辅助</b><button id="pb-hide" title="隐藏主面板（F4 显示/隐藏）">×</button><button id="pb-min" title="折叠 (F7)">–</button></div>
      <div class="st off" id="pb-st">等待对局开始…</div>
      <div class="tg" id="pb-tg"></div>
      <div class="body">
        <div id="pb-toggles"></div>
        <div class="sec"><h4>策略</h4>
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
          <label class="row">升级卡优先 <select id="pb-pref">
            <option value="farm">刷奖励（稀有+经验/金钱）</option><option value="rarity">只看稀有度</option>
            <option value="moves">招式优先</option><option value="stats">属性优先</option></select></label>
          <label class="row">下一局前等待（秒）<input type="number" id="pb-delay" min="0" max="60"></label>
          <label class="row">最多刷几局（0=不限）<input type="number" id="pb-max" min="0" max="999"></label>
          <label class="row">喵喵互动金币阈值 <input type="number" id="pb-mgold" min="0" max="99999999" step="1000"></label>
          <label class="row">喵喵全部购买阈值 <input type="number" id="pb-mall" min="0" max="99999999" step="1000"></label>
        </div>
        <div class="sec"><h4>统计</h4><div class="stats" id="pb-stats"></div></div>
        <div class="sec"><h4>记录</h4><div class="log" id="pb-log"></div></div>
        <div class="sec" style="color:#8f96b0;font-size:11px">WASD/方向键随时手动接管 · 排名局/合作/对战自动暂停 · F4 隐藏/显示主面板</div>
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
        #pb-logwin.locked{background:transparent;border-color:transparent;box-shadow:none;backdrop-filter:none;pointer-events:none}
        #pb-logwin.locked .lwlock{pointer-events:auto}
        #pb-logwin.locked .lwh{background:transparent;cursor:default}
        #pb-logwin.locked .lwh small{display:none}
        #pb-logwin.locked .rs{display:none}
        #pb-logwin.locked .logbody{text-shadow:0 1px 2px rgba(0,0,0,.9),0 0 3px rgba(0,0,0,.7);scrollbar-width:none}
        #pb-logwin.locked .logbody::-webkit-scrollbar{width:0;height:0;display:none}
        #pb-logwin .logbody{flex:1;min-height:0;overflow:auto;padding:5px 8px;white-space:pre-wrap;word-break:break-all;color:#cfd4e2;user-select:text}
        #pb-logwin .logbody::-webkit-scrollbar{width:6px;height:6px}
        #pb-logwin .logbody::-webkit-scrollbar-thumb{background:rgba(255,255,255,.22);border-radius:3px}
        #pb-logwin .rs{position:absolute;right:0;bottom:0;width:14px;height:14px;cursor:nwse-resize;touch-action:none;
          background:linear-gradient(135deg,transparent 0 55%,rgba(255,255,255,.35) 55% 62%,transparent 62% 70%,rgba(255,255,255,.35) 70% 77%,transparent 77%)}
      </style>
      <div class="lwh" title="拖动标题栏移动；拖右下角调整大小"><span class="lwtools"><button class="lwlock" type="button" title="锁定：禁止拖动/缩放并把背景变为完全透明">锁定</button><span>游戏日志</span></span><small>可拖动/缩放</small></div>
      <div class="logbody" id="pb-logwin-body"></div>
      <div class="rs" title="拖动调整大小"></div>`;
    document.documentElement.appendChild(logWin);
    logBody = logWin.querySelector('#pb-logwin-body');
    const logLockBtn = logWin.querySelector('.lwlock');
    logLockBtn.onclick = () => { cfg.logLocked = !cfg.logLocked; save(); sync(); }; // 锁定/解锁：禁止拖动缩放 + 背景完全透明
    placeLog();
    addEventListener('resize', placeLog);
    { // 拖动标题栏移动日志面板，位置会记住；锁定时禁止拖动
      const lh = logWin.querySelector('.lwh');
      lh.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('.lwlock') || cfg.logLocked) return;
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

    const sws = {};                              // 设置名 → 拨杆元素
    for (const [title, items] of TOGGLES) {      // 生成各分区的开关
      const sec = document.createElement('div'); sec.className = 'sec';
      sec.innerHTML = `<h4>${title}</h4>`;
      for (const [key, label, hot] of items) {
        const row = document.createElement('div'); row.className = 'row';
        row.innerHTML = `<span>${label}${hot ? `<kbd>${hot}</kbd>` : ''}</span><i class="sw"></i>`;
        row.onclick = () => { cfg[key] = !cfg[key]; save(); sync(); };  // 点一下切换并保存
        sws[key] = row.querySelector('.sw');
        sec.appendChild(row);
      }
      $('pb-toggles').appendChild(sec);
    }
    const pref = $('pb-pref'), delay = $('pb-delay'), max = $('pb-max'), jump = $('pb-jump');
    jump.onchange = () => { cfg.jumpMode = jump.value; save(); };   // 切换跳跃方式
    const ult = $('pb-ult');
    ult.onchange = () => { cfg.ultMin = Math.max(1, Math.min(60, Math.floor(+ult.value || 12))); save(); sync(); }; // 终极技门槛
    const num = (id, key, lo, hi, def) => { const e = $(id); e.onchange = () => { const v = Math.floor(+e.value); cfg[key] = Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : def; save(); sync(); }; return e; };
    const fleeIn = num('pb-flee', 'fleeHp', 5, 90, 30), krIn = num('pb-kr', 'keepReroll', 0, 20, 0),
      kbIn = num('pb-kb', 'keepBanish', 0, 20, 1), sealIn = num('pb-sealn', 'sealCount', 0, 3, 0),
      wdIn = num('pb-wd', 'watchMin', 1, 30, 2), xpIn = num('pb-xpw', 'xpW', 0, 10, 2), fwIn = num('pb-fw', 'fightW', 0, 10, 3), clrIn = num('pb-clr', 'clearMin', 5, 200, 30), iabIn = num('pb-iab', 'iaBoost', 1, 5, 2),
      mgIn = num('pb-mgold', 'meowthGold', 0, 99999999, 10000), maIn = num('pb-mall', 'meowthAllGold', 0, 99999999, 50000);
    fwIn.addEventListener('change', () => { cfg.fightWSet = true; save(); });
    xpIn.addEventListener('change', () => { cfg.xpWSet = true; save(); });   // 记住是自己改过的 // 数字设置：超出范围自动夹回去
    function sync() {                            // 把设置同步到界面
      for (const k in sws) sws[k].classList.toggle('y', !!cfg[k]);
      pref.value = cfg.prefer; delay.value = cfg.restartDelay; max.value = cfg.maxRuns; jump.value = cfg.jumpMode; ult.value = cfg.ultMin;
      fleeIn.value = cfg.fleeHp; krIn.value = cfg.keepReroll; kbIn.value = cfg.keepBanish; sealIn.value = Math.max(0, Math.min(3, Math.floor(+cfg.sealCount || 0))); wdIn.value = cfg.watchMin; xpIn.value = cfg.xpW; fwIn.value = cfg.fightW; clrIn.value = cfg.clearMin; iabIn.value = cfg.iaBoost;
      mgIn.value = cfg.meowthGold ?? 10000; maIn.value = cfg.meowthAllGold ?? 50000;
      if (logWin) {
        if (cfg.logPanel) { logWin.style.display = ''; placeLog(); } else logWin.style.display = 'none';
        logWin.classList.toggle('locked', !!cfg.logLocked);
        logLockBtn.textContent = cfg.logLocked ? '解锁' : '锁定';
        logLockBtn.classList.toggle('on', !!cfg.logLocked);
        logLockBtn.title = cfg.logLocked ? '已锁定：背景完全透明，禁止拖动/缩放（点此解锁）' : '锁定：禁止拖动/缩放并把背景变为完全透明';
        logWin.querySelector('.lwh').title = cfg.logLocked ? '已锁定（禁止拖动）；点「解锁」恢复' : '拖动标题栏移动；拖右下角调整大小';
      }
      el.classList.toggle('min', cfg.collapsed);
      el.style.display = cfg.panelHidden ? 'none' : '';
      $('pb-min').textContent = cfg.collapsed ? '+' : '–';
    }
    sync();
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
    };
    addEventListener('keydown', onKey8, true); keyHandlers.push(onKey8);

    // 每 0.3 秒刷新状态栏、当前目标、统计和记录
    every(() => {
      const st = $('pb-st'), run = state.run;
      // 游戏开着弹窗（选道具、升级、商店）或暂停时不会调用每帧函数，所以不能只看“最近有没有帧”：
      // 对局对象还在、没结束，并且（1.5 秒内有帧 / 不是“进行中”状态 / 屏幕上有弹窗）都算在对局中
      const fresh = performance.now() - state.lastFrame < 1500;
      const inRun = !!run && run.state !== 'over' && !run.__pbDisposed && (fresh || run.state !== 'play' || !!document.querySelector('.modal'));
      const busy = inRun && !fresh;              // 对局中但游戏停着（选择中 / 暂停）
      st.textContent = state.restartTimer ? '准备下一局…' : inRun ? state.reason + (busy ? '（选择中）' : '') : '不在对局中';
      st.className = 'st ' + ((inRun && state.allowed) || state.restartTimer ? 'on' : 'off');
      $('pb-tg').textContent = inRun && state.allowed && state.target ? '正在去拿：' + cn(state.target) : '';
      const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const left = run && !run.endless && !run.tower && !run.expedition ? fmt(Math.max(0, 600 - (run.stageTime || 0))) : '-';
      const cell = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
      $('pb-stats').innerHTML =
        cell('本局时间', run ? fmt(run.time || 0) : '-') + cell('区域剩余', left) +
        cell('等级', run?.player?.level ?? '-') + cell('金钱', run ? Math.floor(run.gold || 0) : '-') +
        cell('击杀', run?.stats?.kills ?? '-') + cell('已刷局数', state.runsDone) + cell('累计击杀', state.totalKills);
      $('pb-log').textContent = state.log.slice(0, 6).join('\n');
      if (logBody) {
        const txt = state.log.join('\n') || '（暂无记录）';
        if (logBody.textContent !== txt) logBody.textContent = txt;
      }
    }, 300);
  }

  function stop() {                              // 停掉这个版本：清定时器、热键、面板（热更新用）
    timers.forEach(clearInterval); keyHandlers.forEach((h) => removeEventListener('keydown', h, true));
    if (state.restartTimer) clearTimeout(state.restartTimer);
    document.getElementById('pb-bot')?.remove();
    document.getElementById('pb-logwin')?.remove();
  }
  window.__pbBot = { frame, levelUp, itemChoice, blessing, cfg, state, stop }; // 给启动器的条件断点调用
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', panel); else panel(); // 页面加载完再画面板
})();
