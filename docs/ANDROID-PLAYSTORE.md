# Xensyisme Android 5.0 — panduan build dan Google Play

## Yang dipertahankan
Website TanStack Start/React, seluruh halaman, katalog, autentikasi email dan password, database Lovable Cloud yang sama, stok/admin, Tools, PPOB dan Kasera QRIS. Tidak ada project backend baru. Capacitor memuat website resmi, bukan salinan hasil rewrite. Dibutuhkan koneksi internet.

Package: `dev.xenobv.xensyisme` (sama dengan versi sebelumnya). Version code: **206**. Version name: **5.0**. Minimum Android **8.0 / API 26**. Compile/target SDK **36**. Capacitor **8.6.2**, Kotlin **2.2.20**, Android Gradle Plugin **8.13.0**, Gradle **8.14.3**, JDK **21**, Play Billing Library **8.3.0**.

SDK 36 mengikuti ketentuan publik Android untuk aplikasi baru/update sejak 31 Agustus 2026: https://developer.android.com/google/play/requirements/target-sdk . Periksa kembali saat benar-benar mengunggah; aturan dapat berubah.

## File dan struktur
```text
capacitor.config.ts                  wrapper dan pembatasan host
android-web/index.html               fallback lokal (bukan UI pengganti)
android/
  build.gradle                       plugin Android/Kotlin
  variables.gradle                   SDK dan versi dependency
  settings.gradle
  capacitor.settings.gradle
  gradle.properties
  gradlew / gradlew.bat
  gradle/wrapper/                     Gradle wrapper
  app/
    build.gradle                     ID, versi, Billing, release signing dari environment
    capacitor.build.gradle           dibuat ulang oleh Capacitor sync
    src/main/
      AndroidManifest.xml            INTERNET, NETWORK_STATE, BILLING; backup dimatikan
      java/dev/xenobv/xensyisme/
        MainActivity.kt              WebView HTTPS, blok navigasi luar dan legacy bridge
        NavigationRules.kt           aturan host/bridge
        PlayBillingPlugin.kt         produk, prepaid purchase, query, restore
      res/xml/network_security_config.xml
      res/mipmap-*/                   logo baru sebagai launcher icon
      assets/                        dibuat ulang oleh Capacitor sync
    src/test/java/dev/xenobv/xensyisme/NavigationRulesTest.kt
public/play-billing.js               adapter Android saja; web tetap Kasera
src/lib/play-billing-rules.ts        product/base plans/ownership/expiry
src/lib/play-billing-rules.test.ts
src/lib/play-billing.database.test.sql
src/lib/play-billing.server.ts       publisher verification + acknowledgment + RTDN
src/routes/api/public/play-billing.ts
src/routes/api/public/play-rtdn.ts
drizzle/migrations/0011_google_play_prepaid.sql
```

File lama yang berubah: `package.json`, `bun.lock`, storefront `src/customer/app.html` (logo dan pengait Android tanpa perubahan layout), `src/routes/index.tsx` (metadata gambar relatif dihapus), pointer logo `src/assets/xensyisme-logo.png.asset.json`, ikon `public/favicon.png` dan `public/icons/*`, aturan pemilihan membership `src/lib/reseller-rules.ts`, tesnya, `customer-api.server.ts`, `reseller-api.server.ts`, `src/lib/AGENTS.md`, `roadmap.md`. File tipe database, journal migrasi, snapshot, dan route tree diperbarui otomatis oleh platform, bukan diedit manual. Pointer logo baru ada di `src/assets/xensyisme-logo-2026.png.asset.json`.

## Instalasi dan membuka Android Studio
1. Ekstrak source lengkap pada komputer; jangan menyalin `.git`, `node_modules`, `.env`, keystore atau keluaran build dari komputer lain.
2. Instal Bun, Android Studio, SDK Platform 36, Build Tools 36.0.0, Platform Tools, dan JDK 21.
3. Dari root project:
```bash
bun install --frozen-lockfile
bunx cap sync android
bunx cap open android
```
Atau **Android Studio → Open → folder android**; tunggu Gradle Sync. Atur Gradle JDK ke 21. Android Studio membuat `android/local.properties` dengan lokasi SDK lokal. Ini tidak dibagikan dalam source.
4. Environment website tetap milik project Lovable Cloud. Tidak ada private key, service-role key atau password dalam APK. Wrapper tidak membutuhkan `.env` untuk membuka website.

## Build dan signing
**Untuk pembaruan aplikasi lama, gunakan upload keystore yang sama. Jangan membuat kunci baru tanpa proses reset upload key resmi di Play Console.** Kunci lama tidak disertakan ulang dalam source.

Jika aplikasi benar-benar baru dan belum mempunyai kunci:
```bash
keytool -genkeypair -v -keystore "$HOME/xensyisme-upload.jks" \
  -alias xensy-upload -keyalg RSA -keysize 4096 -validity 10000
```
Masukkan password lewat prompt `keytool`, simpan keystore di luar folder project, dan cadangkan secara aman. Jangan menulis password dalam source atau perintah yang disimpan ke repository.

Pilihan Android Studio:
**Build → Generate Signed App Bundle / APK → Android App Bundle** (atau APK) → pilih upload keystore → masukkan password → **release**. Pilih Play App Signing pada Play Console sesuai status aplikasi.

Pilihan terminal (bash; nilai rahasia dimasukkan interaktif):
```bash
export XENSY_UPLOAD_STORE_FILE="$HOME/xensyisme-upload.jks"
export XENSY_UPLOAD_KEY_ALIAS="xensy-upload"
read -rs -p 'Password keystore: ' XENSY_UPLOAD_STORE_PASSWORD; echo
export XENSY_UPLOAD_STORE_PASSWORD
read -rs -p 'Password key: ' XENSY_UPLOAD_KEY_PASSWORD; echo
export XENSY_UPLOAD_KEY_PASSWORD
cd android
./gradlew :app:assembleRelease :app:bundleRelease :app:testDebugUnitTest --no-daemon
```
Pada Windows, gunakan `gradlew.bat` dan Android Studio untuk signing. Tanpa keempat variabel signing, Gradle dapat menghasilkan **unsigned** output; unsigned bukan signed release.

Lokasi standar:
- AAB: `android/app/build/outputs/bundle/release/app-release.aab`
- APK bertanda tangan: `android/app/build/outputs/apk/release/app-release.apk`
- Laporan tes: `android/app/build/reports/tests/testDebugUnitTest/index.html`

Naikkan `versionCode` setiap kali mengunggah update; jangan reuse 206 jika sudah digunakan.

## Konfigurasi Play Console — wajib dilakukan pemilik akun
1. Buat/pilih aplikasi dengan package **dev.xenobv.xensyisme**. Jika package sudah dimiliki aplikasi lama, gunakan listing lama.
2. Buat subscription product **xensy_reseller**.
3. Buat dan aktifkan tiga **prepaid** base plan (bukan auto-renew):
   - **reseller-monthly**: 1 bulan.
   - **reseller-quarterly**: 3 bulan.
   - **reseller-yearly**: 1 tahun.
4. Atur harga dan wilayah tiap plan. Aplikasi membaca harga lokal langsung dari Google Play; tidak memakai harga admin web sebagai harga Play.
5. Upload signed AAB ke **Internal testing**, tambahkan tester dan license tester, lalu instal dari tautan opt-in Google Play. APK sideload bukan bukti Billing berfungsi.
6. Aktifkan Google Play Android Developer API pada Google Cloud, buat service account dengan akses yang sesuai pada aplikasi Play Console (membaca pembelian dan mengelola pesanan/subscription untuk acknowledgment).
7. Simpan JSON service account sebagai **GOOGLE_PLAY_SERVICE_ACCOUNT_JSON** melalui formulir secret aman Lovable Cloud. Jangan tempelkan JSON ke chat, frontend, Android assets, source atau APK. Tidak ada key placeholder yang dibuat.
8. Verifikasi backend harus dipublish sebelum penjualan diaktifkan. Native purchase tetap ditutup ketika credential belum tersedia.

## RTDN
Endpoint: **https://xensyismesupply.web.id/api/public/play-rtdn**.
- Buat Pub/Sub topic dan beri `google-play-developer-notifications@system.gserviceaccount.com` izin Pub/Sub Publisher sesuai dokumentasi Google.
- Hubungkan topic pada pengaturan RTDN Play Console.
- Buat authenticated push subscription ke endpoint di atas; pilih service account push. Beri layanan Pub/Sub izin membuat identity token untuk akun itu sesuai panduan Google Cloud.
- Simpan **GOOGLE_PLAY_RTDN_SERVICE_EMAIL** dengan email service account push yang dipilih (bukan otomatis email akun verifier).
- Simpan **GOOGLE_PLAY_RTDN_AUDIENCE** = `https://xensyismesupply.web.id/api/public/play-rtdn`; masukkan nilai audience yang sama pada konfigurasi push.
- Endpoint memverifikasi signature JWT Google, issuer, audience, email service account terverifikasi dan package. RTDN tidak dipercaya sebagai bukti bayar: status dibaca ulang dari Publisher API.
- Jalankan test notification dari Play Console dan pastikan mendapat 200. Jika belum terkonfigurasi, endpoint menolak dan tidak memberi akses. Google Pub/Sub dapat mencoba ulang respons error.

## Database dan keamanan
Tiga tabel baru: `google_play_purchases` (token hash + token terenkripsi, plan, state, expiry), `google_play_purchase_history` (riwayat idempotent), `google_play_entitlements` (akun pemilik dan membership). RLS tetap aktif. Tidak ada akses langsung anon/authenticated pada tabel baru; akses backend saja, sesuai arsitektur existing customer token.

`sync_google_play_purchase` mengunci pemilik/token, mencegah reassignment lintas akun, menyimpan history idempotent, mengabaikan respons lama, dan memperbarui membership **source=google_play** saja. Lifetime/QRIS/trial tidak dihapus. Token lama yang digantikan prepaid top-up tidak dapat menghidupkan kembali akses yang dicabut.

**Backend memakai server routes TanStack yang didukung project ini, bukan membuat Edge Function baru.** Fungsinya tetap verifikasi server-side di backend Lovable Cloud yang sudah ada. Endpoint app menggunakan session customer existing; pembelian mewajibkan akun login terkait autentikasi email/password. Native HTTP memakai cookie HTTPS HttpOnly; purchase token tidak disimpan di frontend/preferences dan tidak dimasukkan ke log.

Google Play `purchases.subscriptionsv2.get` adalah sumber kebenaran product, prepaid plan, pemilik obfuscated account, state dan expiry. `PENDING` tidak membuka reseller. Setelah record tersimpan secara durable, backend meng-acknowledge pembelian aktif. Perpanjangan manual memakai alur top-up prepaid normal, dan expiry mengikuti Google (bukan menghitung 30/90/365 hari sendiri).

WebView hanya menavigasi main frame ke dua host resmi HTTPS. Frame pihak ketiga tidak dapat mengakses native bridge. Legacy JavaScript interface dinonaktifkan; WebView yang belum mendukung bridge origin-safe diminta diperbarui. Tidak ada bypass SSL/cleartext, storage permission luas, atau service account di APK.

## Pengujian sebelum produksi
- Login/daftar/reset OTP, upload avatar, Library dan admin stok dari perangkat Android 8+ dan Android terbaru.
- Buka seluruh halaman tanpa overflow; periksa koneksi buruk/offline dan tombol Back.
- Harga ketiga prepaid plan sesuai Play Console.
- Pembelian sukses → server memverifikasi → reseller muncul aktif setelah refresh.
- Pending → tidak aktif; kemudian pembayaran selesai → aktif.
- Cancel → tidak aktif, tidak ada double charge.
- Restore akun yang sama → aktif; login akun Xensyisme lain dengan akun Play yang sama → ditolak.
- Manual top-up → expiry diperpanjang sesuai Google; revoke/refund/expiry RTDN → akses dicabut tanpa menutup akses lifetime/QRIS lain.
- Retry verifikasi dan RTDN duplikat → tidak menggandakan entitlement/history.
- RTDN JWT palsu/salah audience ditolak; token tidak muncul di log.
- Uji database lokal/aman dengan `src/lib/play-billing.database.test.sql` (ROLLBACK), jangan memakai pembelian pelanggan sebagai fixture.

## Batas kesiapan rilis
Build/signature/tes lokal **bukan** bukti transaksi Google Play nyata berhasil. Pembelian/restore/RTDN produksi memerlukan Play Console, service account, RTDN, tester, dan perangkat yang diinstal dari Google Play. Tidak ada klaim persetujuan Play Store.

**Kasera untuk produk lain sengaja tidak diubah.** Google Play umumnya mewajibkan Billing untuk produk/layanan digital dalam aplikasi, kecuali program/pengecualian yang memenuhi syarat. Sebelum pengajuan, audit katalog premium, top-up dan seluruh pembayaran digital terhadap kebijakan Play, hak distribusi produk, privacy policy, Data safety dan konten. Menyisakan Kasera sesuai permintaan pengguna tidak menjamin kepatuhan/approval. Pengubahan pembayaran produk lain harus mendapat persetujuan terlebih dahulu.

Stok tetap dikelola lewat web `/admin`; tidak perlu upload ulang AAB untuk mengubah stok. Perubahan website/server code perlu **Publish** agar aplikasi remote melihat versi terbaru. Perubahan Kotlin/ikon native memerlukan APK/AAB baru.
