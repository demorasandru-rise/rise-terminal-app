// Rise Terminal · servidor de la app de lanzamiento
// Sirve la app (carpeta public), guarda tarjetas, misiones y suscripciones push
// y envía los avisos del calendario a la hora programada.
const express = require('express');
const webpush = require('web-push');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json');
const ADMIN = process.env.ADMIN_TOKEN || '';
const PUB = process.env.VAPID_PUBLIC_KEY || '';
const PRIV = process.env.VAPID_PRIVATE_KEY || '';
const CONTACT = process.env.VAPID_CONTACT || 'mailto:admin@example.com';
const MAX_KEYS = +(process.env.MAX_KEYS || 500);
const SCHEDULE = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'schedule.json'), 'utf8'));

if (PUB && PRIV) webpush.setVapidDetails(CONTACT, PUB, PRIV);
else console.warn('Sin claves VAPID: las notificaciones push están desactivadas.');

// ---------- almacenamiento en un archivo JSON ----------
let db = { users: {}, subs: {}, sent: [], override: {}, keys: 0 };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DATA, 'utf8'))); } catch (e) { /* primera ejecución */ }
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(DATA), { recursive: true });
    const tmp = DATA + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DATA);
  }, 300);
}

// ---------- estado de la campaña ----------
function state(now = Date.now()) {
  const done = SCHEDULE.steps.filter(s => Date.parse(s.at) <= now);
  const last = done[done.length - 1] || null;
  let pct = last ? last.pct : 0;
  if (db.override.pct != null && db.override.pct > pct) pct = db.override.pct;
  const unlocked = SCHEDULE.modules.map((m, i) =>
    done.some(s => s.mod === i) || (db.override.unlock || []).includes(i));
  const next = SCHEDULE.steps.find(s => Date.parse(s.at) > now) || null;
  // Si la carga se ha adelantado a mano (retos), se muestra el mensaje del paso alcanzado.
  const shown = SCHEDULE.steps.filter(s => s.pct <= pct).pop() || last;
  const users = Object.values(db.users);
  return {
    now, pct, unlocked, launch: SCHEDULE.launch,
    step: shown ? { t: shown.t, b: shown.b } : null,
    next: next ? { at: next.at, t: next.t } : null,
    stats: { cards: users.filter(u => u.card).length, keys: db.keys, maxKeys: MAX_KEYS, subs: Object.keys(db.subs).length },
    vapidPublicKey: PUB || null
  };
}

function user(id) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(id)) return null;
  if (!db.users[id]) db.users[id] = { created: Date.now(), code: crypto.randomBytes(4).toString('hex'), missions: {}, invites: 0 };
  return db.users[id];
}
function checkKey(u) {
  const m = u.missions;
  if (!u.key && m.card && m.notify && m.invite && db.keys < MAX_KEYS) { db.keys++; u.key = db.keys; }
}
function publicUser(u) { return { card: u.card || null, missions: u.missions, key: u.key || null, code: u.code, invites: u.invites }; }

// ---------- push ----------
async function pushAll(payload) {
  if (!PUB) return { sent: 0, failed: 0 };
  let sent = 0, failed = 0;
  const body = JSON.stringify(payload);
  await Promise.all(Object.entries(db.subs).map(async ([k, sub]) => {
    try { await webpush.sendNotification(sub, body, { TTL: 3600 }); sent++; }
    catch (e) { failed++; if (e.statusCode === 404 || e.statusCode === 410) delete db.subs[k]; }
  }));
  save();
  return { sent, failed };
}
// Cada minuto: envía el aviso de cada paso del calendario que ya ha llegado.
setInterval(async () => {
  const now = Date.now();
  for (const s of SCHEDULE.steps) {
    // Solo los pasos de la última hora, para no reenviar el historial al arrancar tarde.
    if (Date.parse(s.at) <= now && now - Date.parse(s.at) < 3600e3 && !db.sent.includes(s.at)) {
      db.sent.push(s.at); save();
      const r = await pushAll({ title: s.t, body: s.b, url: s.mod != null ? '/#modulo-' + (s.mod + 1) : '/' });
      console.log('Aviso enviado:', s.t, r);
    }
  }
}, 60e3);

// ---------- API ----------
const app = express();
app.use(express.json({ limit: '20kb' }));
app.disable('x-powered-by');

app.get('/api/state', (req, res) => {
  const out = state();
  const u = req.query.id ? user(String(req.query.id)) : null;
  if (u) out.me = publicUser(u);
  res.set('Cache-Control', 'no-store').json(out);
});

app.post('/api/card', (req, res) => {
  const u = user(req.body.id);
  if (!u) return res.status(400).json({ error: 'id' });
  const c = req.body.card || {};
  const clean = v => String(v || '').replace(/[<>]/g, '').slice(0, 40);
  u.card = { alias: clean(c.alias) || 'Trader Rise', type: clean(c.type), asset: clean(c.asset), session: clean(c.session), style: clean(c.style), risk: clean(c.risk) };
  u.missions.card = true;
  const ref = String(req.body.ref || '');
  if (ref && !u.ref && ref !== u.code) {
    const inviter = Object.values(db.users).find(x => x.code === ref);
    if (inviter) { u.ref = ref; inviter.invites++; inviter.missions.invite = true; checkKey(inviter); }
  }
  checkKey(u); save();
  res.json(publicUser(u));
});

app.post('/api/subscribe', (req, res) => {
  const u = user(req.body.id);
  const sub = req.body.sub;
  if (!u || !sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) return res.status(400).json({ error: 'datos' });
  db.subs[crypto.createHash('sha1').update(sub.endpoint).digest('hex')] = { endpoint: sub.endpoint, keys: sub.keys };
  u.missions.notify = true; checkKey(u); save();
  res.json(publicUser(u));
});

// ---------- administración (cabecera x-admin-token) ----------
function admin(req, res, next) {
  if (!ADMIN || req.get('x-admin-token') !== ADMIN) return res.status(401).json({ error: 'no autorizado' });
  next();
}
// Enviar un aviso a todos: {"title":"…","body":"…","url":"/"}
app.post('/api/admin/push', admin, async (req, res) => {
  const { title, body, url } = req.body || {};
  if (!title) return res.status(400).json({ error: 'title' });
  res.json(await pushAll({ title: String(title), body: String(body || ''), url: url || '/' }));
});
// Adelantar la carga (retos superados): {"pct":40,"unlock":[1]}
app.post('/api/admin/override', admin, (req, res) => {
  const { pct, unlock } = req.body || {};
  if (pct != null) db.override.pct = Math.max(0, Math.min(100, +pct));
  if (Array.isArray(unlock)) db.override.unlock = unlock.map(Number).filter(n => n >= 0 && n < SCHEDULE.modules.length);
  save(); res.json(state());
});
app.get('/api/admin/stats', admin, (req, res) => res.json(state().stats));

app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, p) {
    if (p.endsWith('sw.js')) res.set('Cache-Control', 'no-cache');
    if (p.endsWith('.webmanifest')) res.type('application/manifest+json');
  }
}));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => console.log('Rise Terminal en http://localhost:' + PORT));
