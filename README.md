# ZORO Chat

Aplikasi obrolan berbahasa Indonesia untuk HP dan desktop. Pengguna mencari satu sama lain lewat username. Akun ZORO terpisah dari WhatsApp.

## Menjalankan aplikasi

Pakai Node.js 24 atau lebih baru. Jalankan `npm ci`, `npm run build`, lalu `npm start`. Buka http://127.0.0.1:4400. Data pengembangan disimpan di direktori lokal yang diabaikan Git. Tentukan variabel lingkungan `ZORO_DEV_CODE` untuk menguji akses pemilik di mesin sendiri. Jalankan `npm test` untuk menguji API di direktori sementara. Pengujian tidak butuh layanan SMS atau akun cloud.

## Produksi di Vercel

Pakai direktori root, perintah build `npm run build` dan keluaran `dist`. Vercel menjalankan fungsi Node dari direktori api. Gunakan HTTPS di satu origin. Hubungkan satu Vercel Blob **private** khusus produksi. Pastikan variabel token penyimpanan tersedia di lingkungan produksi. Hindari memberikan akses data produksi kepada preview dari branch lain.

Simpan semua kunci di variabel lingkungan server. Jangan masukkan kunci atau file aktivasi ke dalam repo.

- `ZORO_SECRET` berisi string acak sepanjang setidaknya 32 karakter. Simpan salinan aman. Mengganti nilai ini tanpa migrasi akan membuat riwayat tidak terbaca.
- `ZORO_OWNER_HASH` berisi SHA-256 dalam format hex dari kode aktivasi acak sekali pakai. Pemilik mendaftar di web, membuka Pengaturan lalu Aktifkan panel developer, dan memasukkan kode asli. Kode tidak bisa diklaim lagi setelah ada pemilik.
- `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` merupakan pasangan Web Push. Pengguna mengaktifkan notifikasi per perangkat di Pengaturan. Notifikasi tidak memuat isi chat. Dukungan dan pengiriman bergantung pada izin dan browser.
- Untuk mengaktifkan SMS, siapkan layanan Twilio Verify lalu isi `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, dan `TWILIO_VERIFY_SERVICE_SID` di server. Atur batas pengeluaran dan negara tujuan di penyedia sebelum mengaktifkan. SMS dapat menimbulkan biaya. Tanpa konfigurasi lengkap, hanya username dan kata sandi yang tersedia. Login HP membuat identitas terpisah dan tidak menautkan akun lain.
- Untuk jaringan seluler atau NAT ketat, isi `TURN_URL`, `TURN_USERNAME`, dan `TURN_PASSWORD` untuk server relay WebRTC. Batasi izin dan masa berlaku kredensial relay karena browser pengguna memerlukannya. Konfigurasi awal hanya menggunakan STUN. Panggilan suara dan video berlaku untuk dua pengguna yang membuka aplikasi.
- Deploy ulang setelah mengubah konfigurasi server.

## Update dan perawatan

Panel developer menyediakan sakelar perawatan, statistik, pengumuman, catatan versi, ban, lencana, laporan, dan kontrol fitur. Perawatan menutup akses ke chat bagi pengguna biasa. Pengumuman versi memberi tahu pengguna tentang rilis. Untuk mengubah kode, commit ke main dan deploy commit tersebut ke proyek Vercel. Jika Git sudah terhubung, periksa build otomatis di Vercel.

## Batas versi awal

Sinkronisasi memakai permintaan berkala sekitar 2 detik di ruang chat aktif. Aplikasi menampilkan maksimum 500 pesan terakhir per ruang di antarmuka. Lampiran maksimal 4 MB per file dan 64 MB per akun. Status terlihat selama 24 jam oleh kontak yang pernah dikirimi pesan pribadi. File status kedaluwarsa dibersihkan saat transaksi perubahan berikutnya. Penyimpanan Blob memakai satu snapshot terenkripsi dengan penguncian optimistis berbasis ETag dan objek lampiran terpisah. Kapasitas ini ditujukan untuk grup kecil, dengan batas kuota operasi, penyimpanan, dan transfer paket gratis. Saat pengguna bertambah, pindahkan riwayat ke tabel per pesan dan gunakan layanan pub/sub khusus.

Sandi diolah memakai scrypt dengan salt acak. Sesi memakai cookie HttpOnly dengan masa berlaku 30 hari. Pesan dan file dienkripsi di penyimpanan dengan kunci server. Sistem ini belum menyediakan enkripsi end-to-end untuk pesan atau pemulihan sandi. Service worker hanya menyimpan aset aplikasi dan tidak menyimpan respons API privat.

## Opsi proyek Supabase baru

Adaptor server juga mendukung satu proyek Supabase baru. Jangan gunakan proyek lain yang sudah berisi data. Jalankan database/setup.sql di proyek kosong, lalu siapkan `SUPABASE_URL` dan `SUPABASE_SECRET_KEY` di server. Adaptor memakai tabel tertutup dan bucket privat. Menyetel keduanya langsung memindahkan tujuan baca dan tulis. Untuk mempertahankan data Blob yang sudah ada, aktifkan perawatan, salin snapshot dan semua objek media menggunakan skrip migrasi, lalu verifikasi sebelum mengganti adaptor. Pertahankan kunci ZORO_SECRET yang sama. Selama dua variabel itu belum diatur, produksi memakai Vercel Blob.

## Menyalin data saat proyek baru tersedia

Skrip opsional \`database/migrate.mjs\` menyalin data terenkripsi tanpa menghapus sumber. Jalankan hanya setelah menyiapkan proyek baru dan menghentikan semua penulisan sementara, termasuk login dan perubahan dari admin. Jalankan di lingkungan tepercaya dengan variabel \`BLOB_READ_WRITE_TOKEN\` dari penyimpanan privat asal, \`ZORO_DEST_URL\` dan \`ZORO_DEST_SECRET\` dari proyek kosong tujuan. Jangan commit isinya.

\`\`\`sh
node database/migrate.mjs --copy
\`\`\`

Skrip memeriksa isi setiap objek dan menolak menimpa snapshot yang sudah ada. Setelah verifikasi berhasil, pasang nilai tujuan sebagai \`SUPABASE_URL\` dan \`SUPABASE_SECRET_KEY\` di Vercel. Pertahankan \`ZORO_SECRET\` yang sudah aktif di proyek Vercel, kemudian deploy ulang dan cek akses dari dua akun sebelum membuka perawatan.

## Mengundang teman

Buka Pengaturan lalu pilih **Salin link chat**. Bagikan ke temanmu. Link akan membuka pencarian profil setelah login. Penerima tetap memilih sendiri apakah ingin memulai chat.
