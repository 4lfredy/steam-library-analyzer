/* Steam Library Analyzer — frontend logic */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const STORE_KEY = 'sla.store.v1';
  const YEAR = 365 * 24 * 3600 * 1000;

  let store = loadStore();
  let data = null;
  let games = [];
  let filter = { q: '', status: 'all', sort: 'playtime' };
  let charts = {};

  function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ }
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ------------------------------------------------------------ host bridge
  let hostSeq = 0;
  const hostPending = new Map();
  const hasHost = !!(window.chrome && window.chrome.webview);
  if (hasHost) {
    window.chrome.webview.addEventListener('message', (ev) => {
      const msg = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      const p = hostPending.get(msg.id);
      if (p) {
        hostPending.delete(msg.id);
        if (msg.ok) p.resolve(msg.data);
        else p.reject(new Error(msg.error || 'host error'));
      }
    });
  }
  function hostCall(type, payload = {}) {
    if (!hasHost) return Promise.reject(new Error('host unavailable'));
    const id = 'h' + (++hostSeq);
    return new Promise((resolve, reject) => {
      hostPending.set(id, { resolve, reject });
      window.chrome.webview.postMessage(JSON.stringify(Object.assign({ id, type }, payload)));
    });
  }

  // ------------------------------------------------------------ formatting
  function fmtHours(min) {
    const h = min / 60;
    if (h >= 100) return String(Math.round(h));
    if (h >= 10) return h.toFixed(1).replace(/\.0$/, '');
    return h.toFixed(1).replace(/\.0$/, '');
  }
  function fmtSize(bytes) {
    if (!bytes) return '—';
    const gb = bytes / (1024 ** 3);
    if (gb >= 1) return gb.toFixed(1) + ' GB';
    return Math.max(1, Math.round(bytes / (1024 ** 2))) + ' MB';
  }
  function fmtDate(ts) {
    if (!ts) return 'هرگز';
    try {
      return new Date(ts * 1000).toLocaleDateString('fa-IR', { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (e) { return ''; }
  }
  function initials(name) {
    const s = String(name || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim();
    if (!s) return '?';
    const parts = s.split(/\s+/);
    return (parts.length >= 2 ? parts[0][0] + parts[1][0] : s.slice(0, 2)).toUpperCase();
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ------------------------------------------------------------ scan
  async function scan() {
    $('#loading').classList.remove('hidden');
    $('#main').classList.add('hidden');
    try {
      const raw = await hostCall('scanSteam');
      const res = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!res || !res.ok) throw new Error((res && res.error) || 'اسکن ناموفق بود');
      data = res;
      games = (res.games || []).map(norm);
      render();
      $('#loading').classList.add('hidden');
      $('#main').classList.remove('hidden');
      if (games.some((g) => !store[g.appid] || !store[g.appid].name || !(store[g.appid].genres || []).length)) {
        setTimeout(() => enrich(), 500);
      }
    } catch (e) {
      $('#loading').innerHTML = `<div class="empty">خطا در اسکن کتابخانه: ${esc(e.message)}</div>`;
    }
  }

  function norm(g) {
    const cached = store[String(g.appid)] || {};
    return {
      appid: String(g.appid),
      name: g.name || cached.name || ('App ' + g.appid),
      installed: !!g.installed,
      size: Number(g.sizeOnDisk) || 0,
      lastPlayed: Number(g.lastPlayed) || 0,
      playtimeMin: Number(g.playtimeMin) || 0,
      playtime2wks: Number(g.playtime2wks) || 0,
      library: g.library || '',
      genres: cached.genres || [],
    };
  }

  // ------------------------------------------------------------ stats & charts
  function computeStats() {
    const now = Date.now();
    const installed = games.filter((g) => g.installed);
    const totalMin = games.reduce((a, g) => a + g.playtimeMin, 0);
    const totalSize = installed.reduce((a, g) => a + g.size, 0);
    const unplayedInstalled = installed.filter((g) => g.playtimeMin === 0);
    const forgotten = games.filter((g) => g.playtimeMin > 0 && g.lastPlayed > 0 && now - g.lastPlayed * 1000 > YEAR);
    const played = games.filter((g) => g.playtimeMin > 0);
    return { installed, totalMin, totalSize, unplayedInstalled, forgotten, played };
  }

  function renderStats(s) {
    const row = $('#statsRow');
    row.innerHTML = `
      <div class="stat blue"><div class="s-ico">🎮</div><div class="s-val">${games.length}</div><div class="s-lbl">بازی در کتابخانه</div><div class="s-sub">${s.installed.length} بازی نصب‌شده</div></div>
      <div class="stat"><div class="s-ico">⏱</div><div class="s-val">${fmtHours(s.totalMin)} <small style="font-size:13px">ساعت</small></div><div class="s-lbl">مجموع زمان بازی</div><div class="s-sub">${s.played.length} بازی بازی‌شده</div></div>
      <div class="stat green"><div class="s-ico">💾</div><div class="s-val">${fmtSize(s.totalSize)}</div><div class="s-lbl">حجم بازی‌های نصب‌شده</div><div class="s-sub">${data.libraries.length} کتابخانه</div></div>
      <div class="stat gold"><div class="s-ico">💤</div><div class="s-val">${s.unplayedInstalled.length}</div><div class="s-lbl">نصب‌شده ولی بازی‌نشده</div><div class="s-sub">${s.forgotten.length} بازی فراموش‌شده</div></div>`;
  }

  function chartBase() {
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'Vazirmatn, Tahoma, sans-serif', color: '#b6c8de' },
      tooltip: { backgroundColor: 'rgba(8,20,34,.96)', borderColor: 'rgba(102,192,244,.35)', borderWidth: 1, textStyle: { color: '#eef5ff', fontFamily: 'Vazirmatn, Tahoma, sans-serif', fontSize: 12 } },
    };
  }

  function renderCharts(s) {
    if (typeof echarts === 'undefined') return;
    for (const k of Object.keys(charts)) {
      try { charts[k].dispose(); } catch (e) { /* ignore */ }
    }
    charts = {};

    // top 10 by playtime
    const top = games.filter((g) => g.playtimeMin > 0).sort((a, b) => b.playtimeMin - a.playtimeMin).slice(0, 10);
    const c1 = echarts.init($('#chartTop'));
    charts.top = c1;
    c1.setOption({
      ...chartBase(),
      grid: { left: 10, right: 46, top: 8, bottom: 8, containLabel: true },
      tooltip: { ...chartBase().tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p) => `${esc(p[0].name)}<br><b>${fmtHours(p[0].value * 60)}</b> ساعت` },
      xAxis: { type: 'value', axisLabel: { color: '#7f97b3', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(255,255,255,.06)' } } },
      yAxis: { type: 'category', inverse: true, data: top.map((g) => g.name.length > 18 ? g.name.slice(0, 17) + '…' : g.name), axisLabel: { color: '#cfe0f2', fontSize: 11, width: 120, overflow: 'truncate' }, axisLine: { show: false }, axisTick: { show: false } },
      series: [{ type: 'bar', data: top.map((g) => +(g.playtimeMin / 60).toFixed(1)), barWidth: 12, itemStyle: { borderRadius: [0, 6, 6, 0], color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#1a9fff' }, { offset: 1, color: '#66c0f4' }]) }, label: { show: true, position: 'right', color: '#8fb8dd', fontSize: 10, formatter: '{c}h' } }],
    });

    // status donut
    const playedInstalled = s.installed.filter((g) => g.playtimeMin > 0).length;
    const unplayedInstalled = s.unplayedInstalled.length;
    const removed = games.filter((g) => !g.installed && g.playtimeMin > 0).length;
    const c2 = echarts.init($('#chartStatus'));
    charts.status = c2;
    c2.setOption({
      ...chartBase(),
      tooltip: { ...chartBase().tooltip, trigger: 'item', formatter: '{b}: {c} ({d}٪)' },
      legend: { bottom: 0, textStyle: { color: '#b6c8de', fontSize: 11 }, itemWidth: 10, itemHeight: 10 },
      series: [{
        type: 'pie', radius: ['46%', '70%'], center: ['50%', '44%'], avoidLabelOverlap: true,
        itemStyle: { borderColor: '#0a1626', borderWidth: 3, borderRadius: 6 },
        label: { show: false }, emphasis: { label: { show: true, color: '#fff', fontSize: 13, fontWeight: 700, formatter: '{b}\n{c}' } },
        data: [
          { name: 'نصب‌شده و بازی‌شده', value: playedInstalled, itemStyle: { color: '#4ade80' } },
          { name: 'نصب‌شده و بازی‌نشده', value: unplayedInstalled, itemStyle: { color: '#facc15' } },
          { name: 'حذف‌شده (بازی‌شده)', value: removed, itemStyle: { color: '#66c0f4' } },
        ].filter((x) => x.value > 0),
      }],
    });

    // genres
    const genreCount = {};
    for (const g of games) for (const gen of g.genres) genreCount[gen] = (genreCount[gen] || 0) + 1;
    const genreEntries = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 9);
    const c3 = echarts.init($('#chartGenre'));
    charts.genre = c3;
    if (genreEntries.length) {
      $('#genreHint').textContent = `${Object.keys(genreCount).length} ژانر`;
      c3.setOption({
        ...chartBase(),
        grid: { left: 10, right: 36, top: 8, bottom: 8, containLabel: true },
        tooltip: { ...chartBase().tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p) => `${esc(p[0].name)}: ${p[0].value} بازی` },
        xAxis: { type: 'value', axisLabel: { color: '#7f97b3', fontSize: 10 }, splitLine: { lineStyle: { color: 'rgba(255,255,255,.06)' } } },
        yAxis: { type: 'category', inverse: true, data: genreEntries.map(([k]) => k), axisLabel: { color: '#cfe0f2', fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
        series: [{ type: 'bar', data: genreEntries.map(([, v]) => v), barWidth: 11, itemStyle: { borderRadius: [0, 6, 6, 0], color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#facc15' }, { offset: 1, color: '#fde68a' }]) } }],
      });
    } else {
      $('#genreHint').textContent = 'برای نمایش، «دریافت اطلاعات فروشگاه» را بزنید';
      c3.setOption({
        ...chartBase(),
        graphic: [{ type: 'text', left: 'center', top: 'middle', style: { text: 'هنوز ژانری دریافت نشده', fill: '#7f97b3', font: '700 13px Vazirmatn, Tahoma, sans-serif' } }],
      });
    }
  }

  // ------------------------------------------------------------ games list
  function filteredGames() {
    const now = Date.now();
    const q = filter.q.trim().toLowerCase();
    let list = games.filter((g) => {
      if (q && !g.name.toLowerCase().includes(q) && !g.appid.includes(q)) return false;
      if (filter.status === 'installed' && !g.installed) return false;
      if (filter.status === 'notinstalled' && g.installed) return false;
      if (filter.status === 'unplayed' && !(g.installed && g.playtimeMin === 0)) return false;
      if (filter.status === 'forgotten' && !(g.playtimeMin > 0 && g.lastPlayed > 0 && now - g.lastPlayed * 1000 > YEAR)) return false;
      return true;
    });
    const sorters = {
      playtime: (a, b) => b.playtimeMin - a.playtimeMin || b.size - a.size,
      size: (a, b) => b.size - a.size,
      recent: (a, b) => b.lastPlayed - a.lastPlayed,
      name: (a, b) => a.name.localeCompare(b.name, 'fa'),
    };
    list.sort(sorters[filter.sort] || sorters.playtime);
    return list;
  }

  function renderGames() {
    const list = filteredGames();
    $('#gamesCount').textContent = `${list.length} از ${games.length} بازی`;
    const wrap = $('#gamesList');
    if (!list.length) {
      wrap.innerHTML = '<div class="empty">بازی‌ای با این فیلتر پیدا نشد.</div>';
      return;
    }
    wrap.innerHTML = list.map((g) => {
      const thumb = `https://cdn.cloudflare.steamstatic.com/steam/apps/${g.appid}/header.jpg`;
      const chips = [];
      chips.push(g.installed ? '<span class="chip installed">نصب‌شده</span>' : '<span class="chip notinstalled">نصب‌نشده</span>');
      if (g.installed && g.playtimeMin === 0) chips.push('<span class="chip unplayed">بازی‌نشده</span>');
      if (g.playtime2wks > 0) chips.push(`<span class="chip">۲ هفتهٔ اخیر: ${fmtHours(g.playtime2wks)}h</span>`);
      for (const gen of g.genres.slice(0, 2)) chips.push(`<span class="chip genre">${esc(gen)}</span>`);
      return `<div class="game-row" data-appid="${g.appid}">
        <div class="game-thumb"><span class="ph">${esc(initials(g.name))}</span><img loading="lazy" src="${thumb}" alt="" onerror="this.remove()"></div>
        <div class="game-info">
          <div class="game-name" title="${esc(g.name)}">${esc(g.name)}</div>
          <div class="game-meta">${chips.join('')}</div>
        </div>
        <div class="game-nums">
          <div class="game-hours">${g.playtimeMin > 0 ? fmtHours(g.playtimeMin) + '<small>ساعت</small>' : '—'}</div>
          <div class="game-size">${g.installed ? fmtSize(g.size) : ''}</div>
          <div class="game-last">آخرین اجرا: ${fmtDate(g.lastPlayed)}</div>
        </div>
      </div>`;
    }).join('');
  }

  // ------------------------------------------------------------ insights
  function renderInsights(s) {
    const wrap = $('#insights');
    const items = [];
    const top = games.slice().sort((a, b) => b.playtimeMin - a.playtimeMin)[0];
    if (top && top.playtimeMin > 0) {
      items.push(`<div class="insight"><div class="i-title">🏆 بیشترین زمان بازی</div><b>${esc(top.name)}</b> با ${fmtHours(top.playtimeMin)} ساعت (${Math.round((top.playtimeMin / Math.max(1, s.totalMin)) * 100)}٪ کل زمان شما)</div>`);
    }
    const recent = games.filter((g) => g.playtime2wks > 0).sort((a, b) => b.playtime2wks - a.playtime2wks)[0];
    if (recent) {
      items.push(`<div class="insight green"><div class="i-title">🔥 فعال‌ترین بازی دو هفتهٔ اخیر</div><b>${esc(recent.name)}</b> با ${fmtHours(recent.playtime2wks)} ساعت</div>`);
    }
    if (s.unplayedInstalled.length) {
      const names = s.unplayedInstalled.slice(0, 3).map((g) => esc(g.name)).join('، ');
      items.push(`<div class="insight gold"><div class="i-title">💤 نصب‌شده ولی بازی‌نشده (${s.unplayedInstalled.length})</div>${names}${s.unplayedInstalled.length > 3 ? ' و…' : ''} — ${fmtSize(s.unplayedInstalled.reduce((a, g) => a + g.size, 0))} فضای دیسک</div>`);
    }
    if (s.forgotten.length) {
      const names = s.forgotten.slice(0, 3).map((g) => esc(g.name)).join('، ');
      items.push(`<div class="insight"><div class="i-title">🕰 فراموش‌شده (بیش از ۱ سال) (${s.forgotten.length})</div>${names}${s.forgotten.length > 3 ? ' و…' : ''}</div>`);
    }
    const biggest = games.filter((g) => g.installed).sort((a, b) => b.size - a.size)[0];
    if (biggest) {
      items.push(`<div class="insight"><div class="i-title">📦 بزرگ‌ترین بازی نصب‌شده</div><b>${esc(biggest.name)}</b> — ${fmtSize(biggest.size)}</div>`);
    }
    if (s.installed.length) {
      const avg = s.installed.reduce((a, g) => a + g.playtimeMin, 0) / s.installed.length / 60;
      items.push(`<div class="insight"><div class="i-title">📊 میانگین زمان بازی</div>به‌طور میانگین <b>${avg.toFixed(1)}</b> ساعت برای هر بازی نصب‌شده</div>`);
    }
    wrap.innerHTML = items.join('') || '<div class="empty">داده‌ای برای نمایش نیست.</div>';
  }

  function render() {
    const s = computeStats();
    renderStats(s);
    renderCharts(s);
    renderGames();
    renderInsights(s);
    $('#footInfo').textContent = `Steam: ${data.steamRoot} · حساب: ${data.user || '—'} · ${data.libraries.length} کتابخانه`;
  }

  // ------------------------------------------------------------ export
  function exportCsv() {
    const rows = [['appid', 'name', 'installed', 'playtime_hours', 'size_bytes', 'last_played', 'genres']];
    for (const g of games.slice().sort((a, b) => b.playtimeMin - a.playtimeMin)) {
      rows.push([g.appid, '"' + g.name.replace(/"/g, '""') + '"', g.installed ? '1' : '0', (g.playtimeMin / 60).toFixed(2), g.size, g.lastPlayed ? new Date(g.lastPlayed * 1000).toISOString().slice(0, 10) : '', '"' + g.genres.join('; ') + '"']);
    }
    const csv = '\ufeff' + rows.map((r) => r.join(',')).join('\r\n');
    hostCall('saveFile', { name: 'steam-library.csv', content: csv })
      .then((res) => { if (res === 'saved') toast('فایل CSV ذخیره شد'); })
      .catch((e) => toast('ذخیره ناموفق بود: ' + e.message));
  }

  // ------------------------------------------------------------ store enrichment
  async function enrich() {
    const btn = $('#btnEnrich');
    if (btn.disabled) return;
    const targets = games.filter((g) => {
      const c = store[g.appid];
      return !c || !c.genres || !c.genres.length || (!c.name && !g.name);
    });
    if (!targets.length) {
      toast('اطلاعات همهٔ بازی‌ها قبلاً دریافت شده');
      return;
    }
    btn.disabled = true;
    let done = 0;
    let ok = 0;
    for (const g of targets) {
      try {
        const raw = await hostCall('httpGet', { url: `https://store.steampowered.com/api/appdetails?appids=${g.appid}&cc=us&l=en` });
        const body = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const entry = body && body[g.appid];
        if (entry && entry.success && entry.data) {
          const d = entry.data;
          store[g.appid] = {
            name: d.name || '',
            genres: (d.genres || []).map((x) => x.description).filter(Boolean),
            header: d.header_image || '',
          };
          ok++;
        }
      } catch (e) {
        // network or parse failure for this app — skip it
      }
      done++;
      btn.textContent = `☁ دریافت اطلاعات… ${done}/${targets.length}`;
      if (done % 5 === 0) saveStore();
      await new Promise((r) => setTimeout(r, 120));
    }
    saveStore();
    btn.disabled = false;
    btn.textContent = '☁ دریافت اطلاعات فروشگاه';
    games = (data.games || []).map(norm);
    render();
    toast(`اطلاعات ${ok} بازی دریافت شد`);
  }

  // ------------------------------------------------------------ init
  function init() {
    $('#btnRefresh').addEventListener('click', () => { scan(); toast('در حال اسکن مجدد…'); });
    $('#btnExport').addEventListener('click', exportCsv);
    $('#btnEnrich').addEventListener('click', enrich);
    $('#searchInput').addEventListener('input', (e) => { filter.q = e.target.value; renderGames(); });
    $('#statusFilter').addEventListener('change', (e) => { filter.status = e.target.value; renderGames(); });
    $('#sortSelect').addEventListener('change', (e) => { filter.sort = e.target.value; renderGames(); });
    window.addEventListener('resize', () => { for (const k of Object.keys(charts)) { try { charts[k].resize(); } catch (e) { /* ignore */ } } });
    scan();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
