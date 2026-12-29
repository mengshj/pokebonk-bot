// 开发调试命令行：通过 launcher.mjs 的本地调试接口（默认 http://127.0.0.1:9334）实时查看/调试运行中的 bot。
// 用法（先运行 node launcher.mjs）：
//   node debug.mjs status                 打印一次当前状态概览
//   node debug.mjs watch [ms]             每秒刷新（默认 1000ms；--no-clear 不清屏）
//   node debug.mjs trace on|off           开启/关闭 steer 候选评分记录（开启后 status 显示候选）
//   node debug.mjs steer                  只看最近一次目标选择（候选/最佳/路径）
//   node debug.mjs logs [main|nav|all] [n] [-f]   查看日志；-f 持续跟踪新日志
//   node debug.mjs eval "<表达式>"         在游戏页面执行 JS 表达式（可访问 window.__pbBot）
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
  L.push(`诊断：${dg.fps ?? '-'} FPS（${dg.frameMs ?? 0}ms / 峰 ${dg.frameMax ?? 0}）· steer ${dg.steerMs ?? 0}ms / 峰 ${dg.steerMax ?? 0} · A* ${dg.astar?.calls ?? 0}次 ${dg.astar?.ms ?? 0}ms 失败 ${dg.astar?.fails ?? 0}${hk ? ` · 挂钩 ${Object.values(hk).filter(Boolean).length}/${Object.keys(hk).length}` : ''}`);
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
  } else if (cmd === 'dump') {
    const d = await apiStatus();
    const l = await apiLogs(80);
    const file = resolve(args[0] || `debug-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
    writeFileSync(file, JSON.stringify({ status: d, logs: l }, null, 2));
    console.log('已保存：' + file);
  } else {
    console.log('用法：node debug.mjs <status|watch [ms]|trace on|off|steer|logs [main|nav|all] [n] [-f]|eval "<js>"|dump [file]>');
    process.exitCode = 1;
  }
}

main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
