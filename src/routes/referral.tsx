import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BadgeCheck, Banknote, ChevronRight, Copy, Gift, Instagram, Link2, RefreshCw, Share2, ShieldCheck, Users, WalletCards, X, Youtube } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import logoAsset from "@/assets/xensyisme-logo.png.asset.json";
import { REFERRAL_CREATOR_REWARD, REFERRAL_MEMBER_REWARD, REFERRAL_MIN_WITHDRAWAL, REFERRAL_SIGNUP_BONUS } from "@/lib/referral-rules";

export const Route = createFileRoute("/referral")({
  validateSearch: (search: Record<string, unknown>) => ({ ref: typeof search["ref"] === "string" ? search["ref"].slice(0, 20) : "" }),
  head: () => ({ meta: [
    { title: "Referral & Kreator Preset — Xensyisme" },
    { name: "description", content: "Undang teman, dapatkan komisi langganan, ajukan Kreator Preset terverifikasi, dan tarik saldo referral Xensyisme." },
    { property: "og:title", content: "Referral & Kreator Preset — Xensyisme" },
    { property: "og:description", content: "Komisi Rp1.000 untuk member dan Rp2.000 untuk Kreator Preset setiap langganan undangan." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ReferralPage,
});

type Account = { code: string; available_balance: number; total_earned: number; total_withdrawn: number; creator_status: "member" | "pending" | "approved" | "rejected"; referral_mode: "member" | "creator" | null; full_name: string | null; tiktok_name: string | null; tiktok_url: string | null; instagram_url: string | null; youtube_url: string | null; creator_submitted_at: string | null; creator_review_note: string | null; creator_trial_granted_at: string | null };
type Invite = { id: string; name: string; joined_at: string; payments: number; earned: number };
type Reward = { id: string; invitee_customer_id: string; amount: number; created_at: string };
type Withdrawal = { id: string; amount: number; method: string; bank_name: string | null; destination_name: string; destination_number: string; status: string; admin_note: string | null; created_at: string; reviewed_at: string | null };
type Data = { account: Account; eligible: boolean; membership: { expires_at: string | null; creator_trial: boolean } | null; rate: number; invitees: Invite[]; rewards: Reward[]; withdrawals: Withdrawal[] };
type Tab = "ringkasan" | "undangan" | "penarikan";
type Mode = "member" | "creator";
const rupiah = (value: number) => `Rp${Number(value || 0).toLocaleString("id-ID")}`;
const date = (value: string | null) => value ? new Date(value).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";
const withdrawalStatus: Record<string, string> = { pending: "Menunggu admin", paid: "Sudah dibayar", rejected: "Ditolak · saldo kembali", cancelled: "Dibatalkan · saldo kembali" };

async function call(body: Record<string, unknown>): Promise<Data> {
  const token = localStorage.getItem("xensy_token");
  const response = await fetch("/api/public/referral", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const result = await response.json() as { ok: boolean; error?: string } & Partial<Data>;
  if (!response.ok || !result.ok) {
    const error = new Error(result.error || "Referral gagal dimuat.") as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return result as Data;
}

function ReferralPage() {
  const { ref } = Route.useSearch();
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "auth" | "error">("loading");
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("ringkasan");
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const bound = useRef(false);
  const load = useCallback(async (inviteCode = "") => {
    setError("");
    try {
      let next = await call({ action: "state" });
      if (inviteCode && !bound.current) {
        bound.current = true;
        try { next = await call({ action: "bind", code: inviteCode.toUpperCase() }); toast.success("Kode undangan berhasil terhubung permanen."); }
        catch (bindError) { toast.error(bindError instanceof Error ? bindError.message : "Kode undangan tidak dapat dipakai."); }
      }
      setData(next); setState("ready");
    } catch (loadError) {
      const status = (loadError as { status?: number }).status;
      setState(status === 401 ? "auth" : "error"); setError(loadError instanceof Error ? loadError.message : "Referral gagal dimuat.");
    }
  }, []);
  useEffect(() => { void load(ref); }, [load, ref]);

  const choose = useCallback(async (choice: Mode) => {
    setBusy(true);
    try {
      const next = await call({ action: "set_mode", mode: choice });
      setData(next);
      setPicking(false);
      setTab("ringkasan");
    } catch (chooseError) {
      toast.error(chooseError instanceof Error ? chooseError.message : "Jenis referral gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }, []);

  if (state === "loading") return <Shell><div className="flex min-h-[55vh] items-center justify-center"><div className="animate-pulse text-sm text-muted-foreground">Menyiapkan referralmu...</div></div></Shell>;
  if (state === "auth") return <Shell><CenterCard icon={<Users />} title="Masuk untuk Membuka Referral" text="Login agar undangan, komisi, dan saldo referral tersimpan aman di akunmu."><a className="x-btn-primary w-full" href={`/masuk${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`}>Masuk / Daftar <ChevronRight size={15} /></a></CenterCard></Shell>;
  if (state === "error" || !data) return <Shell><CenterCard icon={<RefreshCw />} title="Referral Belum Termuat" text={error}><button className="x-btn-primary w-full" onClick={() => { setState("loading"); void load(ref); }}>Coba Lagi</button></CenterCard></Shell>;
  if (!data.account.referral_mode || picking) return <Shell><ReferralChoice busy={busy} note={data.account.referral_mode === "member" ? "Kamu sudah menjadi Member Biasa. Memilih Kreator Preset tidak bisa dikembalikan." : ""} onChoose={(choice) => void choose(choice)} /></Shell>;
  return <Shell><ReferralDashboard initial={data} tab={tab} setTab={setTab} mode={data.account.referral_mode} onChangeMode={() => setPicking(true)} busy={busy} setBusy={setBusy} reload={async () => { const next = await call({ action: "state" }); setData(next); return next; }} /></Shell>;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="min-h-dvh bg-background text-foreground"><Toaster theme="dark" /><header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-xl"><div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3"><a href="/#profile" className="x-btn-ghost !px-3" aria-label="Kembali ke profil"><ArrowLeft size={16} /><span className="hidden sm:inline">Profil</span></a><div className="flex items-center gap-2"><img src={logoAsset.url} alt="Xensyisme" className="h-8 w-8 rounded-lg" /><span className="text-xs font-extrabold tracking-[0.16em]">XENSYISME</span></div><span className="w-[68px]" /></div></header><div className="mx-auto max-w-5xl px-4 pb-16 pt-5 sm:px-6">{children}<footer className="mt-8 text-center text-xs text-muted-foreground"><a href="/syarat-referral" className="underline underline-offset-4">Syarat & Ketentuan Referral</a><p className="mt-2">Komisi berlaku pada langganan pertama dan setiap perpanjangan yang terkonfirmasi.</p></footer></div></main>;
}
function CenterCard({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children: React.ReactNode }) {
  return <div className="referral-enter mx-auto flex min-h-[65vh] max-w-md items-center"><div className="x-card w-full space-y-4 text-center"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-secondary">{icon}</div><h1 className="text-2xl font-extrabold">{title}</h1><p className="text-sm leading-relaxed text-muted-foreground">{text}</p>{children}</div></div>;
}

function ReferralChoice({ onChoose, busy, note }: { onChoose: (mode: Mode) => void; busy: boolean; note: string }) {
  return <section className="referral-enter mx-auto max-w-2xl py-4 sm:py-10"><header className="mb-6"><p className="mb-2 text-xs font-bold text-muted-foreground">PROGRAM REFERRAL</p><h1 className="text-2xl font-extrabold sm:text-3xl">Pilih jenis referral</h1>{note && <p className="mt-2 text-xs font-bold text-muted-foreground">{note}</p>}</header><div className="grid gap-3 sm:grid-cols-2">
    <Button variant="outline" disabled={busy} onClick={() => onChoose("member")} className="referral-choice h-auto min-w-0 flex-col items-stretch whitespace-normal rounded-2xl bg-card p-5 text-left"><div className="flex items-center justify-between"><Users /><span className="text-xl font-extrabold">{rupiah(REFERRAL_MEMBER_REWARD)}</span></div><h2 className="mt-3 text-base font-bold">Member Biasa</h2><p className="text-xs leading-6 text-muted-foreground">Komisi setiap undangan membayar atau memperpanjang langganan. Tanpa pengajuan.</p><span className="mt-3 flex items-center justify-between text-xs font-bold">Lanjut sebagai Member <ChevronRight /></span></Button>
    <Button variant="outline" disabled={busy} onClick={() => onChoose("creator")} className="referral-choice h-auto min-w-0 flex-col items-stretch whitespace-normal rounded-2xl bg-card p-5 text-left"><div className="flex items-center justify-between"><BadgeCheck className="shrink-0 overflow-visible text-verified" /><span className="text-xl font-extrabold">{rupiah(REFERRAL_CREATOR_REWARD)}</span></div><h2 className="mt-3 flex items-center gap-2 text-base font-bold">Kreator Preset <BadgeCheck className="shrink-0 overflow-visible text-verified" /></h2><p className="text-xs leading-6 text-muted-foreground">Centang biru, komisi lebih besar, dan trial semua akses 7 hari setelah disetujui admin.</p><span className="mt-3 flex items-center justify-between text-xs font-bold">Lanjut sebagai Kreator <ChevronRight /></span></Button>
  </div></section>;
}

function ReferralDashboard({ initial, tab, setTab, mode, onChangeMode, busy, setBusy, reload }: { initial: Data; tab: Tab; setTab: (tab: Tab) => void; mode: Mode; onChangeMode: () => void; busy: boolean; setBusy: (busy: boolean) => void; reload: () => Promise<Data> }) {
  const [data, setData] = useState(initial);
  const [showWithdraw, setShowWithdraw] = useState(false);
  useEffect(() => setData(initial), [initial]);
  const inviteCode = data.account.code;
  async function copyCode() { try { await navigator.clipboard.writeText(inviteCode); toast.success("Kode referral disalin."); } catch { toast.error("Gagal menyalin. Tekan lama kode untuk menyalin."); } }
  async function share() { if (navigator.share) { try { await navigator.share({ title: "Kode Referral Xensyisme", text: `Daftar di Xensyisme pakai kode undanganku: ${inviteCode} dan langsung dapat Saldo Xensyisme ${rupiah(REFERRAL_SIGNUP_BONUS)}!` }); return; } catch (error) { if ((error as Error).name === "AbortError") return; } } await copyCode(); }
  async function refresh(message?: string) { const next = await reload(); setData(next); if (message) toast.success(message); }
  const pending = data.withdrawals.find((row) => row.status === "pending");
  return <div className="space-y-5"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm font-bold">{mode === "creator" ? "Kreator Preset" : "Member Biasa"}{mode === "creator" && <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-bold text-muted-foreground">tidak dapat diubah</span>}</span>{mode === "member" && <Button variant="outline" size="sm" onClick={onChangeMode}><ArrowLeft /> Ganti Jenis</Button>}</div>
    <section className="referral-enter relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-glow)] sm:p-7">
      <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground"><Users size={16} /> PROGRAM REFERRAL {data.account.creator_status === "approved" && <span className="inline-flex items-center gap-1 text-verified"><BadgeCheck size={15} className="shrink-0 overflow-visible" /> Kreator Terverifikasi</span>}</div><h1 className="max-w-xl text-3xl font-extrabold tracking-tight sm:text-4xl">Ajak teman,<br /><span className="x-metal-text">dapatkan komisi.</span></h1><p className="mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">Setiap pembayaran langganan orang yang kamu undang menghasilkan {rupiah(data.rate)} untukmu.</p></div><div className="grid grid-cols-2 gap-2 sm:w-64"><div className="rounded-2xl border border-border bg-background p-3"><p className="text-[10px] uppercase text-muted-foreground">Saldo referral</p><p className="mt-1 text-lg font-extrabold">{rupiah(data.account.available_balance)}</p></div><div className="rounded-2xl border border-border bg-background p-3"><p className="text-[10px] uppercase text-muted-foreground">Total komisi</p><p className="mt-1 text-lg font-extrabold">{rupiah(data.account.total_earned)}</p></div></div></div>
    </section>
    <nav aria-label="Menu referral" className="grid grid-cols-3 rounded-2xl border border-border bg-card p-1">{(["ringkasan", "undangan", "penarikan"] as Tab[]).map((item) => <button key={item} onClick={() => setTab(item)} className={`rounded-xl px-2 py-2.5 text-xs font-bold capitalize transition-all ${tab === item ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:bg-accent"}`}>{item}</button>)}</nav>
    {tab === "ringkasan" && <div className="referral-enter space-y-5">
      <section className="x-card space-y-4"><div className="flex items-center justify-between"><div><h2 className="font-bold">Kode referralmu</h2><p className="text-xs text-muted-foreground">Temanmu masukkan kode ini di menu Daftar untuk langsung dapat Saldo Xensyisme {rupiah(REFERRAL_SIGNUP_BONUS)}.</p></div><Gift className="text-muted-foreground" /></div><div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-3.5"><input aria-label="Kode referral" readOnly value={inviteCode} className="min-w-0 flex-1 bg-transparent text-center font-mono text-xl font-extrabold tracking-[0.22em] outline-none" onFocus={(event) => event.target.select()} /></div><div className="grid grid-cols-2 gap-2"><button className="x-btn-primary" onClick={() => void copyCode()}><Copy size={15} /> Salin Kode</button><button className="x-btn-ghost" onClick={() => void share()}><Share2 size={15} /> Bagikan Kode</button></div></section>
      {mode === "creator" && <CreatorPanel account={data.account} busy={busy} setBusy={setBusy} onDone={async () => { await refresh("Pengajuan terkirim. Admin akan meninjau dalam 1x24 jam atau lebih cepat."); }} />}
      <section className="grid grid-cols-3 gap-2">{[{ label: "Orang diundang", value: String(data.invitees.length) }, { label: "Pembayaran", value: String(data.rewards.length) }, { label: "Sudah ditarik", value: rupiah(data.account.total_withdrawn) }].map((item) => <div key={item.label} className="x-card !p-3 text-center"><p className="truncate text-lg font-extrabold">{item.value}</p><p className="mt-1 text-[10px] text-muted-foreground">{item.label}</p></div>)}</section>
    </div>}
    {tab === "undangan" && <section className="referral-enter space-y-3"><div className="flex items-center justify-between"><div><h2 className="font-bold">Jaringan undangan</h2><p className="text-xs text-muted-foreground">Komisi masuk setelah langganan mereka terkonfirmasi.</p></div><button className="x-btn-ghost !px-3" onClick={() => void refresh("Data diperbarui.")}><RefreshCw size={14} /></button></div>{!data.invitees.length && <EmptyState icon={<Users />} title="Belum ada undangan" text="Salin kode di Ringkasan lalu bagikan ke temanmu untuk dimasukkan saat daftar." />}{data.invitees.map((invite) => <article key={invite.id} className="x-card flex items-center justify-between gap-3"><div><h3 className="text-sm font-bold">{invite.name}</h3><p className="text-[11px] text-muted-foreground">Terhubung {date(invite.joined_at)} · {invite.payments} pembayaran</p></div><p className="shrink-0 text-sm font-extrabold">+{rupiah(invite.earned)}</p></article>)}</section>}
    {tab === "penarikan" && <section className="referral-enter space-y-4"><div className="x-card flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs text-muted-foreground">Saldo dapat ditarik</p><h2 className="mt-1 text-3xl font-extrabold">{rupiah(data.account.available_balance)}</h2><p className="mt-1 text-[11px] text-muted-foreground">Minimal {rupiah(REFERRAL_MIN_WITHDRAWAL)} · diproses manual oleh admin.</p></div><button disabled={Boolean(pending)} className="x-btn-primary" onClick={() => setShowWithdraw(true)}><Banknote size={16} />{pending ? "Penarikan Diproses" : "Tarik Saldo"}</button></div>{showWithdraw && <WithdrawForm available={data.account.available_balance} busy={busy} setBusy={setBusy} onClose={() => setShowWithdraw(false)} onDone={async () => { setShowWithdraw(false); await refresh("Penarikan diajukan dan saldo sudah dikunci."); }} />}<div className="space-y-3"><h3 className="text-sm font-bold">Riwayat penarikan</h3>{!data.withdrawals.length && <EmptyState icon={<WalletCards />} title="Belum ada penarikan" text="Kumpulkan minimal Rp10.000 dari komisi referral." />}{data.withdrawals.map((row) => <article key={row.id} className="x-card space-y-3"><div className="flex items-start justify-between gap-3"><div><h4 className="font-bold">{rupiah(row.amount)}</h4><p className="text-xs text-muted-foreground">{row.bank_name || row.method.toUpperCase()} · {row.destination_name} · {row.destination_number}</p><p className="mt-1 text-[11px] text-muted-foreground">{date(row.created_at)}</p></div><span className="x-pill border-border bg-secondary text-muted-foreground">{withdrawalStatus[row.status] || row.status}</span></div>{row.admin_note && <p className="text-xs text-muted-foreground">Catatan admin: {row.admin_note}</p>}{row.status === "pending" && <button className="x-btn-ghost w-full" disabled={busy} onClick={async () => { if (!window.confirm("Batalkan penarikan dan kembalikan saldo referral?")) return; setBusy(true); try { await call({ action: "cancel_withdrawal", withdrawal_id: row.id }); await refresh("Penarikan dibatalkan dan saldo dikembalikan."); } catch (error) { toast.error(error instanceof Error ? error.message : "Gagal membatalkan."); } finally { setBusy(false); } }}><X size={14} /> Batalkan Pengajuan</button>}</article>)}</div></section>}
  </div>;
}

function CreatorPanel({ account, busy, setBusy, onDone }: { account: Account; busy: boolean; setBusy: (value: boolean) => void; onDone: () => Promise<void> }) {
  const [form, setForm] = useState({ full_name: account.full_name || "", tiktok_name: account.tiktok_name || "", tiktok_url: account.tiktok_url || "", instagram_url: account.instagram_url || "", youtube_url: account.youtube_url || "" });
  const set = (key: keyof typeof form, value: string) => setForm((old) => ({ ...old, [key]: value }));
  if (account.creator_status === "approved") return <section className="referral-enter x-card space-y-3"><h2 className="flex items-center gap-2 font-bold"><BadgeCheck className="shrink-0 overflow-visible text-verified" /> Kreator Preset Terverifikasi</h2><p className="text-sm text-muted-foreground">Komisi setiap pembayaran undanganmu sekarang Rp2.000. Badge centang biru aktif di profil.</p><div className="rounded-xl border border-border bg-background p-3 text-xs"><p>Nama: <b>{account.full_name}</b></p><p className="mt-1">TikTok: <b>{account.tiktok_name}</b></p><p className="mt-1">Trial pertama diberikan: {date(account.creator_trial_granted_at)}</p></div></section>;
  if (account.creator_status === "pending") return <section className="referral-enter x-card space-y-3"><div className="flex items-center gap-3"><div className="referral-wait flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary"><RefreshCw size={19} /></div><div><h2 className="font-bold">Pengajuan sedang diproses</h2><p className="text-xs text-muted-foreground">Tunggu persetujuan admin 1x24 jam atau bisa lebih cepat.</p></div></div><div className="rounded-xl bg-background p-3 text-xs text-muted-foreground">Dikirim {date(account.creator_submitted_at)} · TikTok {account.tiktok_name}</div></section>;
  async function submit(event: React.FormEvent) { event.preventDefault(); setBusy(true); try { await call({ action: "apply_creator", ...form }); await onDone(); } catch (error) { toast.error(error instanceof Error ? error.message : "Pengajuan gagal dikirim."); } finally { setBusy(false); } }
  return <form onSubmit={(event) => void submit(event)} className="referral-enter x-card space-y-4"><div><h2 className="font-bold">Pengajuan Kreator Preset</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">Isi data asli. Admin meninjau maksimal 1x24 jam atau lebih cepat. Setelah disetujui kamu mendapat centang biru, komisi Rp2.000, dan satu trial semua akses 7 hari.</p></div>{account.creator_status === "rejected" && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">Pengajuan sebelumnya ditolak{account.creator_review_note ? `: ${account.creator_review_note}` : "."} Perbaiki data lalu kirim ulang.</div>}<div className="grid gap-3 sm:grid-cols-2"><label><span className="x-label">Nama lengkap / nama kreator</span><input required minLength={2} maxLength={80} className="x-input" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} placeholder="Nama kamu" /></label><label><span className="x-label">Nama TikTok</span><input required minLength={2} maxLength={80} className="x-input" value={form.tiktok_name} onChange={(e) => set("tiktok_name", e.target.value)} placeholder="@namatiktok" /></label></div><label><span className="x-label">Link TikTok (wajib)</span><div className="relative"><Link2 className="absolute left-3 top-3 text-muted-foreground" size={15} /><input required type="url" pattern="https://.*" className="x-input !pl-9" value={form.tiktok_url} onChange={(e) => set("tiktok_url", e.target.value)} placeholder="https://www.tiktok.com/@namakamu" /></div></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="x-label">Instagram (opsional)</span><div className="relative"><Instagram className="absolute left-3 top-3 text-muted-foreground" size={15} /><input type="url" className="x-input !pl-9" value={form.instagram_url} onChange={(e) => set("instagram_url", e.target.value)} placeholder="https://instagram.com/..." /></div></label><label><span className="x-label">YouTube (opsional)</span><div className="relative"><Youtube className="absolute left-3 top-3 text-muted-foreground" size={15} /><input type="url" className="x-input !pl-9" value={form.youtube_url} onChange={(e) => set("youtube_url", e.target.value)} placeholder="https://youtube.com/@..." /></div></label></div><button disabled={busy} className="x-btn-primary w-full"><ShieldCheck size={16} />{busy ? "Mengirim..." : "Kirim untuk Ditinjau Admin"}</button></form>;
}

function WithdrawForm({ available, busy, setBusy, onClose, onDone }: { available: number; busy: boolean; setBusy: (value: boolean) => void; onClose: () => void; onDone: () => Promise<void> }) {
  const [form, setForm] = useState({ amount: String(Math.min(available, REFERRAL_MIN_WITHDRAWAL)), method: "dana", bank_name: "", destination_name: "", destination_number: "" });
  const set = (key: keyof typeof form, value: string) => setForm((old) => ({ ...old, [key]: value }));
  async function submit(event: React.FormEvent) { event.preventDefault(); setBusy(true); try { await call({ action: "withdraw", ...form, amount: Number(form.amount) }); await onDone(); } catch (error) { toast.error(error instanceof Error ? error.message : "Penarikan gagal diajukan."); } finally { setBusy(false); } }
  return <form onSubmit={(event) => void submit(event)} className="referral-enter x-card space-y-4"><div className="flex items-start justify-between"><div><h3 className="font-bold">Form penarikan saldo</h3><p className="text-xs text-muted-foreground">Pastikan nama dan nomor tujuan sudah benar.</p></div><button type="button" onClick={onClose} className="x-btn-ghost !p-2" aria-label="Tutup form"><X size={15} /></button></div><label><span className="x-label">Nominal (minimal Rp10.000)</span><input required type="number" min={REFERRAL_MIN_WITHDRAWAL} max={available} step={1000} className="x-input" value={form.amount} onChange={(e) => set("amount", e.target.value)} /></label><div className="grid gap-3 sm:grid-cols-2"><label><span className="x-label">Metode</span><select className="x-input" value={form.method} onChange={(e) => set("method", e.target.value)}><option value="dana">DANA</option><option value="gopay">GoPay</option><option value="ovo">OVO</option><option value="shopeepay">ShopeePay</option><option value="bank">Transfer Bank</option></select></label>{form.method === "bank" && <label><span className="x-label">Nama bank</span><input required maxLength={50} className="x-input" value={form.bank_name} onChange={(e) => set("bank_name", e.target.value)} placeholder="BCA / BRI / Mandiri" /></label>}</div><label><span className="x-label">Nama pemilik tujuan</span><input required minLength={2} maxLength={80} className="x-input" value={form.destination_name} onChange={(e) => set("destination_name", e.target.value)} /></label><label><span className="x-label">{form.method === "bank" ? "Nomor rekening" : "Nomor HP e-wallet"}</span><input required inputMode="numeric" pattern="[0-9+ -]{6,30}" className="x-input" value={form.destination_number} onChange={(e) => set("destination_number", e.target.value)} /></label><button disabled={busy || available < REFERRAL_MIN_WITHDRAWAL} className="x-btn-primary w-full"><Banknote size={16} />{busy ? "Memproses..." : "Ajukan Penarikan"}</button></form>;
}
function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center"><div className="mx-auto mb-3 w-fit text-muted-foreground">{icon}</div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{text}</p></div>; }
