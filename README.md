# XENSYISME

Platform digital storefront, panel admin, dan aplikasi mobile native (Android & iOS) untuk katalog produk digital, langganan member, PPOB, Jaspay, Auto Create, Method eksklusif, Developer API, dan sistem Referral.

---

## Ringkasan Fitur & Tier Langganan

| Paket Langganan | Katalog & Member Tools | Auto Create (NF V1/V2, Free Nokos, Suntik Xen) | Limit Create Netflix (WIB) | Method Eksklusif (Foto & Video) | Bonus Gift Pass 7 Hari |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Trial Gratis** | Alight Motion (maks 10/hari) | Tidak | Tidak | Tidak | Tidak |
| **10 Hari / Gift 7 Hari** | Penuh | Termasuk | **10x / hari** | Tidak | Tidak |
| **1 Bulan (30 Hari)** | Penuh | Termasuk | **50x / hari** | Tidak | Tidak |
| **1 Tahun / Lifetime** | Penuh | Termasuk | **Tanpa Batas** | **Termasuk** | **3 Link (7 Hari)** |

---

## Diagram Arsitektur & Cara Kerja

### 1. Arsitektur Sistem

```text
+-----------------------------------------------------------------------+
|                           APLIKASI PENGGUNA                           |
|   [ Web Storefront & Admin (/ , /admin) ]   [ Native App (mobile/) ]  |
+-----------------------------------+-----------------------------------+
                                    | HTTPS (JSON API + Session Token)
                                    v
+-----------------------------------------------------------------------+
|                SERVER WEB & API (TanStack Start / Vercel)             |
|  - Customer, Reseller v1, PPOB, Jaspay & Tools API                    |
|  - Single-Flight Cache (30-60s) & CDN Media Cache                     |
|  - Admin Server Functions & Proxy Upload R2 (/api/admin/method-upload)|
+-------------------+---------------------------------+-----------------+
                    |                                 |
                    v                                 v
+--------------------------------------+  +-----------------------------+
|       DATABASE, AUTH & STORAGE       |  |    LAYANAN PIHAK KETIGA     |
|  - Supabase Postgres (RLS + Locks)   |  |  - Kasera QRIS (Payment)    |
|  - Supabase Auth + Brevo SMTP (OTP)  |  |  - Provider PPOB & Jaspay   |
|  - Supabase Storage (Logo/Avatar)    |  |  - NF V1/V2, Nokos, SMM, AI |
|  - Cloudflare R2 (Foto/Video Method) |  +-----------------------------+
+--------------------------------------+
```

### 2. Alur Kerja Pengguna (Daftar, Transaksi, Kuota, & Gift Pass)

```text
[ Daftar / Masuk (Email + Password) ]
                  |
                  v
[ Langsung Masuk Beranda (Tanpa blokir OTP awal, kuat 3.000+ user) ]
                  |
                  +---> Beli Produk / Langganan
                  |       -> Buat Order (QRIS Kasera / Saldo)
                  |       -> Locking SQL (Anti dobel stok & saldo)
                  |       -> Akun Masuk Library / Langganan Aktif
                  |
                  +---> Auto Create Netflix (NF V1 + V2)
                  |       -> Cek Kuota Harian WIB: 10x (10h) | 50x (30h) | Unlimited (1th)
                  |       -> Generate Link NFToken (Auto-refund kuota jika upstream gagal)
                  |
                  +---> Paket 1 Tahun / Lifetime
                  |       -> Otomatis dapat 3 Slot Link Gift (/gift/GIFT-...)
                  |       -> Teman klik link -> Klaim 7 Hari Gratis (maks 1x per akun)
                  |
                  +---> Klaim Trial / Buat API Key / Tarik Komisi Referral
                          -> Verifikasi Email OTP (via Custom SMTP Brevo)
```

---

## Cara Kerja Inti

1. **Autentikasi & Skalabilitas 3.000+ User Serentak**
   - Pendaftaran menggunakan email + kata sandi melalui Supabase Auth tanpa wajib konfirmasi email di awal agar lonjakan ribuan pendaftar bersamaan tidak terkena batas email.
   - Verifikasi email OTP (melalui Custom SMTP Brevo) hanya diminta saat aksi sensitif: klaim trial gratis, pembuatan Developer API Key, dan penarikan komisi referral.
   - Token sesi customer disimpan dalam bentuk hash (`customers.token_hash`), seluruh tabel database terkunci RLS (server-only via `service_role`), dan data sensitif (password stok, cookie, link, API key) dienkripsi AES-GCM menggunakan `STOCK_ENCRYPTION_KEY`.
2. **Keamanan Transaksi & Kuota**
   - Reservasi stok massal, pembayaran saldo, finalisasi QRIS Kasera, klaim trial, kuota harian Auto Create Netflix (`nf_create_daily_usage`), dan klaim 3 slot Gift Pass 7 Hari (`subscription_gift_passes`) dijalankan di fungsi SQL dengan transaksi terkunci (*advisory / row locks*).
3. **Media & Method Privat**
   - Foto dan video Method diunggah melalui proxy server admin (`/api/admin/method-upload`) ke bucket privat **Cloudflare R2** (tanpa masalah CORS dan nol biaya egress) lalu disajikan ke member 1 Tahun/Lifetime menggunakan presigned URL berdurasi singkat + watermark ID akun.
   - Logo katalog, popup, dan avatar disajikan lewat `/api/public/media/*` dengan header cache CDN + cache RAM single-flight.
4. **Satu Backend untuk Web & Native App (OTA Update)**
   - Aplikasi mobile di folder `mobile/` (Expo / React Native) berkomunikasi langsung ke API server yang sama. Perubahan data dari `/admin` langsung sinkron ke Web & APK secara real-time, dan pembaruan UI native bisa didorong via **EAS Update (OTA)** tanpa user perlu menginstal ulang APK.

---

## Struktur Proyek

```text
.
├── src/
│   ├── customer/app.html          # Storefront web utama
│   ├── components/                # Komponen Admin (/admin) & Tools (NF V1/V2, dll.)
│   ├── lib/                       # Logic server, aturan tier, R2, QRIS, PPOB, cache
│   └── routes/                    # Route TanStack Start (/, /admin, /masuk, /gift/$code, /api/public/*)
├── mobile/                        # Aplikasi Native Expo / React Native (Android, iOS, Expo Web)
│   ├── app/                       # Halaman tab & modal native
│   ├── components/                # Header, Bottom Nav, Gate Modal, Overlays
│   └── lib/                       # API client (dengan retry backoff), Auth, Storage, Theme
├── drizzle/migrations/            # Skema & fungsi locking SQL Supabase Postgres
└── public/                        # Aset statis, ikon, dan i18n
```

---

## Pengembangan & Deploy

### 1. Menjalankan Web & API Lokal
```bash
npm install
npm run dev
```

### 2. Build Produksi & Uji Otomatis
```bash
npx tsc --noEmit
npm test
npm run build
```

### 3. Deploy ke Vercel
1. Hubungkan repositori ini di Vercel (Build Command: `npm run build`, Nitro otomatis mendeteksi environment Vercel).
2. Isi Environment Variables di Vercel:
   - **Inti:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `SUPABASE_SERVICE_ROLE_KEY`, `STOCK_ENCRYPTION_KEY`
   - **Cloudflare R2:** `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   - **Layanan Opsional:** `UDC_KASERA_PAY_API_KEY`, `H2H_USERNAME`, `H2H_API_KEY`, `UDC_JASPAY_API_KEY`, `LOVABLE_API_KEY`, `FIREBASE_MESSAGING_API_KEY`
3. Tambahkan domain produksi ke **Supabase -> Authentication -> URL Configuration** (`Site URL` & `Redirect URLs`).

### 4. Build APK & Update OTA Aplikasi Native (`mobile/`)
Pastikan `EXPO_PUBLIC_API_BASE_URL` di `mobile/.env` mengarah ke domain produksi, lalu jalankan:
```bash
cd mobile
npm install
npx eas build -p android --profile apk
```
Untuk mengirim update UI/fitur berikutnya tanpa user install ulang APK:
```bash
cd mobile
npx eas update --branch production --message "update fitur"
```
