/* Mayn'oKraft - Woodland Mansion 3 lantai (64x48, 2x3 lebih besar dari versi awal).
   Lantai 1 & 2: ruangan di tepi luar, koridor berkarpet melingkar yang menghubungkan tiap ruangan ke pintu luar.
   Lantai 1: 2 ruangan berjauhan (barat laut & tenggara) punya tangga ke lantai 2.
   Lantai 2: sama persis; hanya 1 ruangan (utara, ke-4 dari barat) punya tangga ke lantai 3.
   Lantai 3: setengah luas lantai 2 (belahan utara), isi peti jauh lebih berharga. */
(function (g) {
  const MK = g.MK;
  const { G, O } = MK;
  const MW = 64, MH = 48;

  MK.buildMansion = function (world, pre, rng) {
    const rooms = [];
    const mk = (n, label) => { const L = new MK.Layer(pre + 'f' + n, 'mansion', MW, MH); L.name = 'Woodland Mansion ' + label; L.floorNo = n; return L; };
    const floors = [mk(1, 'Lt.1'), mk(2, 'Lt.2'), mk(3, 'Lt.3')];

    // ---- definisi ruangan (sama untuk semua lantai) ----
    const tb = [0, 11, 21, 32, 42, 52, 63];
    for (let i = 0; i < 6; i++) rooms.push({ x0: tb[i] + 1, x1: tb[i + 1] - 1, y0: 1, y1: 9, door: 'S', zone: 'top', i });
    const sb = [10, 19, 28, 37];
    for (let i = 0; i < 3; i++) {
      rooms.push({ x0: 1, x1: 9, y0: sb[i] + 1, y1: sb[i + 1] - 1, door: 'E', zone: 'left', i });
      rooms.push({ x0: 54, x1: 62, y0: sb[i] + 1, y1: sb[i + 1] - 1, door: 'W', zone: 'right', i });
    }
    const bb = [[1, 13], [15, 28], [35, 48], [50, 62]];
    bb.forEach(([a, b], i) => rooms.push({ x0: a, x1: b, y0: 38, y1: 46, door: 'N', zone: 'bottom', i }));

    function base(L) {
      L.ground.fill(G.WOOD);
      const wall = (x, y) => { if (x >= 0 && y >= 0 && x < MW && y < MH) L.obj[y * MW + x] = O.MANSION_WALL; };
      for (let x = 0; x < MW; x++) { wall(x, 0); wall(x, MH - 1); wall(x, 10); wall(x, 37); }
      for (let y = 0; y < MH; y++) { wall(0, y); wall(MW - 1, y); }
      for (let y = 10; y <= 37; y++) { wall(10, y); wall(53, y); }
      for (let i = 1; i < 6; i++) for (let y = 1; y <= 9; y++) wall(tb[i], y);
      for (const k of [1, 2]) for (let x = 1; x <= 9; x++) { wall(x, sb[k]); wall(MW - 1 - x, sb[k]); }
      for (let y = 38; y <= 46; y++) { wall(14, y); wall(29, y); wall(34, y); wall(49, y); }
      // koridor melingkar berkarpet (lebar 3)
      const carpet = (x, y) => { L.ground[y * MW + x] = G.CARPET; L.obj[y * MW + x] = O.NONE; };
      for (let x = 11; x <= 52; x++) for (let k = 0; k < 3; k++) { carpet(x, 11 + k); carpet(x, 34 + k); }
      for (let y = 11; y <= 36; y++) for (let k = 0; k < 3; k++) { carpet(11 + k, y); carpet(50 + k, y); }
      // karpet salib di aula tengah + pilar
      for (let y = 14; y <= 33; y++) { carpet(31, y); carpet(32, y); }
      for (let x = 14; x <= 49; x++) { carpet(x, 23); carpet(x, 24); }
      for (const [px, py] of [[18, 18], [18, 29], [45, 18], [45, 29], [26, 18], [37, 29], [26, 29], [37, 18]]) L.obj[py * MW + px] = O.PILLAR;
      // foyer: celah dinding bawah + karpet ke pintu keluar
      for (let x = 30; x <= 33; x++) L.obj[37 * MW + x] = O.NONE;
      for (let y = 35; y <= MH - 2; y++) { carpet(31, y); carpet(32, y); }
      // pintu tiap ruangan -> koridor
      for (const r of rooms) {
        const cx = (r.x0 + r.x1) >> 1, cy = (r.y0 + r.y1) >> 1;
        let ds;
        if (r.door === 'S') ds = [[cx, 10], [cx + 1, 10]];
        else if (r.door === 'N') ds = [[cx, 37], [cx + 1, 37]];
        else if (r.door === 'E') ds = [[10, cy], [10, cy + 1]];
        else ds = [[53, cy], [53, cy + 1]];
        r.ds = ds; r.cx = cx; r.cy = cy;
        for (const [x, y] of ds) carpet(x, y);
      }
    }
    floors.forEach(base);

    const setObj = (L, x, y, o) => { L.obj[y * MW + x] = o; };
    const link = (L, x, y, toL, tx, ty) => L.portals.set(y * MW + x, { layer: toL.id, x: tx + 0.5, y: ty + 0.5 });
    const [f1, f2, f3] = floors;

    // pintu keluar (lantai 1)
    const exitIdx = [];
    for (const k of [0, 1]) { setObj(f1, 31 + k, MH - 1, O.MANSION_EXIT); exitIdx.push((MH - 1) * MW + 31 + k); }

    // tangga: lantai 1 <-> 2 di dua ruangan berjauhan (NW & SE); lantai 2 <-> 3 di satu ruangan utara
    const A = { x: 3, y: 3 }, B = { x: 60, y: MH - 4 }, C = { x: 36, y: 3 };
    for (const P of [A, B]) {
      setObj(f1, P.x, P.y, O.STAIR_UP); setObj(f2, P.x, P.y, O.STAIR_DOWN);
      const dy = P === A ? 1 : -1;
      link(f1, P.x, P.y, f2, P.x, P.y + dy);
      link(f2, P.x, P.y, f1, P.x, P.y + dy);
    }
    setObj(f2, C.x, C.y, O.STAIR_UP); setObj(f3, C.x, C.y, O.STAIR_DOWN);
    link(f2, C.x, C.y, f3, C.x, C.y + 1);
    link(f3, C.x, C.y, f2, C.x, C.y + 1);

    // lantai 3: hanya belahan utara (setengah luas)
    for (let y = 24; y < MH; y++) for (let x = 0; x < MW; x++) {
      f3.ground[y * MW + x] = G.VOID; f3.obj[y * MW + x] = O.MANSION_WALL;
    }

    // ---- peti & makhluk ----
    const spawns = [];
    const usable = (L, r) => {
      for (let t = 0; t < 60; t++) {
        const x = r.x0 + Math.floor(rng() * (r.x1 - r.x0 + 1)), y = r.y0 + Math.floor(rng() * (r.y1 - r.y0 + 1));
        const i = y * MW + x;
        if (!L.obj[i] && L.ground[i] === G.WOOD && Math.hypot(x - 31.5, y - (MH - 3)) > 4) return { x, y };
      }
      return null;
    };
    function fillChest(L, floor) {
      const slots = new Array(MK.CFG.SLOTS).fill(null);
      for (const [id, a, b, p] of MK.LOOT[floor]) {
        if (!MK.ITEMS[id] || rng() > p) continue;
        MK.inv.add(slots, id, a + Math.floor(rng() * (b - a + 1)));
      }
      return slots;
    }
    function chestAt(L, floor, x, y) { L.obj[y * MW + x] = O.CHEST_LOOT; L.chests.set(y * MW + x, fillChest(L, floor)); }
    const kids = (r, L) => r.y0 < 24 || L !== f3;     // lantai 3 hanya ruangan di belahan utara
    floors.forEach((L, n) => {
      const floor = n + 1;
      const rs = rooms.filter((r) => floor < 3 || r.y1 < 24);
      for (const r of rs) {
        const per = floor === 3 ? 2 : (rng() < 0.5 ? 1 : 2);
        for (let k = 0; k < per; k++) { const p = usable(L, r); if (p) chestAt(L, floor, p.x, p.y); }
      }
      // aula tengah
      const hallChests = floor === 3 ? [[16, 16], [47, 16], [16, 21], [47, 21]] : [[16, 31], [47, 31]];
      for (const [x, y] of hallChests) if (!L.obj[y * MW + x]) chestAt(L, floor, x, y);
      // makhluk: pillager : witch = 7 : 1 di setiap lantai (pada lantai 1 dan 2, juga diterapkan di lantai 3)
      const total = floor === 3 ? 8 : 16;
      const witches = total / 8, pill = total - witches;
      const picks = [];
      for (let k = 0; k < total; k++) picks.push(k < pill ? 'pillager' : 'witch');
      for (let k = picks.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [picks[k], picks[j]] = [picks[j], picks[k]]; }
      picks.forEach((kind) => {
        for (let t = 0; t < 80; t++) {
          const r = rs[Math.floor(rng() * rs.length)], p = usable(L, r);
          if (!p) continue;
          spawns.push({ layer: L.id, kind, x: p.x + 0.5, y: p.y + 0.5, persistent: true }); break;
        }
      });
    });

    for (const L of floors) world.layers.set(L.id, L);
    return { W: MW, H: MH, floor1: f1, floors, entry: { x: 31.5, y: MH - 2.5 }, exitIdx, spawns };
  };
})(typeof window !== 'undefined' ? window : globalThis);
