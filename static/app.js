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
    hint_pc: 'Press Ctrl+V to paste your link — download starts instantly',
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
    hint_pc: 'Ctrl+V চাপুন — ডাউনলোড সাথে সাথে শুরু হবে',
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
let lang = 'en';
const t = (k, v) => (I18N[lang][k] ?? I18N.en[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v?.[x] ?? '');
function applyLang() {
  document.documentElement.lang = lang;
  $$('[data-i18n]').forEach(el => { const s = t(el.dataset.i18n); el.dataset.i18n.startsWith('ios') ? (el.innerHTML = s) : (el.textContent = s); });
  $$('[data-i18n-ph]').forEach(el => el.placeholder = t(el.dataset.i18nPh));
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
  updateProc(active, p);
  document.body.classList.toggle('has-dl', jobs.size > 0);
  updateHint();
}
function updateProc(active, p) {
  const panel = $('#procPanel'); if (!panel) return;
  const job = active[0];
  if (!job && !analyzing) { panel.hidden = true; return; }
  panel.hidden = false;
  const s = job?.snap;
  const procOnly = s && s.items.some(i => i.st === 'processing') && !s.items.some(i => i.st === 'downloading');
  let stage = 'fetch', label = t('fetching');
  if (job && s) {
    if (s.status === 'done') { stage = 'done'; label = t('st_done'); }
    else if (procOnly) { stage = 'process'; label = t('st_processing') + '…'; }
    else if (s.status === 'running') { stage = 'download'; label = t('st_downloading') + '…'; }
    else { stage = 'fetch'; label = t('st_queued') + '…'; }
  }
  $('#procStage').textContent = label;
  const pct = job ? Math.round(p) : 0;
  $('#procPct').textContent = pct + '%';
  $('#procBar').style.transform = `scaleX(${pct / 100})`;
  $('#procSpeed').textContent = s?.sp ? fmtBytes(s.sp) + '/s' : '';
  $('#procEta').textContent = s?.eta != null && s.status === 'running' ? fmtTime(s.eta) + ' ' + t('left') : '';
  const order = ['fetch', 'download', 'process', 'done'];
  $$('#procPanel .proc-steps span').forEach(el => {
    const i = order.indexOf(el.dataset.step), cur = order.indexOf(stage);
    el.className = i < cur ? 'done' : i === cur ? 'on' : '';
  });
}
function updateHint() {
  const active = [...jobs.values()].some(j => !j.final);
  $('#hint').textContent = active ? t('hint_busy') : t(matchMedia('(pointer:fine)').matches ? 'hint_pc' : 'hint');
}


/* ───────────────────────── real 3D sphere (WebGL) ───────────────────────── */
(() => {
  const cv = $('#sphereCanvas'); if (!cv) return;
  const gl = cv.getContext('webgl', { alpha: true, antialias: true });
  if (!gl) return;                       // CSS sphere remains as fallback
  const vs = `attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }`;
  const fs = `
    precision highp float; varying vec2 v;
    uniform float uT; uniform vec2 uTilt; uniform float uBoost;
    float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float noise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
    mat3 rotY(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
    mat3 rotX(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
    void main(){
      vec2 uv = v; float r2 = dot(uv,uv);
      if (r2 > 1.) discard;
      vec3 n = vec3(uv, sqrt(1.-r2));                       // sphere normal
      vec3 sp = rotX(uTilt.x) * rotY(uT + uTilt.y) * n;     // rotating surface point
      float neb = fbm(sp*2.6 + vec3(0.,0.,uT*.05));
      float neb2 = fbm(sp*5.5 - vec3(uT*.03));
      vec3 base = mix(vec3(.012,.012,.016), vec3(.10,.10,.12), neb);
      base += vec3(.55,.55,.58) * pow(neb,3.) * .5;         // grey nebula (fully black theme)
      base += vec3(.4,.4,.42) * pow(neb2,4.) * .4;          // grey nebula
      base += vec3(1.) * smoothstep(.86,.98,neb2) * .35;    // bright veins
      vec3 L = normalize(vec3(-.55,.65,.75));
      float diff = clamp(dot(n,L),0.,1.);
      vec3 col = base * (.18 + 1.15*diff);
      vec3 H = normalize(L + vec3(0.,0.,1.));
      col += vec3(1.) * pow(clamp(dot(n,H),0.,1.),90.) * .9;          // specular hotspot
      col += vec3(.9,.9,.92) * pow(clamp(dot(n,H),0.,1.),14.) * .14;   // soft sheen
      float fres = pow(1.-n.z, 2.6);
      col += vec3(.8,.8,.85) * fres * (.35 + .25*uBoost);             // white rim light
      col *= .55 + .45*smoothstep(1.,.55,r2);                          // limb darkening
      float alpha = smoothstep(1.,.985,sqrt(r2));
      gl_FragColor = vec4(col, alpha);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(prog, 'uT'), uTilt = gl.getUniformLocation(prog, 'uTilt'),
        uBoost = gl.getUniformLocation(prog, 'uBoost');
  document.body.classList.add('gl-sphere');
  let ang = 0, last = performance.now(), boostCur = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (document.hidden) return;
    const size = Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2));
    if (size && cv.width !== size) { cv.width = cv.height = size; gl.viewport(0, 0, size, size); }
    boostCur += ((space.boost ? 1 : 0) - boostCur) * Math.min(dt * 3, 1);
    if (!reduce) ang += dt * (.22 + boostCur * .9);         // sphere keeps rotating; faster while downloading
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uT, ang);
    gl.uniform2f(uTilt, tiltX * .012, tiltY * .02);
    gl.uniform1f(uBoost, boostCur);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  requestAnimationFrame(frame);
})();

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
  const N = 0;
  const P = Array.from({ length: N }, () => ({
    a: Math.random() * 6.283, r: 1.18 + Math.pow(Math.random(), 1.7) * 1.9, y: (Math.random() - .5),
    s: .5 + Math.random() * 1.3, tint: Math.random() < .16 ? (Math.random() < .5 ? '139,123,255' : '55,230,255') : '255,255,255',
  }));
  P.forEach(p => p.w = .55 / Math.pow(p.r, 1.5));
  const far = Array.from({ length: innerWidth < 640 ? 240 : 380 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.7 + .3, p: Math.random() * 6, vx: (Math.random() - .5) * .012, vy: .004 + Math.random() * .014, tint: Math.random() < .18 ? (Math.random() < .5 ? '139,123,255' : '55,230,255') : '255,255,255' }));
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, .05); last = now;
    space.cur += (1 + space.boost - space.cur) * Math.min(dt * 2.5, 1);
    bx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
    for (const s of far) {
      if (!reduce) { s.x += s.vx * dt * space.cur; s.y += s.vy * dt * space.cur;
        if (s.y > 1.02) { s.y = -.02; s.x = Math.random(); }
        if (s.x > 1.02) s.x = -.02; else if (s.x < -.02) s.x = 1.02; }
      const a = .3 + .35 * Math.sin(now / 900 + s.p);
      bx.fillStyle = `rgba(${s.tint},${a})`;
      bx.beginPath(); bx.arc(s.x * W, s.y * H, s.s, 0, 6.283); bx.fill();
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

/* ───────────────────────── paste popup (Paste / Cancel only) ───────────────────────── */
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
async function readClip() {
  try { return urlIn(await navigator.clipboard.readText()); } catch { return null; }
}
const pastePop = $('#pastePop');
const openPaste = () => { pastePop.hidden = false; };
const closePaste = () => { pastePop.hidden = true; };
pastePop.addEventListener('click', e => { if (e.target.closest('[data-close-paste]')) closePaste(); });
orb.addEventListener('click', () => {
  orb.classList.remove('dip'); void orb.offsetWidth; orb.classList.add('dip');          // dips down, then rises back
  try { if (typeof DeviceOrientationEvent?.requestPermission === 'function') DeviceOrientationEvent.requestPermission().catch(() => {}); } catch {}
  openPaste();
});
orb.addEventListener('animationend', e => { if (e.animationName === 'dip') orb.classList.remove('dip'); });
$('#pasteGo').addEventListener('click', async () => {
  const u = await readClip();            // must run inside this click (user gesture)
  closePaste();
  if (!u) { toast('No link found in clipboard. Copy a video link first.', 'err', 4500); return; }
  startFromUrl(u);
});

addEventListener('paste', e => {
  if (e.target.closest('input,textarea,[contenteditable]')) return;
  const u = urlIn(e.clipboardData?.getData('text') || '');
  if (!u) return;
  e.preventDefault(); closePaste(); closePop();
  orb.classList.remove('dip'); void orb.offsetWidth; orb.classList.add('dip');
  startFromUrl(u);
});

let starting = false, analyzing = false;
let pending = null;   // {info, kind, quality}
const confirmPop = $('#confirmPop');
const closeConfirm = () => { confirmPop.hidden = true; pending = null; $('#cfPreview').innerHTML = ''; };
confirmPop.addEventListener('click', e => { if (e.target.closest('[data-close-confirm]')) closeConfirm(); });

function showConfirm(info) {
  pending = { info, kind: 'video', quality: 'best' };
  const pv = $('#cfPreview');
  const yt = (info.url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/) || [])[1];
  if (yt) pv.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0" title="Video preview" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`;
  else if (/\.(mp4|webm|mov)(\?|$)/i.test(info.url)) pv.innerHTML = `<video src="${esc(info.url)}" controls playsinline preload="metadata" ${info.thumbnail ? `poster="${esc(info.thumbnail)}"` : ''}></video>`;
  else pv.innerHTML = info.thumbnail ? `<img src="${esc(info.thumbnail)}" alt="Video preview">` : '<div class="cf-noprev">No preview</div>';
  $('#cfPlat').textContent = platName(info.platform) || hostOf(info.url);
  $('#cfDur').textContent = info.duration ? fmtTime(info.duration) : '';
  $('#cfTitle').textContent = info.title || 'Video';
  $('#cfBy').textContent = info.uploader || hostOf(info.url);
  renderConfirm();
  confirmPop.hidden = false;
}
function renderConfirm() {
  if (!pending) return;
  $$('#cfKind button').forEach(b => b.classList.toggle('on', b.dataset.k === pending.kind));
  const chips = $('#cfChips');
  if (pending.kind === 'audio') {
    $('#cfQLabel').textContent = t('format');
    chips.innerHTML = ['mp3', 'm4a'].map(f =>
      `<button class="chip ${pending.quality === f ? 'on' : ''}" data-q="${f}">${f.toUpperCase()}</button>`).join('');
    if (!['mp3', 'm4a'].includes(pending.quality)) pending.quality = 'mp3';
  } else {
    $('#cfQLabel').textContent = t('quality');
    const hs = (pending.info.heights || []).filter(h => h >= 144);
    const opts = [['best', t('best') + (hs.length ? ' · ' + hs[0] + 'p' : '')], ...hs.map(h => [String(h), h + 'p'])];
    if (!opts.some(([v]) => v === pending.quality)) pending.quality = 'best';
    chips.innerHTML = opts.map(([v, label]) =>
      `<button class="chip ${pending.quality === v ? 'on' : ''}" data-q="${v}">${esc(label)}</button>`).join('');
  }
  $$('#cfChips .chip').forEach(c => c.addEventListener('click', () => { pending.quality = c.dataset.q; renderConfirm(); }));
}
$$('#cfKind button').forEach(b => b.addEventListener('click', () => {
  if (!pending) return;
  pending.kind = b.dataset.k;
  pending.quality = pending.kind === 'audio' ? 'mp3' : 'best';
  renderConfirm();
}));
$('#cfGo').addEventListener('click', async () => {
  if (!pending || starting) return;
  const { info, kind, quality } = pending;
  closeConfirm();
  starting = true; analyzing = true; refreshOrb();
  try {
    const r2 = await fetch('/api/download', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: info.url, kind, quality: kind === 'audio' ? 'best' : quality,
        audio_fmt: kind === 'audio' ? quality : 'mp3', playlist: false, title: info.title }) });
    const j = await r2.json().catch(() => ({}));
    if (!r2.ok) throw new Error(j.detail || 'Failed (' + r2.status + ')');
    addJob({ id: j.job, url: info.url, title: info.title, thumb: info.thumbnail, platform: platName(info.platform) || hostOf(info.url),
      kind, quality: kind === 'audio' ? quality.toUpperCase() : (quality === 'best' ? 'Best' : quality + 'p'),
      playlist: false, total: 1, ts: Date.now(), titles: [info.title] });
    toast(t('started')); askNotify();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { toast(navigator.onLine ? e.message : t('offline'), 'err', 5200); }
  finally { starting = false; analyzing = false; refreshOrb(); }
});

async function startFromUrl(url) {
  if (starting) return;
  starting = true; analyzing = true; refreshOrb();
  try {
    const r = await fetch('/api/info?url=' + encodeURIComponent(url));
    const info = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(info.detail || 'Failed (' + r.status + ')');
    if (info.type === 'playlist') throw new Error('Playlist download is coming soon. Paste a single video link.');
    showConfirm(info);
  } catch (e) { toast(navigator.onLine ? e.message : t('offline'), 'err', 5200); }
  finally { starting = false; analyzing = false; refreshOrb(); }
}
const analyze = startFromUrl;   // history "download again" + share-target reuse the same flow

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
  else if (a === 'redo') { startFromUrl(job.meta.url); }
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
  if (b.dataset.h === 'redo') { closeDrawer(); startFromUrl(h.url); }
  else if (b.dataset.h === 'copy') { try { await navigator.clipboard.writeText(h.url); toast(t('copied')); } catch {} }
  else { history = history.filter(x => x.id !== id); store.set('ud_history', history); renderHistory(); }
});
$('#clearHist').addEventListener('click', () => { history = []; store.set('ud_history', history); renderHistory(); });
const drawerWrap = $('#drawerWrap'), drawer = $('#drawer');
const openDrawer = () => { renderHistory(); drawerWrap.hidden = false; drawer.classList.remove('out'); document.body.style.overflow = 'hidden'; };
function closeDrawer() { if (drawerWrap.hidden) return; drawer.classList.add('out'); setTimeout(() => { drawerWrap.hidden = true; document.body.style.overflow = ''; }, 230); }
$('#histBtn').addEventListener('click', openDrawer);
drawerWrap.addEventListener('click', e => { if (e.target.closest('[data-close-drawer]')) closeDrawer(); });
addEventListener('keydown', e => { if (e.key === 'Escape') { closePaste(); closeConfirm(); closeDrawer(); closePop(); } });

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
