/* Mayn'oKraft - AI makhluk: sapi, ayam, serigala, zombie, skeleton, pillager, witch, minion. */
(function (g) {
  const MK = g.MK;
  const { G, CFG } = MK;
  const P = MK.Game.prototype;
  const SU = CFG.SPEEDU;

  P.spawnMob = function (kind, layer, x, y, persistent) {
    const d = MK.MOBS[kind];
    const m = {
      id: this.nextId++, k: kind, layer, x, y, hx: x, hy: y, hp: d.hp, mh: d.hp, fx: 0, fy: 1, r: d.r,
      cd: 0, persistent: !!persistent, state: 'idle', t: 0, wt: Math.random() * 3, dir: 0, flash: 0,
      st: 0, mins: [], milkN: 0, milkDay: 0, revenge: 0,
    };
    this.mobs.set(m.id, m);
    return m;
  };

  function pick(rng, table) {
    let tot = 0; for (const [, w] of table) tot += w;
    let r = rng() * tot;
    for (const [n, w] of table) { if ((r -= w) < 0) return n; }
    return 0;
  }

  P.hurtMob = function (m, dmg, p) {
    const d = MK.MOBS[m.k];
    m.hp -= dmg; m.flash = 0.2;
    this.emit({ layer: m.layer, k: 'mobhit', x: m.x, y: m.y });
    if (m.hp <= 0) { this.killMob(m, p); return; }
    if (d.type === 'passive') { m.state = 'flee'; m.t = d.fleeT; m.fromx = p.x; m.fromy = p.y; }
    else if (m.k === 'wolf') {
      if (m.owner) return;                      // serigala jinak tidak melawan pemiliknya
      m.state = 'revenge'; m.target = p.id; m.revenge = 3;     // dibatasi maksimal 3 serangan balik
      if (m.phase !== 'charge') { m.phase = 'retreat'; m.t = 4; }
    } else m.target = p.id;
  };

  P.killMob = function (m, killer) {
    this.mobs.delete(m.id);
    this.emit({ layer: m.layer, k: 'mobdie', x: m.x, y: m.y, m: m.k });
    if (killer) {
      killer.kills++;
      for (const [item, table] of (MK.DROPS[m.k] || [])) {
        const n = pick(this.rng, table);
        if (n > 0) this.give(killer, item, n);
      }
    }
    if (m.k === 'witch') for (const id of m.mins) { const mn = this.mobs.get(id); if (mn) mn.detached = true; }
  };

  // ---------- helper gerak ----------
  P.nearestPlayer = function (m, range) {
    let best = null, bd = range;
    for (const p of this.players.values()) {
      if (p.dead || p.layer !== m.layer) continue;
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? [best, bd] : null;
  };
  P.stepMob = function (m, L, tx, ty, speed, dt) {
    let dx = tx - m.x, dy = ty - m.y; const l = Math.hypot(dx, dy);
    if (l < 0.01) return;
    dx /= l; dy /= l; m.fx = dx; m.fy = dy;
    const dist = speed * SU * dt;
    for (const a of [0, 0.8, -0.8, 1.6, -1.6]) {            // hindari rintangan
      const c = Math.cos(a), s = Math.sin(a), ox = m.x, oy = m.y;
      this.moveEnt(m, L, (dx * c - dy * s) * dist, (dx * s + dy * c) * dist, m.r, true);
      if (Math.abs(m.x - ox) + Math.abs(m.y - oy) > dist * 0.3) return;
    }
  };
  P.wander = function (m, L, dt, speed, leash) {
    m.wt -= dt;
    if (m.wt <= 0) { m.wt = 2 + Math.random() * 4; m.dir = Math.random() < 0.4 ? null : Math.random() * 6.283; }
    if (m.dir == null) return;
    if (leash && Math.hypot(m.x - m.hx, m.y - m.hy) > leash) { this.stepMob(m, L, m.hx, m.hy, speed, dt); return; }
    this.stepMob(m, L, m.x + Math.cos(m.dir), m.y + Math.sin(m.dir), speed, dt);
  };

  P.tickMobs = function (dt) {
    const R = CFG.ACTIVE_R;
    const byLayer = new Map();
    for (const p of this.players.values()) { if (!byLayer.has(p.layer)) byLayer.set(p.layer, []); byLayer.get(p.layer).push(p); }
    const day = !this.isNight();
    for (const m of [...this.mobs.values()]) {
      const ps = byLayer.get(m.layer);
      const hostileTmp = !m.persistent && (m.k === 'zombie' || m.k === 'skeleton');
      if (!ps) { if (hostileTmp) this.mobs.delete(m.id); continue; }
      let near = false, far = true;
      for (const p of ps) { const d = Math.max(Math.abs(p.x - m.x), Math.abs(p.y - m.y)); if (d < R) near = true; if (d < 70) far = false; }
      if (hostileTmp && far) { this.mobs.delete(m.id); continue; }
      if (!near) continue;
      if (m.flash > 0) m.flash -= dt;
      if (m.cd > 0) m.cd -= dt;
      if (hostileTmp && m.layer === 'surface' && day) { m.hp -= 4 * dt; m.flash = 0.1; if (m.hp <= 0) { this.mobs.delete(m.id); continue; } }
      const L = this.layers.get(m.layer);
      this['ai_' + m.k](m, L, dt);
    }
  };

  // ---------- AI ----------
  function passive(m, L, dt, self) {
    const d = MK.MOBS[m.k];
    if (m.frozen > 0) { m.frozen -= dt; return; }
    if (m.state === 'flee') {
      m.t -= dt;
      self.stepMob(m, L, m.x + (m.x - m.fromx), m.y + (m.y - m.fromy), d.flee, dt);
      if (m.t <= 0) m.state = 'idle';
    } else self.wander(m, L, dt, d.speed);
  }
  P.ai_cow = function (m, L, dt) { passive(m, L, dt, this); };
  P.ai_chicken = function (m, L, dt) { passive(m, L, dt, this); };

  P.ai_wolf = function (m, L, dt) {
    const d = MK.MOBS.wolf;
    if (m.owner) {                                         // jinak: ikut pemilik, bantu melawan musuh
      const o = this.players.get(m.owner);
      if (!o || o.dead || o.layer !== m.layer) { this.wander(m, L, dt, d.speed * 0.5); return; }
      const od = Math.hypot(o.x - m.x, o.y - m.y);
      if (od > 30) { m.x = o.x; m.y = o.y; return; }
      let foe = null, fd = 9;
      for (const e of this.mobs.values()) {
        if (e.layer !== m.layer || MK.MOBS[e.k].type !== 'hostile') continue;
        const dd = Math.hypot(e.x - m.x, e.y - m.y);
        if (dd < fd && Math.hypot(e.x - o.x, e.y - o.y) < 10) { fd = dd; foe = e; }
      }
      if (foe) {
        this.stepMob(m, L, foe.x, foe.y, d.run, dt);
        if (fd < 1 && m.cd <= 0) { m.cd = d.cd; this.hurtMobByMob(foe, d.atk, o); }
      } else if (od > 3) this.stepMob(m, L, o.x, o.y, od > 8 ? d.run : d.speed, dt);
      return;
    }
    if (m.state === 'revenge') {
      const t = this.players.get(m.target);
      if (!t || t.dead || t.layer !== m.layer || Math.hypot(t.x - m.x, t.y - m.y) > 40) { m.state = 'idle'; m.revenge = 0; return; }
      const dist = Math.hypot(t.x - m.x, t.y - m.y);
      if (m.phase === 'retreat') {                         // menjauh 4 detik, lalu menyerang balik
        m.t -= dt;
        this.stepMob(m, L, m.x + (m.x - t.x), m.y + (m.y - t.y), d.speed, dt);
        if (m.t <= 0) m.phase = 'charge';
      } else {
        this.stepMob(m, L, t.x, t.y, d.run, dt); m.state = 'revenge';
        if (dist < 0.95) {
          this.hurtPlayer(t, d.atk, 'Serigala');
          m.revenge--; m.phase = 'retreat'; m.t = d.cd;
          if (m.revenge <= 0) { m.state = 'idle'; m.phase = null; }
        }
      }
      return;
    }
    this.wander(m, L, dt, d.speed);
  };

  P.hurtMobByMob = function (m, dmg, owner) {
    m.hp -= dmg; m.flash = 0.2;
    if (m.hp <= 0) this.killMob(m, owner);
  };

  P.ai_zombie = function (m, L, dt) {
    const d = MK.MOBS.zombie, n = this.nearestPlayer(m, d.detect);
    if (!n) { this.wander(m, L, dt, d.speed * 0.5); return; }
    const [p, dist] = n;
    this.stepMob(m, L, p.x, p.y, d.speed, dt);
    if (dist < 0.95 && m.cd <= 0) { m.cd = d.cd; this.hurtPlayer(p, d.atk, 'Zombie'); }
  };

  P.ai_skeleton = function (m, L, dt) {
    const d = MK.MOBS.skeleton, n = this.nearestPlayer(m, d.detect);
    if (!n) { this.wander(m, L, dt, d.speed * 0.5); return; }
    const [p, dist] = n;
    m.fx = (p.x - m.x) / (dist || 1); m.fy = (p.y - m.y) / (dist || 1);
    if (dist < 5) this.stepMob(m, L, m.x + (m.x - p.x), m.y + (m.y - p.y), d.speed, dt);
    else if (dist > 9) this.stepMob(m, L, p.x, p.y, d.speed, dt);
    if (dist < 13 && m.cd <= 0) {
      m.cd = d.cd;
      this.arrows.push({ id: this.nextId++, layer: m.layer, x: m.x, y: m.y, vx: m.fx * 9, vy: m.fy * 9, life: 2, dmg: d.atk });
    }
  };

  P.ai_pillager = function (m, L, dt) {
    const d = MK.MOBS.pillager;
    let t = m.target ? this.players.get(m.target) : null;
    if (!t || t.dead || t.layer !== m.layer || Math.hypot(t.x - m.x, t.y - m.y) > d.detect * 1.6) {
      m.target = null; t = null;
      const n = this.nearestPlayer(m, d.detect);               // jarak deteksi = 8x panjang pemain
      if (n) { t = n[0]; m.target = t.id; }
    }
    if (!t) { m.state = 'idle'; this.wander(m, L, dt, d.speed * 0.5, 7); return; }
    const dist = Math.hypot(t.x - m.x, t.y - m.y);
    if (m.cd > 0) { m.state = 'chase'; this.stepMob(m, L, t.x, t.y, d.speed, dt); }  // masa pendinginan: tetap mengejar, tidak menyerang
    else {
      m.state = 'sprint'; this.stepMob(m, L, t.x, t.y, d.run, dt);
      if (dist < 1.0) { this.hurtPlayer(t, d.atk, 'Pillager'); m.cd = d.cd; m.state = 'chase'; }
    }
  };

  P.ai_witch = function (m, L, dt) {
    const d = MK.MOBS.witch, n = this.nearestPlayer(m, d.detect);
    m.mins = m.mins.filter((id) => this.mobs.has(id));
    if (!n) { m.state = 'idle'; this.wander(m, L, dt, d.speed * 0.5, 6); return; }
    const [p, dist] = n;
    m.state = 'chase';
    m.st -= dt;
    if (m.mins.length < 2 && m.st <= 0) {                       // summon 1 minion tiap 5 detik, maksimum 2
      m.st = d.cd;
      const a = Math.random() * 6.283;
      const mn = this.spawnMob('minion', m.layer, m.x + Math.cos(a) * 0.9, m.y + Math.sin(a) * 0.9, true);
      mn.owner = m.id; mn.slot = m.mins.length; mn.detached = false; m.mins.push(mn.id);
      this.emit({ layer: m.layer, k: 'summon', x: mn.x, y: mn.y });
    }
    if (dist <= d.detect / 2) for (const id of m.mins) { const mn = this.mobs.get(id); if (mn) mn.detached = true; }  // jarak 2x lebih dekat: minion lepas
    if (dist > 3) this.stepMob(m, L, p.x, p.y, d.speed, dt);
  };

  P.ai_minion = function (m, L, dt) {
    const d = MK.MOBS.minion, w = m.owner ? this.mobs.get(m.owner) : null;
    if (!w) m.detached = true;
    let n = null;
    if (m.detached) n = this.nearestPlayer(m, 26);
    else n = this.nearestPlayer(m, d.detect);                   // setengah jarak deteksi pillager
    if (n) {
      const [p, dist] = n;
      m.state = 'sprint'; this.stepMob(m, L, p.x, p.y, d.run, dt);
      if (dist < 0.9 && m.cd <= 0) { m.cd = d.cd; this.hurtPlayer(p, d.atk, 'Minion'); }
      return;
    }
    m.state = 'idle';
    if (w) {                                                    // berjalan di samping witch
      const ox = m.slot ? 0.9 : -0.9;
      const tx = w.x + ox, ty = w.y + 0.2;
      if (Math.hypot(tx - m.x, ty - m.y) > 0.5) this.stepMob(m, L, tx, ty, Math.hypot(tx - m.x, ty - m.y) > 3 ? d.run : d.speed, dt);
    } else this.wander(m, L, dt, d.speed * 0.5);
  };

  // ---------- panah ----------
  P.tickArrows = function (dt) {
    for (let k = this.arrows.length - 1; k >= 0; k--) {
      const a = this.arrows[k], L = this.layers.get(a.layer);
      a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
      let dead = a.life <= 0 || this.solidAt(L, a.x, a.y, false);
      if (!dead) for (const p of this.players.values()) {
        if (p.dead || p.layer !== a.layer) continue;
        if (Math.hypot(p.x - a.x, p.y - a.y) < 0.5) { this.hurtPlayer(p, a.dmg, 'Skeleton'); dead = true; break; }
      }
      if (dead) this.arrows.splice(k, 1);
    }
  };

  // ---------- spawn musuh malam hari (paling banyak di hutan) ----------
  const RATE = { [G.FOREST]: 1.0, [G.STRANGE]: 0.8, [G.BADLAND]: 0.55, [G.GRASS]: 0.28 };
  P.tickSpawns = function (dt) {
    if (!this.isNight()) return;
    const S = this.surface;
    for (const p of this.players.values()) {
      if (p.dead || p.layer !== 'surface') continue;
      p.spawnT = (p.spawnT || 0) - dt;
      if (p.spawnT > 0) continue;
      p.spawnT = 1.2;
      const a = Math.random() * 6.283, d = 14 + Math.random() * 12;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      const tx = Math.floor(x), ty = Math.floor(y);
      if (!S.inb(tx, ty)) continue;
      const rate = RATE[S.ground[ty * S.w + tx]]; if (!rate) continue;       // sungai: tidak ada spawn
      if (this.blocked(S, x, y, 0.45, true) || Math.random() > rate) continue;
      let cnt = 0;
      for (const m of this.mobs.values()) if (!m.persistent && m.layer === 'surface' && (m.k === 'zombie' || m.k === 'skeleton') && Math.abs(m.x - p.x) < 45 && Math.abs(m.y - p.y) < 45) cnt++;
      if (cnt >= 3 + Math.round(rate * 11)) continue;
      this.spawnMob(Math.random() < 0.62 ? 'zombie' : 'skeleton', 'surface', x, y, false);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
