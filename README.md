# Main Yuk! 🎲

Kumpulan game santai 3D di browser buat dimainkan sendiri, berdua sama pasangan, atau **bareng sampai 10 orang**. Tiap level game-nya bisa diacak, makin tinggi makin susah.

| Game | Cara main | Makin tinggi levelnya… |
|---|---|---|
| 💊 **Pilah Pil** | Tahan & geser spatula untuk mendorong pil ke wadah warnanya. Spasi / klik kanan = jepit (angkat 6 pil). Scroll / Q E = putar. | meja makin luas, warna makin banyak, ada palang permen, wadah bergeser, lantai makin licin |
| 🧩 **Pasang Puzzle** | Geser kepingan jigsaw ke tempatnya di bingkai (tidak ada kepingan miring). | kepingan makin banyak (6 → 48), gambar makin samar |
| ⛳ **Golf Mini** | Tahan di mana saja, tarik ke belakang seperti ketapel, lepas untuk memukul. Tiap pemain punya bola sendiri. | lintasan lebih panjang & berbelok, ada bumper, pasir, kolam air, kincir berputar, dan sekat. **Lintasan selalu baru tiap level.** |
| 🧟 **Kabur dari Zombi** | Kalian di atap mobil polisi yang kabur. Tembak zombi yang mengejar pakai peluru penawar supaya jadi warga lagi. Darah mobil dipakai bersama. Zombi kadang menjatuhkan senjata (💦 ⚡ 💣 🌈 ❄️): ketuk ikonnya untuk memakai selama 20 detik. | zombi makin cepat & banyak (pelari, gendut, pelompat), jarak ke markas makin jauh, makin malam |
| 🌱 **Babat Rumput** | Naik mesin potong rumput mini di halaman belakang (kamera orang ketiga). Tombol panah 8 arah di layar (tahan = jalan terus, geser jari = ganti arah), atau WASD / panah keyboard. Rumput yang dilewati terpotong; potong 90% halaman bareng. Lewati ⚡ = ngebut 5 detik. Kurcaci jalan-jalan keliling taman; tabrak yang membawa 🎁 = dapat 🐄 yang bantu memotong 20 detik (setengah kecepatan mesin). | halaman makin luas, makin banyak pohon & kurcaci, kebun bunga, kolam, rumput super tebal yang harus dilewati 2 kali |
| 💐 **Rangkai Bunga** | Kalian florist di toko bunga. Pelanggan datang membawa pesanan: ketuk bunga di ember (24 jenis, raknya bisa digeser; ketuk gambar di kartu untuk ditunjukkan tempatnya), ketuk kertas pembungkus, ketuk pita, lalu Serahkan. Tiap pemain merangkai buketnya sendiri dan bisa melayani pelanggan mana saja. Pelanggan tidak pernah marah; makin cepat makin banyak ⭐. Ada tutorial saat pertama main (bisa dilewati, ❓ untuk mengulang). | jenis bunga bertambah dari 12 sampai 24, pesanan makin panjang, ada pesanan "bebas asal warna …", lebih banyak kertas & pita, sampai 5 pelanggan sekaligus |

Pilih game yang mau dimainkan (1, 2, atau ketiganya) di menu awal, atau kapan saja lewat tombol **🎮** saat main: centang ✓ game yang ikut diacak, atau tekan **▶ Main** untuk langsung pindah ke game itu. Semua pemain di room bisa mengganti. Game yang dipilih diacak tiap level. Nggak suka levelnya? Tekan **⏭️ Lewati**: main sendiri / host langsung lewat; di room, tamu menekan ⏭️ dan level dilewati kalau setengah pemain setuju.

## Foto untuk puzzle

Taruh foto (JPG, landscape, sekitar 1600px) di `img/puzzle/`, lalu daftarkan di `js/photos.js`:

```js
export const PHOTOS = [
  { file: 'balon-udara.jpg', title: 'Balon udara' },
];
```

Selama daftarnya kosong (atau foto gagal dimuat), puzzle memakai gambar buatan otomatis.

## Kontrol: mouse, trackpad, atau layar sentuh

Game memilih otomatis (HP = sentuh, laptop = mouse; kalau terdeteksi scroll halus khas trackpad, pindah ke mode trackpad). Bisa diganti di menu awal atau tombol 🖱️/💻/👆 di atas.

| | 🖱️ Mouse | 💻 Trackpad | 👆 Sentuh |
|---|---|---|---|
| 💊 Pilah Pil | Tahan klik + geser, scroll = putar | Klik = spatula turun, gerakkan kursor, klik lagi = angkat. Spatula ikut arah gerak | Geser 1 jari, spatula otomatis menghadap arah gerak |
| 🧩 Puzzle | Tahan & geser | Klik = ambil, klik lagi = taruh | Geser kepingan dengan jari |
| ⛳ Golf | Tahan, tarik ke belakang, lepas | Klik = bidik, gerakkan kursor, klik lagi = pukul (Esc = batal) | Tarik jari, lepas; ⟲ ⟳ = kamera |
| 🧟 Zombi | Arahkan mouse, tahan klik = tembak, F / ikon = pakai senjata | Gerakkan kursor, klik = tembak terus / berhenti | Geser jari di mana saja seperti trackpad: crosshair bergerak & otomatis menembak (merah = terkunci ke zombi) |
| 🌱 Rumput | WASD / panah, atau klik-tahan lalu geser (analog), F = sapi | WASD / panah, atau klik-tahan lalu geser | Taruh jempol di mana saja lalu geser (analog muncul di situ), ketuk 🐄 = sapi |

## Kontrol umum

- **1–6** untuk emote, **Enter** untuk chat (di mode room).
- Level selesai kalau semua pil tersortir / puzzle lengkap / semua bola masuk. Level berikutnya mulai otomatis.

## Main bareng teman & pasangan

1. Klik **Buat room**. Kamu dapat kode 4 huruf, misalnya `KQTM`.
2. Klik **Salin link** lalu kirim ke teman atau pasangan, atau suruh mereka ketik kodenya di **Gabung**.
3. Semua orang menyortir di meja yang sama. Skor dihitung per orang, dan di akhir level ada daftar siapa yang paling banyak menyortir.

Browser si pembuat room yang menjalankan permainan, jadi **tab host harus tetap terbuka**. Kalau host keluar, room-nya bubar.

## Kalau teman tidak bisa masuk

- **Host jangan meninggalkan halaman game.** Browser HP "membekukan" halaman yang ditinggal (misal pindah ke WhatsApp buat kirim link). Teman yang sedang mencoba masuk akan menunggu sampai ±45 detik, dan otomatis masuk begitu host balik ke halaman game.
- **Bisa di satu Wi-Fi tapi tidak bisa beda jaringan** (atau muncul "Jaringan memblokir sambungan"): butuh relay (TURN). Daftar gratis di metered.ca → buat aplikasi → salin link *credentials API* → tempel di `js/config.js` pada `window.PILAHPIL_TURN_URL`.
- **"Room tidak ditemukan"**: kodenya salah, atau room sudah ditutup.

## Relay Cloudflare (biar bisa main beda jaringan)

Relay (TURN) meneruskan data kalau dua HP tidak bisa tersambung langsung. Cloudflare memberi 1.000 GB/bulan gratis. Kunci relay-nya rahasia, jadi disimpan di Worker `pilahpil-turn`, yang membagikan kredensial sementara (24 jam) di `/api/turn` dan sekaligus menyajikan game-nya (`wrangler.jsonc`).

1. **Kunci TURN**: dashboard Cloudflare → **Realtime** → **TURN Server** → *Create*. Simpan ID dan API Token-nya (jangan dibagikan).
2. **Worker dari repo ini**: **Workers & Pages** → *Create* → *Import a repository* → pilih repo ini (branch `main`). Nama Worker harus `pilahpil-turn` (sesuai `wrangler.jsonc`). Setiap push ke `main` otomatis ter-deploy.
3. **Variabel**: Worker → **Settings** → **Variables and Secrets**: `TURN_KEY_ID` (Text) dan `TURN_KEY_API_TOKEN` (**Secret**).
4. **Domains**: nyalakan switch **Production** untuk `pilahpil-turn.<akun>.workers.dev`.
5. **Tes**: buka `https://pilahpil-turn.<akun>.workers.dev/api/turn` → `Forbidden` artinya benar (hanya web game yang boleh minta). Di game, **🔧 Cek koneksi** → baris relay harus ✅.

Game-nya juga bisa dimainkan langsung di `https://pilahpil-turn.<akun>.workers.dev`.

## Chat

- **Laptop**: chat ada di panel kanan. Tekan **Enter** untuk mulai ngetik.
- **HP**: tombol **💬** di kanan atas. Ada angka merah kalau ada pesan belum dibaca, dan pesan baru muncul sebentar di layar walau chat ditutup.
- **Pesan cepat** sekali tap: "Ayo! 💪", "Mantap 👍", "Bantuin dong 🙏", "Aku bagian kiri", "GG ✨", dll.
- Pesan juga muncul sebagai balon di atas tangan pengirim, dan di samping kameranya kalau kamera nyala.
- Yang baru gabung bisa lihat 30 pesan terakhir.

## Kamera (tanpa suara)

Di dalam room, klik tombol 📷 untuk menyalakan kamera. Wajahmu muncul sebagai bulatan kecil dengan nama di layar semua pemain. Klik lagi untuk mematikan.

- **Atur ukuran kamera**: cubit (pinch) di HP, scroll mouse / pinch trackpad di laptop, atau tombol − / +. Ada batas terkecil & terbesar, dan ukuran terakhir diingat.
- Hanya video, **audio tidak pernah diminta**.
- Kamera baru menyala setelah kamu klik tombolnya dan browser minta izin. Tidak ada yang bisa menyalakan kamera orang lain.
- Video dikirim langsung antar browser, tidak lewat server dan tidak disimpan.
- Kamera hanya jalan lewat link `https://` (misalnya GitHub Pages) atau `localhost`.

## Main di HP

- **1 jari**: geser untuk menggerakkan & mendorong. **2 jari**: putar spatula. Bisa juga pakai tombol ⟲ ⟳.
- Kalau HP tegak, meja otomatis diputar memanjang ke atas. Kalau HP miring, meja melebar.
- Tombol ⛶ untuk layar penuh (Android). 😊 untuk membuka emote. 👥 untuk daftar pemain & chat.
- Grafis otomatis diringankan di HP biar tetap lancar.

## Menjalankan

Cuma file statis, tidak perlu build dan tidak perlu server game sendiri.

- **Lokal**: `python3 -m http.server 8080` lalu buka http://localhost:8080
  (harus lewat server, karena membuka `index.html` langsung dari file tidak jalan untuk ES module).
- **Online gratis (GitHub Pages)**: di repo GitHub buka *Settings → Pages*, pilih *Deploy from a branch*, pilih branch-nya dan folder `/ (root)`. Nanti link-nya berbentuk `https://<username>.github.io/separating-color-game/`.

## Teknis

- `js/modes/`: aturan tiap game (`pill.js`, `puzzle.js`, `golf.js`, `zombie.js`, `mow.js`): pembuat level, fisika, dan data yang dikirim ke pemain lain
- `js/scenes/`: tampilan 3D puzzle, golf, zombi (efek senjata di `shots.js`), rumput, dan toko bunga; Pilah Pil ada di `js/render3d.js`
- `models/*.glb`: model 3D buatan Blender (zombi, polisi, mobil, sapi, mesin rumput, 24 jenis bunga, dll.), dimuat lewat `js/models.js`. Kalau gagal dimuat, game memakai bentuk sederhana.
- `js/florist.js`: kartu pesanan dan tutorial Rangkai Bunga
- `tools/blender/`: skrip pembuat modelnya plus berkas `.blend` yang bisa dibuka di Blender. Bangun ulang dengan `pip install bpy` lalu `python tools/blender/build_models.py`. Skrip ini menimpa `.glb` dan `.blend`, jadi simpan editan manual dengan nama lain. Setelah `.glb` berubah, naikkan `VERSION` di `js/models.js`;
- `js/levels.js`, `js/sim.js`: level & fisika Pilah Pil
- `js/render3d.js`: tampilan 3D pakai [three.js](https://threejs.org) (MIT, di-vendor di `js/vendor/`): pil kapsul & tablet glossy, wadah, palang permen, spatula dengan hiasan (hati, bintang, bunga, awan, permata) per pemain
- `js/cam.js`: kamera opsional (video saja) antar pemain lewat WebRTC
- `js/net.js`: multiplayer peer-to-peer lewat WebRTC ([PeerJS](https://peerjs.com), MIT, di-vendor di `js/vendor/`)
- `js/main.js`: lobby, input, loop game, sinkronisasi host ↔ tamu

Host menjalankan simulasi dan mengirim posisi pil ±20× per detik. Tamu mengirim posisi tangannya. PeerJS memakai server sinyal publik gratis `0.peerjs.com` hanya untuk mempertemukan browser. Kalau mau pakai PeerServer sendiri, tambahkan `?peerhost=HOST&peerport=PORT&peerpath=/PATH` di URL.
