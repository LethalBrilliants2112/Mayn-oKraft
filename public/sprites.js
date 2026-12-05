/* Mayn'oKraft - sprite tile prosedural (digambar dengan canvas, tanpa file gambar). */
(function () {
  const { O, G } = MK;

  window.makeSprites = function (ts) {
    const S = { obj: {}, ground: {}, water: [] };
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = ts; return [c, c.getContext('2d')]; };
    const u = ts / 32;
    const R = (x) => x * u;
    const circ = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(R(x), R(y), R(r), 0, 6.2832); c.fill(); };
    const rect = (c, x, y, w, h, col) => { c.fillStyle = col; c.fillRect(R(x), R(y), R(w), R(h)); };
    const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

    // ---- ground (4 variasi tiap jenis) ----
    const gcol = MK.GROUND_COLOR;
    for (const g of Object.values(G)) {
      S.ground[g] = [];
      for (let v = 0; v < 4; v++) {
        const [cn, c] = mk(), rnd = seeded(g * 97 + v * 13 + 7);
        c.fillStyle = gcol[g]; c.fillRect(0, 0, ts, ts);
        if (g === G.GRASS || g === G.FOREST || g === G.STRANGE) {
          const dark = g === G.GRASS ? '#68b049' : g === G.FOREST ? '#3f8532' : '#9a9da8', light = g === G.GRASS ? '#92d674' : g === G.FOREST ? '#63b050' : '#dfe1e8';
          for (let i = 0; i < 9; i++) { rect(c, rnd() * 30, rnd() * 28, 1.6, 3.5, rnd() < 0.5 ? dark : light); }
        } else if (g === G.BADLAND) {
          for (let i = 0; i < 7; i++) rect(c, rnd() * 28, rnd() * 28, 3 + rnd() * 3, 1.5, rnd() < 0.5 ? '#b0613a' : '#dd9467');
        } else if (g === G.CAVE) {
          for (let i = 0; i < 8; i++) rect(c, rnd() * 28, rnd() * 28, 2 + rnd() * 3, 2, rnd() < 0.5 ? '#3d3a43' : '#59555f');
        } else if (g === G.WOOD) {
          rect(c, 0, 10, 32, 1, '#6e4524'); rect(c, 0, 21, 32, 1, '#6e4524'); rect(c, v * 7 + 3, 0, 1, 10, '#6e4524'); rect(c, 20 - v * 4, 11, 1, 10, '#6e4524'); rect(c, 8 + v * 5, 22, 1, 10, '#6e4524');
        } else if (g === G.CARPET) {
          rect(c, 0, 0, 32, 2, '#d8a838'); rect(c, 0, 30, 32, 2, '#d8a838'); rect(c, 0, 0, 2, 32, '#d8a838'); rect(c, 30, 0, 2, 32, '#d8a838');
          rect(c, 14, 14, 4, 4, '#701826');
        } else if (g === G.PLANK) {
          rect(c, 0, 7, 32, 1, '#8a6535'); rect(c, 0, 15, 32, 1, '#8a6535'); rect(c, 0, 23, 32, 1, '#8a6535'); rect(c, 0, 31, 32, 1, '#8a6535');
        }
        S.ground[g].push(cn);
      }
    }
    for (let f = 0; f < 3; f++) {
      const [cn, c] = mk(); c.fillStyle = gcol[G.WATER]; c.fillRect(0, 0, ts, ts);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = R(1.5);
      for (let k = 0; k < 2; k++) { c.beginPath(); const y = R(8 + k * 14), o = f * 8; c.moveTo(R(2 + o % 24), y); c.quadraticCurveTo(R(10 + o % 24), y - R(3), R(18 + o % 24 > 28 ? 28 : 18 + o % 24), y); c.stroke(); }
      S.water.push(cn);
    }

    // ---- objek ----
    function add(id, fn) { const [cn, c] = mk(); fn(c); S.obj[id] = cn; }
    const wallBase = (c, a, b, line) => { rect(c, 0, 0, 32, 32, a); rect(c, 0, 10, 32, 1.5, line); rect(c, 0, 21, 32, 1.5, line); rect(c, 8, 0, 1.5, 10, line); rect(c, 22, 11, 1.5, 10, line); rect(c, 12, 22, 1.5, 10, line); rect(c, 0, 0, 32, 2, b); };
    const tree = (leafA, leafB) => (c) => {
      circ(c, 16, 29, 7, 'rgba(0,0,0,.18)'); rect(c, 13.5, 17, 5, 13, '#6b4423'); rect(c, 15, 17, 1.5, 13, '#835630');
      circ(c, 16, 12, 11, leafA); circ(c, 10, 15, 7, leafA); circ(c, 22, 15, 7, leafA); circ(c, 14, 9, 6, leafB); circ(c, 21, 11, 4, leafB);
    };
    add(O.TREE, tree('#2f7a30', '#43a043'));
    add(O.STRANGE_TREE, tree('#e8e8f0', '#ffffff'));
    add(O.DEAD_TREE, (c) => {
      circ(c, 16, 29, 6, 'rgba(0,0,0,.15)'); c.strokeStyle = '#d8d3cc'; c.lineCap = 'round'; c.lineWidth = R(4);
      c.beginPath(); c.moveTo(R(16), R(30)); c.lineTo(R(16), R(10)); c.stroke(); c.lineWidth = R(2.4);
      c.beginPath(); c.moveTo(R(16), R(20)); c.lineTo(R(7), R(10)); c.moveTo(R(16), R(15)); c.lineTo(R(25), R(6)); c.moveTo(R(16), R(24)); c.lineTo(R(25), R(18)); c.stroke();
    });
    const bush = (berries) => (c) => {
      circ(c, 16, 22, 11, '#2f7a30'); circ(c, 10, 20, 7, '#3f9040'); circ(c, 22, 20, 7, '#3f9040');
      if (berries) for (const [x, y] of [[10, 19], [18, 15], [22, 22], [14, 25], [20, 19]]) circ(c, x, y, 2.2, '#c2283e');
    };
    add(O.BUSH, bush(true)); add(O.BUSH_EMPTY, bush(false));
    add(O.STUMP, (c) => { circ(c, 16, 22, 8, '#6b4423'); circ(c, 16, 21, 6.5, '#a97a4a'); circ(c, 16, 21, 3, '#8a5f33'); });
    add(O.ROCK, (c) => { circ(c, 16, 27, 10, 'rgba(0,0,0,.18)'); circ(c, 14, 19, 11, '#8d9096'); circ(c, 21, 21, 8, '#a8abb1'); circ(c, 11, 15, 5, '#b7bac0'); });
    const cave = (c) => { rect(c, 0, 0, 32, 32, '#55525c'); const r = seeded(5); for (let i = 0; i < 10; i++) rect(c, r() * 28, r() * 28, 4 + r() * 4, 3 + r() * 3, r() < 0.5 ? '#6a6672' : '#46434d'); rect(c, 0, 29, 32, 3, '#37353d'); };
    const ore = (col, hi) => (c) => { cave(c); const r = seeded(col.length * 31); for (let i = 0; i < 6; i++) { circ(c, 5 + r() * 22, 5 + r() * 22, 2.6 + r() * 1.5, col); } circ(c, 12, 12, 1.4, hi); circ(c, 22, 20, 1.4, hi); };
    add(O.CAVE_WALL, cave); add(O.COAL, ore('#17161a', '#3b3a42')); add(O.IRON, ore('#d9b99b', '#f0dfcb')); add(O.GOLD, ore('#f7cf2f', '#fff3a0'));
    add(O.MINESHAFT, (c) => { rect(c, 3, 3, 26, 26, '#1b1410'); rect(c, 3, 3, 4, 26, '#7a5230'); rect(c, 25, 3, 4, 26, '#7a5230'); rect(c, 2, 2, 28, 4, '#8a6038'); rect(c, 10, 6, 2, 22, '#5b3e22'); rect(c, 20, 6, 2, 22, '#5b3e22'); for (let y = 10; y < 28; y += 5) rect(c, 10, y, 12, 2, '#6a4829'); });
    add(O.LADDER, (c) => { rect(c, 0, 0, 32, 32, '#4a4650'); rect(c, 8, 0, 3, 32, '#8a6038'); rect(c, 21, 0, 3, 32, '#8a6038'); for (let y = 3; y < 32; y += 7) rect(c, 8, y, 16, 2.5, '#a97a4a'); });
    add(O.MANSION_WALL, (c) => wallBase(c, '#4a2d17', '#6a4425', '#2d1a0c'));
    add(O.MANSION_ROOF, (c) => { rect(c, 0, 0, 32, 32, '#3a2412'); for (let y = 0; y < 32; y += 8) { rect(c, 0, y, 32, 1.5, '#241508'); for (let x = (y / 8) % 2 ? 0 : 4; x < 32; x += 8) rect(c, x, y, 1.5, 8, '#241508'); } });
    const door = (col) => (c) => { rect(c, 0, 0, 32, 32, '#4a2d17'); rect(c, 3, 2, 26, 30, '#2b180a'); rect(c, 4, 3, 11, 29, col); rect(c, 17, 3, 11, 29, col); circ(c, 13, 18, 1.5, '#e8c34a'); circ(c, 19, 18, 1.5, '#e8c34a'); };
    add(O.MANSION_DOOR, door('#7a4a22')); add(O.MANSION_EXIT, door('#8c5a2c'));
    const stair = (up) => (c) => { for (let i = 0; i < 5; i++) { const col = up ? 160 - i * 16 : 80 + i * 16; rect(c, 0, i * 6.4, 32, 6.4, `rgb(${col},${col - 30},${col - 70})`); rect(c, 0, i * 6.4 + 5, 32, 1.4, 'rgba(0,0,0,.35)'); } c.fillStyle = '#fff'; c.font = `bold ${R(15)}px sans-serif`; c.textAlign = 'center'; c.fillText(up ? '▲' : '▼', R(16), R(22)); };
    add(O.STAIR_UP, stair(true)); add(O.STAIR_DOWN, stair(false));
    const chest = (gold) => (c) => { circ(c, 16, 27, 11, 'rgba(0,0,0,.2)'); rect(c, 4, 10, 24, 17, gold ? '#9a6a1e' : '#8a5a2b'); rect(c, 4, 10, 24, 6, gold ? '#c18a2a' : '#a8743a'); rect(c, 4, 15, 24, 2, '#3a2412'); rect(c, 14, 14, 4, 6, gold ? '#fff2a8' : '#d9d9d9'); rect(c, 4, 10, 24, 1.5, '#2b180a'); };
    add(O.CHEST_LOOT, chest(true)); add(O.CHEST_PLAYER, chest(false));
    add(O.WALL_WOOD, (c) => { rect(c, 0, 0, 32, 32, '#b88a50'); for (let x = 0; x < 32; x += 8) rect(c, x, 0, 1.5, 32, '#7a5a30'); rect(c, 0, 0, 32, 2, '#d3a867'); rect(c, 0, 30, 32, 2, '#7a5a30'); });
    add(O.WALL_STONE, (c) => wallBase(c, '#8d9096', '#aeb1b7', '#5a5d63'));
    add(O.DOOR, (c) => { rect(c, 5, 1, 22, 30, '#7a4a22'); rect(c, 7, 3, 18, 26, '#94602e'); circ(c, 22, 17, 1.8, '#e8c34a'); });
    add(O.WORKBENCH, (c) => { rect(c, 2, 8, 28, 6, '#a8743a'); rect(c, 2, 8, 28, 2, '#c18a4c'); rect(c, 4, 14, 4, 15, '#6b4423'); rect(c, 24, 14, 4, 15, '#6b4423'); rect(c, 8, 4, 3, 5, '#bbb'); rect(c, 18, 5, 8, 3, '#9a9a9a'); rect(c, 20, 2, 2, 4, '#6b4423'); });
    add(O.FURNACE, (c) => { rect(c, 3, 3, 26, 27, '#8d9096'); rect(c, 3, 3, 26, 3, '#aeb1b7'); rect(c, 8, 12, 16, 12, '#26252a'); rect(c, 10, 18, 12, 6, '#ff8a1c'); rect(c, 3, 29, 26, 2, '#5a5d63'); });
    add(O.CAMPFIRE, (c) => { c.save(); c.translate(R(16), R(24)); c.rotate(0.5); rect(c, -11, -2, 22, 4, '#6b4423'); c.rotate(-1); rect(c, -11, -2, 22, 4, '#7a5230'); c.restore(); circ(c, 16, 16, 7, '#ff7a18'); circ(c, 16, 18, 4.5, '#ffd23f'); });
    add(O.PILLAR, (c) => { circ(c, 16, 28, 9, 'rgba(0,0,0,.2)'); rect(c, 7, 4, 18, 24, '#6e4524'); rect(c, 4, 2, 24, 4, '#8a5a33'); rect(c, 4, 26, 24, 4, '#8a5a33'); rect(c, 12, 5, 2, 22, '#835630'); });
    return S;
  };
})();
