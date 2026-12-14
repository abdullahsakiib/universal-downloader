/* Universal Downloader — frontend (vanilla JS, no build step) */
(() => {
'use strict';

/* ───────────────────────── helpers ───────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const fmtBytes = n => {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
  while (n >= 1024 && i < 3) { n /= 1024; i++; }
  return (n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + u[i];
};
const fmtTime = s => {
  if (s == null || !isFinite(s)) return '';
  s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
};
const urlIn = s => { const m = (s || '').match(/https?:\/\/[^\s<>"']+/i); return m ? m[0].replace(/[),.;!?]+$/, '') : null; };
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const platName = p => ({ Youtube: 'YouTube', YoutubeTab: 'YouTube', Twitter: 'X', Tiktok: 'TikTok', TikTok: 'TikTok' }[p] || p || '');

/* ───────────────────────── i18n ───────────────────────── */
const I18N = {
  en: {
    brand: 'Universal Downloader',
    hint: 'Tap the orb to paste your copied link',
    hint_busy: 'Downloading… you can minimize the app',
    ph: '…or paste a link here',
    history: 'History', clear: 'Clear all', empty_hist: 'Nothing here yet',
    inst_t: 'Install Universal Downloader',
    inst_p: 'Add it to your home screen for one-tap access and background downloads.',
    ios1: 'Tap the <b>Share</b> button in Safari', ios2: 'Choose <b>Add to Home Screen</b>',
    later: 'Not now', inst_b: 'Install',
    video: 'Video', audio: 'Audio', best: 'Best', download: 'Download', download_n: 'Download {n} videos',
    videos_n: '{n} videos', sel_all: 'Select all', sel_none: 'None', sel_n: '{n} of {m} selected',
    pl_part: 'This video is part of a playlist', load_pl: 'Load playlist',
    quality: 'Quality', format: 'Format',
    st_queued: 'Queued', st_downloading: 'Downloading', st_processing: 'Processing', st_done: 'Done', st_error: 'Failed', st_cancelled: 'Cancelled',
    save: 'Save to gallery', save_zip: 'Save all (ZIP)', save_each: 'One by one', list: 'Videos', redo: 'Download again',
    left: 'left', done_n: '{a}/{b} done',
    paste_empty: 'No link in clipboard — paste it below', started: 'Download started',
    ready: 'Ready: {t}', expired: 'Expired — the server restarted or the file was removed',
    copied: 'Link copied', clip: 'Link detected · tap to download', offline: 'You are offline',
    fetching: 'Fetching…', ios_share: 'Choose “Save Video” in the share sheet', cancel: 'Cancel', remove: 'Remove',
  },
  bn: {
    brand: 'ইউনিভার্সাল ডাউনলোডার',
    hint: 'কপি করা লিংক পেস্ট করতে অরবে ট্যাপ করুন',
    hint_busy: 'ডাউনলোড চলছে… অ্যাপ মিনিমাইজ করলেও চলবে',
    ph: '…অথবা এখানে লিংক পেস্ট করুন',
    history: 'হিস্টোরি', clear: 'সব মুছুন', empty_hist: 'এখনো কিছু নেই',
    inst_t: 'ইউনিভার্সাল ডাউনলোডার ইনস্টল করুন',
    inst_p: 'হোম স্ক্রিনে যোগ করুন — এক ট্যাপে খুলবে, ব্যাকগ্রাউন্ডেও ডাউনলোড চলবে।',
    ios1: 'Safari-তে <b>Share</b> বাটনে ট্যাপ করুন', ios2: '<b>Add to Home Screen</b> বেছে নিন',
    later: 'এখন না', inst_b: 'ইনস্টল',
    video: 'ভিডিও', audio: 'অডিও', best: 'সেরা', download: 'ডাউনলোড', download_n: '{n}টি ভিডিও ডাউনলোড',
    videos_n: '{n}টি ভিডিও', sel_all: 'সব সিলেক্ট', sel_none: 'কোনোটিই না', sel_n: '{m}টির মধ্যে {n}টি সিলেক্টেড',
    pl_part: 'এই ভিডিওটি একটি প্লেলিস্টের অংশ', load_pl: 'প্লেলিস্ট লোড করুন',
    quality: 'কোয়ালিটি', format: 'ফরম্যাট',
    st_queued: 'অপেক্ষায়', st_downloading: 'ডাউনলোড হচ্ছে', st_processing: 'প্রসেস হচ্ছে', st_done: 'সম্পন্ন', st_error: 'ব্যর্থ', st_cancelled: 'বাতিল',
    save: 'গ্যালারিতে সেভ', save_zip: 'সব সেভ (ZIP)', save_each: 'একে একে', list: 'ভিডিও তালিকা', redo: 'আবার ডাউনলোড',
    left: 'বাকি', done_n: '{a}/{b} সম্পন্ন',
    paste_empty: 'ক্লিপবোর্ডে লিংক নেই — নিচে পেস্ট করুন', started: 'ডাউনলোড শুরু হয়েছে',
    ready: 'রেডি: {t}', expired: 'মেয়াদ শেষ — সার্ভার রিস্টার্ট হয়েছে বা ফাইল মুছে গেছে',
    copied: 'লিংক কপি হয়েছে', clip: 'লিংক পাওয়া গেছে · ডাউনলোডে ট্যাপ করুন', offline: 'ইন্টারনেট নেই',
    fetching: 'আনা হচ্ছে…', ios_share: 'শেয়ার শিটে “Save Video” বেছে নিন', cancel: 'বাতিল', remove: 'সরান',
  },
};
let lang = store.get('ud_lang', (navigator.language || '').startsWith('bn') ? 'bn' : 'en');
const t = (k, v) => (I18N[lang][k] ?? I18N.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v?.[x] ?? '');
function applyLang() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach(el => { const s = t(el.dataset.i18n); el.dataset.i18n.startsWith('ios') ? (el.innerHTML = s) : (el.textContent = s); });
  $$('[data-i18n-ph]').forEach(el => el.placeholder = t(el.dataset.i18nPh));
  $('#langBtn').textContent = lang === 'bn' ? 'EN' : 'বাং';
  updateHint(); renderHistory(); $$('.card').forEach(c => c._job && updateCard(c._job));
}

/* ───────────────────────── toasts ───────────────────────── */
function toast(msg, kind = '', ms = 3200) {
  const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
}

/* ───────────────────────── orb: tilt, press, state ───────────────────────── */
const orb = $('#orb'), orbWrap = $('#orbWrap'), pring = $('.pring'), pringFg = $('#pringFg'), orbLabel = $('#orbLabel');
let tiltX = 0, tiltY = 0;
function setTilt(rx, ry) { tiltX = clamp(rx, -16, 16); tiltY = clamp(ry, -20, 20); orbWrap.style.setProperty('--rx', tiltX + 'deg'); orbWrap.style.setProperty('--ry', tiltY + 'deg'); }
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') setTilt(-(e.clientY / innerHeight - .5) * 22, (e.clientX / innerWidth - .5) * 30); }, { passive: true });
addEventListener('deviceorientation', e => { if (e.gamma != null) setTilt(-((e.beta || 0) - 50) * .35, (e.gamma || 0) * .45); }, { passive: true });
let analyzing = false;
function refreshOrb() {
  const active = [...jobs.values()].filter(j => !j.final);
  const busy = analyzing || active.length > 0;
  orb.classList.toggle('busy', busy);
  space.boost = busy ? (active.length ? 4 : 2.5) : 0;
  const p = active.length ? active.reduce((a, j) => a + (j.snap?.p || 0), 0) / active.length : 0;
  pring.classList.toggle('on', active.length > 0);
  pringFg.style.strokeDashoffset = 100 - p;
  orbLabel.textContent = active.length ? Math.round(p) + '%' : '';
  orbLabel.style.opacity = active.length ? 1 : 0;
  document.body.classList.toggle('has-dl', jobs.size > 0);
  updateHint();
}
function updateHint() {
  const active = [...jobs.values()].some(j => !j.final);
  $('#hint').textContent = active ? t('hint_busy') : t('hint');
}

/* ───────────────────────── 3D starfield / accretion disc ───────────────────────── */
const space = { boost: 0, cur: 1 };
(() => {
  const back = $('#spaceBack'), front = $('#spaceFront');
  const bx = back.getContext('2d'), fx = front.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    for (const c of [back, front]) { c.width = W * dpr; c.height = H * dpr; }
    bx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  addEventListener('resize', resize); resize();
  const N = innerWidth < 640 ? 260 : 460;
  const P = Array.from({ length: N }, () => ({
    a: Math.random() * 6.283, r: 1.18 + Math.pow(Math.random(), 1.7) * 1.9, y: (Math.random() - .5),
    s: .5 + Math.random() * 1.3, tint: Math.random() < .16 ? (Math.random() < .5 ? '139,123,255' : '55,230,255') : '255,255,255',
  }));
  P.forEach(p => p.w = .55 / Math.pow(p.r, 1.5));
  const far = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.2 + .2, p: Math.random() * 6 }));
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    space.cur += (1 + space.boost - space.cur) * Math.min(dt * 2.5, 1);
    bx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
    for (const s of far) {
      const a = .25 + .25 * Math.sin(now / 900 + s.p);
      bx.fillStyle = `rgba(255,255,255,${a})`; bx.fillRect(s.x * W, s.y * H, s.s, s.s);
    }
    const r = orb.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H) return;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
    const tilt = .30 + tiltX * .006, ct = Math.cos(tilt), st = Math.sin(tilt), f = R * 7;
    const streak = space.cur > 1.8;
    for (const p of P) {
      const ang0 = p.a; p.a += p.w * dt * space.cur * (reduce ? 0 : 1);
      const proj = a => {
        const rr = p.r * R, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y0 = p.y * R * .2;
        const y = y0 * ct - z * st, z2 = y0 * st + z * ct, k = f / (f + z2);
        return [cx + x * k, cy + y * k, k, z2];
      };
      const [x, y, k, z] = proj(p.a);
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      const ctx = z < 0 ? fx : bx;
      const al = clamp((.28 + (k - .85) * 2.2) * (p.s / 1.4 + .35), .08, .95);
      ctx.fillStyle = `rgba(${p.tint},${al})`;
      if (streak) {
        const [x0, y0] = proj(p.a - p.w * .09 * space.cur);
        ctx.strokeStyle = `rgba(${p.tint},${al * .8})`; ctx.lineWidth = p.s * k * .9;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke();
      } else { const sz = p.s * k * 1.15; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); }
    }
  }
  requestAnimationFrame(frame);
})();

/* ───────────────────────── clipboard ───────────────────────── */
async function readClip() {
  try { return urlIn(await navigator.clipboard.readText()); } catch { return null; }
}
let lastClip = '', lastAnalyzed = '';
orb.addEventListener('click', async () => {
  orb.classList.add('press'); setTimeout(() => orb.classList.remove('press'), 180);
  try { if (typeof DeviceOrientationEvent?.requestPermission === 'function') DeviceOrientationEvent.requestPermission().catch(() => {}); } catch {}
  hideChip();
  const u = await readClip();
  if (u) analyze(u);
  else { toast(t('paste_empty')); $('#urlInput').focus(); }
});
$('#manual').addEventListener('submit', e => {
  e.preventDefault();
  const u = urlIn($('#urlInput').value.trim()); if (!u) { toast(t('paste_empty'), 'err'); return; }
  $('#urlInput').value = ''; $('#urlInput').blur(); analyze(u);
});
$('#urlInput').addEventListener('paste', () => setTimeout(() => {
  const u = urlIn($('#urlInput').value); if (u) { $('#urlInput').value = ''; $('#urlInput').blur(); analyze(u); }
}, 30));
const chip = $('#clipChip'); let chipTimer;
function hideChip() { chip.hidden = true; clearTimeout(chipTimer); }
async function sniffClipboard() {
  try {
    if (!navigator.permissions) return;
    const st = await navigator.permissions.query({ name: 'clipboard-read' });
    if (st.state !== 'granted' || !document.hasFocus()) return;
    const u = await readClip();
    if (u && u !== lastClip && u !== lastAnalyzed) {
      lastClip = u; chip.textContent = '🔗 ' + hostOf(u) + ' · ' + t('clip'); chip.hidden = false; chip._url = u;
      clearTimeout(chipTimer); chipTimer = setTimeout(hideChip, 20000);
    }
  } catch {}
}
chip.addEventListener('click', () => { hideChip(); analyze(chip._url); });
addEventListener('focus', sniffClipboard);

/* ───────────────────────── analyze + popup ───────────────────────── */
const sheetWrap = $('#sheetWrap'), sheet = $('#sheet'), sheetBody = $('#sheetBody');
let S = null, reqId = 0, abortCtl = null;

async function analyze(url, { playlist = false } = {}) {
  lastAnalyzed = url;
  const id = ++reqId; abortCtl?.abort(); abortCtl = new AbortController();
  S = null; openSheet(); sheetBody.innerHTML = '<div class="skeleton"></div><div class="skeleton" style="height:22px;margin-top:14px;width:70%"></div><div class="skeleton" style="height:48px;margin-top:14px"></div>';
  analyzing = true; refreshOrb();
  try {
    const r = await fetch('/api/info?url=' + encodeURIComponent(url) + (playlist ? '&playlist=1' : ''), { signal: abortCtl.signal });
    const j = await r.json().catch(() => ({}));
    if (id !== reqId) return;
    if (!r.ok) throw new Error(j.detail || 'Failed (' + r.status + ')');
    S = { info: j, kind: 'video', quality: 'best', afmt: 'mp3', sel: new Set((j.entries || []).map(e => e.index)) };
    renderSheet();
  } catch (e) {
    if (e.name === 'AbortError' || id !== reqId) return;
    closeSheet(true);
    toast(navigator.onLine ? e.message : t('offline'), 'err', 5200);
  } finally { if (id === reqId) { analyzing = false; refreshOrb(); } }
}

function openSheet() { sheetWrap.hidden = false; sheet.classList.remove('out'); document.body.style.overflow = 'hidden'; }
function closeSheet(instant) {
  abortCtl?.abort(); reqId++; analyzing = false; refreshOrb();
  if (sheetWrap.hidden) return;
  const done = () => { sheetWrap.hidden = true; document.body.style.overflow = ''; sheetBody.innerHTML = ''; };
  if (instant) return done();
  sheet.classList.add('out'); setTimeout(done, 260);
}
sheetWrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });

const ICON = {
  dl: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7m-8 0l1 12.5h8L17 7"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  zip: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6zM10 3v4h2M10 11h2M10 15h2"/></svg>',
};

function renderSheet() {
  const { info, kind, quality, afmt, sel } = S;
  const pl = info.type === 'playlist';
  const heights = pl ? [1080, 720, 480, 360] : (info.heights || []).filter(h => [2160, 1440, 1080, 720, 480, 360, 240, 144].includes(h) || true).slice(0, 7);
  const qChips = [`<button class="chip ${quality === 'best' ? 'on' : ''}" data-q="best">${t('best')}</button>`]
    .concat(heights.map(h => `<button class="chip ${quality == h ? 'on' : ''}" data-q="${h}">${h}p</button>`)).join('');
  const aChips = ['mp3', 'm4a'].map(f => `<button class="chip ${afmt === f ? 'on' : ''}" data-af="${f}">${f.toUpperCase()}</button>`).join('');
  const thumb = info.thumbnail ? `style="background-image:url('${esc(info.thumbnail)}')"` : '';
  const dur = !pl && info.duration ? `<span class="sh-dur">${fmtTime(info.duration)}</span>` : '';
  const by = pl ? `${t('videos_n', { n: info.count })}${info.uploader ? ' · ' + esc(info.uploader) : ''}` : esc(info.uploader || hostOf(info.url));
  const n = sel.size;
  const rows = pl ? info.entries.map(e => `
    <div class="pl-item ${sel.has(e.index) ? 'on' : ''}" data-i="${e.index}">
      <span class="cb">${ICON.check}</span><span class="n">${e.index}</span>
      <div class="th" ${e.thumbnail ? `style="background-image:url('${esc(e.thumbnail)}')"` : ''}></div>
      <span class="t">${esc(e.title)}</span>
    </div>`).join('') : '';
  sheetBody.innerHTML = `
    <div class="sh-thumb" id="shThumb" ${thumb}>
      <span class="sh-plat">${esc(platName(info.platform) || hostOf(info.url))}</span>${dur}
    </div>
    <h3 class="sh-title" id="shTitle">${esc(info.title)}</h3>
    <p class="sh-by">${by}</p>
    ${!pl && info.playlist_url ? `<div class="pl-note"><span>${t('pl_part')}</span><button data-loadpl>${t('load_pl')}</button></div>` : ''}
    <div class="seg"><button data-k="video" class="${kind === 'video' ? 'on' : ''}">${t('video')}</button><button data-k="audio" class="${kind === 'audio' ? 'on' : ''}">${t('audio')}</button></div>
    <p class="hd-sm">${kind === 'video' ? t('quality') : t('format')}</p>
    <div class="chips">${kind === 'video' ? qChips : aChips}</div>
    ${pl ? `<div class="pl-top"><span id="selN">${t('sel_n', { n, m: info.count })}</span><span><button class="link-btn" data-all>${t('sel_all')}</button><button class="link-btn" data-none>${t('sel_none')}</button></span></div><div class="pl-list">${rows}</div>` : ''}
    <button class="btn primary block" id="goBtn" ${pl && !n ? 'disabled style="opacity:.4"' : ''}>${ICON.dl}<span>${pl ? t('download_n', { n }) : t('download')}</span></button>`;
  const th = $('#shThumb');
  th.addEventListener('pointermove', e => { const b = th.getBoundingClientRect(); th.style.transform = `perspective(700px) rotateX(${-((e.clientY - b.top) / b.height - .5) * 14}deg) rotateY(${((e.clientX - b.left) / b.width - .5) * 18}deg) scale(1.02)`; });
  th.addEventListener('pointerleave', () => th.style.transform = '');
}
sheetBody.addEventListener('click', e => {
  if (!S) return;
  const q = e.target.closest('[data-q]'), k = e.target.closest('[data-k]'), af = e.target.closest('[data-af]'), it = e.target.closest('.pl-item');
  if (q) { S.quality = q.dataset.q; renderSheet(); }
  else if (k) { S.kind = k.dataset.k; renderSheet(); }
  else if (af) { S.afmt = af.dataset.af; renderSheet(); }
  else if (e.target.closest('[data-all]')) { S.sel = new Set(S.info.entries.map(x => x.index)); renderSheetKeepScroll(); }
  else if (e.target.closest('[data-none]')) { S.sel.clear(); renderSheetKeepScroll(); }
  else if (it) {
    const i = +it.dataset.i; S.sel.has(i) ? S.sel.delete(i) : S.sel.add(i); it.classList.toggle('on');
    $('#selN').textContent = t('sel_n', { n: S.sel.size, m: S.info.count });
    $('#goBtn span').textContent = t('download_n', { n: S.sel.size });
    $('#goBtn').disabled = !S.sel.size; $('#goBtn').style.opacity = S.sel.size ? '' : '.4';
  }
  else if (e.target.closest('[data-loadpl]')) { analyze(S.info.playlist_url, { playlist: true }); }
  else if (e.target.closest('#goBtn')) startDownload();
});
function renderSheetKeepScroll() { const y = $('.pl-list')?.scrollTop || 0, sy = sheet.scrollTop; renderSheet(); if ($('.pl-list')) $('.pl-list').scrollTop = y; sheet.scrollTop = sy; }

/* ───────────────────────── start download ───────────────────────── */
async function startDownload() {
  const { info, kind, quality, afmt, sel } = S;
  const pl = info.type === 'playlist';
  const body = { url: info.url, kind, quality: kind === 'audio' ? 'best' : quality, audio_fmt: afmt, playlist: pl, title: info.title };
  if (pl) body.items = info.entries.filter(e => sel.has(e.index)).map(e => ({ index: e.index, title: e.title, url: e.url }));
  const btn = $('#goBtn'); btn.disabled = true; btn.style.opacity = '.6';
  try {
    const r = await fetch('/api/download', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || 'Failed (' + r.status + ')');
    const meta = {
      id: j.job, url: info.url, title: info.title, thumb: info.thumbnail, platform: platName(info.platform) || hostOf(info.url),
      kind, quality: kind === 'audio' ? afmt.toUpperCase() : (quality === 'best' ? t('best') : quality + 'p'), playlist: pl,
      total: j.total, ts: Date.now(), titles: pl ? body.items.map(x => x.title) : [info.title],
    };
    closeSheet(); addJob(meta); toast(t('started')); askNotify();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { toast(e.message, 'err', 5000); btn.disabled = false; btn.style.opacity = ''; }
}

/* ───────────────────────── jobs / cards ───────────────────────── */
const jobs = new Map();
const FINAL = ['done', 'error', 'cancelled'];
const dlBox = $('#downloads');

function persistActive() { store.set('ud_active', [...jobs.values()].filter(j => !j.final).map(j => j.meta)); }
function addJob(meta, resume) {
  if (jobs.has(meta.id)) return;
  const job = { id: meta.id, meta, snap: null, es: null, final: false, saved: false, el: null };
  jobs.set(meta.id, job);
  job.el = buildCard(job); dlBox.prepend(job.el);
  updateCard(job); if (!resume) persistActive();
  connect(job); refreshOrb();
}
function buildCard(job) {
  const m = job.meta, el = document.createElement('article');
  el.className = 'card wait'; el._job = job; el.dataset.id = job.id;
  el.innerHTML = `
    <div class="card-row">
      <div class="thumb" ${m.thumb ? `style="background-image:url('${esc(m.thumb)}')"` : ''}>${m.playlist ? `<span class="pl">${m.total}</span>` : ''}</div>
      <div class="meta"><div class="title">${esc(m.title)}</div>
        <div class="sub"><span class="pill st"></span><span>${esc(m.platform)}</span><span>${m.kind === 'audio' ? '♪ ' : ''}${esc(m.quality)}</span></div></div>
      <button class="xbtn" data-a="x"></button>
    </div>
    <div class="bar"><i></i></div>
    <div class="stats"><span class="l"></span><span class="r"></span></div>
    <div class="err-msg" hidden></div>
    <div class="actions" hidden></div>
    <div class="items"></div>`;
  if (m.playlist) {
    $('.items', el).innerHTML = m.titles.map((tt, i) => `
      <div class="irow" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${esc(tt)}</span><span class="mini"><i style="transform:scaleX(0)"></i></span><span class="s"></span><button data-a="save1" data-i="${i}" hidden>${ICON.dl}</button></div>`).join('');
  }
  el.addEventListener('click', e => cardClick(job, e));
  el.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const b = el.getBoundingClientRect(); el.style.transform = `perspective(900px) rotateX(${-((e.clientY - b.top) / b.height - .5) * 4}deg) rotateY(${((e.clientX - b.left) / b.width - .5) * 5}deg)`; });
  el.addEventListener('pointerleave', () => el.style.transform = '');
  return el;
}
function updateCard(job) {
  const el = job.el, s = job.snap, m = job.meta; if (!el) return;
  const status = s?.status || 'queued';
  const procOnly = s && s.items.some(i => i.st === 'processing') && !s.items.some(i => i.st === 'downloading');
  const stKey = status === 'running' ? (procOnly ? 'processing' : 'downloading') : status;
  const st = $('.st', el);
  st.textContent = t('st_' + stKey);
  st.className = 'pill st' + (status === 'done' ? ' ok' : status === 'error' || status === 'cancelled' ? ' err' : '');
  el.classList.toggle('wait', status === 'queued' || (status === 'running' && !s.p && !s.sp && !procOnly && !(s.done)));
  el.classList.toggle('done', status === 'done');
  el.classList.toggle('err', status === 'error' || status === 'cancelled');
  const p = status === 'done' ? 100 : (s?.p || 0);
  $('.bar i', el).style.transform = `scaleX(${p / 100})`;
  const l = $('.l', el), r = $('.r', el);
  if (m.playlist) l.innerHTML = `<b>${t('done_n', { a: s?.done || 0, b: m.total })}</b>${s?.failed ? ' · ' + s.failed + ' ✕' : ''}`;
  else l.innerHTML = status === 'done' ? `<b>${fmtBytes(s.items[0]?.sz)}</b>` : `<b>${Math.round(p)}%</b>${procOnly ? ' · ' + t('st_processing') : ''}`;
  r.textContent = s && status === 'running' && s.sp ? `${fmtBytes(s.sp)}/s${s.eta != null ? ' · ' + fmtTime(s.eta) + ' ' + t('left') : ''}` : '';
  const x = $('.xbtn', el); x.innerHTML = ICON.x; x.title = FINAL.includes(status) ? t('remove') : t('cancel'); x.dataset.a = FINAL.includes(status) ? 'remove' : 'cancel';
  const em = $('.err-msg', el), firstErr = s?.items.find(i => i.err)?.err;
  em.hidden = !firstErr || (m.playlist && status === 'done' && !s.failed); em.textContent = job.expiredMsg || firstErr || '';
  if (job.expiredMsg) em.hidden = false;
  // playlist rows
  if (m.playlist && s) s.items.forEach(it => {
    const row = $(`.irow[data-i="${it.i}"]`, el); if (!row) return;
    $('.mini i', row).style.transform = `scaleX(${(it.st === 'done' ? 100 : it.p) / 100})`;
    $('.s', row).textContent = it.st === 'downloading' ? Math.round(it.p) + '%' : it.st === 'done' ? fmtBytes(it.sz) : it.st === 'error' ? '✕' : it.st === 'queued' ? '…' : '';
    $('button', row).hidden = it.st !== 'done';
  });
  // actions
  const act = $('.actions', el), anyDone = s?.items.some(i => i.st === 'done');
  if (anyDone) {
    act.hidden = false;
    act.innerHTML = m.playlist
      ? `<button class="btn primary" data-a="zip">${ICON.zip}${t('save_zip')}</button><button class="btn ghost" data-a="each">${ICON.dl}${t('save_each')}</button><button class="btn ghost" data-a="list">${ICON.list}${t('list')}</button>`
      : `<button class="btn primary" data-a="save1" data-i="0">${ICON.dl}${t('save')}</button>`;
    if (!m.playlist && status !== 'done') act.hidden = true;
  } else if (FINAL.includes(status) && status !== 'done') {
    act.hidden = false; act.innerHTML = `<button class="btn ghost" data-a="redo">${ICON.redo}${t('redo')}</button>`;
  } else act.hidden = true;
  if (m.playlist && status === 'running') { /* allow peeking at rows while running */
    if (!$('.actions .btn[data-a="list"]', el) && !anyDone) { act.hidden = false; act.innerHTML = `<button class="btn ghost" data-a="list">${ICON.list}${t('list')}</button>`; }
  }
}
function cardClick(job, e) {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'cancel') fetch('/api/cancel/' + job.id, { method: 'POST' }).catch(() => {});
  else if (a === 'remove') { job.es?.close(); jobs.delete(job.id); job.el.remove(); persistActive(); refreshOrb(); }
  else if (a === 'save1') saveItem(job, +b.dataset.i);
  else if (a === 'zip') { const l = document.createElement('a'); l.href = '/api/zip/' + job.id; l.download = ''; document.body.appendChild(l); l.click(); l.remove(); }
  else if (a === 'each') saveEach(job);
  else if (a === 'list') $('.items', job.el).classList.toggle('open');
  else if (a === 'redo') { analyze(job.meta.url, { playlist: job.meta.playlist }); }
}

/* connection: SSE with polling fallback + resume after minimize */
function connect(job) {
  if (job.es || job.final) return;
  const es = new EventSource('/api/events/' + job.id); job.es = es;
  es.onmessage = e => { job.snap = JSON.parse(e.data); onSnap(job); if (FINAL.includes(job.snap.status)) { es.close(); job.es = null; } };
  es.onerror = () => { es.close(); job.es = null; if (!job.final) setTimeout(() => poll(job), 1200); };
}
async function poll(job) {
  if (job.final || job.es) return;
  try {
    const r = await fetch('/api/job/' + job.id);
    if (r.status === 404) return expire(job);
    job.snap = await r.json(); onSnap(job);
    if (!job.final) connect(job);
  } catch { setTimeout(() => poll(job), 3000); }
}
function expire(job) {
  job.final = true; job.expiredMsg = t('expired');
  job.snap = job.snap || { status: 'error', p: 0, items: [], done: 0, failed: 0, total: job.meta.total };
  job.snap.status = 'error'; updateCard(job); finishJob(job, 'error');
}
function onSnap(job) {
  updateCard(job); refreshOrb();
  if (FINAL.includes(job.snap.status) && !job.final) { job.final = true; finishJob(job, job.snap.status); }
}
function finishJob(job, status) {
  persistActive(); refreshOrb();
  addHistory({ ...job.meta, titles: undefined, status, ts: Date.now(), done: job.snap?.done || 0 });
  if (status === 'done') {
    notify(job);
    if (!job.meta.playlist && !isIOS) autoSave(job);
  }
}
function autoSave(job) {
  if (job.saved) return;
  if (document.hidden) { job.pendingSave = true; return; }
  job.saved = true; saveItem(job, 0, true);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  jobs.forEach(j => { if (!j.final && !j.es) poll(j); if (j.pendingSave) { j.pendingSave = false; autoSave(j); } });
  refreshOrb();
});
addEventListener('online', () => jobs.forEach(j => !j.final && !j.es && poll(j)));
addEventListener('offline', () => toast(t('offline'), 'err'));

/* saving to the device */
async function saveItem(job, idx, quiet) {
  const it = job.snap?.items.find(i => i.i === idx); if (!it?.f) return;
  const url = `/api/file/${job.id}/${idx}`;
  if (isIOS && navigator.canShare && navigator.share) {
    try {
      if (!quiet) toast(t('ios_share'), '', 4000);
      const r = await fetch(url); const blob = await r.blob();
      const file = new File([blob], it.f, { type: blob.type || 'video/mp4' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = url; a.download = it.f; document.body.appendChild(a); a.click(); a.remove();
}
async function saveEach(job) {
  for (const it of job.snap.items.filter(i => i.st === 'done')) { await saveItem(job, it.i, true); await new Promise(r => setTimeout(r, 1100)); }
}

/* notifications (when finished while minimized) */
function askNotify() { try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch {} }
async function notify(job) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    const reg = await navigator.serviceWorker?.ready;
    const opts = { body: job.meta.title, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: job.id };
    reg ? reg.showNotification(t('ready', { t: '' }).replace(/:\s*$/, ''), opts) : new Notification(job.meta.title, opts);
  } catch {}
}

/* ───────────────────────── history ───────────────────────── */
let history = store.get('ud_history', []);
function addHistory(h) {
  history = history.filter(x => x.id !== h.id); history.unshift(h); history = history.slice(0, 300);
  store.set('ud_history', history); renderHistory();
}
function renderHistory() {
  const c = $('#histCount'); c.hidden = !history.length; c.textContent = history.length > 99 ? '99+' : history.length;
  const box = $('#histList'); if (!box) return;
  if (!history.length) { box.innerHTML = `<div class="empty"><div>${t('empty_hist')}</div></div>`; return; }
  const rtf = new Intl.RelativeTimeFormat(lang === 'bn' ? 'bn' : 'en', { numeric: 'auto' });
  const ago = ts => { const s = (ts - Date.now()) / 1000, a = Math.abs(s);
    return a < 3600 ? rtf.format(Math.round(s / 60), 'minute') : a < 86400 ? rtf.format(Math.round(s / 3600), 'hour') : rtf.format(Math.round(s / 86400), 'day'); };
  box.innerHTML = history.map(h => `
    <div class="h-item" data-id="${esc(h.id)}">
      <div class="thumb" ${h.thumb ? `style="background-image:url('${esc(h.thumb)}')"` : ''}>${h.playlist ? `<span class="pl">${h.total}</span>` : ''}</div>
      <div class="meta"><div class="title">${esc(h.title)}</div>
        <div class="sub"><span class="pill ${h.status === 'done' ? 'ok' : 'err'}">${t('st_' + h.status)}</span><span>${esc(h.platform || '')}</span><span>${h.kind === 'audio' ? '♪ ' : ''}${esc(h.quality || '')}</span></div>
        <div class="sub"><span>${ago(h.ts)}</span></div></div>
      <div class="h-act"><button data-h="redo" title="${t('redo')}">${ICON.redo}</button><button data-h="copy">${ICON.copy}</button><button data-h="del">${ICON.trash}</button></div>
    </div>`).join('');
}
$('#histList').addEventListener('click', async e => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  const id = b.closest('.h-item').dataset.id, h = history.find(x => x.id === id); if (!h) return;
  if (b.dataset.h === 'redo') { closeDrawer(); analyze(h.url, { playlist: h.playlist }); }
  else if (b.dataset.h === 'copy') { try { await navigator.clipboard.writeText(h.url); toast(t('copied')); } catch {} }
  else { history = history.filter(x => x.id !== id); store.set('ud_history', history); renderHistory(); }
});
$('#clearHist').addEventListener('click', () => { history = []; store.set('ud_history', history); renderHistory(); });
const drawerWrap = $('#drawerWrap'), drawer = $('#drawer');
const openDrawer = () => { renderHistory(); drawerWrap.hidden = false; drawer.classList.remove('out'); document.body.style.overflow = 'hidden'; };
function closeDrawer() { if (drawerWrap.hidden) return; drawer.classList.add('out'); setTimeout(() => { drawerWrap.hidden = true; document.body.style.overflow = ''; }, 230); }
$('#histBtn').addEventListener('click', openDrawer);
drawerWrap.addEventListener('click', e => { if (e.target.closest('[data-close-drawer]')) closeDrawer(); });
$('#langBtn').addEventListener('click', () => { lang = lang === 'bn' ? 'en' : 'bn'; store.set('ud_lang', lang); applyLang(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); closeDrawer(); closePop(); } });

/* ───────────────────────── PWA install ───────────────────────── */
let deferred = null;
const pop = $('#installPop');
function showPop() {
  if (isStandalone() || sessionStorage.getItem('ud_noinst')) return;
  const ios = isIOS && !deferred;
  $('#iosSteps').hidden = !ios; $('#installText').hidden = ios;
  $('#installGo').hidden = ios;
  pop.hidden = false;
}
function closePop() { if (pop.hidden) return; pop.hidden = true; try { sessionStorage.setItem('ud_noinst', '1'); } catch {} }
pop.addEventListener('click', e => { if (e.target.closest('[data-close-pop]')) closePop(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; setTimeout(showPop, 900); });
addEventListener('appinstalled', () => { deferred = null; pop.hidden = true; $('#installBtn').hidden = true; toast('✓'); });
async function doInstall() {
  if (!deferred) return showPop();
  pop.hidden = true; deferred.prompt();
  try { await deferred.userChoice; } catch {}
  deferred = null; $('#installBtn').hidden = true;
}
$('#installGo').addEventListener('click', doInstall);
$('#installBtn').addEventListener('click', doInstall);
if (isIOS && !isStandalone()) setTimeout(showPop, 1400);

/* ───────────────────────── boot ───────────────────────── */
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
fetch('/api/health').catch(() => {});             // wakes a sleeping Render instance
applyLang();
store.get('ud_active', []).forEach(m => addJob(m, true));
persistActive(); refreshOrb();
// Android/Chrome "Share → Universal Downloader" and ?url= links
{
  const q = new URLSearchParams(location.search);
  const u = urlIn(q.get('url') || '') || urlIn(q.get('text') || '') || urlIn(q.get('u') || '');
  if (u) { window.history.replaceState(null, '', '/'); setTimeout(() => analyze(u), 400); }
}
})();
