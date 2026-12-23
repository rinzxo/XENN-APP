function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeDownloadUrl(raw: string | undefined | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol === "https:" || u.protocol === "http:") return u.href;
  } catch {
    // ignore invalid url
  }
  return null;
}

export function renderAppLandingHtml(opts: {
  apkUrl?: string | null | undefined;
  iosUrl?: string | null | undefined;
  versionLabel?: string | null | undefined;
}): string {
  const apkUrl = safeDownloadUrl(opts.apkUrl);
  const iosUrl = safeDownloadUrl(opts.iosUrl);
  const version = (opts.versionLabel || "v1.2").trim().slice(0, 24);

  const apkCtaHtml = apkUrl
    ? `<a href="${escapeHtml(apkUrl)}" class="cta-primary" rel="noopener noreferrer">Download APK Android (${escapeHtml(version)})</a>`
    : `<button type="button" class="cta-disabled" disabled aria-disabled="true">Link Download APK Segera Tersedia</button>`;

  const iosCtaHtml = iosUrl
    ? `<a href="${escapeHtml(iosUrl)}" class="cta-secondary" rel="noopener noreferrer">Buka Versi iOS (iPhone / iPad)</a>`
    : "";

  const ctaHtml = `${apkCtaHtml}${iosCtaHtml}`;

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Xensyisme | Unduh Aplikasi Resmi</title>
  <meta name="author" content="RINZ GROUP CO." />
  <meta name="description" content="Aplikasi Auto Create pembuat akun aplikasi premium instan (Netflix, Alight Motion, Disney+, Spotify, dll.), Method eksklusif, dan PPOB langsung dari aplikasi Android resmi Xensyisme." />
  <link rel="icon" type="image/png" href="/icons/icon-192.png" />
  <style>
    :root {
      color-scheme: dark;
      --bg: #101113;
      --surface: #17181b;
      --surface-alt: #1f2126;
      --border: rgba(255, 255, 255, 0.11);
      --text: #f1f1f2;
      --muted: #9aa0a6;
      --accent: #3dbe9a;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    a, button { cursor: pointer; }
    button:disabled { cursor: not-allowed; }
    a:focus-visible, button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 3px;
    }
    .shell {
      max-width: 920px;
      margin: 0 auto;
      padding: 20px 18px 56px;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: var(--text);
      font-weight: 800;
      letter-spacing: 0.14em;
      font-size: 14px;
    }
    .brand img {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: var(--surface-alt);
      border: 1px solid var(--border);
      display: block;
    }
    .nav-link {
      color: var(--muted);
      text-decoration: none;
      font-size: 13px;
      font-weight: 600;
      padding: 10px 12px;
      border-radius: 10px;
      transition: color 150ms ease, background 150ms ease;
    }
    .nav-link:hover { color: var(--text); background: var(--surface); }

    main { padding-top: 40px; }
    .hero {
      display: grid;
      grid-template-columns: 1.25fr 0.75fr;
      gap: 28px;
      align-items: center;
      padding: 32px 28px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 22px;
    }
    .eyebrow {
      margin: 0 0 10px;
      color: var(--accent);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    h1 {
      margin: 0;
      font-size: clamp(26px, 4.2vw, 38px);
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: #ffffff;
    }
    .lead {
      margin: 14px 0 24px;
      color: var(--muted);
      font-size: 15px;
      line-height: 1.65;
    }
    .cta-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .cta-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 48px;
      padding: 12px 24px;
      border-radius: 12px;
      background: #ffffff;
      color: #101113;
      text-decoration: none;
      font-size: 14px;
      font-weight: 800;
      transition: opacity 150ms ease, transform 150ms ease;
    }
    .cta-primary:hover { opacity: 0.92; }
    .cta-primary:active { transform: scale(0.98); }
    .cta-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 48px;
      padding: 12px 22px;
      border-radius: 12px;
      border: 1px solid rgba(61, 190, 154, 0.45);
      background: rgba(61, 190, 154, 0.14);
      color: var(--accent);
      text-decoration: none;
      font-size: 14px;
      font-weight: 800;
      transition: opacity 150ms ease, transform 150ms ease;
    }
    .cta-secondary:hover { opacity: 0.9; }
    .cta-secondary:active { transform: scale(0.98); }
    .cta-disabled {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 48px;
      padding: 12px 24px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface-alt);
      color: var(--muted);
      font-size: 14px;
      font-weight: 700;
    }
    .meta-note {
      margin: 12px 0 0;
      color: var(--muted);
      font-size: 12px;
    }
    .hero-mark {
      display: flex;
      align-items: center;
      justify-content: center;
      aspect-ratio: 1 / 1;
      max-width: 240px;
      width: 100%;
      margin: 0 auto;
      border-radius: 24px;
      background: var(--bg);
      border: 1px solid var(--border);
      padding: 28px;
    }
    .hero-mark img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border-radius: 20px;
      display: block;
    }

    .section { margin-top: 36px; }
    .section h2 {
      margin: 0 0 14px;
      font-size: 18px;
      font-weight: 800;
      color: #ffffff;
    }
    .features {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .feature {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px;
    }
    .feature h3 {
      margin: 0 0 6px;
      font-size: 14px;
      font-weight: 700;
      color: #ffffff;
    }
    .feature p {
      margin: 0;
      font-size: 13px;
      line-height: 1.55;
      color: var(--muted);
    }

    .steps {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }
    .steps li {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 14px 16px;
      font-size: 13px;
      line-height: 1.55;
      color: var(--text);
    }
    .step-num {
      flex-shrink: 0;
      width: 26px;
      height: 26px;
      border-radius: 8px;
      background: rgba(61, 190, 154, 0.16);
      color: var(--accent);
      font-weight: 800;
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    footer {
      margin-top: 44px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: var(--muted);
      font-size: 12px;
    }
    footer nav { display: flex; gap: 16px; }
    footer a { color: var(--muted); text-decoration: none; }
    footer a:hover { color: var(--text); }

    @media (max-width: 720px) {
      main { padding-top: 24px; }
      .hero {
        grid-template-columns: 1fr;
        padding: 22px 18px;
        gap: 20px;
      }
      .hero-mark { max-width: 148px; padding: 18px; }
      .features { grid-template-columns: 1fr; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; }
    }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <a href="/" class="brand">
        <img src="/icons/icon-512.png" alt="Logo Xensyisme" width="36" height="36" fetchpriority="high" />
        <span>XENSYISME</span>
      </a>
      <nav aria-label="Tautan utama">
        <a href="/privacy" class="nav-link">Privasi</a>
        <a href="/docs" class="nav-link">API Docs</a>
      </nav>
    </header>

    <main>
      <section class="hero" aria-label="Unduh aplikasi Xensyisme">
        <div>
          <p class="eyebrow">Khusus Aplikasi Resmi</p>
          <h1>Akses Xensyisme Langsung dari Aplikasi Resmi</h1>
          <p class="lead">
            Versi web toko ditutup agar akses lebih cepat dan stabil. Pengguna Android dapat mengunduh APK resmi, sedangkan pengguna iPhone dan iPad dapat langsung memakai versi iOS (Add to Home Screen) dengan tampilan identik.
          </p>
          <div class="cta-row">
            ${ctaHtml}
          </div>
          <p class="meta-note">Android 8.0+ &amp; iOS Safari · Login dan daftar pakai email langsung masuk tanpa tunggu OTP awal.</p>
        </div>
        <div class="hero-mark" aria-hidden="true">
          <img src="/icons/icon-512.png" alt="" width="184" height="184" fetchpriority="high" />
        </div>
      </section>

      <section class="section" aria-labelledby="fitur-title">
        <h2 id="fitur-title">Yang Tersedia di Aplikasi</h2>
        <div class="features">
          <article class="feature">
            <h3>Buat App Prem Sepuasnya</h3>
            <p>Auto Create 11 aplikasi premium (Netflix, Alight Motion, Disney+, Crunchyroll, Prime Video, HBO Max, Deezer, Spotify, Manus, PIA VPN, PopVPN) langsung jadi &amp; tersimpan di Library.</p>
          </article>
          <article class="feature">
            <h3>Auto Create Otomatis &amp; Member Tools</h3>
            <p>Netflix (NF XEN) &amp; Alight Motion (AM XEN) otomatis instan, dilengkapi Generator Email, EmailQu, Free Nokos, dan Ai Gambar.</p>
          </article>
          <article class="feature">
            <h3>2 Paket Lifetime &amp; Trial Akses Penuh</h3>
            <p>Tersedia paket Lifetime Rp150.000 dan Lifetime VIP Rp300.000 (bonus 3 Link Gift + Method Eksklusif), plus Klaim Trial langsung di aplikasi.</p>
          </article>
          <article class="feature">
            <h3>Update Otomatis Tanpa Install Ulang</h3>
            <p>Pembaruan tampilan dan fitur terbaru langsung dikirim otomatis ke dalam aplikasi saat dibuka.</p>
          </article>
        </div>
      </section>

      <section class="section" aria-labelledby="cara-title">
        <h2 id="cara-title">Cara Instal di Android (APK)</h2>
        <ol class="steps">
          <li><span class="step-num">1</span><span>Tekan tombol <strong>Download APK Android</strong> di atas untuk mengunduh file instalasi resmi.</span></li>
          <li><span class="step-num">2</span><span>Buka file APK yang selesai diunduh. Jika muncul peringatan izin, aktifkan <strong>Izinkan dari sumber ini</strong>.</span></li>
          <li><span class="step-num">3</span><span>Buka aplikasi Xensyisme, lalu masuk atau daftar dengan email kamu.</span></li>
        </ol>
      </section>

      <section class="section" aria-labelledby="ios-title">
        <h2 id="ios-title">Cara Pasang di iPhone / iPad (iOS)</h2>
        <ol class="steps">
          <li><span class="step-num">1</span><span>Buka tombol <strong>Buka Versi iOS</strong> di atas menggunakan browser <strong>Safari</strong>.</span></li>
          <li><span class="step-num">2</span><span>Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah Safari, lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</span></li>
          <li><span class="step-num">3</span><span>Buka ikon <strong>Xensyisme</strong> dari layar utama iPhone kamu untuk tampilan layar penuh seperti aplikasi native.</span></li>
        </ol>
      </section>
    </main>

    <footer>
      <span>Xensyisme v1.2 · Xenobv Dev</span>
      <nav aria-label="Tautan bawah">
        <a href="/privacy">Kebijakan Privasi</a>
        <a href="/docs">Dokumentasi API</a>
      </nav>
    </footer>
  </div>
</body>
</html>`;
}
