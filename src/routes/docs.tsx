import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, House } from "lucide-react";
import { Button } from "@/components/ui/button";

const BASE = "https://xensyismesupply.web.id/api/public/v1";

export const Route = createFileRoute("/docs")({
  head: () => ({
    meta: [
      { title: "Dokumentasi API Reseller — XENSYISME" },
      { name: "description", content: "Cara menghubungkan web store reseller ke XENSYISME dengan API key, saldo, dan syarat ketentuan." },
      { property: "og:title", content: "Dokumentasi API Reseller — XENSYISME" },
      { property: "og:description", content: "Hubungkan web store kamu ke stok XENSYISME memakai API key dan saldo." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Docs,
});

function Code({ children, label }: { children: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    navigator.clipboard?.writeText(children).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };
  return (
    <div className="relative rounded-xl border border-border bg-muted">
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
        <span>{label ?? "Contoh"}</span>
        <button type="button" onClick={onCopy} className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-foreground hover:bg-background/60">
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? "Tersalin" : "Salin"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-foreground"><code>{children}</code></pre>
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3"><h2 className="text-lg font-bold text-foreground">{title}</h2>{children}</section>;
}

function Docs() {
  return (
    <main className="min-h-screen bg-background px-5 py-10 text-sm text-muted-foreground">
      <div className="mx-auto max-w-3xl space-y-10">
        <Button asChild variant="outline">
          <a href="/" target="_top"><House aria-hidden="true" />Kembali ke Home</a>
        </Button>
        <header className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest">XENSYISME</p>
          <h1 className="text-3xl font-extrabold text-foreground">Dokumentasi API Reseller</h1>
          <p>Gunakan <b className="text-foreground">1 API Key</b> untuk menyambungkan web store kamu ke layanan XENSYISME yang tersedia: <b className="text-foreground">Aplikasi Premium</b>, <b className="text-foreground">Top Up / PPOB</b> (pulsa, kuota, game, e-wallet). <b className="text-foreground">Jaspay dan seluruh isi Auto Create</b> tidak tersedia melalui API.</p>
        </header>

        <Section title="1. Langkah awal">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Berlangganan resmi lewat tombol Berlangganan (akun trial tidak bisa memakai API).</li>
            <li><b className="text-foreground">Top up saldo terlebih dahulu</b> di menu Developer. Tanpa saldo, semua pembelian lewat API ditolak.</li>
            <li>Tekan <b className="text-foreground">Buat API Key</b>. Key tetap tersimpan di menu Developer (bisa disembunyikan/ditampilkan) — pasang di server web kamu, jangan taruh di kode browser.</li>
          </ol>
        </Section>

        <Section title="2. Cara Kerja Integrasi (Website & Bot)">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><b className="text-foreground">Ambil daftar produk dengan metode GET</b> — server website atau bot kamu memanggil <code>GET /products</code>, <code>GET /ppob/products</code>. Tampilkan produk tersebut di web/bot kamu dengan harga jual yang kamu tentukan sendiri.</li>
            <li><b className="text-foreground">Pembeli bayar ke kamu dulu</b> — proses pembayaran pembeli berlangsung di website/bot kamu sendiri.</li>
            <li><b className="text-foreground">Buat pesanan dengan metode POST</b> — setelah pembeli lunas, server/bot kamu mengirim <code>POST /orders</code> (Aplikasi Premium), <code>POST /ppob/orders</code> (Top Up/PPOB). Saldo Xensyisme kamu otomatis terpotong sebesar harga modal.</li>
            <li><b className="text-foreground">Kirim hasil ke pembeli</b> — untuk Aplikasi Premium, akun langsung keluar di respons <code>POST /orders</code>. Untuk PPOB, cek status secara berkala tiap 10–15 detik lewat <code>GET /ppob/orders/{"{id}"}</code> sampai status <code>success</code>. Jika gagal, saldo otomatis kembali.</li>
          </ol>
        </Section>

        <Section title="3. Base URL & Autentikasi">
          <p>Base URL:</p>
          <Code label="Base URL">{BASE}</Code>
          <p>Kirim API key di header setiap request (pilih salah satu header di bawah, kirim dari server/bot bukan dari browser):</p>
          <Code label="Header Autentikasi">{`Authorization: Bearer XENSY_xxxxxxxxxxxxxxxx\n# atau\nX-API-Key: XENSY_xxxxxxxxxxxxxxxx`}</Code>
          <p>Batas 60 request per menit.</p>
        </Section>

        <Section title="4. Daftar Lengkap Endpoint">
          <h3 className="font-semibold text-foreground">A. Cek Saldo (GET)</h3>
          <Code label="GET /balance">{`GET ${BASE}/balance\n\n→ 200\n{ "ok": true, "balance": 25000, "currency": "IDR" }`}</Code>

          <h3 className="font-semibold text-foreground">B. Aplikasi Premium (GET Produk &amp; POST Order)</h3>
          <Code label="GET /products">{`GET ${BASE}/products\n\n→ 200\n{\n  "ok": true,\n  "products": [\n    {\n      "id": "uuid-produk",\n      "name": "Alight Motion",\n      "description": "Akun private 1 tahun",\n      "package_label": "Private",\n      "duration_label": "1 Tahun",\n      "logo_url": "https://...",\n      "price": 15000,\n      "stock": 12\n    }\n  ]\n}`}</Code>
          <p><code>price</code> adalah harga modal yang dipotong dari saldo kamu. Harga jual di web kamu atur sendiri.</p>
          <Code label="POST /orders">{`POST ${BASE}/orders\nContent-Type: application/json\n\n{ "product_id": "uuid-produk", "quantity": 1 }\n\n→ 201\n{\n  "ok": true,\n  "balance": 10000,\n  "order": {\n    "order_code": "API-XXXX",\n    "status": "delivered",\n    "total": 15000,\n    "accounts": [{ "email": "...", "password": "...", "cookies": null, "notes": "" }]\n  }\n}`}</Code>
          <Code label="GET /orders/{order_code}">{`GET ${BASE}/orders/API-XXXX`}</Code>
          <p>Semua pembelian Aplikasi Premium via API otomatis tersimpan di Library akun kamu. Setiap akun memiliki <code>email</code>, <code>password</code>, <code>cookies</code>, <code>link</code>, dan <code>notes</code>; data yang tidak tersedia bernilai <code>null</code>. Kirim hasil hanya ke pembeli pesanan tersebut, jangan ke grup publik.</p>
          <p><code>quantity</code> menerima bilangan bulat 1–1000, tetap dibatasi stok dan saldo. Simpan <code>order_code</code> segera setelah berhasil untuk mengecek kembali lewat GET.</p>

          <h3 className="font-semibold text-foreground">C. Top Up &amp; PPOB — Pulsa, Kuota, Game, E-Wallet (GET Produk &amp; POST Order)</h3>
          <p>Filter opsional: <code>category</code> (<code>game</code>, <code>pulsa</code>, <code>data</code>, <code>ewallet</code>) dan <code>search</code> (kata kunci nama/kode).</p>
          <Code label="GET /ppob/products">{`GET ${BASE}/ppob/products?category=game&search=mobile\n\n→ 200\n{\n  "ok": true,\n  "count": 1,\n  "products": [\n    {\n      "product_code": "ML5",\n      "name": "5 Diamonds",\n      "game_name": "Mobile Legends",\n      "category": "game",\n      "needs_server": true,\n      "price": 2500\n    }\n  ]\n}`}</Code>
          <Code label="POST /ppob/orders">{`POST ${BASE}/ppob/orders\nContent-Type: application/json\n\n{\n  "product_code": "ML5",\n  "target_id": "123456789",\n  "server_id": "2024",\n  "request_id": "req-unik-001"\n}\n\n→ 201\n{\n  "ok": true,\n  "balance": 22500,\n  "order": { "id": "uuid", "code": "PPOB-...", "status": "processing", "total": 2500 }\n}`}</Code>
          <Code label="GET /ppob/orders/{id_atau_code}">{`GET ${BASE}/ppob/orders/{id_atau_code}\n\n→ 200\n{ "ok": true, "order": { "id": "uuid", "code": "PPOB-...", "status": "success", "voucher": "SN123456", "refunded": null } }`}</Code>
          <p>Jika transaksi PPOB gagal dari server tujuan, dana otomatis dikembalikan ke Saldo Xensyisme kamu.</p>

          <h3 className="font-semibold text-foreground">D. Fitur yang Tidak Tersedia di Developer</h3>
          <p><b className="text-foreground">Jaspay dan seluruh isi Auto Create</b> — NF XEN V1, NF XEN V2, Free Nokos Xen, dan Suntik Xen — hanya digunakan melalui menu toko. API key tidak membuka layanan tersebut.</p>
          <p>GET maupun POST ke <code>/jaspay/*</code>, <code>/auto-create/*</code>, <code>/nf-xen/*</code>, <code>/nf-auto-gen/*</code>, <code>/free-nokos/*</code> dan <code>/suntik-xen/*</code> ditolak dengan <code>403 FORBIDDEN_FEATURE</code> setelah autentikasi API valid. Jangan memakai alamat halaman atau API internal toko untuk integrasi bot/web.</p>
        </Section>

        <Section title="5. Contoh Kode Siap Pakai (Langsung Jalan)">
          <p>Ganti <code>XENSY_API_KEY_KAMU</code> dengan API key dari menu Developer. Contoh POST benar-benar membeli dan memotong saldo; jangan menjalankannya untuk sekadar tes koneksi. Untuk tes aman gunakan GET saldo atau produk.</p>

          <Code label="cURL (Tes di Terminal)">{`# 1. Cek saldo
curl -s "${BASE}/balance" \\
  -H "Authorization: Bearer XENSY_API_KEY_KAMU"

# 2. Ambil semua produk (GET)
curl -s "${BASE}/products" -H "Authorization: Bearer XENSY_API_KEY_KAMU"
curl -s "${BASE}/ppob/products?category=game" -H "Authorization: Bearer XENSY_API_KEY_KAMU"

# 3. Buat order Aplikasi Premium (POST)
curl -s -X POST "${BASE}/orders" \\
  -H "Authorization: Bearer XENSY_API_KEY_KAMU" \\
  -H "Content-Type: application/json" \\
  -d '{"product_id":"UUID_PRODUK","quantity":1}'`}</Code>

          <Code label="Node.js / JavaScript (Website & Bot WA/Telegram)">{`const BASE = "${BASE}";
const API_KEY = process.env.XENSY_API_KEY; // simpan di .env, jangan di frontend

async function xensy(path, options = {}) {
  const res = await fetch(\`\${BASE}\${path}\`, {
    ...options,
    headers: {
      Authorization: \`Bearer \${API_KEY}\`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.message || data.error || "Request gagal");
  return data;
}

// Ambil produk (GET)
const premium = await xensy("/products");
const ppob = await xensy("/ppob/products?category=game");

// Beli hanya setelah pembeli mengonfirmasi dan membayar.
if (!premium.products.length) throw new Error("Katalog kosong");
const order = await xensy("/orders", {
  method: "POST",
  body: JSON.stringify({ product_id: premium.products[0].id, quantity: 1 }),
});
// Simpan order.order.order_code; kirim accounts hanya ke pembeli.
// Jangan mencetak password/cookies/link atau API key ke log.`}</Code>

          <Code label="PHP (Website Toko / Laravel)">{`<?php
$base = "${BASE}";
$apiKey = "XENSY_API_KEY_KAMU";

function xensy_request($method, $path, $body = null) {
  global $base, $apiKey;
  $ch = curl_init($base . $path);
  $headers = ["Authorization: Bearer " . $apiKey, "Content-Type: application/json"];
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CUSTOMREQUEST  => $method,
    CURLOPT_HTTPHEADER     => $headers,
  ]);
  if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
  $res = curl_exec($ch);
  curl_close($ch);
  return json_decode($res, true);
}

// 1. Ambil produk dengan GET
$products = xensy_request("GET", "/products");
$ppob     = xensy_request("GET", "/ppob/products?category=pulsa");

// 2. Beli PPOB dengan POST
$order = xensy_request("POST", "/ppob/orders", [
  "product_code" => "ML5",
  "target_id"    => "123456789",
  "server_id"    => "2024",
  "request_id"   => "trx-" . time(),
]);
print_r($order);`}</Code>

          <Code label="Python (Bot Telegram / Discord)">{`import requests

BASE = "${BASE}"
HEADERS = {"Authorization": "Bearer XENSY_API_KEY_KAMU"}

# 1. Ambil produk dengan GET
products = requests.get(f"{BASE}/products", headers=HEADERS, timeout=15).json()
ppob = requests.get(f"{BASE}/ppob/products", params={"category": "game"}, headers=HEADERS, timeout=15).json()

# 2. Beli premium hanya setelah pembayaran pembeli terkonfirmasi
order = requests.post(
    f"{BASE}/orders",
    headers=HEADERS,
    json={"product_id": "UUID_PRODUK", "quantity": 1},
    timeout=20,
).json()
print(order)`}</Code>
        </Section>

        <Section title="Sinkronisasi katalog otomatis">
          <p>API membaca katalog Xensyisme yang aktif pada setiap GET, bukan salinan katalog saat key dibuat. Saat admin menambah atau memperbarui aplikasi, produk tersebut tersedia pada GET berikutnya dengan API key yang sama; tidak perlu membuat key baru.</p>
          <p>Bot/web kamu tetap harus mengambil ulang datanya. Muat ulang saat perintah <code>/produk</code> atau halaman katalog dibuka, atau sinkronkan tiap 60 detik. Gunakan <code>id</code> produk sebagai identitas, bukan nama. Produk nonaktif/diarsipkan tidak ikut dikirim. Harga dan stok dapat berubah; periksa kembali sebelum membeli.</p>
          <Code label="Pagination GET /products">{`GET ${BASE}/products?limit=200&offset=0
→ { "ok": true, "products": [...], "total": 23,
    "limit": 200, "offset": 0, "has_more": false }

# Jika has_more=true, lanjutkan offset=200, 400, dst.
# limit 1–200; offset 0–100000.
# logo_url berupa URL lengkap yang bisa dipakai di website/bot.`}</Code>
          <Code label="Node.js — ambil seluruh katalog">{`async function semuaProduk() {
  const products = [];
  for (let offset = 0; ; offset += 200) {
    const page = await xensy(\`/products?limit=200&offset=\${offset}\`);
    products.push(...page.products);
    if (!page.has_more) return products;
  }
}
// Panggil ulang saat halaman katalog dibuka, jangan hardcode produknya.
const catalog = await semuaProduk();`}</Code>
        </Section>

        <Section title="Bot Telegram — contoh GET yang aman">
          <p>Buat bot di BotFather dan simpan token bot serta API key Xensyisme di pengaturan rahasia server kamu sebagai <code>TELEGRAM_BOT_TOKEN</code> dan <code>XENSY_API_KEY</code>. Pasang Python dan jalankan <code>pip install requests</code>, simpan contoh sebagai <code>bot.py</code>, lalu jalankan <code>python bot.py</code>. Contoh ini memakai long polling, jadi jangan aktifkan webhook Telegram pada bot yang sama.</p>
          <p>Perintah <code>/produk</code> mengambil katalog terbaru setiap kali dikirim. <code>/saldo</code> hanya untuk pemilik bot: simpan ID Telegram pemilik sebagai <code>TELEGRAM_OWNER_ID</code>. Contoh ini tidak membeli produk atau memotong saldo.</p>
          <Code label="Python — bot Telegram katalog dinamis">{`import os, time, requests

BASE = "${BASE}"
TG = "https://api.telegram.org/bot" + os.environ["TELEGRAM_BOT_TOKEN"]
HEADERS = {"X-API-Key": os.environ["XENSY_API_KEY"]}
OWNER = int(os.environ["TELEGRAM_OWNER_ID"])

def xensy(path, params=None):
    r = requests.get(BASE + path, headers=HEADERS, params=params, timeout=20)
    data = r.json()
    if not r.ok or not data.get("ok"):
        raise ValueError(data.get("message", "Layanan belum tersedia"))
    return data

def send(chat_id, text):
    for start in range(0, len(text), 3500):
        requests.post(TG + "/sendMessage", json={
            "chat_id": chat_id, "text": text[start:start+3500]
        }, timeout=20)

offset = 0
while True:
    try:
        response = requests.get(TG + "/getUpdates", params={
            "offset": offset, "timeout": 30
        }, timeout=40).json()
        if not response.get("ok"):
            time.sleep(5)
            continue
        for update in response.get("result", []):
            offset = update["update_id"] + 1
            msg = update.get("message", {})
            if not msg.get("text") or msg.get("chat", {}).get("type") != "private":
                continue
            chat_id = msg["chat"]["id"]
            command = msg["text"].split()[0].split("@")[0]
            try:
                if command == "/produk":
                    rows, page_offset = [], 0
                    while True:
                        page = xensy("/products", {"limit": 200, "offset": page_offset})
                        rows.extend(page["products"])
                        if not page["has_more"]: break
                        page_offset += 200
                    lines = [f"{p['name']} — Rp{p['price']:,} — stok {p['stock']}\\nID: {p['id']}" for p in rows]
                    send(chat_id, "\\n\\n".join(lines) or "Katalog belum tersedia")
                elif command == "/saldo" and msg.get("from", {}).get("id") == OWNER:
                    send(chat_id, f"Saldo Xensyisme: Rp{xensy('/balance')['balance']:,}")
                else:
                    send(chat_id, "Ketik /produk untuk katalog terbaru")
            except (requests.RequestException, ValueError):
                send(chat_id, "Katalog belum dapat dimuat. Coba lagi sebentar.")
    except (requests.RequestException, ValueError):
        time.sleep(5)
# Jangan log URL Telegram lengkap, key, atau hasil akun pembelian.`}</Code>
          <p>Untuk penjualan, tambahkan pembayaran dan persetujuan pembeli pada botmu, lalu panggil POST order dari server. Jangan membeli otomatis ketika orang hanya membuka katalog. Contoh ini menampilkan harga modal; tentukan harga jual botmu sebelum dipakai untuk jualan.</p>
        </Section>

        <Section title="Keamanan, retry, dan status pesanan">
          <ul className="list-disc space-y-2 pl-5">
            <li>API adalah server-to-server: website memanggil server milikmu, lalu servermu memanggil Xensyisme. Jangan menyimpan key di JavaScript halaman, aplikasi publik, repository, atau pesan bot.</li>
            <li>GET dapat diulang saat koneksi gagal. Pada 429 tunggu paling tidak 60 detik; batasi polling status menjadi 10–15 detik dan hentikan saat status final. Timeout koneksi bukan bukti transaksi gagal.</li>
            <li>Premium POST belum menyediakan idempotency key. Jangan otomatis mengulang POST saat timeout; cek Library/riwayat sebelum mencoba lagi agar tidak membeli dua kali. Jika order_code sudah diterima, pakai GET untuk pengecekan.</li>
            <li>PPOB menggunakan <code>request_id</code>. Buat nilai unik per transaksi dan pertahankan nilai yang sama untuk transaksi itu. Jangan gunakan satu nilai untuk pembeli berbeda.</li>
            <li>Jaspay dan seluruh layanan Auto Create tidak tersedia di Developer. Tools lain yang hanya tersedia dalam menu toko belum memiliki endpoint v1; jangan menganggap alamat halaman Tools sebagai endpoint API.</li>
            <li>Referral terbuka tanpa langganan, tetapi API Developer tetap memerlukan langganan aktif. GET produk tidak memerlukan saldo terisi; hanya pembelian yang memerlukan saldo.</li>
          </ul>
        </Section>

        <Section title="6. Kode error">
          <Code label="Daftar Kode Error">{`401 INVALID_API_KEY       API key salah atau sudah diganti
403 NOT_RESELLER          Belum join Reseller
403 RESELLER_EXPIRED      "Masa Reseller habis, silahkan join ulang."
403 FORBIDDEN_FEATURE     Jaspay & seluruh Auto Create tidak tersedia di API
402 INSUFFICIENT_BALANCE  Saldo kosong / tidak cukup, silahkan top up
409 OUT_OF_STOCK          Stok tidak cukup
429 RATE_LIMITED          Terlalu banyak request`}</Code>
          <p>Saran: tampilkan pesan <code>message</code> dari respons langsung di web store kamu, misalnya saat 403 tampilkan "Masa Reseller habis, silahkan join ulang" dan saat 402 tampilkan "Saldo kosong".</p>
        </Section>

        <Section title="7. Syarat &amp; Ketentuan">
          <ul className="list-disc space-y-1 pl-5">
            <li>API key dan semua fitur hanya aktif selama status Reseller aktif. Saat masa Reseller habis, semua request ditolak sampai kamu join ulang. Saldo tidak hangus dan bisa dipakai lagi setelah join ulang.</li>
            <li>Saldo hanya untuk pembelian di XENSYISME dan tidak dapat ditarik atau diuangkan kembali.</li>
            <li>Pembelian yang berhasil memotong saldo dan tidak dapat dibatalkan. Kendala akun hubungi CS Admin lewat Telegram dengan menyertakan Order ID.</li>
            <li>Kamu bertanggung jawab menjaga kerahasiaan API key. Jika bocor, segera buat API key baru (key lama otomatis tidak berlaku).</li>
            <li>Dilarang menjual ulang API key, membagikan akses, atau menyalahgunakan layanan. Admin berhak mencabut status Reseller jika terjadi pelanggaran.</li>
          </ul>
        </Section>
      </div>
    </main>
  );
}
