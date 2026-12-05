/* Mayn'oKraft - server multiplayer. Tanpa dependensi (WebSocket dibuat manual). Jalankan: node server.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
['data', 'worldgen', 'mansion', 'game', 'mobs'].forEach((f) => require('./shared/' + f + '.js'));
const MK = global.MK;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function startServer(port, opts) {
  opts = opts || {};
  const game = new MK.Game({ seed: opts.seed });
  const clients = new Map();            // id -> client
  let nextClient = 1;

  const server = http.createServer((req, res) => {
    let url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (url === '/') url = '/index.html';
    if (url === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ok: true, players: clients.size, time: game.time, day: game.dayNo(), night: game.isNight() })); }
    const base = url.startsWith('/shared/') ? __dirname : path.join(__dirname, 'public');
    const file = path.normalize(path.join(base, url));
    if (!file.startsWith(base)) { res.writeHead(403); return res.end('Forbidden'); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(buf);
    });
  });

  // ---------- WebSocket minimal (RFC 6455) ----------
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || (req.url || '').split('?')[0] !== '/ws') { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    socket.setNoDelay(true);
    const c = { id: 'c' + nextClient++, socket, buf: Buffer.alloc(0), frag: [], joined: false, alive: true, msgs: 0 };
    clients.set(c.id, c);
    socket.on('data', (d) => {
      c.buf = Buffer.concat([c.buf, d]);
      if (c.buf.length > 1 << 20) return socket.destroy();
      let f; while ((f = readFrame(c))) handleFrame(c, f);
    });
    const drop = () => { if (!clients.has(c.id)) return; clients.delete(c.id); game.removePlayer(c.id); c.alive = false; };
    socket.on('close', drop); socket.on('error', drop);
  });

  function readFrame(c) {
    const b = c.buf; if (b.length < 2) return null;
    const fin = !!(b[0] & 0x80), op = b[0] & 0x0f, masked = !!(b[1] & 0x80);
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return null; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return null; len = Number(b.readBigUInt64BE(2)); off = 10; }
    if (len > 1 << 18) { c.socket.destroy(); return null; }
    const need = off + (masked ? 4 : 0) + len; if (b.length < need) return null;
    let payload = b.subarray(off + (masked ? 4 : 0), need);
    if (masked) { const m = b.subarray(off, off + 4); payload = Buffer.from(payload); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
    c.buf = b.subarray(need);
    return { fin, op, payload };
  }
  function handleFrame(c, f) {
    if (f.op === 8) { c.socket.end(); return; }
    if (f.op === 9) { sendFrame(c, 10, f.payload); return; }
    if (f.op === 10) { c.alive = true; return; }
    if (f.op === 1 || f.op === 0) {
      c.frag.push(f.payload);
      if (!f.fin) return;
      const txt = Buffer.concat(c.frag).toString('utf8'); c.frag = [];
      let m; try { m = JSON.parse(txt); } catch (e) { return; }
      onMessage(c, m);
    }
  }
  function sendFrame(c, op, payload) {
    if (!c.socket.writable) return;
    const len = payload.length; let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    c.socket.write(Buffer.concat([head, payload]));
  }
  const send = (c, obj) => sendFrame(c, 1, Buffer.from(JSON.stringify(obj)));

  function onMessage(c, m) {
    if (m.t === 'join' && !c.joined) {
      if (clients.size > (opts.max || 40)) { send(c, { t: 'full' }); return c.socket.end(); }
      c.joined = true; game.addPlayer(c.id, m.name);
      send(c, { t: 'welcome', id: c.id, W: game.world.W, recipes: MK.RECIPES });
      return;
    }
    if (!c.joined) return;
    if (m.t === 'in') game.input(c.id, m);
    else if (m.t === 'act' && m.a && typeof m.a === 'object') game.act(c.id, m.a);
  }

  // ---------- loop ----------
  const DT = 1 / 20; let tickN = 0;
  const loop = setInterval(() => {
    game.tick(DT); tickN++;
    const evs = game.drain(), per = new Map();
    for (const e of evs) {
      if (e.k === 'layer') { const c = clients.get(e.to); if (c) send(c, { t: 'layer', data: game.layerData(e.id) }); continue; }
      for (const c of clients.values()) {
        if (!c.joined) continue;
        const p = game.players.get(c.id); if (!p) continue;
        if ((e.to && e.to !== c.id) || (e.layer && e.layer !== p.layer)) continue;
        if (e.layer && e.x != null && (Math.abs(e.x - p.x) > 40 || Math.abs(e.y - p.y) > 30)) continue;
        if (!per.has(c)) per.set(c, []); per.get(c).push(e);
      }
    }
    for (const [c, list] of per) send(c, { t: 'ev', e: list });
    if (tickN % 2 === 0) for (const c of clients.values()) {
      if (!c.joined) continue;
      const s = game.snapshot(c.id); if (s) send(c, { t: 'snap', s });
    }
  }, 1000 / 20);
  const ping = setInterval(() => { for (const c of clients.values()) sendFrame(c, 9, Buffer.alloc(0)); }, 20000);

  return new Promise((resolve) => server.listen(port, () => resolve({ server, game, clients, close() { clearInterval(loop); clearInterval(ping); for (const c of clients.values()) c.socket.destroy(); server.close(); } })));
}

module.exports = { startServer };
if (require.main === module) {
  const port = +process.env.PORT || 3000;
  startServer(port).then(() => console.log('Mayn\'oKraft berjalan di http://localhost:' + port));
}
