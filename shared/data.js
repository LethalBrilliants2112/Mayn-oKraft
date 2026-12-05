/* Mayn'oKraft - data statis: konfigurasi, tile, item, resep, definisi makhluk.
   File ini dipakai bersama oleh server (Node) dan client (browser). */
(function (g) {
  const MK = (g.MK = g.MK || {});

  MK.CFG = {
    TILE: 32,            // piksel per tile (client)
    WORLD: 600,          // sisi dunia permukaan (tile). 10x10 lebih besar dari dunia dasar 60x60
    DAY: 150,            // detik, pagi 2.5 menit
    NIGHT: 150,          // detik, malam 2.5 menit
    SPEEDU: 2.2,         // 1.0 "speed" = 2.2 tile/detik
    PLAYER_SPEED: 1.5,
    PLAYER_SPRINT: 2.1,
    VIEW_X: 24,          // radius tampilan snapshot (tile)
    VIEW_Y: 16,
    ACTIVE_R: 44,        // radius simulasi makhluk di sekitar pemain
    MAX_HP: 100,
  };

  // ---------- Ground (lantai dasar) ----------
  MK.G = {
    GRASS: 1, FOREST: 2, BADLAND: 3, WATER: 4, STRANGE: 5,
    CAVE: 6, WOOD: 7, CARPET: 8, PLANK: 9, VOID: 10,
  };
  MK.GROUND_COLOR = {
    1: '#7bc65a', 2: '#4d9a3d', 3: '#c9744a', 4: '#3b78d8', 5: '#b9bcc4',
    6: '#4a4650', 7: '#8a5a33', 8: '#a8283a', 9: '#b88a50', 10: '#0a0a0a',
  };

  // ---------- Objek (di atas ground) ----------
  const O = (MK.O = {
    NONE: 0, TREE: 1, STRANGE_TREE: 2, DEAD_TREE: 3, BUSH: 4, BUSH_EMPTY: 5, STUMP: 6,
    ROCK: 7, CAVE_WALL: 8, COAL: 9, IRON: 10, GOLD: 11,
    MINESHAFT: 12, LADDER: 13, MANSION_WALL: 14, MANSION_ROOF: 15, MANSION_DOOR: 16,
    MANSION_EXIT: 17, STAIR_UP: 18, STAIR_DOWN: 19, CHEST_LOOT: 20,
    WALL_WOOD: 21, WALL_STONE: 22, DOOR: 23, WORKBENCH: 24, FURNACE: 25,
    CAMPFIRE: 26, CHEST_PLAYER: 27, PILLAR: 28,
  });

  // kind: wood|stone (alat yang efektif), hard: tier alat minimum (0 = tangan kosong cukup)
  // hp: ketahanan, solid: menghalangi pemain, drop: [item, min, max]
  const T = (MK.TILES = {});
  function t(id, o) { T[id] = Object.assign({ solid: 1, hp: 0, hard: 0, kind: 'wood' }, o); }
  t(O.TREE,        { hp: 60,  drop: ['wood', 3, 4], becomes: O.STUMP, regrow: [O.TREE, 180] });
  t(O.STRANGE_TREE,{ hp: 60,  drop: ['wood', 3, 4], becomes: O.STUMP, regrow: [O.STRANGE_TREE, 220] });
  t(O.DEAD_TREE,   { hp: 40,  drop: ['stick', 2, 4], becomes: O.NONE });
  t(O.BUSH,        { hp: 15,  drop: ['berries', 2, 3], becomes: O.BUSH_EMPTY, regrow: [O.BUSH, 90] });
  t(O.BUSH_EMPTY,  { hp: 15,  drop: ['stick', 0, 1], becomes: O.NONE });
  t(O.STUMP,       { solid: 0 });
  t(O.ROCK,        { hp: 60,  hard: 1, kind: 'stone', drop: ['stone', 2, 3], becomes: O.NONE });
  t(O.CAVE_WALL,   { hp: 50,  hard: 1, kind: 'stone', drop: ['stone', 1, 2], becomes: O.NONE });
  t(O.COAL,        { hp: 60,  hard: 1, kind: 'stone', drop: ['coal', 1, 3], becomes: O.NONE });
  t(O.IRON,        { hp: 80,  hard: 2, kind: 'stone', drop: ['iron_ore', 1, 2], becomes: O.NONE });
  t(O.GOLD,        { hp: 100, hard: 3, kind: 'stone', drop: ['gold_ore', 1, 2], becomes: O.NONE });
  t(O.MINESHAFT,   { solid: 0 });
  t(O.LADDER,      { solid: 0 });
  t(O.MANSION_WALL,{ hp: 0 });          // tidak bisa dihancurkan
  t(O.MANSION_ROOF,{ hp: 0 });
  t(O.MANSION_DOOR,{ solid: 0 });
  t(O.MANSION_EXIT,{ solid: 0 });
  t(O.STAIR_UP,    { solid: 0 });
  t(O.STAIR_DOWN,  { solid: 0 });
  t(O.CHEST_LOOT,  { hp: 0 });
  t(O.WALL_WOOD,   { hp: 80,  drop: ['plank', 1, 2], becomes: O.NONE });
  t(O.WALL_STONE,  { hp: 160, hard: 1, kind: 'stone', drop: ['stone', 1, 2], becomes: O.NONE });
  t(O.DOOR,        { hp: 60,  solid: 0, drop: ['door', 1, 1], becomes: O.NONE });
  t(O.WORKBENCH,   { hp: 60,  drop: ['workbench', 1, 1], becomes: O.NONE });
  t(O.FURNACE,     { hp: 80,  hard: 1, kind: 'stone', drop: ['furnace', 1, 1], becomes: O.NONE });
  t(O.CAMPFIRE,    { hp: 20,  solid: 0, drop: ['campfire', 1, 1], becomes: O.NONE });
  t(O.CHEST_PLAYER,{ hp: 60,  drop: ['chest', 1, 1], becomes: O.NONE });
  t(O.PILLAR,      { hp: 0 });
  MK.mobSolid = { [O.DOOR]: 1 };       // pintu: pemain lewat, makhluk tidak

  // ---------- Item ----------
  const I = (MK.ITEMS = {});
  function item(id, name, e, o) { I[id] = Object.assign({ id, name, e }, o); }
  item('wood', 'Kayu', '🪵');            item('plank', 'Papan', '🟫');
  item('stick', 'Tongkat', '🥢');        item('stone', 'Batu', '🪨');
  item('coal', 'Batu Bara', '⚫');        item('iron_ore', 'Bijih Besi', '🔩');
  item('iron_ingot', 'Besi', '⛓️');       item('gold_ore', 'Bijih Emas', '🟡');
  item('gold_ingot', 'Emas', '🏅');       item('bone', 'Tulang', '🦴');
  item('berries', 'Buah Beri', '🫐', { food: { h: 8, t: 4 } });
  item('raw_beef', 'Daging Sapi Mentah', '🥩', { food: { h: 14, t: 0 } });
  item('cooked_beef', 'Steak', '🍖', { food: { h: 40, t: 0 } });
  item('raw_chicken', 'Daging Ayam Mentah', '🍗', { food: { h: 8, t: 0 } });
  item('cooked_chicken', 'Ayam Panggang', '🍗', { food: { h: 28, t: 0 } });
  item('egg', 'Telur', '🥚', { food: { h: 5, t: 0 } });
  item('cooked_egg', 'Telur Rebus', '🍳', { food: { h: 14, t: 0 } });
  item('raw_wolf', 'Daging Serigala Mentah', '🥩', { food: { h: 12, t: 0, poison: 12 } });
  item('cooked_wolf', 'Daging Serigala Matang', '🍖', { food: { h: 24, t: 0, poison: 7 } }); // tetap beracun
  item('milk', 'Susu', '🥛', { food: { h: 10, t: 35 } });
  // alat: type, tier (1 kayu, 2 batu, 3 besi), dmg ke tile, adm ke makhluk, dur
  item('wood_axe', 'Kapak Kayu', '🪓', { tool: { type: 'axe', tier: 1, dmg: 22, atk: 8, dur: 60 } });
  item('stone_axe', 'Kapak Batu', '🪓', { tool: { type: 'axe', tier: 2, dmg: 32, atk: 11, dur: 120 } });
  item('iron_axe', 'Kapak Besi', '🪓', { tool: { type: 'axe', tier: 3, dmg: 48, atk: 15, dur: 250 } });
  item('wood_pick', 'Beliung Kayu', '⛏️', { tool: { type: 'pick', tier: 1, dmg: 18, atk: 6, dur: 60 } });
  item('stone_pick', 'Beliung Batu', '⛏️', { tool: { type: 'pick', tier: 2, dmg: 28, atk: 8, dur: 120 } });
  item('iron_pick', 'Beliung Besi', '⛏️', { tool: { type: 'pick', tier: 3, dmg: 42, atk: 10, dur: 250 } });
  item('wood_sword', 'Pedang Kayu', '🗡️', { tool: { type: 'sword', tier: 1, dmg: 4, atk: 16, dur: 60 } });
  item('stone_sword', 'Pedang Batu', '🗡️', { tool: { type: 'sword', tier: 2, dmg: 4, atk: 24, dur: 120 } });
  item('iron_sword', 'Pedang Besi', '⚔️', { tool: { type: 'sword', tier: 3, dmg: 4, atk: 36, dur: 250 } });
  item('iron_bucket', 'Ember Besi', '🪣', { tool: { type: 'bucket', tier: 3, dmg: 2, atk: 3, dur: 9999 } });
  // bisa dipasang
  item('wall_wood', 'Dinding Kayu', '🧱', { place: O.WALL_WOOD });
  item('wall_stone', 'Dinding Batu', '⬜', { place: O.WALL_STONE });
  item('door', 'Pintu', '🚪', { place: O.DOOR });
  item('floor', 'Lantai Papan', '▫️', { placeGround: MK.G.PLANK });
  item('workbench', 'Meja Kerja', '🛠️', { place: O.WORKBENCH });
  item('furnace', 'Tungku', '🏭', { place: O.FURNACE });
  item('campfire', 'Api Unggun', '🔥', { place: O.CAMPFIRE });
  item('chest', 'Peti', '📦', { place: O.CHEST_PLAYER });

  // ---------- Resep ----------
  // st: stasiun yang harus ada dalam jarak 3 tile: bench | fire | furnace | null
  MK.RECIPES = [
    { id: 'plank',      out: ['plank', 2],   in: { wood: 1 } },
    { id: 'stick',      out: ['stick', 4],   in: { plank: 2 } },
    { id: 'workbench',  out: ['workbench', 1], in: { plank: 4 } },
    { id: 'campfire',   out: ['campfire', 1], in: { wood: 3, stone: 2 } },
    { id: 'wall_wood',  out: ['wall_wood', 1], in: { plank: 2 } },
    { id: 'floor',      out: ['floor', 2],   in: { plank: 1 } },
    { id: 'door',       out: ['door', 1],    in: { plank: 4 } },
    { id: 'chest',      out: ['chest', 1],   in: { plank: 8 }, st: 'bench' },
    { id: 'wall_stone', out: ['wall_stone', 1], in: { stone: 2 }, st: 'bench' },
    { id: 'furnace',    out: ['furnace', 1], in: { stone: 8 }, st: 'bench' },
    { id: 'wood_axe',   out: ['wood_axe', 1],  in: { plank: 3, stick: 2 }, st: 'bench' },
    { id: 'wood_pick',  out: ['wood_pick', 1], in: { plank: 3, stick: 2 }, st: 'bench' },
    { id: 'wood_sword', out: ['wood_sword', 1], in: { plank: 2, stick: 1 }, st: 'bench' },
    { id: 'stone_axe',  out: ['stone_axe', 1],  in: { stone: 3, stick: 2 }, st: 'bench' },
    { id: 'stone_pick', out: ['stone_pick', 1], in: { stone: 3, stick: 2 }, st: 'bench' },
    { id: 'stone_sword',out: ['stone_sword', 1], in: { stone: 2, stick: 1 }, st: 'bench' },
    { id: 'iron_axe',   out: ['iron_axe', 1],  in: { iron_ingot: 3, stick: 2 }, st: 'bench' },
    { id: 'iron_pick',  out: ['iron_pick', 1], in: { iron_ingot: 3, stick: 2 }, st: 'bench' },
    { id: 'iron_sword', out: ['iron_sword', 1], in: { iron_ingot: 2, stick: 1 }, st: 'bench' },
    { id: 'iron_bucket',out: ['iron_bucket', 1], in: { iron_ingot: 3 }, st: 'bench' },
    // memasak & melebur
    { id: 'cook_beef',    out: ['cooked_beef', 1],   in: { raw_beef: 1 }, st: 'fire' },
    { id: 'cook_chicken', out: ['cooked_chicken', 1], in: { raw_chicken: 1 }, st: 'fire' },
    { id: 'cook_egg',     out: ['cooked_egg', 1],    in: { egg: 1 }, st: 'fire' },
    { id: 'cook_wolf',    out: ['cooked_wolf', 1],   in: { raw_wolf: 1 }, st: 'fire' },
    { id: 'smelt_iron',   out: ['iron_ingot', 1],    in: { iron_ore: 1, coal: 1 }, st: 'furnace' },
    { id: 'smelt_gold',   out: ['gold_ingot', 1],    in: { gold_ore: 1, coal: 1 }, st: 'furnace' },
  ];

  // ---------- Makhluk ----------
  // speed dalam satuan "speed" (x SPEEDU = tile/detik)
  MK.MOBS = {
    cow:     { name: 'Sapi', e: '🐄', hp: 50,  speed: 0.7, flee: 1.8, fleeT: 8, type: 'passive', r: 0.5 },
    chicken: { name: 'Ayam', e: '🐔', hp: 15,  speed: 0.2, flee: 2.0, fleeT: 5, type: 'passive', r: 0.35 },
    wolf:    { name: 'Serigala', e: '🐺', hp: 80, speed: 0.9, run: 2.4, atk: 20, cd: 4, type: 'neutral', r: 0.45 },
    zombie:  { name: 'Zombie', e: '🧟', hp: 45, speed: 0.8, atk: 10, cd: 1.5, type: 'hostile', r: 0.45, detect: 12 },
    skeleton:{ name: 'Skeleton', e: '💀', hp: 30, speed: 0.6, atk: 8, cd: 2.5, type: 'hostile', r: 0.4, detect: 14, ranged: 1 },
    pillager:{ name: 'Pillager', e: '🪓', hp: 120, speed: 0.6, run: 1.6, atk: 25, cd: 8, type: 'hostile', r: 0.5, detect: 8 },
    witch:   { name: 'Witch', e: '🧙', hp: 40, speed: 0.4, run: 0.4, atk: 0, cd: 5, type: 'hostile', r: 0.45, detect: 10 },
    minion:  { name: 'Minion', e: '👺', hp: 20, speed: 0.7, run: 2.0, atk: 10, cd: 4, type: 'hostile', r: 0.35, detect: 4 },
  };

  // peluang jatuhan: [[jumlah, bobot], ...]
  MK.DROPS = {
    cow:      [['raw_beef', [[1, 80], [2, 20]]]],
    chicken:  [['egg', [[0, 40], [1, 50], [2, 10]]], ['raw_chicken', [[1, 80], [2, 20]]]],
    wolf:     [['raw_wolf', [[0, 60], [1, 30], [2, 10]]]],
    zombie:   [['stick', [[0, 70], [1, 30]]]],
    skeleton: [['bone', [[0, 30], [1, 50], [2, 20]]]],
    pillager: [['iron_ingot', [[0, 50], [1, 40], [2, 10]]]],
    witch:    [['gold_ingot', [[0, 50], [1, 40], [2, 10]]], ['coal', [[0, 40], [2, 40], [3, 20]]]],
    minion:   [],
  };

  // isi peti woodland mansion tiap lantai: [item, min, max, peluang]
  MK.LOOT = {
    1: [['plank', 4, 10, 0.8], ['stone', 4, 12, 0.7], ['cooked_beef', 1, 3, 0.6], ['cooked_chicken', 1, 3, 0.6],
        ['coal', 2, 6, 0.6], ['iron_ingot', 1, 3, 0.5], ['wood_sword', 1, 1, 0.3], ['stone_pick', 1, 1, 0.3], ['berries', 3, 8, 0.7]],
    2: [['iron_ingot', 2, 6, 0.8], ['coal', 3, 8, 0.7], ['cooked_beef', 2, 5, 0.7], ['gold_ingot', 1, 3, 0.4],
        ['stone_sword', 1, 1, 0.4], ['stone_axe', 1, 1, 0.4], ['iron_pick', 1, 1, 0.15], ['milk', 1, 2, 0.4], ['bone', 1, 3, 0.5]],
    3: [['iron_ingot', 5, 12, 1], ['gold_ingot', 3, 8, 0.9], ['iron_sword', 1, 1, 0.6], ['iron_axe', 1, 1, 0.6],
        ['iron_pick', 1, 1, 0.6], ['iron_bucket', 1, 1, 0.5], ['cooked_beef', 4, 8, 1], ['milk', 2, 4, 0.7], ['coal', 6, 14, 0.9]],
  };

  MK.inv = {
    count(inv, id) { let n = 0; for (const s of inv) if (s && s.id === id) n += s.n; return n; },
    add(inv, id, n, dur) {
      const it = MK.ITEMS[id];
      if (!it || n <= 0) return n;
      if (it.tool) {                       // alat tidak ditumpuk
        for (let k = 0; k < n; k++) {
          const i = inv.findIndex((s, ix) => !s && ix < MK.CFG.SLOTS);
          if (i < 0) return n - k;
          inv[i] = { id, n: 1, d: dur || it.tool.dur };
        }
        return 0;
      }
      for (let i = 0; i < MK.CFG.SLOTS && n > 0; i++) {
        const s = inv[i];
        if (s && s.id === id && s.n < 99) { const a = Math.min(99 - s.n, n); s.n += a; n -= a; }
      }
      for (let i = 0; i < MK.CFG.SLOTS && n > 0; i++) {
        if (!inv[i]) { const a = Math.min(99, n); inv[i] = { id, n: a }; n -= a; }
      }
      return n;                            // sisa yang tidak muat
    },
    take(inv, id, n) {
      if (MK.inv.count(inv, id) < n) return false;
      for (let i = 0; i < inv.length && n > 0; i++) {
        const s = inv[i];
        if (s && s.id === id) { const a = Math.min(s.n, n); s.n -= a; n -= a; if (s.n <= 0) inv[i] = null; }
      }
      return true;
    },
  };
  MK.CFG.SLOTS = 24;

  // util kecil
  MK.rng = function (seed) {               // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
