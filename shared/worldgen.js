/* Mayn'oKraft - pembuatan dunia: permukaan (biome), gua, dan penempatan makhluk awal. */
(function (g) {
  const MK = g.MK;
  const { G, O } = MK;

  class Layer {
    constructor(id, kind, w, h) {
      this.id = id; this.kind = kind; this.w = w; this.h = h;
      this.ground = new Uint8Array(w * h);
      this.obj = new Uint8Array(w * h);
      this.portals = new Map();   // idx -> {layer, x, y}
      this.chests = new Map();    // idx -> array slot (peti loot / peti pemain)
      this.hpmap = new Map();     // idx -> sisa hp tile yang rusak sebagian
      this.name = id;
    }
    idx(x, y) { return y * this.w + x; }
    inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  }
  MK.Layer = Layer;

  // ---- noise nilai sederhana ----
  function makeNoise(seed) {
    const r = MK.rng(seed);
    const P = new Float32Array(512 * 512);
    for (let i = 0; i < P.length; i++) P[i] = r();
    const at = (x, y) => P[((y & 511) << 9) | (x & 511)];
    const sm = (t) => t * t * (3 - 2 * t);
    return function (x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }
  function fbm(n, x, y, oct) {
    let v = 0, a = 0.5, f = 1, s = 0;
    for (let i = 0; i < oct; i++) { v += a * n(x * f, y * f); s += a; a *= 0.5; f *= 2; }
    return v / s;
  }

  // ---------- Gua ----------
  function makeCave(id, w, h, rng, richness) {
    const L = new Layer(id, 'cave', w, h);
    L.ground.fill(G.CAVE);
    let wall = new Uint8Array(w * h);
    for (let i = 0; i < wall.length; i++) wall[i] = rng() < 0.46 ? 1 : 0;
    for (let s = 0; s < 4; s++) {
      const nw = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          c += (xx < 0 || yy < 0 || xx >= w || yy >= h) ? 1 : wall[yy * w + xx];
        }
        nw[y * w + x] = c >= 5 ? 1 : 0;
      }
      wall = nw;
    }
    for (let x = 0; x < w; x++) { wall[x] = 1; wall[(h - 1) * w + x] = 1; }
    for (let y = 0; y < h; y++) { wall[y * w] = 1; wall[y * w + w - 1] = 1; }
    // pertahankan wilayah terbesar
    const seen = new Int32Array(w * h).fill(-1); let best = -1, bestN = 0, cid = 0; const regions = [];
    for (let i = 0; i < wall.length; i++) {
      if (wall[i] || seen[i] >= 0) continue;
      const st = [i], cells = []; seen[i] = cid;
      while (st.length) {
        const c = st.pop(); cells.push(c);
        const x = c % w, y = (c / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx; if (!wall[j] && seen[j] < 0) { seen[j] = cid; st.push(j); }
        }
      }
      regions.push(cells); if (cells.length > bestN) { bestN = cells.length; best = cid; } cid++;
    }
    if (best < 0) { // cadangan: rongga persegi
      for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) wall[y * w + x] = 0;
      regions.length = 0; regions.push([]); for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) regions[0].push(y * w + x); best = 0;
    }
    const main = new Set(regions[best]);
    for (let i = 0; i < wall.length; i++) {
      if (wall[i] || !main.has(i)) { L.obj[i] = O.CAVE_WALL; }
    }
    // bijih
    for (let i = 0; i < L.obj.length; i++) {
      if (L.obj[i] !== O.CAVE_WALL) continue;
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) continue;
      const r = rng();
      if (r < 0.012 * richness.gold) L.obj[i] = O.GOLD;
      else if (r < 0.012 * richness.gold + 0.03 * richness.iron) L.obj[i] = O.IRON;
      else if (r < 0.012 * richness.gold + 0.03 * richness.iron + 0.07) L.obj[i] = O.COAL;
    }
    const floors = regions[best];
    L.floors = floors;
    return L;
  }

  // ---------- Dunia permukaan ----------
  MK.generateWorld = function (seed) {
    const W = MK.CFG.WORLD, rng = MK.rng(seed), noise = makeNoise(seed ^ 0x9e3779b9), noise2 = makeNoise(seed ^ 0x51ed270b);
    const S = new Layer('surface', 'surface', W, W);
    const world = { seed, W, layers: new Map(), surface: S, spawns: [], mansions: [], stats: {} };
    world.layers.set('surface', S);

    // 1. dua hutan aneh (persegi 76x76), terpisah jauh
    const SF = 76;
    const rects = [
      { x: 330 + Math.floor(rng() * 150), y: 40 + Math.floor(rng() * 140) },
      { x: 40 + Math.floor(rng() * 150), y: 380 + Math.floor(rng() * 130) },
    ];
    const strange = new Uint8Array(W * W);
    for (const r of rects) for (let y = r.y; y < r.y + SF; y++) for (let x = r.x; x < r.x + SF; x++) strange[y * W + x] = 1;

    // 2. sungai (sinus + noise), diperlebar sampai ~7% dunia
    const rivers = [
      { h: 1, b: 90 }, { h: 1, b: 255 }, { h: 1, b: 330 }, { h: 1, b: 520 },
      { h: 0, b: 120 }, { h: 0, b: 290 }, { h: 0, b: 410 }, { h: 0, b: 545 },
    ];
    const target = W * W * 0.07;
    const water = new Uint8Array(W * W);
    function paintRivers(width) {
      water.fill(0); let cnt = 0;
      for (const rv of rivers) {
        for (let a = 0; a < W; a++) {
          const off = (fbm(noise2, a / 70 + rv.b, rv.b * 1.7, 3) - 0.5) * 70;
          const c = rv.b + off, wd = width * (0.8 + 0.4 * noise2(a / 20, rv.b));
          for (let k = Math.floor(c - wd / 2); k <= Math.ceil(c + wd / 2); k++) {
            if (k < 0 || k >= W || Math.abs(k - c) > wd / 2) continue;
            const x = rv.h ? a : k, y = rv.h ? k : a, i = y * W + x;
            if (strange[i] || water[i]) continue;
            water[i] = 1; cnt++;
          }
        }
      }
      return cnt;
    }
    let width = 4;
    while (paintRivers(width) < target && width < 20) width += 0.1;

    // 3. biome lain dengan kuantil noise: badlands 10 : meadow 20 : forest 60 (dari sisa 90%)
    const vals = [], keys = [];
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (water[i] || strange[i]) continue;
      const v = fbm(noise, x / 130, y / 130, 3) + 0.15 * fbm(noise2, x / 40, y / 40, 2);
      vals.push(v); keys.push(i);
    }
    const sorted = Float32Array.from(vals).sort();
    const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const tBad = q(10 / 90), tMead = q(30 / 90);
    for (let k = 0; k < keys.length; k++) {
      const v = vals[k], i = keys[k];
      S.ground[i] = v < tBad ? G.BADLAND : v < tMead ? G.GRASS : G.FOREST;
    }
    for (let i = 0; i < W * W; i++) { if (water[i]) S.ground[i] = G.WATER; else if (strange[i]) S.ground[i] = G.STRANGE; }

    // 4. objek permukaan
    const dens = (x, y) => fbm(noise2, x / 18 + 50, y / 18 + 50, 2);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, gr = S.ground[i], r = rng(), d = dens(x, y);
      if (gr === G.FOREST) {
        const pt = 0.06 + 0.32 * Math.max(0, d - 0.35);
        if (r < pt) S.obj[i] = O.TREE;
        else if (r < pt + 0.012) S.obj[i] = O.BUSH;
        else if (r < pt + 0.016) S.obj[i] = O.ROCK;
      } else if (gr === G.GRASS) {
        if (r < 0.016 * (0.5 + d)) S.obj[i] = O.TREE;
        else if (r < 0.026) S.obj[i] = O.BUSH;
        else if (r < 0.030) S.obj[i] = O.ROCK;
      } else if (gr === G.BADLAND) {
        if (r < 0.003) S.obj[i] = O.TREE;
        else if (r < 0.020) S.obj[i] = O.ROCK;
      } else if (gr === G.STRANGE) {
        const pt = 0.05 + 0.2 * Math.max(0, d - 0.4);
        if (r < pt) S.obj[i] = rng() < 0.4 ? O.DEAD_TREE : O.STRANGE_TREE;
        else if (r < pt + 0.006) S.obj[i] = O.BUSH;
      }
    }

    // 5. woodland mansion di tiap hutan aneh
    rects.forEach((r, n) => {
      const m = MK.buildMansion(world, 'm' + (n + 1), rng);
      const fx = r.x + ((SF - m.W) >> 1), fy = r.y + 6;      // sedikit ke utara agar ada halaman depan
      for (let y = fy - 2; y < fy + m.H + 4; y++) for (let x = fx - 2; x < fx + m.W + 2; x++) {
        const i = y * W + x; S.obj[i] = O.NONE;
      }
      for (let y = fy; y < fy + m.H; y++) for (let x = fx; x < fx + m.W; x++) S.obj[y * W + x] = O.MANSION_ROOF;
      const dx = fx + (m.W >> 1) - 1, dy = fy + m.H - 1;
      for (let k = 0; k < 2; k++) {
        const i = dy * W + dx + k;
        S.obj[i] = O.MANSION_DOOR;
        S.portals.set(i, { layer: m.floor1.id, x: m.entry.x + k, y: m.entry.y });
        // pintu keluar di lantai 1 mengarah ke sini
        const ei = m.exitIdx[k];
        m.floor1.portals.set(ei, { layer: 'surface', x: dx + k + 0.5, y: dy + 2.5 });
      }
      world.mansions.push({ name: 'm' + (n + 1), x: fx, y: fy, w: m.W, h: m.H, rect: r });
      for (const sp of m.spawns) world.spawns.push(sp);
    });

    // 6. mineshaft -> gua (badlands: gua khusus, lebih besar & kaya; hutan/padang: jarang & kecil)
    const shafts = []; let tries = 0;
    function placeShaft(biome, want, big) {
      let c = 0;
      while (c < want && tries++ < 20000) {
        const x = 20 + Math.floor(rng() * (W - 40)), y = 20 + Math.floor(rng() * (W - 40)), i = y * W + x;
        if (S.ground[i] !== biome || S.obj[i]) continue;
        if (shafts.some((s) => Math.hypot(s.x - x, s.y - y) < 90)) continue;
        shafts.push({ x, y, big }); c++;
      }
    }
    placeShaft(G.BADLAND, 10, true);
    placeShaft(G.FOREST, 3, false);
    placeShaft(G.GRASS, 2, false);
    shafts.forEach((s, n) => {
      const cw = s.big ? 80 : 40, ch = s.big ? 56 : 30;
      const cave = makeCave('cave' + n, cw, ch, rng, s.big ? { gold: 2.2, iron: 1.6 } : { gold: 0.6, iron: 0.8 });
      cave.name = s.big ? 'Gua Badlands' : 'Gua Kecil';
      const fl = cave.floors, start = fl[Math.floor(rng() * fl.length)];
      const lx = start % cw, ly = (start / cw) | 0;
      cave.obj[start] = O.LADDER; cave.start = { x: lx + 0.5, y: ly + 0.5 };
      const si = s.y * W + s.x;
      S.obj[si] = O.MINESHAFT;
      S.portals.set(si, { layer: cave.id, x: lx + 0.5, y: ly + 0.5 });
      cave.portals.set(start, { layer: 'surface', x: s.x + 0.5, y: s.y + 1.5 });
      world.layers.set(cave.id, cave);
      const nm = Math.floor(fl.length / (s.big ? 120 : 160));
      for (let k = 0; k < nm; k++) {
        const c = fl[Math.floor(rng() * fl.length)]; if (c === start) continue;
        world.spawns.push({ layer: cave.id, kind: rng() < 0.55 ? 'zombie' : 'skeleton', x: (c % cw) + 0.5, y: ((c / cw) | 0) + 0.5, persistent: true });
      }
    });
    world.shafts = shafts;

    // 7. hewan awal
    function scatter(biome, kind, perTile) {
      const n = Math.floor(keysByBiome(biome) * perTile); let c = 0, t = 0;
      while (c < n && t++ < n * 40) {
        const x = Math.floor(rng() * W), y = Math.floor(rng() * W), i = y * W + x;
        if (S.ground[i] !== biome || S.obj[i]) continue;
        world.spawns.push({ layer: 'surface', kind, x: x + 0.5, y: y + 0.5 }); c++;
      }
    }
    const cnt = {}; for (let i = 0; i < W * W; i++) cnt[S.ground[i]] = (cnt[S.ground[i]] || 0) + 1;
    function keysByBiome(b) { return cnt[b] || 0; }
    scatter(G.FOREST, 'cow', 1 / 900); scatter(G.FOREST, 'chicken', 1 / 700); scatter(G.FOREST, 'wolf', 1 / 1100);
    scatter(G.GRASS, 'cow', 1 / 240); scatter(G.GRASS, 'chicken', 1 / 210);
    scatter(G.STRANGE, 'wolf', 1 / 1800);

    world.stats = { counts: cnt, riverWidth: width, total: W * W };
    return world;
  };

  // titik muncul pemain: padang rumput atau hutan dekat padang rumput, bukan di air
  MK.findSpawn = function (world, rng) {
    const S = world.surface, W = world.W;
    for (let t = 0; t < 5000; t++) {
      const x = 30 + Math.floor(rng() * (W - 60)), y = 30 + Math.floor(rng() * (W - 60)), i = y * W + x;
      if (S.ground[i] === MK.G.GRASS && !S.obj[i]) return { x: x + 0.5, y: y + 0.5 };
    }
    return { x: W / 2, y: W / 2 };
  };
})(typeof window !== 'undefined' ? window : globalThis);
