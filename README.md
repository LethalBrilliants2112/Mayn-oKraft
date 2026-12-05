# Mayn'oKraft

Game survival 2D top-down multiplayer (terinspirasi moomoo.io + Minecraft). Kumpulkan kayu, batu, dan makanan, bangun markas, bertahan dari musuh di malam hari, jelajahi gua dan woodland mansion.

Tanpa dependensi untuk dijalankan: cukup Node.js 20+.

## Menjalankan

```bash
node server.js          # http://localhost:3000  (multiplayer + solo)
PORT=8080 node server.js
```

Buka alamat itu di browser (desktop atau HP). Pilih **Multiplayer** (semua pemain di server yang sama berbagi dunia) atau **Main Solo** (dunia lokal di browser).

## Deploy

| Tujuan | Cara | Mode |
|---|---|---|
| Server sendiri / VPS / Render / Railway / Fly.io | `node server.js` (atur `PORT`) | Solo + Multiplayer |
| GitHub Pages / Netlify (statis) | `npm run build:static`, deploy folder `dist/` (workflow GitHub Actions sudah disediakan di `.github/workflows/pages.yml`) | Hanya Solo |

Multiplayer membutuhkan proses Node yang terus berjalan, jadi tidak bisa di hosting statis. Jika di belakang HTTPS/reverse proxy, teruskan juga upgrade WebSocket di path `/ws`.

## Kontrol

| Aksi | Layar sentuh | Keyboard / mouse |
|---|---|---|
| Bergerak | Joystick besar kiri | WASD / panah |
| Lari | Tombol 🏃 (toggle) | Shift |
| Pukul / tebang / tambang | ✊ Pukul (tahan) | Spasi / klik kiri |
| Pakai (makan, pasang blok, buka peti, perah susu, jinakkan serigala) | 🖐 Pakai (tahan) | E / klik kanan |
| Minum (hadap sungai) | 💧 Minum | Q |
| Crafting / Tas | 🔨 / 🎒 | C / I |
| Pilih slot | ketuk hotbar | 1-8 / roda mouse |

Di desktop, arah pukulan mengikuti kursor mouse.

## Isi game (sesuai desain)

- **Waktu**: pagi 2.5 menit, malam 2.5 menit. Musuh permukaan hanya muncul malam dan terbakar saat pagi.
- **Dunia**: persegi 600×600 tile (10×10 dari ukuran dasar 60×60). Komposisi terukur: hutan ≈60%, padang rumput ≈20%, badlands ≈10%, sungai ≈7%, hutan aneh ≈3% (tes otomatis memeriksa ini).
- **Spawn musuh malam**: hutan terbanyak, lalu hutan aneh, badlands, padang rumput paling sedikit, sungai tidak ada.
- **Hewan**: sapi (HP 50, kabur 1.8 selama 8 dtk, susu 3×/hari dengan ember besi tahan 5 dtk), ayam (HP 15, kabur 2.0 selama 5 dtk, telur), serigala (HP 80, ATK 20, hanya di hutan; tidak ada di padang rumput).
- **Serigala**: saat diserang mundur 4 detik lalu menyerang balik; maksimal **3** serangan balik per provokasi (pukulan tambahan mengisi ulang jatah tapi tetap tertahan di 3). Bisa dijinakkan dengan tulang (dari skeleton). Dagingnya beracun, matang pun tetap beracun.
- **Tangan kosong**: hanya bisa menebang pohon dan memukul makhluk; batu, bijih, dan blok kuat butuh beliung (besi butuh beliung batu, emas butuh beliung besi) dan alat berkurang durability-nya.
- **Gua**: hanya lewat mineshaft di permukaan. Banyak di badlands (gua lebih besar dan kaya bijih), jarang di hutan/padang (gua kecil). Dinding gua bisa digali.
- **Hutan aneh** (2 buah, terpisah jauh): pohon berdaun putih, rumput abu-putih, sebagian pohon gundul. Masing-masing berisi **Woodland Mansion** 64×48 tile.
- **Woodland Mansion**: ruangan di tepi luar, koridor berkarpet melingkar yang menghubungkan semua ruangan ke pintu keluar; Lantai 1 punya 2 ruangan berjauhan (barat laut & tenggara) dengan tangga ke Lantai 2; Lantai 2 sama persis dan hanya 1 ruangan dengan tangga ke Lantai 3; Lantai 3 setengah luas Lantai 2 dengan peti jauh lebih berharga.
- **Penghuni mansion**: rasio Pillager : Witch = 7 : 1 di tiap lantai.
  - Pillager: HP 120, ATK 25, jarak deteksi 8 tile, sprint 1.6 ke pemain, setelah menyerang tetap mengejar dengan kecepatan normal 0.6 tanpa menyerang sampai cooldown 8 detik habis.
  - Witch: HP 40, ATK 0, memanggil 1 minion tiap 5 detik (maks 2) yang berjalan di sampingnya; saat pemain 2× lebih dekat, minion lepas dan sprint (2.0) menyerang.

## Bagian yang saya putuskan sendiri (kosong di desain)

Beberapa bagian di dokumen desain masih kosong, jadi saya isi dengan default yang bisa diubah di `shared/data.js`:

- Mekanisme hancur dan bangun, sistem makan-minum, daftar item: lapar/haus turun perlahan, resep crafting (`MK.RECIPES`), dinding/pintu/lantai/peti/api unggun/meja kerja/tungku.
- Isi peti tiap lantai mansion (`MK.LOOT`), tombol sisi kanan, dan musuh malam hari (zombie dan skeleton; skeleton menjatuhkan tulang).
- Sungai bisa diseberangi dengan berjalan pelan di air dangkal; PvP antar pemain aktif.

## Struktur

```
server.js          server HTTP + WebSocket (tanpa dependensi)
shared/            kode yang dipakai server DAN browser (mode solo)
  data.js          konfigurasi, tile, item, resep, makhluk
  worldgen.js      biome, sungai, gua, penempatan hewan
  mansion.js       woodland mansion 3 lantai
  game.js / mobs.js  inti permainan dan AI makhluk
public/            client (canvas, joystick, tombol, HUD)
test/              tes otomatis
scripts/           build untuk hosting statis
```

## Tes

```bash
npm test                 # dunia, mekanik, server WebSocket
npm i && npm run test:browser   # tampilan di Chrome headless (butuh playwright)
```

## Batasan

Belum ada penyimpanan permainan (dunia diacak ulang tiap server/solo dimulai), belum ada suara, dan server berjalan di satu proses.
