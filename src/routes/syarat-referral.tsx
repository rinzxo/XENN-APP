import { createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, BadgeCheck, FileText } from "lucide-react";

export const Route = createFileRoute("/syarat-referral")({
  head: () => ({ meta: [
    { title: "Syarat & Ketentuan Referral — Xensyisme" },
    { name: "description", content: "Aturan komisi, Kreator Preset, trial 7 hari, undangan, dan penarikan saldo referral Xensyisme." },
    { property: "og:title", content: "Syarat & Ketentuan Referral — Xensyisme" },
    { property: "og:description", content: "Ketentuan resmi program referral dan Kreator Preset Xensyisme." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ReferralTerms,
});

const sections = [
  { title: "1. Kelayakan akun dan bonus daftar", body: "Referral terbuka untuk semua akun pelanggan yang sudah masuk, termasuk yang belum berlangganan. Kamu dapat membagikan kode, memperoleh komisi, mengajukan Kreator Preset, dan menarik saldo sesuai ketentuan tanpa wajib berlangganan. Pengguna baru yang memasukkan kode referral valid saat mendaftar di menu Daftar langsung mendapatkan bonus Saldo Xensyisme Rp800 satu kali. Satu akun undangan hanya dapat terhubung ke satu pengundang secara permanen. Self-referral, akun palsu, manipulasi pembayaran, atau penyalahgunaan identitas dilarang dan dapat ditinjau admin." },
  { title: "2. Komisi langganan dan perpanjangan", body: "Member Biasa mendapat Rp1.000 dan Kreator Preset terverifikasi mendapat Rp2.000 untuk setiap orang yang diundang ketika langganan pertamanya terkonfirmasi. Komisi dengan nilai yang sama diberikan lagi untuk setiap perpanjangan langganan orang tersebut yang pembayarannya berhasil diverifikasi. Pesanan pending, gagal, kedaluwarsa, refund, trial, gift admin, dan akses owner tidak menghasilkan komisi." },
  { title: "3. Kreator Preset", body: "Pengajuan wajib berisi nama, nama TikTok, dan link TikTok asli; Instagram dan YouTube bersifat opsional. Admin meninjau pengajuan dalam target 1x24 jam atau lebih cepat. Persetujuan memberikan verified badge/centang biru, tarif komisi kreator, dan satu kali trial semua akses selama 7 hari. Trial tidak dapat diminta berulang. Setelah trial berakhir, fitur berbayar memerlukan langganan, tetapi Referral tetap dapat digunakan. Jenis referral yang sudah dipilih disimpan permanen: setelah memilih Kreator Preset, kamu tidak dapat kembali menjadi Member Biasa." },
  { title: "4. Saldo dan penarikan", body: "Komisi masuk ke saldo referral, terpisah dari Saldo Xensyisme. Minimal penarikan Rp10.000. Saldo dikunci saat pengajuan agar tidak dapat digunakan dua kali, lalu dana dikirim manual oleh admin ke rekening/e-wallet yang dipilih. Penarikan yang ditolak atau dibatalkan saat masih pending mengembalikan seluruh nominal ke saldo referral. Pastikan nama dan nomor tujuan benar; status sudah dibayar tidak dapat dibatalkan dari aplikasi." },
  { title: "5. Data dan keputusan admin", body: "Nama serta link sosial media digunakan untuk verifikasi kreator dan ditampilkan kepada admin. Admin dapat meminta perbaikan atau menolak data yang tidak valid. Riwayat komisi, langganan, dan penarikan menjadi bukti perhitungan. Dengan memakai Referral, pengguna menyetujui aturan ini; pembaruan aturan akan ditampilkan pada halaman ini." },
];
function ReferralTerms() {
  return <main className="min-h-dvh bg-background text-foreground"><div className="mx-auto max-w-3xl px-4 py-6 sm:px-6"><a href="/referral" className="x-btn-ghost mb-5"><ArrowLeft size={15} /> Kembali ke Referral</a><header className="referral-enter x-card mb-5"><FileText className="mb-4 text-muted-foreground" /><h1 className="text-2xl font-extrabold">Syarat & Ketentuan Referral</h1><p className="mt-2 text-sm text-muted-foreground">Berlaku untuk Member Biasa dan Kreator Preset Xensyisme.</p></header><div className="space-y-3">{sections.map((section) => <section key={section.title} className="referral-enter x-card"><h2 className="flex items-center gap-2 text-sm font-bold">{section.title.startsWith("3.") && <BadgeCheck size={17} className="text-verified" />}{section.title}</h2><p className="mt-2 text-xs leading-6 text-muted-foreground sm:text-sm">{section.body}</p></section>)}</div><p className="mt-6 text-center text-xs text-muted-foreground">Terakhir diperbarui 12 Desember 2026.</p></div></main>;
}
