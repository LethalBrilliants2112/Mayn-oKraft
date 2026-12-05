/* Mayn'oKraft - client: render canvas, joystick kiri, tombol kanan, HUD, mode solo & multiplayer. */
(function () {
  const { G, O, CFG, TILES: T, ITEMS, MOBS } = MK;
  const $ = (id) => document.getElementById(id);
  const cvs = $('game'), ctx = cvs.getContext('2d');
  const lcv = document.createElement('canvas'), lctx = lcv.getContext('2d');
  let W = 0, H = 0, TS = 32, dpr = 1, sprites = null;

  // ---------- state ----------
  const S = { conn: null, myId: null, layer: null, snap: null, you: null, ents: new Map(), pls: new Map(), fx: [], playing: false, swing: -9, hurtT: 0, sprint: false, mouseAim: false, mini: null, miniT: 0, lastInv: '', toastN: 0, pick: null, panel: null };
  const disp = { x: 0, y: 0, layer: null };
  const sprintBtn = () => S.sprint;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cvs.width = W * dpr; cvs.height = H * dpr; lcv.width = cvs.width; lcv.height = cvs.height;
    const ts = Math.max(28, Math.min(52, Math.round(Math.sqrt(W * H) / 18)));
    if (!sprites || ts !== TS) { TS = ts; sprites = makeSprites(TS); }
  }
  addEventListener('resize', resize); resize();

  // ---------- koneksi: solo (engine lokal) & multiplayer (WebSocket) ----------
  const handlers = {
    layer(L) { S.layer = L; if (L.id === 'surface') buildMini(L); showWhere(L.name); },
  };
  function setLayer(L) { handlers.layer(L); }

  function startSolo(name) {
    $('menuMsg').textContent = 'Membuat dunia...';
    setTimeout(() => {
      const game = new MK.Game({ seed: (Math.random() * 1e9) | 0 });
      const p = game.addPlayer('solo', name);
      S.myId = 'solo'; window.__game = game;
      let last = performance.now(), acc = 0;
      const pump = () => {
        const now = performance.now(); acc += Math.min(0.25, (now - last) / 1000); last = now;
        while (acc >= 0.05) { game.tick(0.05); acc -= 0.05; }
        for (const e of game.drain()) {
          if (e.to && e.to !== 'solo') continue;
          if (e.k === 'layer') { setLayer(game.layers.get(e.id)); continue; }
          if (e.layer && e.layer !== p.layer) continue;
          onEvent(e);
        }
        onSnap(game.snapshot('solo'));
      };
      S.conn = {
        input: (d) => game.input('solo', d), act: (a) => game.act('solo', a), close() { clearInterval(S.timer); },
      };
      S.timer = setInterval(pump, 40);
      enterGame();
    }, 30);
  }

  function startMulti(name) {
    $('menuMsg').textContent = 'Menghubungkan...';
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    let opened = false;
    ws.onopen = () => { opened = true; ws.send(JSON.stringify({ t: 'join', name })); };
    ws.onerror = () => { $('menuMsg').textContent = 'Tidak bisa terhubung ke server multiplayer.'; };
    ws.onclose = () => { if (S.playing) { leaveGame(); $('menuMsg').textContent = 'Koneksi terputus dari server.'; } else if (!opened) $('menuMsg').textContent = 'Server multiplayer tidak tersedia. Pakai mode Solo atau jalankan: node server.js'; };
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === 'welcome') { S.myId = m.id; S.conn = { input: (d) => ws.send(JSON.stringify({ t: 'in', ...d })), act: (a) => ws.send(JSON.stringify({ t: 'act', a })), close() { ws.close(); } }; enterGame(); }
      else if (m.t === 'layer') { const d = m.data, n = d.w * d.h; setLayer({ id: d.id, name: d.name, kind: d.kind, w: d.w, h: d.h, ground: MK.decodeRLE(d.ground, n), obj: MK.decodeRLE(d.obj, n) }); }
      else if (m.t === 'snap') onSnap(m.s);
      else if (m.t === 'ev') for (const e of m.e) onEvent(e);
      else if (m.t === 'full') $('menuMsg').textContent = 'Server penuh.';
    };
  }

  function enterGame() {
    S.playing = true; $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); $('menuMsg').textContent = '';
    S.ents.clear(); S.pls.clear(); disp.layer = null; S.lastInv = '';
    renderHotbar(true);
  }
  function leaveGame() {
    S.playing = false; if (S.conn) S.conn.close(); S.conn = null; S.snap = null; S.layer = null;
    $('hud').classList.add('hidden'); $('dead').classList.add('hidden'); $('panel').classList.add('hidden'); $('menu').classList.remove('hidden');
  }

  // ---------- event & snapshot ----------
  function onEvent(e) {
    switch (e.k) {
      case 'msg': toast(e.s); break;
      case 'got': toast('+' + e.n + ' ' + ITEMS[e.id].e + ' ' + ITEMS[e.id].name); break;
      case 'hurt': S.hurtT = performance.now(); $('hurt').style.opacity = 1; setTimeout(() => ($('hurt').style.opacity = 0), 120); break;
      case 'dead': $('dead').classList.remove('hidden'); $('deadBy').textContent = e.by ? 'Dikalahkan oleh ' + e.by : ''; break;
      case 'swing': S.swing = performance.now(); break;
      case 'tile': if (S.layer && e.layer === S.layer.id) { S.layer.obj[e.i] = e.obj; S.layer.ground[e.i] = e.ground; } break;
      case 'tilehit': S.fx.push({ k: 'tile', i: e.i, t: performance.now() }); break;
      case 'mobhit': S.fx.push({ k: 'hit', x: e.x, y: e.y, t: performance.now() }); break;
      case 'mobdie': S.fx.push({ k: 'die', x: e.x, y: e.y, t: performance.now(), m: e.m }); break;
      case 'summon': S.fx.push({ k: 'die', x: e.x, y: e.y, t: performance.now(), m: 'summon' }); break;
      case 'fx': if (e.t === 'tame') S.fx.push({ k: 'heart', t: performance.now() }); break;
    }
  }
  function onSnap(s) {
    if (!s) return;
    S.snap = s; S.you = s.you;
    if (disp.layer !== s.layer) { disp.layer = s.layer; disp.x = s.you.x; disp.y = s.you.y; S.ents.clear(); S.pls.clear(); }
    const keep = new Set();
    for (const e of s.ents) { keep.add(e.i); let d = S.ents.get(e.i); if (!d) { d = { x: e.x, y: e.y }; S.ents.set(e.i, d); } Object.assign(d, { tx: e.x, ty: e.y, k: e.k, h: e.h, fx: e.fx, fy: e.fy, f: e.f }); }
    for (const id of [...S.ents.keys()]) if (!keep.has(id)) S.ents.delete(id);
    const kp = new Set();
    for (const e of s.ps) { kp.add(e.i); let d = S.pls.get(e.i); if (!d) { d = { x: e.x, y: e.y }; S.pls.set(e.i, d); } Object.assign(d, { tx: e.x, ty: e.y, n: e.n, h: e.h, fx: e.fx, fy: e.fy, s: e.s }); }
    for (const id of [...S.pls.keys()]) if (!kp.has(id)) S.pls.delete(id);
    updateHud(s);
  }

  // ---------- HUD ----------
  function toast(s) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = s; const box = $('toasts');
    box.appendChild(d); while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(() => d.remove(), 2600);
  }
  let whereT = 0;
  function showWhere(n) { $('where').textContent = n === 'surface' ? '' : '📍 ' + n; if (n !== 'surface') { clearTimeout(whereT); } }
  function slotHTML(s, i, showNum) {
    if (!s) return (showNum ? `<em>${i + 1}</em>` : '');
    const it = ITEMS[s.id]; let h = (showNum ? `<em>${i + 1}</em>` : '') + it.e;
    if (s.n > 1) h += `<b>${s.n}</b>`;
    if (it.tool && s.d != null) h += `<u><i style="width:${Math.max(0, Math.min(100, (s.d / it.tool.dur) * 100))}%"></i></u>`;
    return h;
  }
  function renderHotbar(force) {
    const you = S.you; const inv = you ? you.inv : new Array(CFG.SLOTS).fill(null);
    const key = JSON.stringify(inv) + (you ? you.sel : 0);
    if (!force && key === S.lastInv) return; S.lastInv = key;
    const hb = $('hotbar'); hb.innerHTML = '';
    for (let i = 0; i < 8; i++) {
      const d = document.createElement('div'); d.className = 'slot' + (you && you.sel === i ? ' sel' : ''); d.innerHTML = slotHTML(inv[i], i, true);
      d.onpointerdown = (e) => { e.preventDefault(); S.conn && S.conn.act({ t: 'sel', i }); };
      hb.appendChild(d);
    }
    if (S.panel) renderPanel();
  }
  function updateHud(s) {
    const y = s.you;
    $('bHp').style.width = y.hp + '%'; $('tHp').textContent = y.hp + (y.poison ? ' ☠' : '');
    $('bFood').style.width = y.hunger + '%'; $('bWater').style.width = y.thirst + '%';
    const ph = s.t % (CFG.DAY + CFG.NIGHT), night = ph >= CFG.DAY, left = Math.ceil(night ? CFG.DAY + CFG.NIGHT - ph : CFG.DAY - ph);
    $('clockIcon').textContent = night ? '🌙' : '☀️'; $('clockDay').textContent = 'Hari ' + s.day;
    $('clockT').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') + (night ? ' sampai pagi' : ' sampai malam');
    $('info').textContent = '👥 ' + (s.players || 1) + ' pemain' + (S.myId === 'solo' ? ' (solo)' : '');
    $('milk').classList.toggle('hidden', !y.milk); if (y.milk) $('milk').firstChild.style.width = Math.round(y.milk * 100) + '%';
    if (y.dead) { $('dead').classList.remove('hidden'); const b = $('btnRespawn'); b.disabled = y.rt > 0; b.textContent = y.rt > 0 ? 'Hidup lagi (' + Math.ceil(y.rt) + ')' : 'Hidup lagi'; }
    else $('dead').classList.add('hidden');
    if (s.layer !== 'surface') showWhere(s.lname);
    renderHotbar(false);
  }

  // ---------- panel tas & crafting ----------
  function openPanel(tab) { S.panel = tab; $('panel').classList.remove('hidden'); renderPanel(); }
  function closePanel() { S.panel = null; S.pick = null; $('panel').classList.add('hidden'); }
  function renderPanel() {
    $('tabBag').classList.toggle('on', S.panel === 'bag'); $('tabCraft').classList.toggle('on', S.panel === 'craft');
    $('bagView').classList.toggle('hidden', S.panel !== 'bag'); $('craftView').classList.toggle('hidden', S.panel !== 'craft');
    const inv = S.you ? S.you.inv : [];
    if (S.panel === 'bag') {
      const g = $('bagGrid'); g.innerHTML = '';
      for (let i = 0; i < CFG.SLOTS; i++) {
        const d = document.createElement('div'); d.className = 'slot' + (S.you && S.you.sel === i ? ' sel' : '') + (S.pick === i ? ' pick' : ''); d.innerHTML = slotHTML(inv[i], i, false);
        if (inv[i]) d.title = ITEMS[inv[i].id].name;
        d.onclick = () => { if (S.pick == null) { S.pick = i; S.conn.act({ t: 'sel', i }); } else if (S.pick !== i) { S.conn.act({ t: 'swap', a: S.pick, b: i }); S.pick = null; } else S.pick = null; renderPanel(); };
        g.appendChild(d);
      }
    } else if (S.panel === 'craft') {
      const box = $('recipes'); box.innerHTML = '';
      const stn = { bench: '🛠 butuh Meja Kerja', fire: '🔥 butuh Api Unggun', furnace: '🏭 butuh Tungku' };
      const have = (id) => MK.inv.count(inv, id);
      for (const r of MK.RECIPES) {
        const out = ITEMS[r.out[0]], ok = Object.keys(r.in).every((k) => have(k) >= r.in[k]);
        const d = document.createElement('div'); d.className = 'rec' + (ok ? ' ok' : '');
        const ing = Object.keys(r.in).map((k) => `<span class="${have(k) >= r.in[k] ? 'have' : 'lack'}">${ITEMS[k].e} ${ITEMS[k].name} ${have(k)}/${r.in[k]}</span>`).join(' · ');
        d.innerHTML = `<div class="ic">${out.e}</div><div class="tx"><b>${out.name}${r.out[1] > 1 ? ' ×' + r.out[1] : ''}</b><small>${ing}</small>${r.st ? `<small>${stn[r.st]}</small>` : ''}</div><button>Buat</button>`;
        d.querySelector('button').onclick = () => S.conn.act({ t: 'craft', id: r.id });
        box.appendChild(d);
      }
    }
  }
  $('tabBag').onclick = () => openPanel('bag'); $('tabCraft').onclick = () => openPanel('craft'); $('closeP').onclick = closePanel;
  $('bBag').onclick = () => (S.panel === 'bag' ? closePanel() : openPanel('bag'));
  $('bCraft').onclick = () => (S.panel === 'craft' ? closePanel() : openPanel('craft'));
  $('trash').onclick = () => { if (S.you) S.conn.act({ t: 'trash', i: S.you.sel }); };
  $('btnRespawn').onclick = () => S.conn && S.conn.act({ t: 'respawn' });

  // ---------- input: joystick kiri ----------
  const stick = $('stick'), knob = $('knob'); let stickId = null, sv = { x: 0, y: 0 };
  function stickMove(e) {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R); const l = Math.hypot(dx, dy), max = R * 0.9;
    if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    sv.x = dx / max; sv.y = dy / max; if (Math.hypot(sv.x, sv.y) < 0.12) { sv.x = 0; sv.y = 0; }
  }
  stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); stickMove(e); e.preventDefault(); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickMove(e); });
  const stickEnd = (e) => { if (e.pointerId !== stickId) return; stickId = null; sv = { x: 0, y: 0 }; knob.style.transform = ''; };
  stick.addEventListener('pointerup', stickEnd); stick.addEventListener('pointercancel', stickEnd);

  // ---------- input: tombol kanan & keyboard ----------
  function holdBtn(id, type) {
    const b = $(id); let on = false;
    const set = (v) => { if (on === v) return; on = v; b.classList.toggle('on', v); S.conn && S.conn.act({ t: type, on: v }); };
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); set(true); e.preventDefault(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
    return set;
  }
  const setHit = holdBtn('bHit', 'hit'), setUse = holdBtn('bUse', 'use');
  $('bDrink').addEventListener('pointerdown', (e) => { e.preventDefault(); S.conn && S.conn.act({ t: 'drink' }); });
  $('bRun').addEventListener('pointerdown', (e) => { e.preventDefault(); S.sprint = !S.sprint; $('bRun').classList.toggle('on', S.sprint); });

  const keys = {};
  addEventListener('keydown', (e) => {
    if (!S.playing || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase(); if (keys[k]) return; keys[k] = true;
    if (k === ' ') { setHit(true); e.preventDefault(); } else if (k === 'e') setUse(true); else if (k === 'q') S.conn.act({ t: 'drink' });
    else if (k === 'c') (S.panel === 'craft' ? closePanel() : openPanel('craft')); else if (k === 'i' || k === 'tab') { (S.panel === 'bag' ? closePanel() : openPanel('bag')); e.preventDefault(); }
    else if (k === 'escape') closePanel(); else if (k >= '1' && k <= '8') S.conn.act({ t: 'sel', i: +k - 1 });
  });
  addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); keys[k] = false; if (k === ' ') setHit(false); else if (k === 'e') setUse(false); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; setHit(false); setUse(false); });
  addEventListener('wheel', (e) => { if (S.playing && S.you && !S.panel) S.conn.act({ t: 'sel', i: (S.you.sel + (e.deltaY > 0 ? 1 : 7)) % 8 }); }, { passive: true });
  let mouse = { x: 0, y: 0 };
  cvs.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { S.mouseAim = true; mouse = { x: e.clientX, y: e.clientY }; } });
  cvs.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; mouse = { x: e.clientX, y: e.clientY }; S.mouseAim = true; if (e.button === 0) setHit(true); else if (e.button === 2) setUse(true); });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') { setHit(false); setUse(false); } });
  cvs.addEventListener('contextmenu', (e) => e.preventDefault());

  let lastSent = '';
  setInterval(() => {
    if (!S.playing || !S.conn) return;
    let mx = sv.x, my = sv.y;
    if (!mx && !my) { mx = (keys['d'] || keys['arrowright'] ? 1 : 0) - (keys['a'] || keys['arrowleft'] ? 1 : 0); my = (keys['s'] || keys['arrowdown'] ? 1 : 0) - (keys['w'] || keys['arrowup'] ? 1 : 0); }
    const d = { mx: +mx.toFixed(2), my: +my.toFixed(2), sprint: S.sprint || !!keys['shift'] };
    if (S.mouseAim && !stickId) { d.ax = +(mouse.x - W / 2).toFixed(1); d.ay = +(mouse.y - H / 2).toFixed(1); }
    const key = JSON.stringify(d);
    if (key !== lastSent || performance.now() % 1000 < 50) { lastSent = key; S.conn.input(d); }
  }, 50);

  // ---------- minimap ----------
  function buildMini(L) {
    const c = document.createElement('canvas'); c.width = c.height = 120; const x = c.getContext('2d'), st = L.w / 120;
    for (let j = 0; j < 120; j++) for (let i = 0; i < 120; i++) { x.fillStyle = MK.GROUND_COLOR[L.ground[((j * st + st / 2) | 0) * L.w + ((i * st + st / 2) | 0)]]; x.fillRect(i, j, 1, 1); }
    S.mini = c;
  }
  function drawMini(s) {
    const m = $('mini'), x = m.getContext('2d'); x.clearRect(0, 0, 120, 120);
    if (s.layer !== 'surface' || !S.mini) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, 120, 120); x.fillStyle = '#fff'; x.font = '11px sans-serif'; x.textAlign = 'center'; x.fillText('Bawah tanah', 60, 62); return; }
    x.drawImage(S.mini, 0, 0); const k = 120 / S.layer.w;
    for (const p of S.pls.values()) { x.fillStyle = '#4ac8ff'; x.fillRect(p.x * k - 1.5, p.y * k - 1.5, 3, 3); }
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.beginPath(); x.arc(disp.x * k, disp.y * k, 3, 0, 6.3); x.fill(); x.stroke();
  }

  // ---------- render ----------
  const hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  function darkness(s) {
    if (!S.layer) return 0;
    if (S.layer.kind === 'cave') return 0.62;
    if (S.layer.kind === 'mansion') return 0.34;
    const ph = s.t % (CFG.DAY + CFG.NIGHT), N = 0.62;
    if (ph < 135) return 0; if (ph < 165) return N * ((ph - 135) / 30); if (ph < 285) return N; return N * (1 - (ph - 285) / 15);
  }
  function drawEntity(x, y, emoji, size, flash) {
    ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + TS * 0.28, size * 0.38, size * 0.16, 0, 0, 6.3); ctx.fill();
    ctx.font = Math.round(size) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (flash) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#f33'; ctx.beginPath(); ctx.arc(x, y, size * 0.45, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1; }
    ctx.fillText(emoji, x, y + 1);
  }
  function drawPerson(x, y, name, fx, fy, held, me, swing) {
    const r = TS * 0.34; ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + r, r, r * 0.45, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = `hsl(${hue(name)},55%,${me ? 62 : 55}%)`; ctx.strokeStyle = me ? '#fff' : '#222'; ctx.lineWidth = me ? 3 : 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill(); ctx.stroke();
    const ex = fx * r * 0.45, ey = fy * r * 0.45, px = -fy * r * 0.3, py = fx * r * 0.3;
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x + ex + px, y + ey + py, r * 0.14, 0, 6.3); ctx.arc(x + ex - px, y + ey - py, r * 0.14, 0, 6.3); ctx.fill();
    if (held) {
      const a = Math.atan2(fy, fx) + (swing > 0 ? (swing - 0.5) * 1.8 : 0.5), d = r * 1.15;
      ctx.font = Math.round(TS * 0.6) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(ITEMS[held].e, x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.font = 'bold 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = '#fff';
    ctx.strokeText(name, x, y - r - 9); ctx.fillText(name, x, y - r - 9);
  }
  function bar(x, y, w, v, max, col) { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x - w / 2, y, w, 5); ctx.fillStyle = col; ctx.fillRect(x - w / 2 + 1, y + 1, Math.max(0, (w - 2) * v / max), 3); }

  let lastT = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    const s = S.snap, L = S.layer;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!S.playing || !s || !L) { ctx.fillStyle = '#0d140e'; ctx.fillRect(0, 0, W, H); return; }
    const k = 1 - Math.exp(-dt * 16);
    const you = s.you; if (Math.hypot(you.x - disp.x, you.y - disp.y) > 5) { disp.x = you.x; disp.y = you.y; } else { disp.x += (you.x - disp.x) * k; disp.y += (you.y - disp.y) * k; }
    for (const m of [...S.ents.values(), ...S.pls.values()]) { if (Math.hypot(m.tx - m.x, m.ty - m.y) > 4) { m.x = m.tx; m.y = m.ty; } else { m.x += (m.tx - m.x) * k; m.y += (m.ty - m.y) * k; } }
    const cx = disp.x, cy = disp.y, ox = W / 2 - cx * TS, oy = H / 2 - cy * TS, t = now / 1000;
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, W, H);
    const x0 = Math.max(0, Math.floor(cx - W / 2 / TS) - 1), x1 = Math.min(L.w - 1, Math.ceil(cx + W / 2 / TS) + 1);
    const y0 = Math.max(0, Math.floor(cy - H / 2 / TS) - 1), y1 = Math.min(L.h - 1, Math.ceil(cy + H / 2 / TS) + 1);
    const camp = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * L.w + x, px = Math.round(x * TS + ox), py = Math.round(y * TS + oy), g = L.ground[i];
      ctx.drawImage(g === G.WATER ? sprites.water[(Math.floor(t * 1.5) + ((x + y) & 1)) % 3] : sprites.ground[g][(x * 7 + y * 13) & 3], px, py);
      const o = L.obj[i]; if (o) { const sp = sprites.obj[o]; if (sp) ctx.drawImage(sp, px, py); if (o === O.CAMPFIRE) camp.push([px + TS / 2, py + TS / 2]); }
    }
    for (const f of S.fx) if (f.k === 'tile' && now - f.t < 160) {
      const x = f.i % L.w, y = (f.i / L.w) | 0; ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - (now - f.t) / 160)})`; ctx.fillRect(Math.round(x * TS + ox) + (Math.random() * 3 - 1.5), Math.round(y * TS + oy), TS, TS);
    }
    // makhluk
    const list = [...S.ents.entries()].map(([id, e]) => ({ y: e.y, e })).sort((a, b) => a.y - b.y);
    for (const { e } of list) {
      const x = e.x * TS + ox, y = e.y * TS + oy;
      if (e.k === 'arrow') { ctx.strokeStyle = '#ddd'; ctx.lineWidth = 2; const l = Math.hypot(e.fx, e.fy) || 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (e.fx / l) * TS * 0.5, y - (e.fy / l) * TS * 0.5); ctx.stroke(); continue; }
      const d = MOBS[e.k], sz = TS * (e.k === 'chicken' ? 0.62 : e.k === 'minion' ? 0.7 : 0.95);
      drawEntity(x, y, d.e, sz, e.f & 2);
      if (e.h < d.hp) bar(x, y - TS * 0.62, TS * 0.7, e.h, d.hp, '#e04040');
      if (e.f & 1) { ctx.font = Math.round(TS * 0.4) + 'px sans-serif'; ctx.fillText('❤️', x, y - TS * 0.72); }
      if ((e.k === 'pillager' || e.k === 'witch') && e.h < d.hp * 2) { ctx.font = 'bold 10px system-ui'; ctx.fillStyle = '#ffd0d0'; ctx.fillText(d.name, x, y - TS * 0.78); }
    }
    for (const p of S.pls.values()) drawPerson(p.x * TS + ox, p.y * TS + oy, p.n, p.fx, p.fy, p.s, false, 0);
    if (!you.dead) { const hs = you.inv[you.sel], sw = now - S.swing < 260 ? (now - S.swing) / 260 : 0; drawPerson(disp.x * TS + ox, disp.y * TS + oy, 'Kamu', you.fx, you.fy, hs ? hs.id : null, true, sw); }
    for (let i = S.fx.length - 1; i >= 0; i--) {
      const f = S.fx[i], a = now - f.t; if (a > 700) { S.fx.splice(i, 1); continue; }
      if (f.k === 'hit' || f.k === 'die') {
        const x = f.x * TS + ox, y = f.y * TS + oy, p = a / 700;
        ctx.fillStyle = f.k === 'die' ? (f.m === 'summon' ? `rgba(170,60,255,${1 - p})` : `rgba(255,255,255,${1 - p})`) : `rgba(255,70,70,${1 - p})`;
        for (let n = 0; n < 6; n++) { const an = n * 1.05 + f.t; ctx.beginPath(); ctx.arc(x + Math.cos(an) * p * TS * 0.9, y + Math.sin(an) * p * TS * 0.9 - p * 6, 3 * (1 - p) + 1, 0, 6.3); ctx.fill(); }
      }
    }
    // siang-malam / gelap gua
    const dark = darkness(s);
    if (dark > 0.01) {
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, 0, lcv.width, lcv.height);
      lctx.fillStyle = L.kind === 'surface' ? `rgba(6,10,38,${dark})` : `rgba(4,4,10,${dark})`; lctx.fillRect(0, 0, lcv.width, lcv.height);
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.globalCompositeOperation = 'destination-out';
      const light = (x, y, r, a) => { const gr = lctx.createRadialGradient(x, y, r * 0.15, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); lctx.fillStyle = gr; lctx.beginPath(); lctx.arc(x, y, r, 0, 6.3); lctx.fill(); };
      light(W / 2 + (disp.x - cx) * TS, H / 2 + (disp.y - cy) * TS, TS * (L.kind === 'surface' ? 6.5 : 7), 0.95);
      for (const [x, y] of camp) light(x, y, TS * (4.5 + Math.sin(t * 9) * 0.2), 0.9);
      lctx.setTransform(1, 0, 0, 1, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lcv, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (now - S.miniT > 120) { S.miniT = now; drawMini(s); }
  }
  requestAnimationFrame(frame);

  // ---------- menu ----------
  const nameEl = $('name'); nameEl.value = localStorage.getItem('mk_name') || '';
  const getName = () => { const n = nameEl.value.trim() || 'Pemain' + ((Math.random() * 900 + 100) | 0); localStorage.setItem('mk_name', n); return n; };
  $('btnSolo').onclick = () => startSolo(getName());
  $('btnMulti').onclick = () => startMulti(getName());
  fetch('health').then((r) => r.json()).then((j) => { $('menuMsg').textContent = '🟢 Server online: ' + j.players + ' pemain'; }).catch(() => {
    $('btnMulti').disabled = true; $('menuMsg').textContent = 'Multiplayer butuh server (node server.js). Mode Solo tetap bisa dimainkan.';
  });
  window.__mk = { S, disp, startSolo, startMulti };
})();
