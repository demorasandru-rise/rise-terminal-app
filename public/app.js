// Rise Terminal · app de lanzamiento
{
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('rt_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('rt_' + k, JSON.stringify(v)); } catch (e) {} }
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

let ID = store.get('id');
if (!ID) { ID = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); store.set('id', ID); }

let SCHED = null, ST = null, DEMO = false, demoAt = null, view = 'inicio', installEvt = null;
let ME = store.get('me', { card: null, missions: {}, key: null, code: null, invites: 0 });

// ---------- dibujo del agente ----------
let gid = 0;
function bot(s, eye = '#9fffd0') {
  const g = 'rb' + (gid++);
  return `<svg width="${s}" height="${s}" viewBox="-50 -54 100 104" class="float" aria-hidden="true"><defs><radialGradient id="${g}" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9c3b6"/></radialGradient></defs><ellipse cx="0" cy="46" rx="20" ry="4" fill="rgba(79,227,154,.25)"/><line x1="0" y1="-38" x2="0" y2="-48" stroke="#d9b76e" stroke-width="3"/><circle cx="0" cy="-49" r="4" fill="${eye}"/><rect x="-46" y="-10" width="10" height="20" rx="4" fill="#d9b76e"/><rect x="36" y="-10" width="10" height="20" rx="4" fill="#d9b76e"/><circle r="38" fill="url(#${g})"/><rect x="-26" y="-13" width="52" height="28" rx="14" fill="#07090b"/><ellipse class="blink" cx="-11" cy="1" rx="5" ry="5.5" fill="${eye}"/><ellipse class="blink" cx="11" cy="1" rx="5" ry="5.5" fill="${eye}"/><path d="M-8 24 q8 5 16 0" stroke="#b9b2a4" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
}
const ring = p => `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="none" stroke="#1d1f23" stroke-width="5"/><circle class="p" cx="50" cy="50" r="45" fill="none" stroke="url(#rg)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(p / 100 * 282.7).toFixed(1)} 282.7" transform="rotate(-90 50 50)"/><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b76e"/><stop offset="1" stop-color="#4fe39a"/></linearGradient></defs></svg>`;

// ---------- estado ----------
function localState(now) {
  const done = SCHED.steps.filter(s => Date.parse(s.at) <= now);
  const last = done[done.length - 1] || null;
  const next = SCHED.steps.find(s => Date.parse(s.at) > now) || null;
  return {
    now, pct: last ? last.pct : 0, launch: SCHED.launch,
    unlocked: SCHED.modules.map((m, i) => done.some(s => s.mod === i)),
    step: last ? { t: last.t, b: last.b } : null, next: next ? { at: next.at, t: next.t } : null,
    stats: null, vapidPublicKey: null
  };
}
async function load() {
  try {
    const r = await fetch('api/state?id=' + encodeURIComponent(ID), { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw 0;
    ST = await r.json(); DEMO = false;
    if (ST.me) { ME = ST.me; store.set('me', ME); }
  } catch (e) { DEMO = true; }
  if (!SCHED) { try { SCHED = await (await fetch('schedule.json')).json(); } catch (e) { $('#app').innerHTML = '<div class="load">No se ha podido cargar Rise Terminal. Revisa tu conexión.</div>'; return false; } }
  if (DEMO) ST = localState(demoAt || Date.now());
  return true;
}
async function api(path, body) {
  if (DEMO) return null;
  const r = await fetch('api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ id: ID }, body)) });
  if (!r.ok) throw new Error('api');
  const me = await r.json(); ME = me; store.set('me', ME); return me;
}

// ---------- utilidades ----------
let tt;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('on'), 2600); }
function sheet(html) { $('#sheetIn').innerHTML = '<div class="grab"></div>' + html; $('#sheet').classList.add('on'); }
function closeSheet() { $('#sheet').classList.remove('on'); }
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('[data-close]')) closeSheet(); });
const fmtDate = iso => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
function inviteLink() { return location.origin + location.pathname + (ME.code ? '#invita-' + ME.code : ''); }
function tgShare(text, url) { return 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text); }

// ---------- vistas ----------
function demoBar() {
  if (!DEMO) return '';
  const opts = [['', 'Hoy']].concat(SCHED.steps.map(s => [s.at, fmtDate(s.at) + ' · ' + s.pct + ' %']));
  return `<div class="demo">Vista previa: simula el día <select id="demoSel" aria-label="Simular día">${opts.map(([v, t]) => `<option value="${v}" ${String(demoAt || '') === String(v ? Date.parse(v) + 60e3 : '') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
}
function head() { return `${demoBar()}<header><div class="logo"><i>R</i>Rise Terminal</div><span class="chip">${ST.pct >= 100 ? 'En línea' : ST.pct + ' %'}</span></header>`; }

function vInicio() {
  const started = !!ST.step;
  const ctaInstall = !standalone() ? `<button class="btn" data-a="install">Instalar Rise Terminal en tu móvil</button>`
    : (!ME.missions.notify ? `<button class="btn" data-a="notify">Activar el robot en tu pantalla</button>` : '');
  return `${head()}
  <div class="ringbox fade">${ring(ST.pct)}<div class="c">${bot(110)}<div class="pct">${ST.pct} %</div></div></div>
  <div class="step fade">${started ? `<b>${esc(ST.step.t)}</b><span>${esc(ST.step.b)}</span>` : `<b>Rise Terminal se está preparando</b><span>La carga empieza muy pronto. Activa los avisos para no perdértela.</span>`}</div>
  ${ST.pct < 100 ? `<div class="cd" id="cd"></div><p class="mute small" style="text-align:center;margin:-4px 0 0">Abre el 1 de enero a las 00:00</p>` : `<button class="btn" data-a="mt5">Conectar mi MT5</button>`}
  ${ctaInstall}
  <h2>Módulos</h2>
  <div class="list">${SCHED.modules.map((m, i) => { const st = SCHED.steps.find(s => s.mod === i); const on = ST.unlocked[i]; const isNew = on && ST.step && SCHED.steps.filter(s => Date.parse(s.at) <= ST.now).pop()?.mod === i;
    return `<button class="row" data-mod="${i}" ${on ? '' : 'aria-disabled="true"'}>${esc(m.n)}<span class="${isNew ? 'nw' : on ? 'ok' : 'lk'}">${isNew ? 'Nuevo hoy' : on ? 'Cargado' : (st ? fmtDate(st.at) : 'Pronto')}</span></button>`; }).join('')}</div>
  ${ST.stats ? `<h2>La comunidad</h2><div class="stats"><div><b>${ST.stats.cards}</b><small>tarjetas de trader creadas</small></div><div><b>${ST.stats.keys}/${ST.stats.maxKeys}</b><small>llaves de fundador</small></div></div>` : ''}`;
}
function vModulos() {
  return `${head()}<h1>Módulos</h1><p class="mute">Cada módulo se carga en su día. Pulsa los cargados para verlos.</p><div class="list">${SCHED.modules.map((m, i) => {
    const on = ST.unlocked[i], st = SCHED.steps.find(s => s.mod === i);
    return `<button class="mod${on ? '' : ' lock'}" data-mod="${i}"><span class="num">${on ? i + 1 : '··'}</span><span><b>${esc(m.n)}</b><small class="${on ? 'ok' : 'lk'}">${on ? 'Cargado · ver módulo' : 'Se carga el ' + (st ? fmtDate(st.at) : 'pronto')}</small></span></button>`;
  }).join('')}</div>`;
}
// test de la tarjeta
const QS = [
  { k: 'alias', q: '¿Cómo te llamamos en la terminal?', input: true },
  { k: 'asset', q: '¿Qué activo operas más?', o: ['Oro', 'Índices', 'Divisas', 'Cripto'] },
  { k: 'session', q: '¿En qué sesión te sientes más cómodo?', o: ['Asia', 'Londres', 'Nueva York'] },
  { k: 'style', q: '¿Cuánto mantienes una operación?', o: ['Minutos', 'Horas', 'Días'], map: ['Scalping', 'Intradía', 'Swing'] },
  { k: 'risk', q: 'El precio va contra ti. ¿Qué haces?', o: ['Respeto mi stop', 'Cierro antes del stop', 'Aguanto un poco más'], map: ['Disciplinado', 'Prudente', 'Arriesgado'] },
  { k: 'goal', q: '¿Qué buscas en Rise Terminal?', o: ['Constancia', 'Mejor análisis', 'Comunidad', 'Entender mis errores'] }
];
const TYPE = { Scalping: 'Francotirador', 'Intradía': 'Cazador', Swing: 'Estratega' };
let quiz = null;
function vTarjeta() {
  if (ME.card && !quiz) return `${head()}<h1>Tu tarjeta de trader</h1><p class="mute">Será tu perfil en Rise Terminal el 1 de enero.</p>${cardHtml(ME.card)}
    <button class="btn" data-a="sharecard">Compartir mi tarjeta</button><button class="btn g" data-a="redo">Repetir el test</button>`;
  if (!quiz) return `${head()}<div class="ringbox" style="width:180px">${bot(140)}</div><h1 style="text-align:center">Crea tu tarjeta de trader</h1><p class="mute" style="text-align:center">Seis preguntas. Tu agente necesita conocerte antes del 1 de enero.</p><button class="btn" data-a="start">Empezar</button>`;
  const q = QS[quiz.i];
  return `${head()}<div class="prog"><i style="width:${(quiz.i / QS.length * 100).toFixed(0)}%"></i></div><p class="mute small">Pregunta ${quiz.i + 1} de ${QS.length}</p><h1>${q.q}</h1>
   ${q.input ? `<form id="qf"><input class="t" id="alias" maxlength="20" placeholder="Tu nombre de trader" autocomplete="nickname" value="${esc(quiz.a.alias || '')}"><button class="btn" type="submit">Siguiente</button></form>`
   : `<div class="q">${q.o.map((o, j) => `<button data-opt="${j}">${o}</button>`).join('')}</div>`}`;
}
function cardHtml(c) {
  return `<div class="tc fade"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px"><div><div class="ty">${esc(c.type)}</div><div class="nm">${esc(c.alias)}</div></div>${bot(70)}</div>
  <div class="st"><div><b>${esc(c.asset)}</b>Activo favorito</div><div><b>${esc(c.session)}</b>Sesión</div><div><b>${esc(c.style)}</b>Estilo</div><div><b>${esc(c.risk)}</b>Perfil de riesgo</div></div>
  <div class="small mute" style="font-weight:700">${ME.key ? 'Miembro fundador · Llave nº ' + String(ME.key).padStart(4, '0') : 'Nivel 0 · 0 Rise Points'}</div></div>`;
}
async function answer(v) {
  const q = QS[quiz.i];
  quiz.a[q.k] = q.map ? q.map[v] : (q.o ? q.o[v] : v);
  quiz.i++;
  if (quiz.i >= QS.length) {
    const a = quiz.a;
    const card = { alias: a.alias || 'Trader Rise', asset: a.asset, session: a.session, style: a.style, risk: a.risk, type: TYPE[a.style] + ' de ' + a.session };
    quiz = null;
    try { await api('card', { card, ref: store.get('ref', '') }); } catch (e) { toast('No se ha podido guardar. Inténtalo de nuevo.'); }
    ME.card = card; ME.missions.card = true; store.set('me', ME);
    toast('Tarjeta creada');
  }
  render();
}
async function shareCard() {
  const c = ME.card, cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, '#2a2213'); bg.addColorStop(.6, '#0e0d0b'); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = '#5b4c2b'; g.lineWidth = 6; g.strokeRect(40, 40, 1000, 1270);
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bot(400).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  await new Promise(r => { img.onload = r; img.onerror = r; });
  try { g.drawImage(img, 600, 120, 400, 400); } catch (e) {}
  g.fillStyle = '#d9b76e'; g.font = '800 44px Manrope, sans-serif'; g.fillText('RISE TERMINAL', 100, 150);
  g.fillStyle = '#d9b76e'; g.font = '800 52px Manrope, sans-serif'; g.fillText(c.type, 100, 600);
  g.fillStyle = '#fff'; g.font = '800 110px Manrope, sans-serif'; g.fillText(c.alias, 100, 730);
  [['Activo', c.asset], ['Sesión', c.session], ['Estilo', c.style], ['Riesgo', c.risk]].forEach(([k, v], i) => {
    const x = 100 + (i % 2) * 450, y = 820 + Math.floor(i / 2) * 190;
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, 420, 160); g.fillStyle = '#a7adb4'; g.font = '700 34px Manrope, sans-serif'; g.fillText(k, x + 30, y + 60); g.fillStyle = '#fff'; g.font = '800 54px Manrope, sans-serif'; g.fillText(v, x + 30, y + 125);
  });
  g.fillStyle = '#a7adb4'; g.font = '700 36px Manrope, sans-serif'; g.fillText('Abre el 1 de enero', 100, 1250);
  const text = `Soy ${c.type} en Rise Terminal. ¿Y tú?`;
  try {
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    const file = new File([blob], 'tarjeta-rise.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text, url: inviteLink() }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  location.href = tgShare(text, inviteLink());
}
function vLlave() {
  const m = ME.missions || {};
  const keys = ST.stats ? `<div style="margin-top:14px" class="small"><b>Llaves reclamadas: ${ST.stats.keys} de ${ST.stats.maxKeys}</b><div class="bar"><i style="width:${(ST.stats.keys / ST.stats.maxKeys * 100).toFixed(1)}%"></i></div></div>` : '';
  const chk = '<svg width="14" height="14" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10" stroke="#0a0a0c" stroke-width="3.5" fill="none"/></svg>';
  const done = [m.card, m.notify, m.invite].filter(Boolean).length;
  return `${head()}<div class="key"><svg width="150" height="90" viewBox="0 0 150 90" aria-hidden="true"><circle cx="38" cy="45" r="28" fill="none" stroke="#d9b76e" stroke-width="10"/><circle cx="38" cy="45" r="10" fill="#d9b76e"/><rect x="64" y="40" width="80" height="10" rx="3" fill="#d9b76e"/><rect x="118" y="50" width="10" height="20" rx="2" fill="#d9b76e"/><rect x="100" y="50" width="10" height="14" rx="2" fill="#d9b76e"/></svg></div>
  ${ME.key ? `<h1 style="text-align:center">Eres miembro fundador</h1><div class="keyno">Nº ${String(ME.key).padStart(4, '0')}</div><p class="mute" style="text-align:center">Entrarás en Rise Terminal antes que nadie el 1 de enero.</p>`
  : `<h1>Llave de fundador</h1><p class="mute">Completa las tres misiones y entra en Rise Terminal antes que nadie el 1 de enero. ${done} de 3 completadas.</p>`}
  <div class="ms">
   <button data-a="m-card"><span class="c ${m.card ? 'd' : ''}">${m.card ? chk : ''}</span>Crea tu tarjeta de trader<small>${m.card ? '' : 'Ir'}</small></button>
   <button data-a="m-notify"><span class="c ${m.notify ? 'd' : ''}">${m.notify ? chk : ''}</span>Activa el robot en tu pantalla<small>${m.notify ? '' : 'Activar'}</small></button>
   <button data-a="m-invite"><span class="c ${m.invite ? 'd' : ''}">${m.invite ? chk : ''}</span>Invita a un trader a la comunidad<small>${m.invite ? ((ME.invites || 1) === 1 ? '1 invitado' : ME.invites + ' invitados') : 'Invitar'}</small></button>
  </div>${keys}`;
}

// ---------- acciones ----------
function installSheet() {
  if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; }); return; }
  sheet(isIOS ? `<h1>Instala Rise Terminal en tu iPhone</h1><p class="mute">Tarda diez segundos y así el robot podrá avisarte de cada módulo.</p>
    <div class="steps"><div>Abre esta página en Safari.</div><div>Pulsa el botón Compartir <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-3px"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg> de la barra inferior.</div><div>Elige «Añadir a pantalla de inicio».</div><div>Abre Rise Terminal desde el nuevo icono y activa los avisos.</div></div><button class="btn g" data-close>Entendido</button>`
  : `<h1>Instala Rise Terminal</h1><p class="mute">En Android, abre el menú del navegador (los tres puntos) y elige «Instalar aplicación» o «Añadir a pantalla de inicio».</p><button class="btn g" data-close>Entendido</button>`);
}
function b64(s) { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); }
async function enableNotify() {
  if (DEMO) return toast('Los avisos funcionarán cuando la app esté publicada');
  if (isIOS && !standalone()) return installSheet();
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.Notification) return toast('Este navegador no permite avisos');
  if (!ST.vapidPublicKey) return toast('Los avisos aún no están activados en el servidor');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return toast('Sin permiso no podemos avisarte');
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(ST.vapidPublicKey) });
    await api('subscribe', { sub: sub.toJSON() });
    toast('Robot activado: te avisaremos de cada módulo');
    render();
  } catch (e) { toast('No se han podido activar los avisos'); }
}
async function invite() {
  const url = inviteLink(), text = 'Estoy dentro de Rise Terminal. Abre el 1 de enero:';
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  location.href = tgShare(text, url);
}
function openModule(i) {
  if (!ST.unlocked[i]) { const st = SCHED.steps.find(s => s.mod === i); return toast('Este módulo se carga el ' + (st ? fmtDate(st.at) : 'pronto')); }
  const m = SCHED.modules[i];
  sheet(`<div class="vid">${m.video ? `<video src="${esc(m.video)}" autoplay muted loop playsinline></video>` : bot(200)}<div class="bub">Módulo ${i + 1} cargado</div></div>
   <h1>${esc(m.n)}</h1><p class="mute">${esc(m.d)}</p><ul class="b">${m.l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
   <a class="btn" href="${tgShare('Módulo ' + (i + 1) + ' de Rise Terminal cargado: ' + m.n, inviteLink())}">Compartir en el grupo</a><button class="btn g" data-close>Cerrar</button>`);
}

// ---------- render y eventos ----------
function render() {
  const V = { inicio: vInicio, modulos: vModulos, tarjeta: vTarjeta, llave: vLlave }[view] || vInicio;
  $('#app').innerHTML = V();
  document.querySelectorAll('nav.tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.v === view ? 'page' : 'false'));
  tick();
  const f = $('#qf'); if (f) { f.addEventListener('submit', e => { e.preventDefault(); answer($('#alias').value.trim().replace(/[<>]/g, '')); }); }
  const ds = $('#demoSel'); if (ds) ds.addEventListener('change', async () => { demoAt = ds.value ? Date.parse(ds.value) + 60e3 : null; await load(); render(); });
}
$('#app').addEventListener('click', e => {
  const b = e.target.closest('[data-a],[data-mod],[data-opt]'); if (!b) return;
  if (b.dataset.mod != null) return openModule(+b.dataset.mod);
  if (b.dataset.opt != null) return answer(+b.dataset.opt);
  const a = b.dataset.a;
  if (a === 'install') installSheet();
  else if (a === 'notify' || a === 'm-notify') { if (!(ME.missions || {}).notify) (standalone() || !isIOS ? enableNotify() : installSheet()); }
  else if (a === 'start' || a === 'redo') { quiz = { i: 0, a: {} }; render(); }
  else if (a === 'sharecard') shareCard();
  else if (a === 'm-card') { location.hash = 'tarjeta'; }
  else if (a === 'm-invite') invite();
  else if (a === 'mt5') toast('La conexión con MT5 se abre el 1 de enero');
});
function tick() {
  const el = $('#cd'); if (!el) return;
  const now = DEMO && demoAt ? demoAt : Date.now();
  const d = Math.max(0, Date.parse(SCHED.launch) - now);
  const u = [[Math.floor(d / 864e5), 'días'], [Math.floor(d / 36e5) % 24, 'horas'], [Math.floor(d / 6e4) % 60, 'min'], [Math.floor(d / 1e3) % 60, 'seg']];
  el.innerHTML = u.map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><small>${l}</small></div>`).join('');
}
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('invita-')) { store.set('ref', h.slice(7).replace(/[^a-f0-9]/g, '')); history.replaceState(null, '', location.pathname + '#inicio'); view = 'inicio'; }
  else if (h.startsWith('modulo-')) { view = 'modulos'; render(); return openModule(+h.slice(7) - 1); }
  else view = ['inicio', 'modulos', 'tarjeta', 'llave'].includes(h) ? h : 'inicio';
  closeSheet(); render(); scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
setInterval(tick, 1000);
setInterval(async () => { if (!document.hidden && !quiz) { await load(); if (!$('#sheet').classList.contains('on')) render(); } }, 60e3);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
load().then(ok => { if (ok) route(); });
}
