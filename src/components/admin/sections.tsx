import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as A from "@/lib/admin.functions";
import { featureNames, featureSchema, type Feature } from "@/lib/feature-rules";
import { parseBulkStockCookies, parseBulkStockLinks, stockLinkSchema } from "@/lib/stock-rules";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { copy, Empty, errMsg, fmt, ImageInput, Loading, Modal, PageHeader, Pill, rupiah, Spin, statusPill } from "./kit";

function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      setData(await fn());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, reload: load };
}

function ErrorBox({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
      <span>{msg}</span>
      {onRetry && <button type="button" onClick={onRetry} className="x-btn-ghost">Coba Lagi</button>}
    </div>
  );
}

async function run<T>(p: Promise<T>, ok?: string) {
  try {
    const r = await p;
    if (ok) toast.success(ok);
    return r;
  } catch (e) {
    toast.error(errMsg(e));
    return null;
  }
}

type Product = Awaited<ReturnType<typeof A.listProducts>>[number];

function useProducts() {
  const f = useServerFn(A.listProducts);
  return useLoad(() => f(), []);
}

function ProductSelect({ products, value, onChange }: { products: Product[]; value: string; onChange: (v: string) => void }) {
  return (
    <select className="x-input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— Pilih aplikasi —</option>
      {products.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} · {p.duration_label} ({p.stock.available} stok)
        </option>
      ))}
    </select>
  );
}

// ================= OVERVIEW =================
export function Overview() {
  const f = useServerFn(A.getOverview);
  const [range, setRange] = useState("7");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const period = useMemo(() => {
    const to = new Date();
    if (range === "custom" && custom.from && custom.to)
      return { from: new Date(custom.from).toISOString(), to: new Date(custom.to + "T23:59:59").toISOString() };
    const from = new Date();
    if (range === "today") from.setHours(0, 0, 0, 0);
    else from.setDate(from.getDate() - Number(range === "custom" ? 30 : range));
    return { from: from.toISOString(), to: to.toISOString() };
  }, [range, custom]);
  const { data, error, reload } = useLoad(() => f({ data: period }), [period.from, period.to]);
  useEffect(() => {
    const t = setInterval(reload, 30000);
    return () => clearInterval(t);
  }, [reload]);
  const s = data?.stats;
  const cards: [string, string | number][] = s
    ? [
        ["Total Customer", s.customers], ["Customer Pernah Beli", s.buyers], ["Reseller Aktif", s.resellers],
        ["Trial Dibuat", s.codes], ["Trial Diklaim", s.codesUsed], ["User Trial Aktif", s.codesUnused],
        ["Katalog Aplikasi", s.products], ["Stok Tersedia", s.stockAvail], ["Stok Terjual", s.stockSold],
        ["Transaksi Berhasil", s.paid], ["Transaksi Pending", s.pending], ["Gagal / Kedaluwarsa", s.failed],
        ["Pendapatan", rupiah(s.revenue)],
      ]
    : [];
  return (
    <div>
      <PageHeader
        title="Overview"
        desc="Ringkasan data aktual, diperbarui otomatis tiap 30 detik."
        action={
          <div className="flex flex-wrap gap-2">
            {[["today", "Hari ini"], ["7", "7 Hari"], ["30", "30 Hari"], ["custom", "Custom"]].map(([v, l]) => (
              <button key={v} onClick={() => setRange(v!)} className={range === v ? "x-btn-primary" : "x-btn-ghost"}>{l}</button>
            ))}
          </div>
        }
      />
      {range === "custom" && (
        <div className="mb-4 flex gap-2">
          <input type="date" className="x-input" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
          <input type="date" className="x-input" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
        </div>
      )}
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data ? null : (
        <div className="space-y-5">
          {!data.qrisConfigured && <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">Integrasi QRIS belum dikonfigurasi. Customer belum bisa membayar sampai Kasera tersambung.</div>}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
            {cards.map(([l, v]) => (
              <div key={l} className="x-card !p-4">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{l}</div>
                <div className="mt-1 text-lg font-extrabold">{v}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="x-card">
              <h3 className="mb-3 text-sm font-bold">Transaksi per Hari</h3>
              <div className="h-52">
                {data.series.length ? (
                  <ResponsiveContainer><BarChart data={data.series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="date" fontSize={10} stroke="var(--muted-foreground)" /><YAxis fontSize={10} stroke="var(--muted-foreground)" allowDecimals={false} /><Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} /><Bar dataKey="transaksi" fill="var(--chart-1)" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
                ) : <Empty text="Belum ada transaksi pada periode ini." />}
              </div>
            </div>
            <div className="x-card">
              <h3 className="mb-3 text-sm font-bold">Pendapatan per Hari</h3>
              <div className="h-52">
                {data.series.length ? (
                  <ResponsiveContainer><AreaChart data={data.series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="date" fontSize={10} stroke="var(--muted-foreground)" /><YAxis fontSize={10} stroke="var(--muted-foreground)" /><Tooltip formatter={(v: number) => rupiah(v)} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} /><Area dataKey="pendapatan" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.15} /></AreaChart></ResponsiveContainer>
                ) : <Empty text="Belum ada pendapatan pada periode ini." />}
              </div>
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="x-card">
              <h3 className="mb-3 text-sm font-bold">Transaksi Terbaru</h3>
              {data.recent.length ? data.recent.map((o) => (
                <div key={o.id} className="flex items-center justify-between border-b border-border/60 py-2 text-xs last:border-0">
                  <div><div className="font-semibold">{o.product_name_snapshot}</div><div className="font-mono text-[10px] text-muted-foreground">{o.order_code} · {fmt(o.created_at)}</div></div>
                  <div className="text-right"><div className="font-bold">{rupiah(o.provider_amount ?? o.price_snapshot)}</div>{statusPill(o.payment_status)}</div>
                </div>
              )) : <Empty text="Belum ada transaksi." />}
            </div>
            <div className="space-y-4">
              <div className="x-card">
                <h3 className="mb-3 text-sm font-bold">Stok Hampir Habis</h3>
                {data.lowStock.length ? data.lowStock.map((p) => (
                  <div key={p.id} className="flex justify-between py-1.5 text-xs"><span>{p.name} · {p.duration_label}</span><Pill t={p.available === 0 ? "red" : "amber"}>{p.available} stok</Pill></div>
                )) : <p className="text-xs text-muted-foreground">Semua stok aman.</p>}
              </div>
              <div className="x-card">
                <h3 className="mb-3 text-sm font-bold">Aktivitas Admin Terbaru</h3>
                {data.logs.length ? data.logs.map((l) => (
                  <div key={l.id} className="py-1.5 text-xs"><span className="font-semibold">{l.action}</span> <span className="text-muted-foreground">· {l.admin_email} · {fmt(l.created_at)}</span></div>
                )) : <p className="text-xs text-muted-foreground">Belum ada aktivitas.</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ================= CATALOG =================
const emptyProduct = { name: "", description: "", package_label: "", duration_label: "", logo_url: "", accent_color: "#FFFFFF", price: 0, is_active: true, display_order: 0 };

export function Catalog() {
  const { data, error, reload } = useProducts();
  const save = useServerFn(A.saveProduct);
  const del = useServerFn(A.deleteProduct);
  const [form, setForm] = useState<(typeof emptyProduct & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (form.price < 0 || Number.isNaN(form.price)) { toast.error("Harga tidak boleh negatif."); return; }
    setBusy(true);
    const r = await run(save({ data: form }), "Katalog berhasil disimpan");
    setBusy(false);
    if (r) { setForm(null); reload(); }
  };
  return (
    <div>
      <PageHeader title="Katalog Aplikasi" desc="Katalog aktif langsung tampil di halaman customer." action={<button className="x-btn-primary" onClick={() => setForm({ ...emptyProduct })}>+ Tambah Katalog</button>} />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Katalog belum tersedia. Tekan Tambah Katalog untuk mulai." />) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <div key={p.id} className="x-card space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background p-1.5">
                  {p.logo_url ? <img src={p.logo_url} alt={p.name} className="h-full w-full object-contain" /> : <span className="font-bold">{p.name[0]}</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">{p.package_label || "-"} · {p.duration_label}</div>
                </div>
                {p.is_active ? <Pill t="green">AKTIF</Pill> : <Pill t="gray">NONAKTIF</Pill>}
              </div>
              <p className="line-clamp-2 text-[11px] text-muted-foreground">{p.description || "Tanpa deskripsi"}</p>
              <div className="flex justify-between text-xs"><span className="font-bold">{p.price === 0 ? "GRATIS (Auto Create)" : rupiah(p.price)}</span><span className="text-muted-foreground">{p.stock.available} stok tersedia</span></div>
              <div className="text-[10px] text-muted-foreground">Dibuat {fmt(p.created_at)}</div>
              <div className="flex gap-2">
                <button className="x-btn-ghost flex-1" onClick={() => setForm({ id: p.id, name: p.name, description: p.description, package_label: p.package_label, duration_label: p.duration_label, logo_url: p.logo_url, accent_color: p.accent_color, price: p.price, is_active: p.is_active, display_order: p.display_order })}>Edit</button>
                <button className="x-btn-danger" disabled={busyId === p.id} onClick={async () => {
                  if (!confirm(`Hapus katalog ${p.name}? Jika sudah pernah dipakai, katalog akan diarsipkan agar riwayat tetap aman.`)) return;
                  setBusyId(p.id);
                  const r = await run(del({ data: { id: p.id } }));
                  setBusyId(null);
                  if (r) { toast.success(r.archived ? "Katalog diarsipkan" : "Katalog dihapus"); reload(); }
                }}>{busyId === p.id ? <><Spin /> Menghapus...</> : "Hapus"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit Katalog" : "Tambah Katalog"}>
        {form && (
          <form onSubmit={submit} className="space-y-3">
            <div><label className="x-label">Logo / Gambar Aplikasi</label><ImageInput folder="logos" value={form.logo_url} onChange={(v) => setForm({ ...form, logo_url: v })} /></div>
            <div><label className="x-label">Nama Aplikasi</label><input required className="x-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Spotify" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="x-label">Durasi</label><input required className="x-input" value={form.duration_label} onChange={(e) => setForm({ ...form, duration_label: e.target.value })} placeholder="1 Hari" /></div>
              <div><label className="x-label">Paket (opsional)</label><input className="x-input" value={form.package_label} onChange={(e) => setForm({ ...form, package_label: e.target.value })} placeholder="1 Month Private" /></div>
            </div>
            <div><label className="x-label">Deskripsi</label><textarea className="x-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2"><label className="x-label">Harga (Rp, isi 0 untuk Gratis / Auto Create)</label><input required type="number" min={0} className="x-input" value={form.price} onChange={(e) => setForm({ ...form, price: Math.max(0, Math.round(Number(e.target.value) || 0)) })} /></div>
              <div><label className="x-label">Warna Aksen</label><input type="color" className="x-input h-[38px] p-1" value={form.accent_color} onChange={(e) => setForm({ ...form, accent_color: e.target.value.toUpperCase() })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="x-label">Status</label><select className="x-input" value={form.is_active ? "1" : "0"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "1" })}><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>
              <div><label className="x-label">Urutan</label><input type="number" className="x-input" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) || 0 })} /></div>
            </div>
            <p className="text-[11px] text-muted-foreground">Stok belum otomatis tersedia — isi stok lewat menu Stok Aplikasi.</p>
            <button disabled={busy} className="x-btn-primary w-full">{busy ? <><Spin /> Menyimpan...</> : "Simpan Katalog"}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ================= ADD STOCK =================
export function StockAdd() {
  const { data: products, error, reload } = useProducts();
  const add = useServerFn(A.addStock);
  const [pid, setPid] = useState("");
  const [type, setType] = useState<"email_password" | "cookies" | "link">("email_password");
  const [bulk, setBulk] = useState(false);
  const [one, setOne] = useState({ email: "", password: "", cookies: "", link: "", label: "", notes: "" });
  const [bulkText, setBulkText] = useState("");
  const [bulkLinkText, setBulkLinkText] = useState("");
  const [bulkCookiesText, setBulkCookiesText] = useState("");
  const [busy, setBusy] = useState(false);
  const p = products?.find((x) => x.id === pid);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pid) { toast.error("Pilih katalog aplikasi dulu."); return; }
    let items: { email?: string; password?: string; cookies?: string; link?: string; label?: string; notes?: string }[];
    if (!bulk) items = [one];
    else if (type === "cookies") {
      items = parseBulkStockCookies(bulkCookiesText).map((cookies) => ({ cookies }));
    } else if (type === "link") {
      items = parseBulkStockLinks(bulkLinkText).map((link) => ({ link }));
      const bad = items.filter((x) => !stockLinkSchema.safeParse(x.link).success);
      if (bad.length) { toast.error(`${bad.length} baris bukan link HTTPS yang valid.`); return; }
    } else {
      items = bulkText.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const i = l.indexOf("|");
        return { email: i > 0 ? l.slice(0, i).trim() : l, password: i > 0 ? l.slice(i + 1) : "" };
      });
      const bad = items.filter((x) => !x.email || !x.password);
      if (bad.length) { toast.error(`${bad.length} baris salah format. Pakai email|password per baris.`); return; }
    }
    if (items.length > 1000) { toast.error("Maksimal 1.000 stok sekali simpan."); return; }
    if (!items.length) { toast.error("Data stok kosong."); return; }
    setBusy(true);
    const r = await run(add({ data: { product_id: pid, type, items } }));
    setBusy(false);
    if (r) {
      toast.success(`${r.added} stok berhasil ditambahkan`);
      setOne({ email: "", password: "", cookies: "", link: "", label: "", notes: "" });
      setBulkText("");
      setBulkLinkText("");
      setBulkCookiesText("");
      reload();
    }
  };
  return (
    <div>
      <PageHeader title="Stok Aplikasi" desc="Isi stok manual. Data sensitif dienkripsi di server." />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!products && !error ? <Loading /> : !products?.length ? (!error && <Empty text="Buat katalog aplikasi terlebih dahulu." />) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <form onSubmit={submit} className="x-card space-y-4">
            <div><label className="x-label">1. Pilih Katalog</label><ProductSelect products={products} value={pid} onChange={setPid} /></div>
            {p && <div className="rounded-xl border border-border bg-background p-3 text-xs"><b>{p.name}</b> · {p.duration_label} — {p.stock.available} tersedia ({p.stock.email} Email, {p.stock.cookies} Cookies, {p.stock.link} Link)</div>}
            <div>
              <label className="x-label">2. Tipe Data Stok</label>
              <div className="grid grid-cols-3 gap-2">
                <button type="button" onClick={() => setType("email_password")} className={type === "email_password" ? "x-btn-primary" : "x-btn-ghost"}>A. Email & Password</button>
                <button type="button" onClick={() => setType("cookies")} className={type === "cookies" ? "x-btn-primary" : "x-btn-ghost"}>B. Cookies</button>
                <button type="button" onClick={() => setType("link")} className={type === "link" ? "x-btn-primary" : "x-btn-ghost"}>C. Link</button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setBulk(false)} className={!bulk ? "x-btn-primary" : "x-btn-ghost"}>Satu Stok</button>
              <button type="button" onClick={() => setBulk(true)} className={bulk ? "x-btn-primary" : "x-btn-ghost"}>Bulk (banyak sekaligus)</button>
            </div>
            {bulk && type === "cookies" ? (
              <div>
                <label className="x-label">Bulk Cookies — 1 cookie per baris, atau pisahkan blok multi-baris dengan baris --- (maksimal 1.000)</label>
                <textarea required className="x-input font-mono" rows={12} value={bulkCookiesText} onChange={(e) => setBulkCookiesText(e.target.value)} placeholder={"cookie_akun_1=abc; session=xyz\ncookie_akun_2=def; session=uvw\n\nAtau untuk JSON multi-baris:\n[{\"name\":\"a\",\"value\":\"1\"}]\n---\n[{\"name\":\"b\",\"value\":\"2\"}]"} spellCheck={false} />
                <p className="mt-1 text-[10px] text-muted-foreground">{parseBulkStockCookies(bulkCookiesText).length.toLocaleString("id-ID")} stok cookies terdeteksi</p>
              </div>
            ) : bulk && type === "link" ? (
              <div>
                <label className="x-label">Satu link HTTPS per baris (maksimal 1.000)</label>
                <textarea required className="x-input font-mono" rows={12} value={bulkLinkText} onChange={(e) => setBulkLinkText(e.target.value)} placeholder={"https://example.com/akses-1\nhttps://example.com/akses-2\nhttps://example.com/akses-3"} spellCheck={false} />
                <p className="mt-1 text-[10px] text-muted-foreground">{parseBulkStockLinks(bulkLinkText).length.toLocaleString("id-ID")} stok link terdeteksi</p>
              </div>
            ) : bulk && type === "email_password" ? (
              <div>
                <label className="x-label">Satu baris per stok: email|password (maksimal 1.000)</label>
                <textarea required className="x-input font-mono" rows={12} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"testdoang@gmail.com|akun1\ntestdoang2@gmail.com|akun2\ntestdoang3@gmail.com|akun3"} />
                <p className="mt-1 text-[10px] text-muted-foreground">{bulkText.split("\n").filter((line) => line.trim()).length.toLocaleString("id-ID")} stok terdeteksi</p>
              </div>
            ) : type === "email_password" ? (
              <div className="space-y-3">
                <div><label className="x-label">Email / Username</label><input required className="x-input" value={one.email} onChange={(e) => setOne({ ...one, email: e.target.value })} /></div>
                <div><label className="x-label">Password</label><input required className="x-input font-mono" value={one.password} onChange={(e) => setOne({ ...one, password: e.target.value })} /></div>
                <div><label className="x-label">Catatan (opsional)</label><textarea className="x-input" rows={2} value={one.notes} onChange={(e) => setOne({ ...one, notes: e.target.value })} /></div>
              </div>
            ) : type === "link" ? (
              <div className="space-y-3">
                <div><label className="x-label">Link Akses</label><input required type="url" pattern="https://.*" className="x-input font-mono" value={one.link} onChange={(e) => setOne({ ...one, link: e.target.value })} placeholder="https://..." /></div>
                <div><label className="x-label">Label (opsional)</label><input className="x-input" value={one.label} onChange={(e) => setOne({ ...one, label: e.target.value })} /></div>
                <div><label className="x-label">Catatan (opsional)</label><textarea className="x-input" value={one.notes} onChange={(e) => setOne({ ...one, notes: e.target.value })} /></div>
              </div>
            ) : (
              <div className="space-y-3">
                <div><label className="x-label">Label Stok (opsional)</label><input className="x-input" value={one.label} onChange={(e) => setOne({ ...one, label: e.target.value })} /></div>
                <div><label className="x-label">Cookies</label><textarea required className="x-input font-mono" rows={12} spellCheck={false} value={one.cookies} onChange={(e) => setOne({ ...one, cookies: e.target.value })} /><p className="mt-1 text-[10px] text-muted-foreground">{one.cookies.length.toLocaleString("id-ID")} karakter — disimpan apa adanya tanpa dipotong.</p></div>
                <div><label className="x-label">Catatan / Panduan (opsional)</label><textarea className="x-input" rows={2} value={one.notes} onChange={(e) => setOne({ ...one, notes: e.target.value })} /></div>
              </div>
            )}
            <button disabled={busy} className="x-btn-primary w-full">{busy ? <><Spin /> Menyimpan Stok...</> : "Simpan Stok"}</button>
          </form>
          <div className="x-card h-fit">
            <h3 className="mb-3 text-sm font-bold">Stok Tersedia per Aplikasi</h3>
            {products.map((x) => (
              <div key={x.id} className="flex justify-between border-b border-border/60 py-2 text-xs last:border-0">
                <span className="truncate">{x.name} · {x.duration_label}</span>
                <span className="shrink-0 font-bold">{x.stock.available} <span className="font-normal text-muted-foreground">({x.stock.email}E/{x.stock.cookies}C/{x.stock.link}L)</span></span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ================= DELETE STOCK =================
export function StockDelete() {
  const { data: products, error, reload: reloadProducts } = useProducts();
  const list = useServerFn(A.listStock);
  const reveal = useServerFn(A.revealStock);
  const del = useServerFn(A.deleteStock);
  const [pid, setPid] = useState("");
  const [type, setType] = useState<"all" | "email_password" | "cookies" | "link">("all");
  const [status, setStatus] = useState<"all" | "available" | "reserved" | "sold" | "archived">("all");
  const [rows, setRows] = useState<Awaited<ReturnType<typeof A.listStock>> | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState<Record<string, Awaited<ReturnType<typeof A.revealStock>>>>({});
  const [deleting, setDeleting] = useState(false);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!pid) return setRows(null);
    setRows(null);
    const r = await run(list({ data: { product_id: pid, type, status } }));
    setRows(r ?? []);
    setSel(new Set());
  }, [pid, type, status, list]);
  useEffect(() => { load(); }, [load]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const doDelete = async () => {
    const chosen = rows?.filter((r) => sel.has(r.id)) ?? [];
    const avail = chosen.filter((r) => r.status === "available").length;
    const sold = chosen.filter((r) => r.status === "sold").length;
    if (!confirm(`Hapus ${chosen.length} stok?\n• ${avail} stok AVAILABLE akan dihapus permanen.\n• ${sold} stok SOLD akan diarsipkan (Library pembeli tetap aman).\n• Stok RESERVED dilewati.`)) return;
    setDeleting(true);
    const r = await run(del({ data: { ids: [...sel] } }));
    setDeleting(false);
    if (r) { toast.success(`${r.deleted} dihapus, ${r.archived} diarsipkan, ${r.skipped} dilewati`); load(); }
  };
  return (
    <div>
      <PageHeader title="Hapus Stok" desc="Pilih aplikasi, lalu centang stok yang ingin dihapus." />
      {error && <ErrorBox msg={error} onRetry={reloadProducts} />}
      {!products && !error ? <Loading /> : !products ? null : (
        <div className="space-y-4">
          <div className="x-card grid gap-3 sm:grid-cols-3">
            <ProductSelect products={products} value={pid} onChange={setPid} />
            <select className="x-input" value={type} onChange={(e) => setType(e.target.value as typeof type)}><option value="all">Semua tipe</option><option value="email_password">Email & Password</option><option value="cookies">Cookies</option><option value="link">Link</option></select>
            <select className="x-input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="all">Semua status</option><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option><option value="archived">Archived</option></select>
          </div>
          {!pid ? <Empty text="Pilih aplikasi terlebih dahulu." /> : !rows ? <Loading /> : !rows.length ? <Empty text="Stok aplikasi masih kosong." /> : (
            <div className="x-card overflow-x-auto !p-0">
              <div className="flex items-center justify-between p-3">
                <span className="text-xs text-muted-foreground">{sel.size} dipilih dari {rows.length}</span>
                <button className="x-btn-danger" disabled={!sel.size || deleting} onClick={doDelete}>{deleting ? <><Spin /> Menghapus...</> : "Hapus Terpilih"}</button>
              </div>
              <table className="x-table">
                <thead><tr><th><input type="checkbox" checked={sel.size === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th><th>ID</th><th>Tipe</th><th>Data</th><th>Ditambahkan</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                      <td className="font-mono text-[10px]">{r.id.slice(0, 8)}</td>
                      <td>{r.stock_type === "cookies" ? "Cookies" : r.stock_type === "link" ? "Link" : "Email & Pass"}</td>
                      <td className="max-w-[320px]">
                        <div>{r.masked}</div>
                        {shown[r.id] && (
                          <div className="mt-2 space-y-1 rounded-lg border border-border bg-background p-2 font-mono text-[10px]">
                            {shown[r.id]?.link && <div className="break-all">{shown[r.id]?.link}<Button variant="ghost" size="sm" onClick={() => { const value = shown[r.id]?.link; if (value) copy(value); }}>Salin Link</Button></div>}
                            {shown[r.id]!.email && <div className="flex justify-between gap-2"><span className="break-all">{shown[r.id]!.email}</span><button onClick={() => copy(shown[r.id]!.email!)}>Copy</button></div>}
                            {shown[r.id]!.password && <div className="flex justify-between gap-2"><span className="break-all">{shown[r.id]!.password}</span><button onClick={() => copy(shown[r.id]!.password!)}>Copy</button></div>}
                            {shown[r.id]!.cookies && <div><textarea readOnly rows={4} className="x-input font-mono" value={shown[r.id]!.cookies!} /><button onClick={() => copy(shown[r.id]!.cookies!)}>Copy Cookies</button></div>}
                          </div>
                        )}
                      </td>
                      <td>{fmt(r.created_at)}</td>
                      <td>{statusPill(r.status)}</td>
                      <td>
                        <button className="inline-flex items-center gap-1 text-[11px] font-semibold underline disabled:opacity-50" disabled={revealingId === r.id} onClick={async () => {
                          if (shown[r.id]) { const n = { ...shown }; delete n[r.id]; return setShown(n); }
                          setRevealingId(r.id);
                          const d = await run(reveal({ data: { id: r.id } }));
                          setRevealingId(null);
                          if (d) setShown({ ...shown, [r.id]: d });
                        }}>{revealingId === r.id ? <><Spin className="size-3" /> Membuka...</> : shown[r.id] ? "Sembunyikan" : "Tampilkan"}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ================= PRICES & PLANS =================
function planTierLabel(days: number | null) {
  if (days === null || days >= 365) return "Semua Fitur + Auto Create Tanpa Batas + Method + 3 Link Gift 7 Hari";
  if (days >= 30) return "Semua Fitur + Auto Create Netflix 50x/hari (Tanpa Method)";
  return "Semua Fitur + Auto Create Netflix 10x/hari (Tanpa Method)";
}

export function Prices() {
  const { data: products, error: prodErr, reload } = useProducts();
  const upd = useServerFn(A.updatePrice);
  const hist = useServerFn(A.listPriceHistory);
  const plansFn = useServerFn(A.listPlans);
  const savePlan = useServerFn(A.savePlan);
  const delPlan = useServerFn(A.deletePlan);
  const { data: history, error: histErr, reload: reloadHist } = useLoad(() => hist({ data: {} }), []);
  const { data: plans, error: planErr, reload: reloadPlans } = useLoad(() => plansFn(), []);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [plan, setPlan] = useState<{ id?: string; name: string; duration_days: number | null; price: number; promo_price: number | null; is_active: boolean } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  return (
    <div className="space-y-6">
      <PageHeader title="Harga Aplikasi" desc="Perubahan harga hanya berlaku untuk pesanan baru." />
      {prodErr && <ErrorBox msg={prodErr} onRetry={reload} />}
      {!products && !prodErr ? <Loading /> : !products?.length ? (!prodErr && <Empty text="Belum ada katalog." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>Aplikasi</th><th>Harga Saat Ini</th><th>Harga Baru</th><th>Terakhir Diubah</th><th></th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="font-semibold">{p.name} <span className="font-normal text-muted-foreground">· {p.duration_label}</span></td>
                  <td>{rupiah(p.price)}</td>
                  <td><input type="number" min={1} className="x-input w-32" value={edit[p.id] ?? ""} placeholder={String(p.price)} onChange={(e) => setEdit({ ...edit, [p.id]: e.target.value })} /></td>
                  <td>{fmt(p.updated_at)}</td>
                  <td><button className="x-btn-primary" disabled={!edit[p.id] || busyId === `price:${p.id}`} onClick={async () => {
                    const v = Math.round(Number(edit[p.id]));
                    if (!(v > 0)) { toast.error("Harga harus angka positif."); return; }
                    if (!confirm(`Ubah harga ${p.name} dari ${rupiah(p.price)} menjadi ${rupiah(v)}?`)) return;
                    setBusyId(`price:${p.id}`);
                    const ok = await run(upd({ data: { id: p.id, price: v } }), "Harga diperbarui");
                    setBusyId(null);
                    if (ok) { setEdit({ ...edit, [p.id]: "" }); reload(); reloadHist(); }
                  }}>{busyId === `price:${p.id}` ? <><Spin /> Menyimpan...</> : "Simpan"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="x-card">
        <h3 className="mb-3 text-sm font-bold">Riwayat Perubahan Harga</h3>
        {histErr && <ErrorBox msg={histErr} onRetry={reloadHist} />}
        {!history && !histErr ? <Loading /> : !history?.length ? (!histErr && <Empty text="Belum ada perubahan harga." />) : history.map((h) => (
          <div key={h.id} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-2 text-xs last:border-0">
            <span>{(h.products as unknown as { name: string } | null)?.name}: {rupiah(h.old_price)} → <b>{rupiah(h.new_price)}</b></span>
            <span className="text-muted-foreground">{h.admin_email ?? "-"} · {fmt(h.created_at)}</span>
          </div>
        ))}
      </div>
      <div>
        <PageHeader title="Paket Langganan" desc="Price list yang muncul saat customer menekan Mulai Berlangganan. Isi harga promo bila ada potongan." action={<button className="x-btn-primary" onClick={() => setPlan({ name: "", duration_days: 10, price: 30000, promo_price: null, is_active: true })}>+ Tambah Langganan</button>} />
        {planErr && <ErrorBox msg={planErr} onRetry={reloadPlans} />}
        {!plans && !planErr ? <Loading /> : !plans?.length ? (!planErr && <Empty text="Belum ada paket langganan." />) : (
          <div className="grid gap-3 sm:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className="x-card space-y-2">
                <div className="flex justify-between"><b>Langganan {p.name}</b>{p.is_active ? <Pill t="green">AKTIF</Pill> : <Pill t="gray">NONAKTIF</Pill>}</div>
                <div className="text-xs text-muted-foreground">{p.duration_days ? `${p.duration_days} Hari` : "Lifetime"} · {p.promo_price && p.promo_price < p.price ? <><s>{rupiah(p.price)}</s> <b className="text-foreground">{rupiah(p.promo_price)}</b> (promo)</> : rupiah(p.price)}</div>
                <div className="text-[11px] text-muted-foreground">{planTierLabel(p.duration_days)}</div>
                <div className="flex gap-2 pt-1">
                  <button className="x-btn-ghost flex-1" onClick={() => setPlan({ id: p.id, name: p.name, duration_days: p.duration_days, price: p.price, promo_price: p.promo_price, is_active: p.is_active })}>Edit</button>
                  <button className="x-btn-danger" disabled={busyId === `plan:${p.id}`} onClick={async () => {
                    if (!confirm(`Hapus paket ${p.name}? Jika sudah pernah dipakai transaksi, paket akan dinonaktifkan.`)) return;
                    setBusyId(`plan:${p.id}`);
                    const r = await run(delPlan({ data: { id: p.id } }));
                    setBusyId(null);
                    if (r) { toast.success(r.deactivated ? "Paket dinonaktifkan (sudah pernah dipakai)" : "Paket dihapus"); reloadPlans(); }
                  }}>{busyId === `plan:${p.id}` ? <><Spin /> Menghapus...</> : "Hapus"}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Modal open={!!plan} onClose={() => setPlan(null)} title={plan?.id ? "Edit Paket" : "Tambah Paket"}>
        {plan && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setSavingPlan(true); const ok = await run(savePlan({ data: plan }), "Paket disimpan"); setSavingPlan(false); if (ok) { setPlan(null); reloadPlans(); } }}>
            <div><label className="x-label">Nama Paket</label><input required className="x-input" value={plan.name} onChange={(e) => setPlan({ ...plan, name: e.target.value })} placeholder="10 Hari / 1 Bulan / 1 Tahun" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="x-label">Durasi (hari)</label><input type="number" min={1} disabled={plan.duration_days === null} className="x-input" value={plan.duration_days ?? ""} onChange={(e) => setPlan({ ...plan, duration_days: Number(e.target.value) || 1 })} />
                <label className="mt-1 flex items-center gap-1 text-[11px]"><input type="checkbox" checked={plan.duration_days === null} onChange={(e) => setPlan({ ...plan, duration_days: e.target.checked ? null : 30 })} /> Lifetime</label></div>
              <div><label className="x-label">Harga Normal (Rp)</label><input required type="number" min={1000} className="x-input" value={plan.price || ""} onChange={(e) => setPlan({ ...plan, price: Math.round(Number(e.target.value)) })} /></div>
            </div>
            <div className="rounded-xl border border-border bg-background p-2.5 text-[11px] text-muted-foreground">
              Akses tier otomatis: <b className="text-foreground">{planTierLabel(plan.duration_days)}</b>
            </div>
            <div><label className="x-label">Harga Promo (Rp, opsional)</label><input type="number" min={1} className="x-input" value={plan.promo_price ?? ""} placeholder="Kosongkan bila tidak promo" onChange={(e) => setPlan({ ...plan, promo_price: e.target.value ? Math.round(Number(e.target.value)) : null })} /></div>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={plan.is_active} onChange={(e) => setPlan({ ...plan, is_active: e.target.checked })} /> Aktif (bisa dibeli)</label>
            <button disabled={savingPlan} className="x-btn-primary w-full">{savingPlan ? <><Spin /> Menyimpan Paket...</> : "Simpan Paket"}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ================= RESELLERS (data + kick) =================
export function Resellers({ kickMode }: { kickMode?: boolean }) {
  const f = useServerFn(A.listResellers);
  const revoke = useServerFn(A.revokeReseller);
  const react = useServerFn(A.reactivateReseller);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "expired" | "revoked">(kickMode ? "active" : "all");
  const [dur, setDur] = useState("all");
  const { data, error, reload } = useLoad(() => f({ data: { q, status } }), [q, status]);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const durations = [...new Set((data ?? []).map((r) => r.plan_name_snapshot))];
  const rows = (data ?? []).filter((r) => dur === "all" || r.plan_name_snapshot === dur);
  const left = (e: string | null) => (e ? Math.max(0, Math.ceil((new Date(e).getTime() - Date.now()) / 86400000)) + " hari" : "Lifetime");
  return (
    <div>
      <PageHeader title={kickMode ? "Kick / Cabut Reseller" : "Data Reseller"} desc={kickMode ? "Cabut status reseller. Riwayat pembelian & Library customer tidak dihapus." : "Semua customer yang pernah memiliki status reseller."} />
      <div className="x-card mb-4 grid gap-3 sm:grid-cols-3">
        <input className="x-input" placeholder="Cari nama / ID customer..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="x-input" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}><option value="all">Semua status</option><option value="active">Aktif</option><option value="expired">Kedaluwarsa</option><option value="revoked">Dicabut</option></select>
        <select className="x-input" value={dur} onChange={(e) => setDur(e.target.value)}><option value="all">Semua durasi</option>{durations.map((d) => <option key={d}>{d}</option>)}</select>
      </div>
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !rows.length ? (!error && <Empty text="Belum ada reseller." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>Customer</th><th>Status</th><th>Paket</th><th>Mulai</th><th>Berakhir</th><th>Sisa</th><th>Transaksi</th><th>Riwayat</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><div className="font-semibold">{r.customer_name}</div><div className="font-mono text-[10px] text-muted-foreground">{r.customer_id.slice(0, 8)} · gabung {fmt(r.customer_joined)}</div></td>
                  <td>{statusPill(r.status)}{r.revoke_reason && <div className="mt-1 max-w-[180px] text-[10px] text-muted-foreground">Alasan: {r.revoke_reason}</div>}</td>
                  <td>Reseller {r.plan_name_snapshot}</td>
                  <td>{fmt(r.starts_at)}</td>
                  <td>{r.expires_at ? fmt(r.expires_at) : "Lifetime"}</td>
                  <td>{r.status === "active" ? left(r.expires_at) : "-"}</td>
                  <td>{r.tx_count}</td>
                  <td className="text-[10px] text-muted-foreground">{(r.reseller_status_history as { action: string; created_at: string }[]).map((h, i) => <div key={i}>{h.action} · {fmt(h.created_at)}</div>)}</td>
                  <td>
                    {r.status === "active" && <button className="x-btn-danger" onClick={() => { setTarget({ id: r.id, name: r.customer_name }); setReason(""); }}>Cabut / Kick</button>}
                    {r.status === "revoked" && <button className="x-btn-ghost" disabled={busyId === r.id} onClick={async () => { if (!confirm(`Aktifkan kembali reseller ${r.customer_name}?`)) return; setBusyId(r.id); const ok = await run(react({ data: { id: r.id } }), "Reseller diaktifkan kembali"); setBusyId(null); if (ok) reload(); }}>{busyId === r.id ? <><Spin /> Mengaktifkan...</> : "Aktifkan Kembali"}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!target} onClose={() => setTarget(null)} title={`Cabut Reseller: ${target?.name}`}>
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (!target) return; setRevoking(true); const ok = await run(revoke({ data: { id: target.id, reason } }), "Status reseller berhasil dicabut"); setRevoking(false); if (ok) { setTarget(null); reload(); } }}>
          <div><label className="x-label">Alasan Pencabutan</label><textarea required minLength={3} className="x-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <p className="text-[11px] text-muted-foreground">Customer tidak bisa membeli aplikasi lagi. Library & riwayat transaksi tetap tersimpan.</p>
          <button disabled={revoking} className="x-btn-danger w-full">{revoking ? <><Spin /> Mencabut...</> : "Konfirmasi Cabut"}</button>
        </form>
      </Modal>
    </div>
  );
}

// ================= TRIAL ACCESS =================
function GiftSubscription() {
  const gift = useServerFn(A.giftSubscription);
  const [form, setForm] = useState<{ target: string; days: number; tier: "reguler" | "vip"; note: string }>({
    target: "",
    days: 7,
    tier: "reguler",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const presets = [
    { label: "7 Hari", days: 7 },
    { label: "10 Hari", days: 10 },
    { label: "30 Hari", days: 30 },
    { label: "1 Tahun", days: 365 },
    { label: "Lifetime (∞)", days: 0 },
  ];
  const isLifetime = form.days === 0;
  const isVip = form.tier === "vip";
  return (
    <form className="x-card grid gap-3 sm:grid-cols-3" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const r = await run(gift({ data: form }));
      setBusy(false);
      if (r) {
        const tierText = r.tier === "vip" ? "VIP" : "Reguler";
        toast.success(`Langganan ${tierText} diberikan ke ${r.name}${r.expires_at ? " sampai " + fmt(r.expires_at) : " (Lifetime)"}`);
        setForm({ ...form, target: "" });
      }
    }}>
      <div className="sm:col-span-3 space-y-2.5">
        <div>
          <h3 className="text-sm font-bold">Gift Langganan / Lifetime ke User</h3>
          <p className="text-xs text-muted-foreground">Masukkan email user atau ID user (8 karakter dari Profil user). Pilih tipe paket (<b>Reguler</b> atau <b>VIP</b>) dan durasi. Jika user masih aktif, hari ditambahkan ke masa aktifnya.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, tier: "reguler" }))}
            className={`rounded-xl border p-3 text-left transition ${
              !isVip
                ? "border-white bg-white/10 text-white"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">Reguler (setara Rp65k)</span>
              <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">Non-VIP</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">Unlimited Auto Create · Tanpa Method Eksklusif, Developer API &amp; Bonus 3 Link Gift.</p>
          </button>
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, tier: "vip" }))}
            className={`rounded-xl border p-3 text-left transition ${
              isVip
                ? "border-emerald-400 bg-emerald-500/15 text-emerald-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold">VIP (setara Rp300k)</span>
              <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">Full VIP</span>
            </div>
            <p className="mt-1 text-[11px] text-zinc-400">Unlimited Auto Create + Method Eksklusif + Developer API + Bonus 3 Link Gift.</p>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => setForm((f) => ({ ...f, days: p.days }))}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                form.days === p.days
                  ? p.days === 0
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                    : "border-white bg-white text-black"
                  : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div><label className="x-label">Email / ID User</label><input required className="x-input" placeholder="nama@gmail.com atau 801E7B46" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></div>
      <div><label className="x-label">Berapa Hari {isLifetime ? "(Lifetime)" : ""}</label><input required type="number" min={0} max={3650} className="x-input" value={form.days} onChange={(e) => setForm({ ...form, days: Math.max(0, Math.round(Number(e.target.value)) || 0) })} /></div>
      <div><label className="x-label">Catatan (opsional)</label><input className="x-input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
      <button disabled={busy} className="x-btn-primary sm:col-span-3">{busy ? <><Spin /> Memberi Langganan...</> : isLifetime ? `Gift ${isVip ? "VIP" : "Reguler"} Lifetime ke User` : `Gift ${isVip ? "VIP" : "Reguler"} ${form.days} Hari ke User`}</button>
    </form>
  );
}

export function Codes() {
  const create = useServerFn(A.createTrial);
  const listFn = useServerFn(A.listTrials);
  const toggle = useServerFn(A.toggleTrial);
  const delTrial = useServerFn(A.deleteTrial);
  const { data: trials, error, reload } = useLoad(() => listFn(), []);
  const [unit, setUnit] = useState<"hours" | "days">("hours");
  const [amount, setAmount] = useState(2);
  const [maxClaims, setMaxClaims] = useState(50);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <PageHeader title="Create Trial Akses" desc="Buat campaign Trial (bisa dalam Jam mis. 2 Jam atau Hari) untuk berapa orang. User yang klaim Trial bisa mengakses SEMUA fitur Auto Create selama masa trial aktif." />
      <GiftSubscription />
      <form className="x-card grid gap-3 sm:grid-cols-4" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const payload = unit === "hours"
          ? { duration_hours: Math.max(1, amount), duration_days: 0, max_claims: maxClaims, note }
          : { duration_hours: null, duration_days: Math.max(1, amount), max_claims: maxClaims, note };
        const r = await run(create({ data: payload }), "Trial berhasil dibuat");
        setBusy(false);
        if (r) reload();
      }}>
        <div>
          <label className="x-label">Satuan Durasi</label>
          <select className="x-input" value={unit} onChange={(e) => setUnit(e.target.value as "hours" | "days")}>
            <option value="hours">Jam (contoh: 2 Jam)</option>
            <option value="days">Hari (contoh: 3 Hari)</option>
          </select>
        </div>
        <div>
          <label className="x-label">Durasi ({unit === "hours" ? "Jam" : "Hari"})</label>
          <input required type="number" min={1} max={unit === "hours" ? 720 : 365} className="x-input" value={amount} onChange={(e) => setAmount(Math.round(Number(e.target.value)) || 1)} />
        </div>
        <div><label className="x-label">Untuk Berapa Orang</label><input required type="number" min={1} className="x-input" value={maxClaims} onChange={(e) => setMaxClaims(Math.round(Number(e.target.value)) || 1)} /></div>
        <div><label className="x-label">Catatan (opsional)</label><input className="x-input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <button disabled={busy} className="x-btn-primary sm:col-span-4">{busy ? <><Spin /> Membuat Trial...</> : `Create Trial ${amount} ${unit === "hours" ? "Jam" : "Hari"} (${maxClaims} Orang)`}</button>
      </form>
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!trials && !error ? <Loading /> : !trials?.length ? (!error && <Empty text="Belum ada trial." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>Durasi</th><th>Kuota</th><th>Status</th><th>Dibuat</th><th>Catatan</th><th></th></tr></thead>
            <tbody>
              {trials.map((t: any) => (
                <tr key={t.id}>
                  <td className="font-semibold">{t.duration_hours ? `${t.duration_hours} Jam` : `${t.duration_days} Hari`}</td>
                  <td>{t.claimed_count} / {t.max_claims} orang</td>
                  <td>{!t.is_active ? <Pill t="gray">NONAKTIF</Pill> : t.claimed_count >= t.max_claims ? <Pill t="gray">PENUH</Pill> : <Pill t="green">AKTIF</Pill>}</td>
                  <td>{fmt(t.created_at)}</td>
                  <td>{t.note || "-"}</td>
                  <td>
                    <div className="flex gap-2">
                      <button className={t.is_active ? "x-btn-ghost" : "x-btn-primary"} disabled={busyId === `tog:${t.id}`} onClick={async () => { setBusyId(`tog:${t.id}`); const ok = await run(toggle({ data: { id: t.id, is_active: !t.is_active } }), "Status trial diperbarui"); setBusyId(null); if (ok) reload(); }}>{busyId === `tog:${t.id}` ? <Spin /> : t.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
                      <button className="x-btn-danger" disabled={busyId === `del:${t.id}`} onClick={async () => {
                        if (!confirm("Hapus campaign trial ini? Jika sudah ada klaim, trial akan dinonaktifkan.")) return;
                        setBusyId(`del:${t.id}`);
                        const r = await run(delTrial({ data: { id: t.id } }));
                        setBusyId(null);
                        if (r) { toast.success(r.deactivated ? "Trial dinonaktifkan" : "Trial dihapus"); reload(); }
                      }}>{busyId === `del:${t.id}` ? <><Spin /> Menghapus...</> : "Hapus"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ================= TRANSACTIONS =================
export function Transactions() {
  const f = useServerFn(A.listOrders);
  const detail = useServerFn(A.orderDetail);
  const recheck = useServerFn(A.recheckOrder);
  const [flt, setFlt] = useState({ status: "all" as "all" | "pending" | "paid" | "expired" | "failed", type: "all" as "all" | "product" | "reseller_access" | "wallet_topup", from: "", to: "" });
  const { data, error, loading, reload } = useLoad(() => f({ data: { status: flt.status, type: flt.type, from: flt.from ? new Date(flt.from).toISOString() : undefined, to: flt.to ? new Date(flt.to + "T23:59:59").toISOString() : undefined } }), [flt]);
  const [open, setOpen] = useState<Awaited<ReturnType<typeof A.orderDetail>> | null>(null);
  const [detailBusyId, setDetailBusyId] = useState<string | null>(null);
  const [rechecking, setRechecking] = useState(false);
  return (
    <div>
      <PageHeader title="Data Transaksi" desc="Status Paid hanya ditetapkan setelah verifikasi penyedia pembayaran." action={<button className="x-btn-ghost" disabled={loading} onClick={reload}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> {loading ? "Memuat..." : "Muat Ulang"}</button>} />
      <div className="x-card mb-4 grid gap-3 sm:grid-cols-4">
        <select className="x-input" value={flt.status} onChange={(e) => setFlt({ ...flt, status: e.target.value as typeof flt.status })}><option value="all">Semua status</option><option value="pending">Pending</option><option value="paid">Paid / Berhasil</option><option value="expired">Expired</option><option value="failed">Failed</option></select>
        <select className="x-input" value={flt.type} onChange={(e) => setFlt({ ...flt, type: e.target.value as typeof flt.type })}><option value="all">Semua jenis</option><option value="product">Produk aplikasi</option><option value="reseller_access">Langganan</option><option value="wallet_topup">Top Up Saldo</option></select>
        <input type="date" className="x-input" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} />
        <input type="date" className="x-input" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} />
      </div>
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Belum ada transaksi." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>ID</th><th>Customer</th><th>Produk</th><th>Durasi</th><th>Harga</th><th>Nominal QRIS</th><th>Bayar</th><th>Kirim</th><th>Dibuat</th><th>Dibayar</th><th></th></tr></thead>
            <tbody>
              {data.map((o) => (
                <tr key={o.id}>
                  <td className="font-mono text-[10px]">{o.order_code}</td>
                  <td>{(o.customers as unknown as { display_name: string } | null)?.display_name}</td>
                  <td>{o.product_name_snapshot}{o.quantity > 1 && <div className="text-[10px] text-muted-foreground">{o.quantity} akun</div>}</td>
                  <td>{o.duration_snapshot}</td>
                  <td>{rupiah(o.price_snapshot)}</td>
                  <td>{o.provider_amount ? rupiah(o.provider_amount) : "-"}</td>
                  <td>{statusPill(o.payment_status)}</td>
                  <td>{statusPill(o.fulfillment_status)}</td>
                  <td>{fmt(o.created_at)}</td>
                  <td>{fmt(o.paid_at)}</td>
                  <td><button className="x-btn-ghost" disabled={detailBusyId === o.id} onClick={async () => { setDetailBusyId(o.id); const d = await run(detail({ data: { id: o.id } })); setDetailBusyId(null); if (d) setOpen(d); }}>{detailBusyId === o.id ? <Spin /> : "Detail"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title="Detail Transaksi">
        {open?.order && (
          <div className="space-y-3 text-xs">
            {[["Order ID", open.order.order_code], ["Provider", open.order.provider], ["ID Provider", open.order.provider_order_id ?? "-"], ["Produk", open.order.product_name_snapshot], ["Harga", rupiah(open.order.price_snapshot)], ["Nominal QRIS", open.order.provider_amount ? rupiah(open.order.provider_amount) : "-"], ["Dibuat", fmt(open.order.created_at)], ["Kedaluwarsa", fmt(open.order.expires_at)], ["Dibayar", fmt(open.order.paid_at)]].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-border/60 pb-1"><span className="text-muted-foreground">{k}</span><span className="font-semibold">{v}</span></div>
            ))}
            <div className="flex gap-2">{statusPill(open.order.payment_status)} {statusPill(open.order.fulfillment_status)}</div>
            <h4 className="pt-2 font-bold">Riwayat Status</h4>
            {open.events.length ? open.events.map((e) => (
              <div key={e.id} className="rounded-lg border border-border bg-background p-2">
                <b>{e.source}</b> · {e.event_status ?? "-"} · {fmt(e.received_at)} {e.signature_valid === false && <Pill t="red">SIGNATURE INVALID</Pill>}
              </div>
            )) : <p className="text-muted-foreground">Belum ada event pembayaran.</p>}
            {open.order.payment_status === "pending" && (
              <button className="x-btn-ghost w-full" disabled={rechecking} onClick={async () => {
                if (!open.order) return;
                setRechecking(true);
                const r = await run(recheck({ data: { id: open.order.id } }));
                setRechecking(false);
                if (r) { toast.success("Status: " + r.status); setOpen(null); reload(); }
              }}>{rechecking ? <><Spin /> Mengecek ke Kasera...</> : "Cek Ulang Status Pembayaran"}</button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ================= POPUPS =================
export function Popups() {
  const f = useServerFn(A.listPopups);
  const save = useServerFn(A.savePopup);
  const del = useServerFn(A.deletePopup);
  const { data, error, reload } = useLoad(() => f(), []);
  type F = { id?: string; title: string; image_url: string; target_url: string; is_active: boolean; display_order: number; frequency: "session" | "daily" };
  const [form, setForm] = useState<F | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Popup / Banner" desc="Popup tampil di halaman customer sesuai frekuensi." action={<button className="x-btn-primary" onClick={() => setForm({ title: "PROMO MURAH MERIAH", image_url: "", target_url: "", is_active: true, display_order: 0, frequency: "session" })}>+ Tambah Popup</button>} />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Belum ada popup." />) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <div key={p.id} className="x-card space-y-2">
              <div className="flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-border bg-background">{p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-contain" /> : <span className="text-xs text-muted-foreground">Tanpa gambar</span>}</div>
              <div className="flex justify-between"><b className="truncate">{p.title || "-"}</b>{p.is_active ? <Pill t="green">AKTIF</Pill> : <Pill t="gray">NONAKTIF</Pill>}</div>
              <div className="truncate text-[11px] text-muted-foreground">{p.target_url || "Tanpa link"} · {p.frequency === "daily" ? "1x/hari" : "1x/sesi"} · urutan {p.display_order}</div>
              <div className="flex gap-2">
                <button className="x-btn-ghost flex-1" onClick={() => setForm({ id: p.id, title: p.title, image_url: p.image_url, target_url: p.target_url, is_active: p.is_active, display_order: p.display_order, frequency: p.frequency === "daily" ? "daily" : "session" })}>Edit</button>
                <button className="x-btn-danger" disabled={busyId === p.id} onClick={async () => { if (!confirm("Hapus popup ini?")) return; setBusyId(p.id); const ok = await run(del({ data: { id: p.id } }), "Popup dihapus"); setBusyId(null); if (ok) reload(); }}>{busyId === p.id ? <><Spin /> Menghapus...</> : "Hapus"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit Popup" : "Tambah Popup"}>
        {form && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setSaving(true); const ok = await run(save({ data: form }), "Popup berhasil diperbarui"); setSaving(false); if (ok) { setForm(null); reload(); } }}>
            <div><label className="x-label">Gambar</label><ImageInput folder="popups" value={form.image_url} onChange={(v) => setForm({ ...form, image_url: v })} /></div>
            <div><label className="x-label">Teks / Judul</label><input className="x-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><label className="x-label">Link Tujuan</label><input className="x-input" placeholder="https://..." value={form.target_url} onChange={(e) => setForm({ ...form, target_url: e.target.value })} /></div>
            <div className="grid grid-cols-3 gap-3">
              <div><label className="x-label">Status</label><select className="x-input" value={form.is_active ? "1" : "0"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "1" })}><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>
              <div><label className="x-label">Frekuensi</label><select className="x-input" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as F["frequency"] })}><option value="session">1x per sesi</option><option value="daily">1x per hari</option></select></div>
              <div><label className="x-label">Urutan</label><input type="number" className="x-input" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) || 0 })} /></div>
            </div>
            <button disabled={saving} className="x-btn-primary w-full">{saving ? <><Spin /> Menyimpan Popup...</> : "Simpan Popup"}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ================= CHANNEL LINKS =================
export function Channels() {
  const f = useServerFn(A.listChannels);
  const save = useServerFn(A.saveChannel);
  const del = useServerFn(A.deleteChannel);
  const { data, error, reload } = useLoad(() => f(), []);
  type F = { id?: string; title: string; url: string; is_active: boolean; display_order: number };
  const [form, setForm] = useState<F | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Link Saluran WhatsApp" desc="Link aktif tampil di menu Panduan customer." action={<button className="x-btn-primary" onClick={() => setForm({ title: "Saluran Resmi XENSYISME", url: "https://whatsapp.com/channel/", is_active: true, display_order: 0 })}>+ Tambah Link</button>} />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Link saluran belum ditambahkan." />) : (
        <div className="space-y-2">
          {data.map((c) => (
            <div key={c.id} className="x-card flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><div className="font-bold">{c.title}</div><div className="truncate text-[11px] text-muted-foreground">{c.url} · urutan {c.display_order}</div></div>
              <div className="flex items-center gap-2">{c.is_active ? <Pill t="green">AKTIF</Pill> : <Pill t="gray">NONAKTIF</Pill>}
                <button className="x-btn-ghost" onClick={() => setForm({ id: c.id, title: c.title, url: c.url, is_active: c.is_active, display_order: c.display_order })}>Edit</button>
                <button className="x-btn-danger" disabled={busyId === c.id} onClick={async () => { if (!confirm("Hapus link ini?")) return; setBusyId(c.id); const ok = await run(del({ data: { id: c.id } }), "Link dihapus"); setBusyId(null); if (ok) reload(); }}>{busyId === c.id ? <><Spin /> Menghapus...</> : "Hapus"}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit Link" : "Tambah Link"}>
        {form && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setSaving(true); const ok = await run(save({ data: form }), "Link saluran berhasil diperbarui"); setSaving(false); if (ok) { setForm(null); reload(); } }}>
            <div><label className="x-label">Nama Saluran</label><input required className="x-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><label className="x-label">URL</label><input required className="x-input" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="x-label">Status</label><select className="x-input" value={form.is_active ? "1" : "0"} onChange={(e) => setForm({ ...form, is_active: e.target.value === "1" })}><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>
              <div><label className="x-label">Urutan</label><input type="number" className="x-input" value={form.display_order} onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) || 0 })} /></div>
            </div>
            <button disabled={saving} className="x-btn-primary w-full">{saving ? <><Spin /> Menyimpan Link...</> : "Simpan Link"}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ================= LIBRARY =================
export function LibraryData() {
  const f = useServerFn(A.listLibrary);
  const { data, error, loading, reload } = useLoad(() => f(), []);
  return (
    <div>
      <PageHeader title="Data Library" desc="Semua item yang sudah dikirim ke Library customer." action={<button className="x-btn-ghost" disabled={loading} onClick={reload}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> {loading ? "Memuat..." : "Muat Ulang"}</button>} />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Belum ada item Library." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>Customer</th><th>Item</th><th>Jenis</th><th>Durasi</th><th>Order</th><th>Dikirim</th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}>
                <td>{(l.customers as unknown as { display_name: string } | null)?.display_name}</td>
                <td>{l.product_name_snapshot}</td>
                <td>{l.item_type === "product" ? "Aplikasi" : "Kode Akses"}</td>
                <td>{l.duration_snapshot}</td>
                <td className="font-mono text-[10px]">{(l.orders as unknown as { order_code: string } | null)?.order_code}</td>
                <td>{fmt(l.delivered_at)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ================= SETTINGS =================
export function Settings() {
  const f = useServerFn(A.getSettings);
  const save = useServerFn(A.saveSettings);
  const { data, error, reload } = useLoad(() => f(), []);
  const [saving, setSaving] = useState(false);
  const [s, setS] = useState<{ site_name: string; welcome_text: string; maintenance: { enabled: boolean; message: string }; feature_maintenance: Record<Feature, boolean>; reservation_minutes: number; tutorial: { title: string; url: string }; buy_code_contact_url: string } | null>(null);
  useEffect(() => {
    if (!data) return;
    const x = data.settings as Record<string, any>;
    setS({
      site_name: x["site_name"] ?? "XENSYISME",
      welcome_text: x["welcome_text"] ?? "",
      maintenance: x["maintenance"] ?? { enabled: false, message: "" },
      feature_maintenance: featureSchema.parse(x["feature_maintenance"] ?? {}),
      reservation_minutes: Number(x["reservation_minutes"] ?? 65),
      tutorial: x["tutorial"] ?? { title: "Tutorial Login Via Saluran WhatsApp Lengkap", url: "" },
      buy_code_contact_url: x["buy_code_contact_url"] ?? "",
    });
  }, [data]);
  return (
    <div>
      <PageHeader title="Pengaturan" desc="Konfigurasi non-secret website." />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {(!s || !data) && !error ? <Loading /> : !s || !data ? null : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (s.maintenance.enabled && !confirm("Aktifkan mode maintenance? Customer tidak bisa berbelanja.")) return; setSaving(true); const ok = await run(save({ data: s }), "Pengaturan disimpan"); setSaving(false); if (ok) reload(); }}>
          <div className="x-card space-y-3">
            <div><label className="x-label">Nama Website</label><input className="x-input" value={s.site_name} onChange={(e) => setS({ ...s, site_name: e.target.value })} /></div>
            <div><label className="x-label">Teks Sambutan</label><textarea className="x-input" rows={2} value={s.welcome_text} onChange={(e) => setS({ ...s, welcome_text: e.target.value })} /></div>
          </div>
          <div className="x-card space-y-3">
            <label className="flex items-center gap-2 text-xs font-bold"><input type="checkbox" checked={s.maintenance.enabled} onChange={(e) => setS({ ...s, maintenance: { ...s.maintenance, enabled: e.target.checked } })} /> Mode Maintenance</label>
            <div><label className="x-label">Pesan Maintenance</label><input className="x-input" value={s.maintenance.message} onChange={(e) => setS({ ...s, maintenance: { ...s.maintenance, message: e.target.value } })} /></div>
          </div>
          <section className="space-y-3 border-y border-border py-5">
            <h2 className="text-sm font-bold">Maintenance per Fitur</h2>
            <div className="grid gap-3 sm:grid-cols-2">{(Object.keys(featureNames) as Feature[]).map(feature => <label key={feature} className="flex items-center justify-between gap-3 py-2 text-sm"><span>{featureNames[feature]}</span><Switch aria-label={`Maintenance ${featureNames[feature]}`} checked={s.feature_maintenance[feature]} onCheckedChange={checked => setS({ ...s, feature_maintenance: { ...s.feature_maintenance, [feature]: checked } })} /></label>)}</div>
          </section>
          <div className="x-card grid gap-3 sm:grid-cols-2">
            <div><label className="x-label">Masa Reservasi Stok (menit)</label><input type="number" min={10} max={1440} className="x-input" value={s.reservation_minutes} onChange={(e) => setS({ ...s, reservation_minutes: Number(e.target.value) || 65 })} /></div>
            <div><label className="x-label">Link Kontak Beli Kode (jika paket kosong)</label><input className="x-input" value={s.buy_code_contact_url} onChange={(e) => setS({ ...s, buy_code_contact_url: e.target.value })} placeholder="https://wa.me/..." /></div>
          </div>
          <div className="x-card grid gap-3 sm:grid-cols-2">
            <div><label className="x-label">Judul Tutorial</label><input className="x-input" value={s.tutorial.title} onChange={(e) => setS({ ...s, tutorial: { ...s.tutorial, title: e.target.value } })} /></div>
            <div><label className="x-label">Link Tutorial (kosong = pakai link saluran pertama)</label><input className="x-input" value={s.tutorial.url} onChange={(e) => setS({ ...s, tutorial: { ...s.tutorial, url: e.target.value } })} /></div>
          </div>
          <div className="x-card text-xs">
            <b>Status Integrasi QRIS (Kasera):</b>{" "}
            {data.qris.configured ? <Pill t="green">TERKONFIGURASI · {data.qris.mode}</Pill> : <Pill t="amber">BELUM DIKONFIGURASI</Pill>}
            <p className="mt-2 text-muted-foreground">API Key disimpan aman dan tidak ditampilkan di sini. Status pembayaran dicek ke Kasera saat pembeli menekan "Cek Pembayaran" atau membuka toko. Pesanan PayinAja lama tetap dicek ke PayinAja.</p>
          </div>
          <button disabled={saving} className="x-btn-primary w-full">{saving ? <><Spin /> Menyimpan Pengaturan...</> : "Simpan Pengaturan"}</button>
        </form>
      )}
    </div>
  );
}

// ================= AUDIT =================
export function Audit() {
  const f = useServerFn(A.listAudit);
  const { data, error, loading, reload } = useLoad(() => f(), []);
  return (
    <div>
      <PageHeader title="Admin Activity / Audit Log" desc="300 aktivitas admin terbaru." action={<button className="x-btn-ghost" disabled={loading} onClick={reload}><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> {loading ? "Memuat..." : "Muat Ulang"}</button>} />
      {error && <ErrorBox msg={error} onRetry={reload} />}
      {!data && !error ? <Loading /> : !data?.length ? (!error && <Empty text="Belum ada aktivitas." />) : (
        <div className="x-card overflow-x-auto !p-0">
          <table className="x-table">
            <thead><tr><th>Waktu</th><th>Admin</th><th>Tindakan</th><th>Objek</th><th>Ringkasan</th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}>
                <td>{fmt(l.created_at)}</td><td>{l.admin_email}</td><td className="font-semibold">{l.action}</td>
                <td className="font-mono text-[10px]">{l.entity_type} {l.entity_id?.slice(0, 8)}</td>
                <td className="max-w-[320px] break-all font-mono text-[10px] text-muted-foreground">{JSON.stringify(l.safe_metadata)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ================= ADMINS =================
export function Admins() {
  const f = useServerFn(A.listAdmins);
  const add = useServerFn(A.createAdmin);
  const del = useServerFn(A.removeAdmin);
  const { data, error, reload } = useLoad(() => f(), []);
  const [form, setForm] = useState<{ email: string; password: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title="Data Admin" desc="Buat akun admin baru dengan email dan password. Hanya admin utama yang bisa mengelola." action={<button className="x-btn-primary" onClick={() => setForm({ email: "", password: "" })}>+ Tambah Admin</button>} />
      {error ? <ErrorBox msg={error} /> : !data ? <Loading /> : (
        <div className="space-y-2">
          {data.admins.map((u) => (
            <div key={u.id} className="x-card flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><div className="truncate font-bold">{u.email}</div><div className="text-[11px] text-muted-foreground">Ditambahkan {fmt(u.created_at)}</div></div>
              <div className="flex items-center gap-2">
                {u.isSuper ? <Pill t="green">ADMIN UTAMA</Pill> : <Pill t="gray">ADMIN</Pill>}
                {!u.isSuper && u.id !== data.me && (
                  <button className="x-btn-danger" disabled={busyId === u.id} onClick={async () => { if (!confirm(`Hapus admin ${u.email}?`)) return; setBusyId(u.id); const ok = await run(del({ data: { id: u.id } }), "Admin dihapus"); setBusyId(null); if (ok) reload(); }}>{busyId === u.id ? <><Spin /> Menghapus...</> : "Hapus"}</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title="Tambah Admin">
        {form && (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setCreating(true); const ok = await run(add({ data: form }), "Admin baru berhasil dibuat"); setCreating(false); if (ok) { setForm(null); reload(); } }}>
            <div><label className="x-label">Email</label><input required type="email" className="x-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className="x-label">Password (min. 8 karakter)</label><input required minLength={8} type="text" className="x-input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <button disabled={creating} className="x-btn-primary w-full">{creating ? <><Spin /> Membuat Admin...</> : "Buat Admin"}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

// ================= BROADCAST NOTIF =================
const BROADCAST_TARGETS = [
  { value: "/", label: "Beranda (Home)" },
  { value: "/(tabs)/langganan", label: "Langganan / Promo" },
  { value: "/(tabs)/tools", label: "Menu Tools" },
  { value: "/tool-api-ai", label: "API AI" },
  { value: "/tool-claude-reff", label: "Auto Hash Claude" },
];

export function BroadcastPush() {
  const f = useServerFn(A.broadcastInfo);
  const send = useServerFn(A.sendBroadcastPush);
  const { data, loading, reload } = useLoad(() => f(), []);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("/");
  const [sending, setSending] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Broadcast Notifikasi APK"
        desc="Kirim pengumuman update, promo, atau info penting langsung menjadi notifikasi HP ke semua perangkat APK yang terdaftar."
        right={<Pill t="green">{data?.deviceCount ?? 0} Perangkat Terdaftar</Pill>}
      />

      <form
        className="x-card space-y-4 max-w-2xl"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !body.trim()) return;
          if (!confirm(`Kirim notifikasi "${title.trim()}" ke ${data?.deviceCount ?? 0} perangkat sekarang?`)) return;
          setSending(true);
          try {
            const res = await run(send({ data: { title: title.trim(), body: body.trim(), link } }), "Broadcast notifikasi terkirim");
            if (res) {
              setTitle("");
              setBody("");
              reload();
            }
          } finally {
            setSending(false);
          }
        }}
      >
        <div>
          <label className="x-label">Judul Notifikasi (maks. 80 karakter)</label>
          <input
            required
            minLength={2}
            maxLength={80}
            className="x-input"
            placeholder="Contoh: Update Xensyisme v1.2 & Promo Lifetime!"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div>
          <label className="x-label">Isi Pesan (maks. 300 karakter)</label>
          <textarea
            required
            minLength={2}
            maxLength={300}
            rows={4}
            className="x-input"
            placeholder="Tulis pengumuman promo, fitur baru, atau info update APK..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <p className="mt-1 text-[11px] text-muted-foreground">{body.length}/300 karakter</p>
        </div>
        <div>
          <label className="x-label">Buka Menu Saat Notif Di-tap</label>
          <select className="x-input" value={link} onChange={(e) => setLink(e.target.value)}>
            {BROADCAST_TARGETS.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <button disabled={sending || !title.trim() || !body.trim()} className="x-btn-primary w-full">
          {sending ? <><Spin /> Mengirim Broadcast...</> : "Kirim Broadcast Sekarang"}
        </button>
      </form>

      <div className="space-y-3 max-w-2xl">
        <h3 className="text-sm font-bold">Riwayat Broadcast Terakhir</h3>
        {loading ? (
          <div className="x-card text-xs text-muted-foreground">Memuat riwayat...</div>
        ) : !data?.recent?.length ? (
          <div className="x-card text-xs text-muted-foreground">Belum ada broadcast yang dikirim.</div>
        ) : (
          <div className="space-y-2">
            {data.recent.map((item) => {
              const m = item.metadata;
              return (
                <div key={item.id} className="x-card space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm">{String(m.title || "-")}</div>
                    <Pill t="green">Terkirim: {Number(m.sent ?? 0)}</Pill>
                  </div>
                  <p className="text-xs text-muted-foreground">{String(m.body || "")}</p>
                  <div className="text-[11px] text-muted-foreground">
                    {fmt(item.created_at)} · Tujuan: {String(m.link || "/")}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
