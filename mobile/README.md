# Xensyisme Mobile (React Native + Expo)

Aplikasi native (Android & iOS) di subfolder terpisah `mobile/` yang langsung terhubung ke backend web Xensyisme (`/api/public/c/$action`).

## Jalankan Lokal
```powershell
cd mobile
copy .env.example .env
npm start
```

## Build Android (APK langsung instal)
Tidak perlu Play Store — hasil build berupa file `.apk` yang bisa langsung diunduh & diinstal:
```powershell
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile apk
```

## Build iOS tanpa App Store
Apple mewajibkan signing pada `.ipa` untuk instal langsung di iPhone:
1. **Ad Hoc (direkomendasikan, tanpa App Store, butuh akun Apple Developer \$99/thn)**:
   - Daftarkan UDID iPhone tujuan (maks 100 device): `npx eas-cli device:create`
   - Build `.ipa` + link instal langsung: `npx eas-cli build -p ios --profile ios-adhoc`
2. **Tanpa akun Apple Developer (Sideload via AltStore / Sideloadly / SideStore)**:
   - Untuk testing di Mac simulator: `npx eas-cli build -p ios --profile ios-sim`
   - Untuk iPhone fisik tanpa akun berbayar, perlu build unsigned `.ipa` di macOS/CI lalu sign ulang lewat AltStore/Sideloadly (berlaku 7 hari per refresh).

