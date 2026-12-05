/* Mayn'oKraft - inti permainan (otoritatif). Dipakai server multiplayer dan mode solo di browser. */
(function (g) {
  const MK = g.MK;
  const { G, O, CFG } = MK;
  const T = MK.TILES;
  const DAYLEN = CFG.DAY + CFG.NIGHT;
  const r2 = (v) => Math.round(v * 100) / 100;

  // ---- kompresi RLE + base64 (untuk kirim peta ke client) ----
  MK.encodeLayer = function (L) {
    const enc = (arr) => {
      const out = [];
      for (let i = 0; i < arr.length;) { const v = arr[i]; let n = 1; while (i + n < arr.length && arr[i + n] === v && n < 255) n++; out.push(v, n); i += n; }
      const u = Uint8Array.from(out);
      if (typeof Buffer !== 'undefined') return Buffer.from(u).toString('base64');
      let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192));
      return btoa(s);
    };
    return { id: L.id, name: L.name, kind: L.kind, w: L.w, h: L.h, ground: enc(L.ground), obj: enc(L.obj) };
  };
  MK.decodeRLE = function (b64, size) {
    let u;
    if (typeof Buffer !== 'undefined') u = Uint8Array.from(Buffer.from(b64, 'base64'));
    else { const s = atob(b64); u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); }
    const out = new Uint8Array(size); let p = 0;
    for (let i = 0; i < u.length; i += 2) { out.fill(u[i], p, p + u[i + 1]); p += u[i + 1]; }
    return out;
  };

  class Game {
    constructor(opts) {
      opts = opts || {};
      this.seed = opts.seed != null ? opts.seed : (Math.random() * 1e9) | 0;
      this.rng = MK.rng(this.seed ^ 0x1234567);
      this.world = MK.generateWorld(this.seed);
      this.layers = this.world.layers;
      this.surface = this.world.surface;
      this.players = new Map(); this.mobs = new Map(); this.arrows = [];
      this.nextId = 1; this.time = 12; this.events = []; this.timers = [];
      this.spawnAcc = 0;
      for (const sp of this.world.spawns) this.spawnMob(sp.kind, sp.layer, sp.x, sp.y, !!sp.persistent);
    }

    // ---------- waktu ----------
    isNight() { return (this.time % DAYLEN) >= CFG.DAY; }
    dayNo() { return Math.floor(this.time / DAYLEN) + 1; }
    emit(e) { this.events.push(e); }
    drain() { const e = this.events; this.events = []; return e; }
    toast(p, s) { this.emit({ to: p.id, k: 'msg', s }); }

    // ---------- tabrakan ----------
    solidAt(L, x, y, fm) {
      const tx = Math.floor(x), ty = Math.floor(y);
      if (!L.inb(tx, ty)) return true;
      const i = ty * L.w + tx, o = L.obj[i];
      if (o) { const d = T[o]; if (d && d.solid) return true; if (fm && MK.mobSolid[o]) return true; }
      const gr = L.ground[i];
      if (gr === G.VOID) return true;
      if (fm && gr === G.WATER) return true;
      return false;
    }
    blocked(L, x, y, r, fm) {
      return this.solidAt(L, x - r, y - r, fm) || this.solidAt(L, x + r, y - r, fm) ||
             this.solidAt(L, x - r, y + r, fm) || this.solidAt(L, x + r, y + r, fm);
    }
    moveEnt(e, L, dx, dy, r, fm) {
      if (!this.blocked(L, e.x + dx, e.y, r, fm)) e.x += dx;
      if (!this.blocked(L, e.x, e.y + dy, r, fm)) e.y += dy;
    }

    // ---------- pemain ----------
    addPlayer(id, name) {
      const sp = MK.findSpawn(this.world, this.rng);
      const p = {
        id, name: String(name || 'Pemain').replace(/[^\w \-]/g, '').slice(0, 14) || 'Pemain',
        layer: 'surface', x: sp.x, y: sp.y, fx: 0, fy: 1, mx: 0, my: 0, sprint: false,
        hp: CFG.MAX_HP, hunger: 100, thirst: 100, poison: 0, inv: new Array(CFG.SLOTS).fill(null), sel: 0,
        atkCd: 0, hitHeld: false, useHeld: false, milk: null, portalLock: true, dead: false, kills: 0, born: this.time,
      };
      this.players.set(id, p);
      this.emit({ to: id, k: 'layer', id: 'surface' });
      return p;
    }
    removePlayer(id) { this.players.delete(id); }
    input(id, d) {
      const p = this.players.get(id); if (!p || p.dead) return;
      p.mx = +d.mx || 0; p.my = +d.my || 0; p.sprint = !!d.sprint;
      if (d.ax != null && (d.ax || d.ay)) { const l = Math.hypot(d.ax, d.ay) || 1; p.fx = d.ax / l; p.fy = d.ay / l; p.aimLocked = true; }
      else p.aimLocked = false;
    }
    held(p) { const s = p.inv[p.sel]; return s || null; }
    toolOf(p) { const s = this.held(p); const it = s && MK.ITEMS[s.id]; return it && it.tool ? { slot: s, t: it.tool } : null; }

    act(id, a) {
      const p = this.players.get(id); if (!p) return;
      if (p.dead) { if (a.t === 'respawn' && p.respawnT <= 0) this.respawn(p); return; }
      switch (a.t) {
        case 'hit': p.hitHeld = !!a.on; if (a.on) p.hitNow = true; break;
        case 'use': p.useHeld = !!a.on; if (a.on) this.use(p); else p.milk = null; break;
        case 'drink': this.drink(p, true); break;
        case 'sel': p.sel = Math.max(0, Math.min(CFG.SLOTS - 1, a.i | 0)); p.milk = null; break;
        case 'craft': this.craft(p, a.id); break;
        case 'swap': { const i = a.a | 0, j = a.b | 0; if (i >= 0 && j >= 0 && i < CFG.SLOTS && j < CFG.SLOTS) { const t = p.inv[i]; p.inv[i] = p.inv[j]; p.inv[j] = t; } break; }
        case 'trash': { const i = a.i | 0; if (p.inv[i]) p.inv[i] = null; break; }
      }
    }
    respawn(p) {
      const sp = MK.findSpawn(this.world, this.rng);
      Object.assign(p, { layer: 'surface', x: sp.x, y: sp.y, hp: CFG.MAX_HP, hunger: 100, thirst: 100, poison: 0, dead: false, inv: new Array(CFG.SLOTS).fill(null), sel: 0, portalLock: true, milk: null });
      this.emit({ to: p.id, k: 'layer', id: 'surface' });
    }
    hurtPlayer(p, amt, src) {
      if (p.dead) return;
      p.hp -= amt; this.emit({ to: p.id, k: 'hurt', a: Math.round(amt) });
      if (p.hp <= 0) {
        p.hp = 0; p.dead = true; p.respawnT = 3; p.hitHeld = p.useHeld = false; p.milk = null;
        this.emit({ to: p.id, k: 'dead', by: src || '' });
      }
    }
    give(p, id, n, dur) {
      if (n <= 0) return;
      const left = MK.inv.add(p.inv, id, n, dur);
      if (n - left > 0) this.emit({ to: p.id, k: 'got', id, n: n - left });
      if (left > 0) this.toast(p, 'Tas penuh!');
    }

    // ---------- makan / minum / pakai ----------
    eat(p, slotIdx) {
      const s = p.inv[slotIdx], it = s && MK.ITEMS[s.id]; if (!it || !it.food) return false;
      p.hunger = Math.min(100, p.hunger + it.food.h); p.thirst = Math.min(100, p.thirst + (it.food.t || 0));
      if (it.food.poison) { p.poison += it.food.poison; this.toast(p, 'Kamu keracunan!'); }
      if (--s.n <= 0) p.inv[slotIdx] = null;
      this.emit({ to: p.id, k: 'fx', t: 'eat' });
      return true;
    }
    drink(p, force) {
      const L = this.layers.get(p.layer);
      for (const d of [0.7, 1.2, 1.6]) {
        const x = Math.floor(p.x + p.fx * d), y = Math.floor(p.y + p.fy * d);
        if (L.inb(x, y) && L.ground[y * L.w + x] === G.WATER) {
          if (p.thirst >= 99) { if (force) this.toast(p, 'Kamu tidak haus'); return true; }
          p.thirst = Math.min(100, p.thirst + 35); this.emit({ to: p.id, k: 'fx', t: 'drink' }); return true;
        }
      }
      if (L.inb(Math.floor(p.x), Math.floor(p.y)) && L.ground[Math.floor(p.y) * L.w + Math.floor(p.x)] === G.WATER && p.thirst < 99) { p.thirst = Math.min(100, p.thirst + 35); return true; }
      if (force) this.toast(p, 'Hadapkan ke air untuk minum');
      return false;
    }
    use(p) {
      const L = this.layers.get(p.layer);
      // 1) peti di depan
      for (const d of [0.9, 1.4]) {
        const x = Math.floor(p.x + p.fx * d), y = Math.floor(p.y + p.fy * d);
        if (!L.inb(x, y)) continue;
        const i = y * L.w + x, o = L.obj[i];
        if (o === O.CHEST_LOOT) {
          const slots = L.chests.get(i); let any = false;
          if (slots) for (let k = 0; k < slots.length; k++) { const s = slots[k]; if (!s) continue; any = true; this.give(p, s.id, s.n, s.d); slots[k] = null; }
          this.toast(p, any ? 'Kamu membuka peti!' : 'Peti kosong'); return;
        }
        if (o === O.CHEST_PLAYER) {
          let slots = L.chests.get(i); if (!slots) { slots = new Array(CFG.SLOTS).fill(null); L.chests.set(i, slots); }
          const hs = this.held(p);
          if (hs) { const left = MK.inv.add(slots, hs.id, hs.n, hs.d); if (left < hs.n) { hs.n = left; if (hs.n <= 0) p.inv[p.sel] = null; this.toast(p, 'Disimpan di peti'); } else this.toast(p, 'Peti penuh'); }
          else { let any = false; for (let k = 0; k < slots.length; k++) if (slots[k]) { any = true; this.give(p, slots[k].id, slots[k].n, slots[k].d); slots[k] = null; } this.toast(p, any ? 'Mengambil isi peti' : 'Peti kosong'); }
          return;
        }
      }
      const hs = this.held(p), it = hs && MK.ITEMS[hs.id];
      // 2) tulang -> jinakkan serigala
      if (it && it.id === 'bone') {
        const w = this.mobAhead(p, 'wolf', 2);
        if (w && !w.owner) {
          hs.n--; if (hs.n <= 0) p.inv[p.sel] = null;
          if (this.rng() < 0.4) { w.owner = p.id; w.state = 'tamed'; w.revenge = 0; this.toast(p, 'Serigala berhasil dijinakkan! 🐺'); this.emit({ to: p.id, k: 'fx', t: 'tame' }); }
          else this.toast(p, 'Serigala belum percaya padamu...');
          return;
        }
      }
      // 3) ember -> perah sapi (tahan 5 detik)
      if (it && it.id === 'iron_bucket') {
        const c = this.mobAhead(p, 'cow', 1.8);
        if (c) { p.milk = { id: c.id, t: 0 }; return; }
        if (this.drink(p, false)) return;
      }
      // 4) makan
      if (it && it.food) { this.eat(p, p.sel); return; }
      // 5) pasang blok
      if (it && (it.place || it.placeGround)) { this.place(p, hs, it); return; }
      // 6) minum
      this.drink(p, true);
    }
    mobAhead(p, kind, reach) {
      let best = null, bd = 1e9;
      for (const m of this.mobs.values()) {
        if (m.layer !== p.layer || (kind && m.k !== kind)) continue;
        const d = Math.hypot(m.x - (p.x + p.fx * 0.7), m.y - (p.y + p.fy * 0.7));
        if (d < reach && d < bd) { bd = d; best = m; }
      }
      return best;
    }
    place(p, hs, it) {
      const L = this.layers.get(p.layer);
      const x = Math.floor(p.x + p.fx * 1.3), y = Math.floor(p.y + p.fy * 1.3);
      if (!L.inb(x, y)) return;
      if (Math.floor(p.x) === x && Math.floor(p.y) === y) { this.toast(p, 'Tidak bisa dipasang di sini'); return; }
      const i = y * L.w + x;
      if (L.ground[i] === G.WATER || L.ground[i] === G.VOID || L.portals.has(i)) { this.toast(p, 'Tidak bisa dipasang di sini'); return; }
      if (it.placeGround) {
        if (L.ground[i] === it.placeGround) return;
        L.ground[i] = it.placeGround; this.emit({ k: 'tile', layer: L.id, i, obj: L.obj[i], ground: L.ground[i] });
      } else {
        if (L.obj[i]) { this.toast(p, 'Tempat sudah terisi'); return; }
        L.obj[i] = it.place; this.emit({ k: 'tile', layer: L.id, i, obj: L.obj[i], ground: L.ground[i] });
      }
      if (--hs.n <= 0) p.inv[p.sel] = null;
    }

    // ---------- crafting ----------
    nearObj(p, o, rad) {
      const L = this.layers.get(p.layer), px = Math.floor(p.x), py = Math.floor(p.y);
      for (let y = py - rad; y <= py + rad; y++) for (let x = px - rad; x <= px + rad; x++)
        if (L.inb(x, y) && L.obj[y * L.w + x] === o) return true;
      return false;
    }
    craft(p, id) {
      const r = MK.RECIPES.find((q) => q.id === id); if (!r) return;
      if (r.st) {
        const need = { bench: O.WORKBENCH, fire: O.CAMPFIRE, furnace: O.FURNACE }[r.st];
        const ok = this.nearObj(p, need, 3) || (r.st === 'fire' && this.nearObj(p, O.FURNACE, 3));
        if (!ok) { this.toast(p, 'Butuh ' + { bench: 'Meja Kerja', fire: 'Api Unggun', furnace: 'Tungku' }[r.st] + ' di dekatmu'); return; }
      }
      for (const k in r.in) if (MK.inv.count(p.inv, k) < r.in[k]) { this.toast(p, 'Bahan kurang'); return; }
      const snapshot = p.inv.map((s) => s && { ...s });
      for (const k in r.in) MK.inv.take(p.inv, k, r.in[k]);
      const left = MK.inv.add(p.inv, r.out[0], r.out[1]);
      if (left > 0) { p.inv = snapshot; this.toast(p, 'Tas penuh!'); return; }
      this.emit({ to: p.id, k: 'got', id: r.out[0], n: r.out[1] });
    }

    // ---------- memukul ----------
    doHit(p) {
      p.atkCd = 0.42;
      const L = this.layers.get(p.layer), tool = this.toolOf(p);
      const dmg = tool ? tool.t.atk : 5;
      const ax = p.x + p.fx * 0.9, ay = p.y + p.fy * 0.9;
      let best = null, bd = 1e9, bp = null;
      for (const m of this.mobs.values()) {
        if (m.layer !== p.layer) continue;
        const d = Math.hypot(m.x - ax, m.y - ay);
        if (d < m.r + 0.8 && d < bd) { bd = d; best = m; }
      }
      for (const q of this.players.values()) {
        if (q === p || q.dead || q.layer !== p.layer) continue;
        const d = Math.hypot(q.x - ax, q.y - ay);
        if (d < 1.15 && d < bd) { bd = d; bp = q; best = null; }
      }
      this.emit({ to: p.id, k: 'swing' });
      if (best || bp) {
        if (tool) this.wear(p, tool);
        if (best) this.hurtMob(best, dmg, p);
        else { this.hurtPlayer(bp, dmg, p.name); bp.hitBy = p.id; }
        return;
      }
      for (const d of [0.75, 1.2]) {
        const x = Math.floor(p.x + p.fx * d), y = Math.floor(p.y + p.fy * d);
        if (this.hitTile(p, L, x, y, tool)) return;
      }
    }
    wear(p, tool) {
      tool.slot.d = (tool.slot.d || tool.t.dur) - 1;
      if (tool.slot.d <= 0) { const i = p.inv.indexOf(tool.slot); if (i >= 0) p.inv[i] = null; this.toast(p, MK.ITEMS[tool.slot.id].name + ' rusak!'); }
    }
    hitTile(p, L, x, y, tool) {
      if (!L.inb(x, y)) return false;
      const i = y * L.w + x, o = L.obj[i], td = T[o];
      if (!o || !td || !td.hp) { if (o && td && td.hp === 0 && td.solid && o !== O.STUMP) return true; return false; }
      if (L.kind === 'cave' && (x === 0 || y === 0 || x === L.w - 1 || y === L.h - 1)) return true;
      const tier = td.kind === 'stone' ? (tool && tool.t.type === 'pick' ? tool.t.tier : 0) : (tool ? tool.t.tier : 0);
      if (tier < td.hard) { this.toast(p, td.hard === 3 ? 'Butuh beliung besi' : td.hard === 2 ? 'Butuh beliung batu' : 'Butuh beliung (tangan kosong tidak cukup)'); return true; }
      const match = tool && ((td.kind === 'wood' && tool.t.type === 'axe') || (td.kind === 'stone' && tool.t.type === 'pick'));
      const dmg = match ? tool.t.dmg : 6;
      if (match) this.wear(p, tool);
      let hp = L.hpmap.has(i) ? L.hpmap.get(i) : td.hp; hp -= dmg;
      this.emit({ layer: L.id, k: 'tilehit', i });
      if (hp > 0) { L.hpmap.set(i, hp); return true; }
      L.hpmap.delete(i);
      if (td.drop) this.give(p, td.drop[0], td.drop[1] + Math.floor(this.rng() * (td.drop[2] - td.drop[1] + 1)));
      L.obj[i] = td.becomes || O.NONE;
      if (td.regrow) this.timers.push({ t: this.time + td.regrow[1], layer: L.id, i, from: L.obj[i], to: td.regrow[0] });
      this.emit({ k: 'tile', layer: L.id, i, obj: L.obj[i], ground: L.ground[i] });
      return true;
    }

    // ---------- tick utama ----------
    tick(dt) {
      this.time += dt;
      for (const p of this.players.values()) this.tickPlayer(p, dt);
      this.tickMobs(dt);
      this.tickArrows(dt);
      this.tickSpawns(dt);
      for (let k = this.timers.length - 1; k >= 0; k--) {
        const tm = this.timers[k]; if (this.time < tm.t) continue;
        const L = this.layers.get(tm.layer);
        if (L.obj[tm.i] === tm.from) { L.obj[tm.i] = tm.to; this.emit({ k: 'tile', layer: L.id, i: tm.i, obj: tm.to, ground: L.ground[tm.i] }); }
        this.timers.splice(k, 1);
      }
    }

    tickPlayer(p, dt) {
      if (p.dead) { p.respawnT -= dt; return; }
      const L = this.layers.get(p.layer);
      let mx = p.mx, my = p.my; const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      if (len > 0.08) {
        if (!p.aimLocked) { p.fx = mx / (len > 1 ? 1 : len); p.fy = my / (len > 1 ? 1 : len); const l = Math.hypot(p.fx, p.fy) || 1; p.fx /= l; p.fy /= l; }
        const tx = Math.floor(p.x), ty = Math.floor(p.y);
        const inWater = L.inb(tx, ty) && L.ground[ty * L.w + tx] === G.WATER;
        const sp = (p.sprint ? CFG.PLAYER_SPRINT : CFG.PLAYER_SPEED) * CFG.SPEEDU * (inWater ? 0.5 : 1);
        this.moveEnt(p, L, mx * sp * dt, my * sp * dt, 0.32, false);
      }
      // portal (mineshaft, tangga, pintu mansion)
      const pi = Math.floor(p.y) * L.w + Math.floor(p.x), pt = L.portals.get(pi);
      if (!pt) p.portalLock = false;
      else if (!p.portalLock) {
        p.layer = pt.layer; p.x = pt.x; p.y = pt.y; p.portalLock = true; p.milk = null;
        this.emit({ to: p.id, k: 'layer', id: pt.layer });
      }
      // bertahan hidup
      p.hunger = Math.max(0, p.hunger - dt * (p.sprint && len > 0.1 ? 0.2 : 0.1));
      p.thirst = Math.max(0, p.thirst - dt * (p.sprint && len > 0.1 ? 0.2 : 0.14));
      p.regen = (p.regen || 0) + dt;
      if (p.hunger <= 0 || p.thirst <= 0) { p.starve = (p.starve || 0) + dt; if (p.starve >= 1) { p.starve = 0; this.hurtPlayer(p, 2, p.hunger <= 0 ? 'kelaparan' : 'dehidrasi'); } }
      else if (p.hunger > 50 && p.thirst > 50 && p.hp < CFG.MAX_HP && !p.poison && p.regen >= 2) { p.regen = 0; p.hp = Math.min(CFG.MAX_HP, p.hp + 1); }
      if (p.poison > 0) { p.poison -= dt; p.pz = (p.pz || 0) + dt; if (p.pz >= 1) { p.pz = 0; if (p.hp > 1) this.hurtPlayer(p, 1, 'racun'); } if (p.poison < 0) p.poison = 0; }
      // memukul / memerah
      p.atkCd -= dt;
      if ((p.hitHeld || p.hitNow) && p.atkCd <= 0) { p.hitNow = false; this.doHit(p); }
      p.hitNow = false;
      if (p.milk) {
        const c = this.mobs.get(p.milk.id), hs = this.held(p);
        if (!p.useHeld || !c || !hs || hs.id !== 'iron_bucket' || Math.hypot(c.x - p.x, c.y - p.y) > 2.4) p.milk = null;
        else {
          c.frozen = 0.25; p.milk.t += dt;
          if (p.milk.t >= 5) {
            const dn = this.dayNo(); if (c.milkDay !== dn) { c.milkDay = dn; c.milkN = 0; }
            if (c.milkN < 3) { c.milkN++; this.give(p, 'milk', 1); this.toast(p, 'Susu diperah (' + c.milkN + '/3 hari ini)'); }
            else this.toast(p, 'Sapi ini sudah diperah 3x hari ini');
            p.milk = null;
          }
        }
      }
    }

    snapshot(id) {
      const p = this.players.get(id); if (!p) return null;
      const L = this.layers.get(p.layer), vx = CFG.VIEW_X, vy = CFG.VIEW_Y, ents = [], ps = [];
      for (const m of this.mobs.values()) {
        if (m.layer !== p.layer || Math.abs(m.x - p.x) > vx || Math.abs(m.y - p.y) > vy) continue;
        ents.push({ i: m.id, k: m.k, x: r2(m.x), y: r2(m.y), h: Math.ceil(m.hp), fx: r2(m.fx), fy: r2(m.fy), f: (m.owner ? 1 : 0) | (m.flash > 0 ? 2 : 0) | (m.state === 'sprint' ? 4 : 0) });
      }
      for (const a of this.arrows) if (a.layer === p.layer && Math.abs(a.x - p.x) < vx && Math.abs(a.y - p.y) < vy) ents.push({ i: a.id, k: 'arrow', x: r2(a.x), y: r2(a.y), fx: r2(a.vx), fy: r2(a.vy) });
      for (const q of this.players.values()) {
        if (q === p || q.layer !== p.layer || q.dead || Math.abs(q.x - p.x) > vx || Math.abs(q.y - p.y) > vy) continue;
        const hs = this.held(q);
        ps.push({ i: q.id, n: q.name, x: r2(q.x), y: r2(q.y), fx: r2(q.fx), fy: r2(q.fy), h: Math.ceil(q.hp), s: hs ? hs.id : null });
      }
      return {
        t: r2(this.time), night: this.isNight(), day: this.dayNo(), layer: p.layer, lname: L.name,
        you: { x: r2(p.x), y: r2(p.y), fx: r2(p.fx), fy: r2(p.fy), hp: Math.ceil(p.hp), hunger: Math.ceil(p.hunger), thirst: Math.ceil(p.thirst),
          poison: p.poison > 0, inv: p.inv, sel: p.sel, dead: p.dead, rt: p.dead ? Math.max(0, r2(p.respawnT)) : 0, milk: p.milk ? r2(p.milk.t / 5) : 0 },
        ents, ps, players: this.players.size,
      };
    }
    layerData(id) { return MK.encodeLayer(this.layers.get(id)); }
  }

  MK.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
