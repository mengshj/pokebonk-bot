// 开发调试命令行：通过 launcher.mjs 的本地调试接口（默认 http://127.0.0.1:9334）实时查看/调试运行中的 bot。
// 用法（先运行 node launcher.mjs）：
//   node debug.mjs status                 打印一次当前状态概览
//   node debug.mjs watch [ms]             每秒刷新（默认 1000ms；--no-clear 不清屏）
//   node debug.mjs trace on|off           开启/关闭 steer 候选评分记录（开启后 status 显示候选）
//   node debug.mjs steer                  只看最近一次目标选择（候选/最佳/路径）
//   node debug.mjs logs [main|nav|all] [n] [-f]   查看日志；-f 持续跟踪新日志
//   node debug.mjs eval "<表达式>"         在游戏页面执行 JS 表达式（可访问 window.__pbBot）
//   node debug.mjs reload                 热重载 bot.js（改完 bot.js 不用重启游戏/启动器）
//   node debug.mjs record [秒] [间隔ms] [file]    定时采样状态+日志写入 JSON 文件
//   node debug.mjs dump [file]            把状态+日志保存为 JSON 文件（默认 debug-<时间>.json）
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = process.env.PB_DEBUG_PORT || 9334;
const BASE = (process.env.PB_DEBUG_URL || `http://127.0.0.1:${PORT}`).replace(/\/$/, '');
const argv = process.argv.slice(2);
const cmd = (argv[0] || 'status').toLowerCase();
const args = argv.slice(1);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, opts) {
  let res;
  try { res = await fetch(BASE + path, opts); }
  catch (e) { throw new Error(`连不上调试接口 ${BASE}（请先运行 node launcher.mjs）：${e.message}`); }
  const txt = await res.text();
  let data; try { data = JSON.parse(txt); } catch { data = txt; }
  if (!res.ok) throw new Error(typeof data === 'string' ? data : (data?.error || `HTTP ${res.status}`));
  return data;
}
const apiStatus = () => api('/api/status');
const apiLogs = (n = 80) => api('/api/logs?n=' + n);

function fmtStatus(d) {
  if (!d || d.error) return `未就绪：${d?.error || '无响应'}`;
  const b = d.bot || {}, dg = d.diag || {}, r = d.run, p = d.player, en = d.enemies, nv = d.nav || {}, hk = d.hooks;
  const L = [];
  L.push(`[${new Date().toLocaleTimeString()}] ${b.enabled ? (b.allowed ? '运行中' : '暂停') : '总开关关闭'} · ${b.reason || '-'} · 目标：${b.target || '-'} · 距上帧：${b.lastFrameAgeMs ?? '-'}ms${b.devTrace ? ' · Trace开' : ''}`);
  L.push(`诊断：${dg.fps ?? '-'} FPS（${dg.frameMs ?? 0}ms / 峰 ${dg.frameMax ?? 0}）· steer ${dg.steerMs ?? 0}ms / 峰 ${dg.steerMax ?? 0} · A* ${dg.astar?.calls ?? 0}次 ${dg.astar?.ms ?? 0}ms 失败 ${dg.astar?.fails ?? 0}（预算 ${dg.astar?.budgetFails ?? 0}）单次峰 ${dg.astar?.maxMs ?? 0}ms${hk ? ` · 挂钩 ${Object.values(hk).filter(Boolean).length}/${Object.keys(hk).length}` : ''}`);
  const ltb = dg.longTaskBy ? Object.entries(dg.longTaskBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ') : '';
  L.push(`开销：弹窗 ${dg.modalMs ?? 0}ms / 峰 ${dg.modalMax ?? 0} · 面板 ${dg.tickMs ?? 0}ms / 峰 ${dg.tickMax ?? 0} · 长任务 ${dg.longTasks ?? 0} / 峰 ${dg.longTaskMax ?? 0}ms${dg.longTaskMaxBy ? `(${dg.longTaskMaxBy})` : ''}${ltb ? ` · 归因 ${ltb}` : ''} · 异常 ${d.errors?.count ?? dg.errors ?? 0}`);
  if (d.errors?.last) L.push(`最近异常：${d.errors.last.where} @ ${new Date(d.errors.last.at).toLocaleTimeString()} · ${String(d.errors.last.msg || '').split('\n')[0].slice(0, 160)}`);
  if (r) L.push(`对局：${r.mode} ${r.state} · 区域 ${r.stage} · 时间 ${r.stageTime}s / ${r.time}s · Lv${p?.level ?? '-'} · HP ${p?.hp ?? '-'}/${p?.maxHp ?? '-'} · 金 ${r.gold} · 击杀 ${r.kills ?? '-'} · Boss ${r.bossAlive ? '在场' : '无'}`);
  else L.push('对局：未开始 / 不在对局');
  if (p) {
    L.push(`位置：(${p.x}, ${p.z}) · 敌人：${en ? `${en.alive} 只（15m 内 ${en.near}）` : '-'}${d.combat ? ` · danger ${(+d.combat.danger).toFixed(2)} · close ${d.combat.close} · near10 ${d.combat.near10}${d.combat.bossNear ? ' · bossNear' : ''}${d.combat.fleeing ? ' · 逃跑中' : ''}` : ''}${d.dir ? ` · 方向 [${d.dir.join(', ')}]` : ''}`);
  }
  if (d.expedition) {
    const e = d.expedition;
    L.push(`大探险：${e.out ? '撤离中' : e.openExit ? `撤离点剩余 ${e.openExit.left}s` : '无开放撤离点'} · channel ${e.channel}/${e.channelNeed ?? '?'} · 夜 ${e.night ? '是' : '否'}`);
  }
  L.push(`寻路：path ${nv.path ? `${nv.path.wp} 路点 i=${nv.path.i} → (${nv.path.tx}, ${nv.path.tz})` : '无'} · blocked ${nv.blocked ?? '-'} · banned ${nv.banned ?? '-'} · cache ${nv.cache ?? '-'}`);
  if (d.steer) {
    const s = d.steer;
    if (s.best) L.push(`选目标：${s.best.label || '-'} (${s.best.x}, ${s.best.z}) · 代价 ${s.best.cost ?? '-'} · 距离 ${s.best.d ?? '-'} · 原因 ${s.best.reason || '-'}${s.forced ? ` · forced ${s.forced}` : ''}`);
    else L.push(`选目标：无${s.forced ? ` · forced ${s.forced}` : ''}`);
    if (s.candidates?.length) L.push('候选：' + s.candidates.slice(0, 8).map((c) => `${c.label || '?'}@(${c.x},${c.z}) cost=${c.cost ?? c.note ?? '-'} base=${c.base}`).join(' | '));
  }
  if (d.logs?.main?.length) L.push('最近日志：\n  ' + d.logs.main.slice(0, 5).join('\n  '));
  if (d.runStats) {
    const rs = d.runStats;
    L.push(`本局进行中统计：${rs.durationSec}s · 采样 ${rs.samples} · 目标切换 ${rs.targetSwitches}${rs.topTargets?.length ? ' · 主要目标：' + rs.topTargets.map(([k, n]) => `${k} ${Math.round(n * 100 / Math.max(1, rs.samples))}%`).join(' / ') : ''}`);
    if (rs.playMs != null) L.push(`本局时间分布：游玩 ${Math.round((rs.playMs || 0) / 1000)}s · 非操作 ${Math.round((rs.idleMs || 0) / 1000)}s${rs.topIdle?.length ? ' · ' + rs.topIdle.map(([k, s]) => `${k} ${s}s`).join(' / ') : ''}`);
  }
  if (d.lastRunSummary) {
    const rs = d.lastRunSummary;
    L.push(`上局统计（${rs.endReason}）：${rs.durationSec}s · 金币 ${rs.goldDelta >= 0 ? '+' : ''}${rs.goldDelta} · 击杀 +${rs.killDelta} · 等级 +${rs.levelDelta} · 目标切换 ${rs.targetSwitches} · A* ${rs.astarCalls}/失败${rs.astarFails}（预算${rs.astarBudgetFails}）· 异常 ${rs.errors}${rs.topTargets?.length ? ' · 主要目标：' + rs.topTargets.join(' / ') : ''}${rs.topIdle?.length ? ' · 非操作：' + rs.topIdle.join(' / ') : ''}`);
  }
  return L.join('\n');
}

function fmtLogs(l, kind, n) {
  const pick = kind === 'main' ? [['主日志', l.main]] : kind === 'nav' ? [['寻路日志', l.nav]] : [['主日志', l.main], ['寻路日志', l.nav]];
  return pick.map(([title, list]) => `== ${title}（最近 ${Math.min(n, list?.length || 0)} 条）==\n${(list || []).join('\n') || '（空）'}`).join('\n\n');
}

async function cmdLogs() {
  const follow = args.includes('-f') || args.includes('--follow');
  const kind = args.find((a) => ['main', 'nav', 'all'].includes(a)) || 'all';
  const n = Math.max(1, Math.min(80, Math.floor(+args.find((a) => /^\d+$/.test(a)) || 80)));
  if (!follow) { console.log(fmtLogs(await apiLogs(n), kind, n)); return; }
  let last = null;
  while (true) {
    let l;
    try { l = await apiLogs(n); } catch (e) { console.error(e.message); await sleep(1000); continue; }
    if (last === null) {
      console.log(fmtLogs(l, kind, n));
      last = { main: l.main?.[0] || '', nav: l.nav?.[0] || '' };
    } else {
      const keys = kind === 'main' ? ['main'] : kind === 'nav' ? ['nav'] : ['main', 'nav'];
      for (const k of keys) {
        const list = l[k] || [];
        if (!list.length) continue;
        if (!last[k]) { if (list[0]) { console.log(list.slice().reverse().join('\n')); last[k] = list[0]; } continue; }
        const idx = list.indexOf(last[k]);
        if (idx < 0) { console.log(`-- [${k} 日志重置] --\n` + list.slice().reverse().join('\n')); last[k] = list[0]; continue; }
        if (idx > 0) { console.log(list.slice(0, idx).reverse().join('\n')); last[k] = list[0]; }
      }
    }
    await sleep(500);
  }
}

async function main() {
  if (cmd === 'status') {
    console.log(fmtStatus(await apiStatus()));
  } else if (cmd === 'watch') {
    const ms = Math.max(200, Math.floor(+args.find((a) => /^\d+$/.test(a)) || 1000));
    const noClear = args.includes('--no-clear');
    for (;;) {
      try {
        const text = fmtStatus(await apiStatus());
        if (!noClear) process.stdout.write('\x1b[2J\x1b[3J\x1b[H');
        console.log(text);
      } catch (e) { console.error(e.message); }
      await sleep(ms);
    }
  } else if (cmd === 'trace') {
    const raw = (args[0] || 'on').toLowerCase();
    const on = ['on', '1', 'true', 'yes'].includes(raw);
    const r = await api('/api/trace?on=' + (on ? 1 : 0));
    if (r.error) throw new Error(r.error);
    console.log('steer 候选记录（devTrace）：' + (r.devTrace ? '已开启（status 会显示候选评分）' : '已关闭'));
  } else if (cmd === 'steer') {
    const d = await apiStatus();
    if (d.error) throw new Error(d.error);
    if (!d.bot?.devTrace) console.log('提示：devTrace 未开启，只显示最近一次选择；运行 `node debug.mjs trace on` 可记录候选评分。');
    console.log(fmtStatus(d));
  } else if (cmd === 'logs') {
    await cmdLogs();
  } else if (cmd === 'eval') {
    const code = args.join(' ');
    if (!code) throw new Error('用法：node debug.mjs eval "<JS 表达式>"');
    const r = await api('/api/eval', { method: 'POST', body: code });
    if (r && r.ok) console.log(typeof r.value === 'string' ? r.value : JSON.stringify(r.value, null, 2));
    else { console.error(r?.error || '执行失败'); process.exitCode = 1; }
  } else if (cmd === 'reload') {
    const r = await api('/api/reload', { method: 'POST' });
    console.log(`已热重载 bot.js（${r.bytes} 字节）`);
  } else if (cmd === 'record') {
    const nums = args.filter((a) => /^\d+$/.test(a)).map(Number);
    const dur = Math.max(1, nums[0] || 10);                 // 采样秒数（默认 10）
    const interval = Math.max(200, nums[1] || 1000);        // 采样间隔（默认 1000ms）
    const fileArg = args.find((a) => /\.json$/i.test(a));
    const file = resolve(fileArg || `debug-record-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    const samples = [], logEvents = [];
    const seen = { main: null, nav: null };
    const endAt = Date.now() + dur * 1000;
    const startedAt = new Date().toISOString();
    let n = 0;
    while (Date.now() < endAt) {
      try {
        const [status, logs] = await Promise.all([apiStatus(), apiLogs(80)]);
        const at = new Date().toISOString();
        samples.push({ at, status });
        for (const k of ['main', 'nav']) {
          const list = logs[k] || [];
          if (seen[k] === null) { seen[k] = list[0] || ''; continue; }
          if (!list.length) continue;
          const idx = list.indexOf(seen[k]);
          if (idx < 0) {
            logEvents.push({ at, tab: k, lines: list.slice().reverse() });
            seen[k] = list[0];
          } else if (idx > 0) {
            logEvents.push({ at, tab: k, lines: list.slice(0, idx).reverse() });
            seen[k] = list[0];
          }
        }
        n++;
        if (process.stdout.isTTY) process.stdout.write(`\r记录中 ${n} 条状态…`);
      } catch (e) {
        console.error('\n采样失败：' + e.message);
      }
      const left = endAt - Date.now();
      if (left > 0) await sleep(Math.min(interval, left));
    }
    if (process.stdout.isTTY) process.stdout.write('\n');
    writeFileSync(file, JSON.stringify({ startedAt, durationSec: dur, intervalMs: interval, samples, logEvents }, null, 2));
    console.log(`已保存 ${samples.length} 条状态、${logEvents.length} 组日志事件：${file}`);
  } else if (cmd === 'dump') {
    const d = await apiStatus();
    const l = await apiLogs(80);
    const file = resolve(args[0] || `debug-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    writeFileSync(file, JSON.stringify({ status: d, logs: l }, null, 2));
    console.log('已保存：' + file);
  } else {
    console.log('用法：node debug.mjs <status|watch [ms]|trace on|off|steer|logs [main|nav|all] [n] [-f]|eval "<js>"|reload|record [s] [ms] [file]|dump [file]>');
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
