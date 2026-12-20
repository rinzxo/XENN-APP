import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgeCheck, Clock3, RefreshCw, WalletCards } from "lucide-react";
import { getReferralAdmin, reviewReferralCreator, reviewReferralWithdrawal } from "@/lib/referral-admin.functions";
import { Empty, errMsg, fmt, Loading, PageHeader, rupiah, Spin } from "./kit";

type Customer = { display_name: string; email: string | null } | null;
type Application = { customer_id: string; creator_status: string; full_name: string | null; tiktok_name: string | null; tiktok_url: string | null; instagram_url: string | null; youtube_url: string | null; creator_submitted_at: string | null; creator_reviewed_at: string | null; creator_review_note: string | null; customer: Customer };
type Withdrawal = { id: string; amount: number; method: string; bank_name: string | null; destination_name: string; destination_number: string; status: string; created_at: string; admin_note: string | null; customer: Customer };
type Data = { applications: Application[]; withdrawals: Withdrawal[] };
const statusLabel: Record<string, string> = { pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak", paid: "Sudah Dibayar", cancelled: "Dibatalkan" };

export function ReferralAdmin() {
  const loadFn = useServerFn(getReferralAdmin);
  const creatorFn = useServerFn(reviewReferralCreator);
  const withdrawalFn = useServerFn(reviewReferralWithdrawal);
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"creators" | "withdrawals" | "history">("creators");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => { setLoading(true); try { setData(await loadFn()); } catch (error) { toast.error(errMsg(error)); } finally { setLoading(false); } }, [loadFn]);
  useEffect(() => { void load(); }, [load]);
  async function creator(customerId: string, approve: boolean) {
    const prompted = !approve ? window.prompt("Alasan penolakan (opsional):") : "";
    if (prompted === null) return;
    const note = prompted;
    if (!window.confirm(approve ? "Setujui kreator, beri centang biru, dan trial semua akses 7 hari?" : "Tolak pengajuan kreator ini?")) return;
    setBusy(customerId);
    try { await creatorFn({ data: { customer_id: customerId, approve, note } }); toast.success(approve ? "Kreator disetujui dan trial 7 hari aktif." : "Pengajuan ditolak."); await load(); }
    catch (error) { toast.error(errMsg(error)); } finally { setBusy(""); }
  }
  async function withdrawal(id: string, status: "paid" | "rejected") {
    const prompted = status === "rejected" ? window.prompt("Alasan penolakan (opsional):") : "";
    if (prompted === null) return;
    const note = prompted;
    if (!window.confirm(status === "paid" ? "Pastikan dana sudah dikirim. Tandai penarikan ini sebagai dibayar?" : "Tolak dan kembalikan saldo referral pelanggan?")) return;
    setBusy(id);
    try { await withdrawalFn({ data: { withdrawal_id: id, status, note } }); toast.success(status === "paid" ? "Penarikan ditandai sudah dibayar." : "Penarikan ditolak dan saldo dikembalikan."); await load(); }
    catch (error) { toast.error(errMsg(error)); } finally { setBusy(""); }
  }
  const applications = data?.applications ?? [];
  const withdrawals = data?.withdrawals ?? [];
  const pendingCreators = applications.filter((row) => row.creator_status === "pending");
  const pendingWithdrawals = withdrawals.filter((row) => row.status === "pending");
  return <section>
    <PageHeader title="Referral & Kreator" desc="Setujui Kreator Preset, trial 7 hari, dan proses penarikan saldo referral." action={<button className="x-btn-ghost" disabled={loading} onClick={() => void load()}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> {loading ? "Memuat..." : "Muat ulang"}</button>} />
    <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-1">
      {([{ id: "creators", label: `Kreator (${pendingCreators.length})` }, { id: "withdrawals", label: `Penarikan (${pendingWithdrawals.length})` }, { id: "history", label: "Riwayat" }] as const).map((item) => <button key={item.id} onClick={() => setTab(item.id)} className={`rounded-xl px-2 py-2 text-xs font-bold transition ${tab === item.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{item.label}</button>)}
    </div>
    {!data ? <Loading /> : tab === "creators" ? <div className="space-y-3">
      {!pendingCreators.length && <Empty text="Tidak ada pengajuan kreator yang menunggu." />}
      {pendingCreators.map((row) => <article key={row.customer_id} className="x-card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="flex items-center gap-2 font-bold"><BadgeCheck size={17} /> {row.full_name}</h3><p className="text-xs text-muted-foreground">{row.customer?.display_name} · {row.customer?.email || "Tanpa email"}</p></div><span className="text-xs text-muted-foreground"><Clock3 className="mr-1 inline" size={13} />{fmt(row.creator_submitted_at)}</span></div>
        <div className="grid gap-2 text-xs sm:grid-cols-2"><p>TikTok: <a className="underline" href={row.tiktok_url ?? undefined} target="_blank" rel="noreferrer">{row.tiktok_name}</a></p>{row.instagram_url && <a className="underline" href={row.instagram_url} target="_blank" rel="noreferrer">Buka Instagram</a>}{row.youtube_url && <a className="underline" href={row.youtube_url} target="_blank" rel="noreferrer">Buka YouTube</a>}</div>
        <div className="flex flex-wrap gap-2"><button disabled={busy === row.customer_id} className="x-btn-primary" onClick={() => void creator(row.customer_id, true)}>{busy === row.customer_id ? <><Spin /> Memproses...</> : "Setujui + Trial 7 Hari"}</button><button disabled={busy === row.customer_id} className="x-btn-danger" onClick={() => void creator(row.customer_id, false)}>{busy === row.customer_id ? <><Spin /> Memproses...</> : "Tolak"}</button></div>
      </article>)}
    </div> : tab === "withdrawals" ? <div className="space-y-3">
      {!pendingWithdrawals.length && <Empty text="Tidak ada penarikan yang menunggu." />}
      {pendingWithdrawals.map((row) => <article key={row.id} className="x-card space-y-3"><div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">{rupiah(row.amount)}</h3><p className="text-xs text-muted-foreground">{row.customer?.display_name} · {fmt(row.created_at)}</p></div><WalletCards /></div><div className="rounded-xl bg-background p-3 text-xs"><p className="uppercase text-muted-foreground">{row.method} {row.bank_name ? `· ${row.bank_name}` : ""}</p><p className="mt-1 font-bold">{row.destination_name}</p><p className="select-all break-all">{row.destination_number}</p></div><div className="flex gap-2"><button disabled={busy === row.id} className="x-btn-primary" onClick={() => void withdrawal(row.id, "paid")}>{busy === row.id ? <><Spin /> Memproses...</> : "Sudah Dibayar"}</button><button disabled={busy === row.id} className="x-btn-danger" onClick={() => void withdrawal(row.id, "rejected")}>{busy === row.id ? <><Spin /> Memproses...</> : "Tolak & Refund"}</button></div></article>)}
    </div> : <div className="space-y-3">
      {[...applications.filter((row) => row.creator_status !== "pending").map((row) => ({ id: row.customer_id, title: row.full_name || "Kreator", subtitle: `Pengajuan ${statusLabel[row.creator_status] || row.creator_status}`, at: row.creator_reviewed_at, note: row.creator_review_note })), ...withdrawals.filter((row) => row.status !== "pending").map((row) => ({ id: row.id, title: rupiah(row.amount), subtitle: `Penarikan ${statusLabel[row.status] || row.status} · ${row.customer?.display_name || "Pelanggan"}`, at: row.created_at, note: row.admin_note }))].sort((a, b) => Date.parse(b.at || "") - Date.parse(a.at || "")).map((row) => <article key={row.id} className="x-card"><h3 className="text-sm font-bold">{row.title}</h3><p className="text-xs text-muted-foreground">{row.subtitle} · {fmt(row.at)}</p>{row.note && <p className="mt-2 text-xs">Catatan: {row.note}</p>}</article>)}
      {!applications.some((row) => row.creator_status !== "pending") && !withdrawals.some((row) => row.status !== "pending") && <Empty text="Belum ada riwayat moderasi atau penarikan." />}
    </div>}
  </section>;
}
