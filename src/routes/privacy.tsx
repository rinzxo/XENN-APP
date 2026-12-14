import { createFileRoute } from "@tanstack/react-router";
import logoAsset from "@/assets/xensyisme-logo.png.asset.json";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Kebijakan Privasi & Ketentuan Layanan — XENSYISME" },
      {
        name: "description",
        content:
          "Kebijakan Privasi dan Ketentuan Layanan resmi Xensyisme untuk layanan digital, voucher game, dan PPOB.",
      },
      { property: "og:title", content: "Kebijakan Privasi & Ketentuan Layanan — XENSYISME" },
      {
        property: "og:description",
        content:
          "Informasi pengumpulan data, keamanan transaksi, penghapusan akun, dan ketentuan layanan Xensyisme.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PrivacyPage,
});

const SECTIONS = [
  {
    num: "1",
    title: "Identitas Layanan",
    body: "Xensyisme (dikelola oleh Xenobv Dev) adalah platform penyedia layanan digital, aplikasi premium, voucher game, pulsa, paket data, dan produk PPOB yang dapat diakses melalui aplikasi resmi Xensyisme.",
  },
  {
    num: "2",
    title: "Data yang Dikumpulkan",
    body: "Saat Anda mendaftar, masuk, atau bertransaksi di Xensyisme, kami dapat mengumpulkan informasi akun berupa nama tampilan, alamat email, nomor WhatsApp/telepon (bila diberikan untuk transaksi atau bantuan), ID akun internal, serta riwayat transaksi pesanan dan saldo akun Xensyisme.",
  },
  {
    num: "3",
    title: "Penggunaan Data",
    body: "Data Anda digunakan semata-mata untuk memproses pesanan produk digital dan PPOB, mengautentikasi akun, menampilkan riwayat transaksi serta saldo, dan memberikan bantuan layanan pelanggan. Kami menegaskan bahwa data pribadi pengguna tidak pernah dijual atau diperdagangkan kepada pihak ketiga.",
  },
  {
    num: "4",
    title: "Pihak Ketiga & Keamanan",
    body: "Seluruh komunikasi dan transaksi diproses melalui koneksi terenkripsi (HTTPS). Pembayaran ditangani melalui penyedia pembayaran resmi: Kasera QRIS untuk transaksi web dan Google Play Billing untuk langganan di aplikasi Android. Kami tidak menyimpan data kartu pembayaran Anda di server kami. Untuk login akun, sesi masuk disimpan di browser agar Anda tetap masuk; notifikasi push Firebase hanya aktif bila Anda memberikan izin; kontak CS Telegram hanya terbuka saat Anda memilih menghubungi bantuan.",
  },
  {
    num: "5",
    title: "Penghapusan Akun & Data (Google Play)",
    body: "Anda berhak meminta penghapusan akun dan data pribadi kapan saja. Kirim permintaan melalui menu Bantuan / CS di aplikasi dengan menyertakan alamat email terdaftar dan ID User yang tertera pada menu Profil. Permintaan penghapusan diproses maksimal 7 hari kerja setelah verifikasi kepemilikan akun. Catatan transaksi tertentu dapat disimpan secara terbatas hanya sejauh diwajibkan untuk pembukuan atau pencegahan penipuan.",
  },
  {
    num: "6",
    title: "Kebijakan Usia",
    body: "Layanan Xensyisme ditujukan bagi pengguna berusia 18 tahun ke atas. Kami tidak secara sengaja mengumpulkan data pribadi dari anak di bawah usia 18 tahun. Jika Anda mengetahui ada anak di bawah umur yang memberikan data pribadi kepada kami, silakan hubungi kami agar data tersebut segera dihapus.",
  },
  {
    num: "7",
    title: "Kontak Pengembang",
    body: "Untuk pertanyaan terkait privasi, keamanan data, atau permintaan penghapusan akun, hubungi pengembang resmi Xensyisme (Xenobv Dev) melalui menu Bantuan / CS di aplikasi Xensyisme.",
  },
];

const TERMS = [
  "Pengguna wajib memberikan informasi akun dan nomor tujuan transaksi yang benar sebelum menyelesaikan pembayaran.",
  "Pesanan produk digital dan PPOB diproses otomatis setelah pembayaran terverifikasi. Apabila pengisian PPOB dinyatakan gagal oleh penyedia layanan, nominal transaksi yang sudah dibayar akan dikembalikan ke saldo Xensyisme pengguna.",
  "Langganan reseller di aplikasi Android diproses melalui Google Play sebagai paket prabayar dan diperpanjang secara manual oleh pengguna.",
  "Pengguna dilarang menyalahgunakan layanan, melakukan akses tidak sah, atau mengganggu sistem Xensyisme. Kami berhak membatasi akun yang melanggar ketentuan ini.",
  "Ketentuan dan Kebijakan Privasi ini dapat diperbarui sewaktu-waktu. Versi terbaru selalu tersedia secara publik di halaman ini.",
];

function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8 flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card/60 px-4 py-3 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_32px_rgba(0,0,0,0.35)]">
          <a href="/" className="flex items-center gap-3">
            <img
              src={logoAsset.url}
              alt="XENSYISME"
              className="h-9 w-9 rounded-xl border border-border/70 object-cover"
            />
            <div>
              <div className="text-sm font-bold tracking-[0.16em]">XENSYISME</div>
              <div className="text-[11px] text-muted-foreground">Xenobv Dev</div>
            </div>
          </a>
          <a
            href="/"
            className="rounded-full border border-border/70 bg-secondary/70 px-4 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
          >
            Kembali ke Toko
          </a>
        </header>

        <main className="space-y-6">
          <section className="rounded-3xl border border-border/60 bg-card/65 p-6 backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_16px_40px_rgba(0,0,0,0.35)] sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Dokumen Resmi
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Kebijakan Privasi &amp; Ketentuan Layanan
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Terakhir diperbarui: 25 November 2026 · Berlaku untuk situs web dan aplikasi Android Xensyisme.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="px-1 text-lg font-semibold tracking-tight">Kebijakan Privasi (Privacy Policy)</h2>
            {SECTIONS.map((s) => (
              <article
                key={s.num}
                className="rounded-2xl border border-border/50 bg-card/55 p-5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                <h3 className="text-sm font-semibold text-foreground">
                  {s.num}. {s.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
              </article>
            ))}
          </section>

          <section className="rounded-2xl border border-border/50 bg-card/55 p-6 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
            <h2 className="text-lg font-semibold tracking-tight">Ketentuan Layanan (Terms of Service)</h2>
            <ul className="mt-4 list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-muted-foreground">
              {TERMS.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          <footer className="pb-6 pt-2 text-center text-xs text-muted-foreground">
            © 2026 Xensyisme · Xenobv Dev
          </footer>
        </main>
      </div>
    </div>
  );
}