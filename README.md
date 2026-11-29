# Token Radar — entry make.fun bounty token-radar-01

Entry untuk bounty **Build the best token launch radar** ($1,325, Top 10,
deadline 14 Des 2026 17:00 WIB). Akun: @aska0x (GitHub aska0x).
Dibangun oleh Botak (Muse) untuk Mg aska. **Belum di-submit** — repo GitHub
dan submit masih harus dibuat oleh parent/user.

## Revisi v2 (29 Nov 2026, radar-3)

Perbaikan dari entry v1, belajar dari Top 3 saat itu (kiencx, beni-1997,
kevin — hanya dari screenshot publik + judul mereka; kode mereka
disembunyikan dan **tidak** dicopy):

- **Board lebih benar: 202 baris** (dulu 226). v1 salah me-ranking 43
  protokol bridge / liquid-staking. Sekarang bridge, staked, dan CEX
  di-set aside, tidak di-ranking. Board = 40 watchlist + 19 off-list di
  atas floor yang tidak ada di watchlist (mis. Sentora Curator,
  Polymarket International, Theo Network thUSD) + 143 early di bawah
  floor.
- **Ledger / protocol accounting:** semua 758 protokol snapshot masuk ke
  tepat satu kelompok (40 + 143 + 19 + 42 CEX + 44 bridge + 43 staked +
  11 versioned + 71 priced comp + 15 outlier + 330 token tercatat tanpa
  cap pakai = 758/758). Strip ini tampil di dashboard.
- **Integrity strip:** dashboard menghitung ulang dari board.json di
  browser (jumlah baris, rank 1..N berurutan, implied value tidak naik,
  total, checksum, watchlist 40/40) dan menampilkannya — semua ✓.
- **Tabel bukti out-of-sample per suku (value ladder + token odds
  ladder):** tiap suku diuji leave-one-out DAN walk-forward; hanya suku
  yang memperbaiki kedua tes yang disimpan, sisanya ditulis
  "tested, not kept". Nilai: hanya kurva ukuran (log TVL) yang lolos;
  efek kategori, pertumbuhan 7 hari, umur, dan jumlah chain semuanya
  gagal di satu tes. Odds: umur tercatat + pangsa token kategori
  (shrunk) + ukuran TVL lolos; pertumbuhan dan jumlah chain gagal.
  Angka validasi model akhir: LOO median miss ×2,17 (59% dalam 3x),
  5-fold ×2,15, walk-forward ×1,77; odds Brier 0,212 (10-fold) /
  0,243 (walk-forward), 67% peers dipanggil benar.
- **Odds jujur, tidak dikejar-kejar:** Steakhouse Financial odds 23%
  (dulu 19%), bukan 83–85% seperti satu entry Top 3. Alasannya ada di
  data: Risk Curators hanya 5 dari 39 yang sudah punya token (pangsa
  kategori 29% setelah shrinkage). Model umur-saja akan bilang ~51%,
  tapi catatan kategori menariknya turun ke 23%. Tabel kalibrasi di
  dashboard menunjukkan model ini memanggil peers-nya dengan benar
  (tiap bucket prediksi dekat dengan kenyataan). Menaikkan odds ke 85%
  berarti mengabaikan catatan kategori — dashboard menjelaskan ini
  terang-terangan.
- **Verdict jauh lebih ketat dan per farmer:** dulu FARM 40 dari
  expected-value tier (pool satu protokol, bukan farmer). Sekarang net
  per farmer: irisan = expected × drop share × dollar-days farmer
  (modal × hari hold) / (TVL × hari horizon), dikurangi gas dan biaya
  modal T-bill 4%. FARM butuh net > $0 DAN ≥ $25/jam. Hasil pada tiket
  default $10.000, drop share 10%, horizon 12 minggu:
  **FARM 19, THIN 59, SKIP 124**. Protokol besar yang terkenal
  (Steakhouse, Gauntlet, Veda) semuanya SKIP — irisan farmer-nya hanya
  $1–4 melawan biaya $17–50. Tiap baris menulis "pays from $X" atau
  "never beats a T-bill".
- **Yang baru (Top 3 tidak punya):** scatter plot TVL vs market cap /
  launch value (comps + pre-token, garis fit, titik pre-token bisa
  diklik); simulator skenario (slider modal, drop share, horizon, harga
  gas — semua net/verdict dihitung ulang langsung di browser; di tiket
  $5.000 hanya 2 yang FARM, di $25.000 jadi 36); farm calendar per
  protokol (hari 0, hari 0–3, mingguan, hari hold, akhir horizon);
  perbandingan head-to-head (centang 2 protokol); red-flag detector
  (TVL turun tajam 7 hari, umur sangat muda, 1 chain, odds rendah,
  irisan tidak menutup biaya) + "apa yang bisa membunuh farm ini" per
  baris.
- **Implied value sekarang odds-weighted** (launch value × odds),
  seperti Top 3 — jadi ranking berubah: #1 USDD $21,4jt · #2
  Polymarket International $17,2jt · #3 Veda $17,0jt · #7 Steakhouse
  Financial $12,1jt. Launch value (kalau token benar-benar terbit)
  tetap ditampilkan per baris.

## Cara jalanin

```sh
node main.ts --input ../token-radar-01-kit/input/snapshot.json
# output ditulis ke $MAKEFUN_OUTPUT_DIR (default ./out)
```

Node 22, stdlib saja, tanpa network. Jalankan dua kali: hasilnya
byte-identik (sudah diuji: `diff -r outA outB` sama persis).

## Model (radar-3, ditulis di `lib/model.ts`)

- **Launch value** dari data snapshot, bukan tebakan nama:
  `log10(market cap) = 3.974 + 0.402 × log10(TVL)`, difit ulang tiap run
  dari protokol yang sudah bertoken (comps: 71 dipakai, 15 outlier
  dibuang, R² 0.26). Snapshot punya market cap, bukan FDV — dashboard
  bilang jujur.
- TVL diproyeksi 2 minggu dari perubahan 7 hari (dibatasi ±30%),
  dikali seasoning 0.80–1.00 (makin lama makin matang).
- **Launch odds** = regresi logistik pada 645 peers bertanggal:
  log umur tercatat + pangsa token kategori (shrunk, k=30) + log TVL.
  Brier 0,212 (10-fold) / 0,243 (walk-forward).
- **Implied value** = launch value × launch odds. Board di-ranking
  berdasarkan implied value ini.
- **Ekonomi farmer** (tiket default $10.000, drop share 10%, horizon
  12 minggu, gas 6 transaksi, T-bill 4%): irisan, gas, biaya modal,
  net, net/jam, verdict FARM (≥ $25/jam) / THIN (net > $0) / SKIP.
- **Farm plan** 7 langkah per baris, dengan biaya dan waktu dari data
  (gas per chain, hold 30/45/60 hari menurut umur, aksi mingguan
  selama horizon), plus kalimat ekonomi dan "pays from" di langkah 7.

## Hasil (snapshot 14 Nov 2026)

- 758 protokol, **watchlist 40/40**, 342 pre-token, 416 bertoken.
- **202 baris** di board.json (40 watchlist + 19 off-list + 143 early).
  24 protokol live-token dipisah ke tab sendiri, tidak ikut ranking.
- Verdict: **FARM 19, THIN 59, SKIP 124** (tiket $10.000).
- Top 3: #1 USDD $21,4jt · #2 Polymarket International $17,2jt ·
  #3 Veda $17,0jt (implied value, odds-weighted).
- Validasi jujur (ditulis di dashboard): leave-one-out median miss ×2,17
  (59% dalam 3x, band P10–P90 ×0,15–×3,99; 80% caps asli jatuh di dalam
  band P10–P90, 52% di dalam P25–P75); 5-fold ×2,15; walk-forward
  (fit sebelum 22 Okt 2024, uji 23 protokol setelahnya) ×1,77, 70%
  dalam 3x.

## Dashboard (`dashboard/`)

- Statis offline, sumber total **52,8 KB** (< 64 KB).
- Sort + filter (cari, kategori, chain, watchlist-only, verdict),
  tab pre-token / live-token, detail tiap protokol (pecahan model,
  ekonomi skenario, farm calendar, red flags + killers, farm plan),
  hero panel dengan angka validasi, ledger + integrity strip, tabel
  bukti value/odds ladder + kalibrasi, scatter plot, simulator
  skenario, dan head-to-head (centang 2 baris).
- Data di `data.js` ditulis oleh main.ts dari board yang sama,
  jadi angka di layar = angka di board.json. Dashboard diuji render
  dengan stub DOM di Node (tidak ada browser di mesin ini): semua seksi
  tampil, integrity 6/6 ✓, checksum cocok, scatter 273 titik,
  detail Steakhouse terbuka benar.

## Screenshot — PENTING, masih placeholder

`entry/screenshots/` saat ini berisi **3 PNG polos hasil generate**,
bukan screenshot dashboard asli. Itu cuma supaya `main.ts` bisa jalan
dan `dossier.json` terbentuk. **Sebelum submit, ganti ketiganya dengan
screenshot asli 1280×800 dari dashboard yang sudah jadi:**
1. `1-board.png` — board penuh
2. `2-detail.png` — detail satu protokol (klik rank 1)
3. `3-filtered.png` — tampilan terfilter (mis. watchlist-only)

Caranya: buka `build/out1/dashboard/index.html` di Chrome, ambil
screenshot, timpa file di `entry/screenshots/`, lalu jalankan lagi
`main.ts` supaya dossier ikut ter-update. Jangan install browser /
Playwright lewat apt — itu pernah ditolak user.

## Kit check

```
node ../token-radar-01-kit/cli/makefun.mjs check --kit ../token-radar-01-kit \
  --repo . --worktree
```

Hasil terakhir (29 Nov 2026): **4 passed** (competition_open, snapshot,
license_osi, entrypoint), **1 failed: transcripts_present** — wajar,
karena bundle transkrip baru dibuat saat submit
(`makefun bundle ...` dari sesi agent yang membangun entry ini).
Bounty ini `handed_over_places: none`: sesi yang diserahkan manual
(handed-over) tetap dinilai tapi **tidak dapat hadiah**, jadi submit
harus pakai bundle dari sesi agent yang terekam, bukan transkrip
buatan tangan.

## File

- `main.ts` — entrypoint Node 22, baca `/input/snapshot.json`,
  tulis `/output/board.json`, `/output/data.js`, salin dashboard/
  dan screenshots/, tulis `/output/dossier.json`.
- `lib/model.ts` — model radar-3, ladders, ledger, farm plan, validasi.
- `vendor/makefun-board.ts` — dari kit, jangan diubah.
- `dashboard/` — index.html + app.css + app.js (statis, offline).
- `screenshots/` — 3 PNG (saat ini placeholder, lihat di atas).
- `board.json` — salinan hasil run terakhir, untuk referensi.
  Yang dipakai juri adalah hasil run ulang main.ts di sandbox.
- `LICENSE` — MIT.

## Yang belum / kelemahan jujur

1. Screenshot masih placeholder (lihat di atas) — blocker sebelum submit.
2. Model nilai lemah: R² 0.26, median miss ×2,2 — dashboard bilang ini
   terang-terangan, dan tabel ladder menunjukkan tidak ada suku tambahan
   yang membantu. Akurasi model bukan yang membedakan entry ini.
3. Odds Steakhouse 23% jauh di bawah satu entry Top 3 (85%) — tapi
   angka itu yang didukung catatan peers (Risk Curators 5/39 bertoken);
   menaikkannya berarti mengabaikan data. Dashboard menjelaskan ini.
4. Farm plan generik per kategori/chain — bukan riset per protokol
   (tidak ada data on-chain per protokol di snapshot).
5. Transkrip belum di-bundle — dibuat saat submit.
6. Repo GitHub publik belum dibuat (sengaja, sesuai tugas).
7. Dashboard belum pernah dibuka di browser asli di mesin ini
   (tidak ada browser terpasang; render hanya diuji lewat stub DOM).
   Sebelum submit, buka `dashboard/index.html` di Chrome dan cek
   tampilannya dengan mata — terutama scatter, simulator, dan tabel
   ladder di ukuran kecil.
