'use strict';
/* Party Foul game server: serves the game page and relays room presence between phones.
   The host's browser runs the game; this server only passes messages around, so a restart
   just makes everyone reconnect and the host's screen re-sends the game state. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = process.env.PUBLIC_DIR || path.join(__dirname, 'public');
const MAX_PEERS_PER_ROOM = 40;   // 16 players plus the host, TV screens and stragglers
const MAX_ROOMS = 5000;
const MAX_ROOMS_PER_CONN = 4;
const MAX_PRESENCE_BYTES = 8192;
const ROOM_NAME = /^[a-z0-9][a-z0-9_.-]{0,47}$/;

const page = fs.readFileSync(path.join(PUBLIC, 'index.html'));
const pageGz = zlib.gzipSync(page);
const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-cache',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'"
};

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
  if (url === '/' || url === '/index.html') {
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const body = gz ? pageGz : page;
    res.writeHead(200, Object.assign({}, HEADERS, gz ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}, { 'content-length': body.length }));
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }
  res.writeHead(302, { location: '/' }); res.end();
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: false });
const rooms = new Map();   // room name -> Map(connection id -> connection)
const conns = new Set();
let seq = 0;

wss.on('connection', ws => {
  const c = { id: 'c' + (++seq).toString(36) + Math.random().toString(36).slice(2, 6), ws, pres: new Map(), alive: true, tokens: 80, at: Date.now() };
  conns.add(c);
  send(c, { t: 'hello', id: c.id });
  ws.on('pong', () => { c.alive = true; });
  ws.on('message', (data, isBinary) => {
    c.alive = true;
    const t = Date.now();
    c.tokens = Math.min(80, c.tokens + (t - c.at) * 0.04); c.at = t;   // about 40 messages a second, bursts of 80
    if (c.tokens < 1 || isBinary) return;
    c.tokens -= 1;
    let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send(c, { t: 'pong' });
    if (typeof m.room !== 'string' || !ROOM_NAME.test(m.room)) return;
    if (m.t === 'join') { join(c, m.room); return; }
    if (m.t === 'leave') { leave(c, m.room); return; }
    if (m.t === 'pres') {
      if (!c.pres.has(m.room) && !join(c, m.room)) return;
      const p = m.p && typeof m.p === 'object' && !Array.isArray(m.p) ? m.p : {};
      if (Buffer.byteLength(JSON.stringify(p)) > MAX_PRESENCE_BYTES) return;
      c.pres.set(m.room, p);
      broadcast(m.room, JSON.stringify({ t: 'pres', room: m.room, peer: c.id, p }), c);
    }
  });
  ws.on('close', () => { conns.delete(c); for (const name of [...c.pres.keys()]) leave(c, name); });
  ws.on('error', () => { });
});

function send(c, o) { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(o)); }
function join(c, name) {
  let r = rooms.get(name);
  if (!c.pres.has(name)) {
    if (c.pres.size >= MAX_ROOMS_PER_CONN) return false;
    if (!r) { if (rooms.size >= MAX_ROOMS) return false; r = new Map(); rooms.set(name, r); }
    if (r.size >= MAX_PEERS_PER_ROOM) { send(c, { t: 'full', room: name }); return false; }
    r.set(c.id, c); c.pres.set(name, {});
    broadcast(name, JSON.stringify({ t: 'pres', room: name, peer: c.id, p: {} }), c);
  }
  const peers = [];
  for (const o of r.values()) if (o !== c) peers.push({ peer: o.id, p: o.pres.get(name) || {} });
  send(c, { t: 'peers', room: name, peers });
  return true;
}
function leave(c, name) {
  c.pres.delete(name);
  const r = rooms.get(name);
  if (!r || !r.delete(c.id)) return;
  if (!r.size) rooms.delete(name);
  else broadcast(name, JSON.stringify({ t: 'left', room: name, peer: c.id }));
}
function broadcast(name, s, except) {
  const r = rooms.get(name); if (!r) return;
  for (const o of r.values()) if (o !== except && o.ws.readyState === 1) o.ws.send(s);
}

// drop connections that stopped answering (phones that slept, closed tabs)
const beat = setInterval(() => {
  for (const c of conns) {
    if (!c.alive) { c.ws.terminate(); continue; }
    c.alive = false;
    try { c.ws.ping(); } catch (e) { }
  }
}, 30000);

function shutdown() {
  clearInterval(beat);
  for (const c of conns) { try { c.ws.close(1012, 'restarting'); } catch (e) { } }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 4000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
server.listen(PORT, () => console.log('Party Foul is up on port ' + PORT));
