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

```mermaid
flowchart TB
    subgraph Client["Aplikasi Pengguna"]
        WEB["Web Storefront & Admin (/ , /admin)"]
        APP["Native App Android & iOS (mobile/)"]
    end

    subgraph Server["Server Web & API (TanStack Start + Nitro / Vercel)"]
        API["Customer, Reseller v1, PPOB, Jaspay & Tools API"]
        CACHE["Single-Flight Cache & CDN Media Cache"]
        ADMIN_API["Admin Server Functions & Proxy Upload R2"]
    end

    subgraph Data["Database, Auth & Storage"]
        DB[("Supabase Postgres\n(RLS + Locking SQL)")]
        AUTH["Supabase Auth + Brevo SMTP\n(OTP & Reset Sandi)"]
        SB_MEDIA["Supabase Storage (media)\nLogo, Popup & Avatar"]
        R2["Cloudflare R2 (Privat)\nFoto & Video Method"]
    end

    subgraph External["Layanan Pihak Ketiga"]
        QRIS["Kasera QRIS"]
        H2H["Provider PPOB & Jaspay"]
        TOOLS["NF Generator, Free Nokos, SMM & AI"]
    end

    WEB --> API
    APP --> API
    WEB --> ADMIN_API
    API --> CACHE
    CACHE --> DB
    API --> DB
    API --> AUTH
    API --> SB_MEDIA
    API --> R2
    ADMIN_API --> DB
    ADMIN_API --> R2
    ADMIN_API --> SB_MEDIA
    API --> QRIS
    API --> H2H
    API --> TOOLS
```

### 2. Alur Kerja Pengguna (Daftar, Transaksi, Kuota, & Gift Pass)

```mermaid
flowchart LR
    A["Daftar / Masuk (Email + Password)"] --> B["Langsung Masuk Beranda\n(Tanpa blokir OTP awal)"]
    B --> C{"Pilih Aksi"}
    C -->|"Beli Produk / Langganan"| D["Buat Order (QRIS Kasera / Saldo)"]
    D --> E["Locking SQL\n(Anti dobel stok & saldo)"]
    E --> F["Akun Masuk Library /\nLangganan Aktif"]
    C -->|"Auto Create Netflix"| G["Cek Kuota Harian WIB\n(10x / 50x / Tanpa Batas)"]
    G --> H["Generate Link NFToken\n(Auto-refund kuota jika gagal)"]
    C -->|"Paket 1 Tahun / Lifetime"| I["Dapat 3 Slot Link Gift\n(/gift/GIFT-...)"]
    I --> J["Teman Klik Link & Klaim\n(Aktif 7 Hari, maks 1x/akun)"]
    C -->|"Klaim Trial / API Key / Tarik Referral"| K["Verifikasi Email OTP\n(via Brevo SMTP)"]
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
