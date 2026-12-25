import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Copy, ExternalLink, Loader2, RefreshCw, PackageCheck, WandSparkles, AppWindow, Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { maintenanceMessage } from "@/lib/feature-rules";
import { buildJaspayAccountOptions, extractJaspayLinks, formatJaspayAccountCopy, supportsOwnJaspayAccount, type AccountMode, type OwnAccount } from "@/lib/jaspay-account-options";
import beautyplusLogo from "@/assets/jaspay-beautyplus.jpg.asset.json";
import canvaLogo from "@/assets/jaspay-canva.jpg.asset.json";
import capcutLogo from "@/assets/jaspay-capcut.jpg.asset.json";
import crunchyrollLogo from "@/assets/jaspay-crunchyroll.jpg.asset.json";
import expressvpnLogo from "@/assets/jaspay-expressvpn.jpg.asset.json";
import hmaLogo from "@/assets/jaspay-hma.jpg.asset.json";
import meituLogo from "@/assets/jaspay-meitu.jpg.asset.json";
import picsartLogo from "@/assets/jaspay-picsart.jpg.asset.json";
import reminiLogo from "@/assets/jaspay-remini.jpg.asset.json";
import scribdLogo from "@/assets/jaspay-scribd.jpg.asset.json";
import surfsharkLogo from "@/assets/jaspay-surfshark.jpg.asset.json";
import winkLogo from "@/assets/jaspay-wink.jpg.asset.json";
import zoomLogo from "@/assets/jaspay-zoom.jpg.asset.json";

export const Route = createFileRoute("/jaspay")({
  head: () => ({
    meta: [
      { title: "Jaspay — XENSYISME" },
      { name: "description", content: "Pesan akun aplikasi premium instan melalui menu Jaspay Xensyisme." },
      { property: "og:title", content: "Jaspay — XENSYISME" },
      { property: "og:description", content: "Pesan akun aplikasi premium instan melalui menu Jaspay Xensyisme." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: JaspayPage,
});

type Product = {
  key: string;
  name: string;
  unit_price: number;
  qty_max: number;
  options?: Record<string, Record<string, unknown>>;
};

type OrderState = {
  id: string;
  status: string;
  product_name?: string;
  qty?: number;
  payment_method?: "qris" | "balance";
  payment_status?: string;
  qr?: string | null;
  expires_at?: string | null;
  total?: number;
  refunded_to_wallet?: boolean;
  error?: string;
  phase?: string | null;
  queue_position?: number | null;
  progress?: { selesai?: number; diproses?: number; total?: number };
  refunded_total?: number;
  accounts?: Array<{ index: number; status: string; email?: string; password?: string; [key: string]: unknown }>;
  [key: string]: unknown;
};

type OrderSummary = {
  id: string;
  product_key: string;
  product_name: string;
  qty: number;
  total: number;
  status: string;
  payment_method: "qris" | "balance";
  payment_status: string;
  refunded_at: string | null;
  created_at: string;
};

function computeProgressPercent(o: OrderState): number {
  const st = (o.status || "").toLowerCase();
  if (st === "completed" || st === "done" || st === "success" || st === "partial") return 100;
  if (st === "waiting_payment" || st === "failed" || st === "cancelled" || st === "canceled" || st === "expired" || st === "error") return 0;
  const total = o.progress?.total ?? 0;
  const selesai = o.progress?.selesai ?? 0;
  const diproses = o.progress?.diproses ?? 0;
  if (total > 0) {
    if (selesai >= total) return 100;
    if (selesai > 0 || diproses > 0) {
      return Math.min(99, Math.max(15, Math.round(((selesai + diproses * 0.3) / total) * 100)));
    }
  }
  return o.phase === "queued" ? 10 : 30;
}

const APP_LOGOS: Record<string, string> = {
  beautyplus: beautyplusLogo.url, canva: canvaLogo.url, capcut: capcutLogo.url,
  crunchyroll: crunchyrollLogo.url, expressvpn: expressvpnLogo.url, hma: hmaLogo.url,
  meitu: meituLogo.url, picsart: picsartLogo.url, remini: reminiLogo.url,
  scribd: scribdLogo.url, surfshark: surfsharkLogo.url, wink: winkLogo.url, zoom: zoomLogo.url,
};

function AppLogo({ productKey, name }: { productKey: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const k = `${productKey} ${name}`.toLowerCase();
  const logo = Object.entries(APP_LOGOS).find(([key]) => k.includes(key))?.[1];
  const Icon = k.includes("basic") ? WandSparkles : k.includes("ready") ? PackageCheck : AppWindow;
  return (
    <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-secondary text-foreground">
      {logo && !failed ? <img src={logo} alt={`Logo ${name}`} className="size-full object-contain" onError={() => setFailed(true)} /> : <Icon className="size-6" aria-label={name} />}
    </div>
  );
}

function formatRp(n: number) {
  return "Rp" + Math.max(0, Math.round(n)).toLocaleString("id-ID");
}

function getToken() {
  try {
    return window.localStorage.getItem("xensy_token") ?? window.localStorage.getItem("xensy_customer_token") ?? "";
  } catch {
    return "";
  }
}

type JaspayHost = Window & { xensyJaspayCache?: { at: number; products: Product[] } };

function JaspayPage() {
  const [tab, setTab] = useState<"order" | "status">("order");
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [accountMode, setAccountMode] = useState<AccountMode | null>(null);
  const [duration, setDuration] = useState<number>(7);
  const [ownAccounts, setOwnAccounts] = useState<OwnAccount[]>([{ email: "", password: "" }]);
  const [password, setPassword] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"qris" | "balance">("qris");
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<OrderState | null>(null);
  const [copied, setCopied] = useState("");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  function goHome() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "jaspay-close" }, window.location.origin);
    } else {
      window.location.href = "/";
    }
  }

  async function loadProducts(force = false) {
    if (!force) {
      const cached = (window.parent as JaspayHost)?.xensyJaspayCache;
      if (cached && Date.now() - cached.at < 300_000 && cached.products.length > 0) {
        setProducts(cached.products);
        setLoading(false);
        return;
      }
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/public/jaspay");
      const data = (await res.json()) as { products?: Product[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Gagal memuat produk Jaspay.");
      const list = data.products ?? [];
      setProducts(list);
      try {
        (window.parent as JaspayHost).xensyJaspayCache = { at: Date.now(), products: list };
      } catch { /* ignore cross-origin */ }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat produk Jaspay.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadOrders() {
    setLoadingOrders(true);
    try {
      const res = await fetch("/api/public/jaspay?list=1", {
        headers: { "x-customer-token": getToken() },
      });
      const data = (await res.json()) as { orders?: OrderSummary[] };
      if (res.ok && Array.isArray(data.orders)) setOrders(data.orders);
    } catch { /* ignore */ } finally {
      setLoadingOrders(false);
    }
  }

  async function openOrderStatus(summary: OrderSummary) {
    setOrder({
      id: summary.id,
      status: summary.status,
      product_name: summary.product_name,
      qty: summary.qty,
      payment_method: summary.payment_method,
      payment_status: summary.payment_status,
      total: summary.total,
      refunded_to_wallet: Boolean(summary.refunded_at),
    });
    try {
      const res = await fetch(`/api/public/jaspay?orderId=${encodeURIComponent(summary.id)}`, {
        headers: { "x-customer-token": getToken() },
      });
      const data = (await res.json()) as OrderState;
      if (res.ok && data.status) {
        setOrder((prev) => ({ ...(prev ?? data), ...data, product_name: summary.product_name, qty: summary.qty }));
      }
    } catch { /* ignore */ }
  }

  function selectProduct(p: Product) {
    setSelected(p);
    setQty(1);
    setPassword("");
    setOwnAccounts([{ email: "", password: "" }]);
    setAccountMode(supportsOwnJaspayAccount(p.options) ? null : "baru");
    const durChoices = p.options?.["duration"]?.["pilihan"] as number[] | undefined;
    setDuration(Array.isArray(durChoices) && durChoices[0] ? durChoices[0] : 7);
    setError("");
  }

  const supportsMode = supportsOwnJaspayAccount(selected?.options);
  const modeChosen = !supportsMode || accountMode !== null;

  function changeAccountMode(mode: AccountMode) {
    setAccountMode(mode);
    setPassword("");
    setOwnAccounts([{ email: "", password: "" }]);
    setQty(1);
    setError("");
  }

  function changeQty(next: number) {
    const count = Math.max(1, Math.min(selected?.qty_max || 10, next));
    setQty(count);
    setOwnAccounts((previous) => Array.from({ length: count }, (_, i) => previous[i] ?? { email: "", password: "" }));
  }

  const durationChoices = (selected?.options?.["duration"]?.["pilihan"] as number[] | undefined) ?? [];

  function getDisplayUnitPrice(p: Product): number {
    let raw = p.unit_price;
    const durOpt = p.options?.["duration"];
    if (durOpt && durationChoices.length > 0) {
      const perMode = durOpt["harga_per_mode"] as Record<string, Record<string, number>> | undefined;
      const mp = accountMode ? perMode?.[String(duration)]?.[accountMode] : undefined;
      if (typeof mp === "number" && mp > 0) {
        raw = Math.ceil(mp * 1.02);
      } else {
        const harga = durOpt["harga"] as Record<string, number> | undefined;
        const dp = harga?.[String(duration)];
        if (typeof dp === "number" && dp > 0) raw = Math.ceil(dp * 1.02);
      }
    }
    return raw;
  }

  useEffect(() => {
    if (!order || (order.status !== "processing" && order.status !== "waiting_payment")) return;
    const intervalMs = order.status === "waiting_payment" ? 5_000 : 15_000;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/public/jaspay?orderId=${encodeURIComponent(order.id)}`, {
          headers: { "x-customer-token": getToken() },
        });
        const data = (await res.json()) as OrderState & { error?: string };
        if (res.ok && data.status) {
          setOrder({ ...order, ...data });
        }
      } catch {
        // ignore transient poll error
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [order]);

  async function submitOrder() {
    if (!selected) return;
    setSubmitting(true);
    setError("");
    try {
      const accountOptions = buildJaspayAccountOptions({ supportsMode, mode: accountMode, accounts: ownAccounts, password, hasPassword: Boolean(selected.options?.["password"]) });
      const effectiveQty = qty;
      const res = await fetch("/api/public/jaspay", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-customer-token": getToken(),
        },
        body: JSON.stringify({
          product: selected.key,
          qty: effectiveQty,
          paymentMethod,
          idempotencyKey: `xensy-${crypto.randomUUID()}`,
          ...accountOptions,
          ...(durationChoices.length > 0 ? { duration } : {}),
        }),
      });
      const data = (await res.json()) as OrderState & { error?: string };
      if (!res.ok || !data.id) throw new Error(data.error ?? "Gagal membuat pesanan Jaspay.");
      setOrder({ ...data, id: data.id, product_name: selected.name, qty: effectiveQty, status: data.status ?? "processing" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal membuat pesanan Jaspay.");
    } finally {
      setSubmitting(false);
    }
  }

  function copyText(text: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(text);
      setTimeout(() => setCopied(""), 1500);
    });
  }

  return (
    <div className="min-h-screen bg-background px-4 pb-28 pt-5 text-foreground">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={order ? () => { setOrder(null); if (tab === "status") void loadOrders(); } : selected ? () => { setSelected(null); setError(""); } : goHome}
            className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3.5 py-1.5 text-xs font-semibold text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            {order ? "Kembali" : selected ? "Daftar Jaspay" : "Kembali"}
          </button>
          <h1 className="text-base font-bold tracking-tight">Jaspay</h1>
          <button
            type="button"
            onClick={() => (tab === "status" ? void loadOrders() : void loadProducts(true))}
            className="rounded-full border border-border/70 bg-card/70 p-2 text-muted-foreground hover:text-foreground"
            aria-label="Muat ulang"
          >
            <RefreshCw className="size-3.5" />
          </button>
        </header>

        {!selected && !order && (
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border/60 bg-card/60 p-1">
            <button
              type="button"
              onClick={() => setTab("order")}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                tab === "order" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Pesan Layanan
            </button>
            <button
              type="button"
              onClick={() => { setTab("status"); void loadOrders(); }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                tab === "status" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Activity className="size-3.5" />
              Cek Proses
            </button>
          </div>
        )}

        {error === maintenanceMessage ? (
          <section className="rounded-2xl border border-border/60 bg-card/60 px-6 py-12 text-center">
            <AlertCircle className="mx-auto mb-3 size-9 text-muted-foreground" />
            <h2 className="text-base font-semibold">{maintenanceMessage}</h2>
            <Button variant="outline" className="mt-5" onClick={goHome}>
              Kembali
            </Button>
          </section>
        ) : order ? (
          <section className="space-y-4 rounded-2xl border border-border/60 bg-card/70 p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">{order.product_name ?? "ID Order"}</p>
                <p className="font-mono text-xs font-semibold">{order.id}</p>
              </div>
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold uppercase">
                {order.status}
              </span>
            </div>
            {order.status !== "waiting_payment" && (
              <div className="space-y-2 rounded-xl border border-border/60 bg-background/60 p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-muted-foreground">
                    {order.progress?.total
                      ? `Akun: ${order.progress.selesai ?? 0}/${order.progress.total}`
                      : order.qty
                        ? `Jumlah: ${order.qty} akun`
                        : "Progres Pemrosesan"}
                  </span>
                  <span>{computeProgressPercent(order)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${computeProgressPercent(order)}%` }}
                  />
                </div>
              </div>
            )}
            {order.status === "waiting_payment" && order.qr && (
              <div className="space-y-3 text-center">
                <img
                  src={order.qr}
                  alt="Kode QRIS pembayaran"
                  className="mx-auto aspect-square w-60 rounded-xl bg-white p-2"
                />
                {typeof order.total === "number" && (
                  <p className="text-sm font-bold">{formatRp(order.total)}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Scan QRIS untuk membayar. Pesanan diproses otomatis setelah pembayaran masuk.
                </p>
              </div>
            )}
            {order.refunded_to_wallet && (
              <div className="rounded-xl border border-border/60 bg-background/70 p-3 text-xs text-muted-foreground">
                {order.error ? `${order.error} ` : "Pesanan gagal diproses. "}
                Dana telah dikembalikan otomatis ke Saldo Xensyisme Anda.
              </div>
            )}
            {order.status === "processing" && (
              <div className="flex items-center gap-3 rounded-xl bg-background/60 p-3 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin shrink-0" />
                <span>
                  {order.phase === "queued" && order.queue_position
                    ? `Dalam antrean ke-${order.queue_position}...`
                    : order.progress?.total
                      ? `Diproses: ${order.progress.selesai ?? 0}/${order.progress.total} selesai`
                      : "Pesanan sedang diproses otomatis..."}
                </span>
              </div>
            )}
            {Array.isArray(order.accounts) && order.accounts.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Hasil Akun &amp; Link</p>
                {order.accounts.map((acc, idx) => {
                  const links = extractJaspayLinks(acc);
                  const copyAll = formatJaspayAccountCopy(acc, links);
                  const isOk = acc.status === "success" || Boolean(acc.email) || links.length > 0;
                  return (
                    <div
                      key={acc.index ?? idx}
                      className="space-y-2 rounded-xl border border-border/60 bg-background/70 px-3 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {isOk ? (
                            <p className="truncate font-mono">
                              {acc.email ? `${acc.email}${acc.password ? ` | ${acc.password}` : ""}` : `Hasil #${(acc.index ?? idx) + 1}`}
                            </p>
                          ) : (
                            <p className="text-destructive">Akun #{(acc.index ?? idx) + 1} gagal (saldo dikembalikan)</p>
                          )}
                        </div>
                        {isOk && copyAll && (
                          <button
                            type="button"
                            onClick={() => copyText(copyAll)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                            aria-label="Salin semua"
                          >
                            {copied === copyAll ? (
                              <CheckCircle2 className="size-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="size-3.5" />
                            )}
                            <span>Salin Semua</span>
                          </button>
                        )}
                      </div>
                      {links.length > 0 && (
                        <div className="space-y-1.5 border-t border-border/40 pt-2">
                          {links.map((lk, lIdx) => (
                            <div key={`${lk.url}-${lIdx}`} className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-2.5 py-1.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold text-emerald-400">{lk.label}</p>
                                <p className="truncate font-mono text-[11px] text-muted-foreground">{lk.url}</p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <a
                                  href={lk.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-bold text-[#101113] hover:opacity-90"
                                >
                                  <ExternalLink className="size-3" /> Buka
                                </a>
                                <button
                                  type="button"
                                  onClick={() => copyText(lk.url)}
                                  className="inline-flex items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                                  aria-label={`Salin ${lk.label}`}
                                >
                                  {copied === lk.url ? <CheckCircle2 className="size-3 text-emerald-400" /> : <Copy className="size-3" />}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {(() => {
              const { accounts: _ignored, ...rest } = order;
              const topLinks = extractJaspayLinks(rest);
              if (!topLinks.length) return null;
              return (
                <div className="space-y-2">
                  <p className="text-xs font-semibold">Link Pesanan</p>
                  {topLinks.map((lk, lIdx) => (
                    <div key={`${lk.url}-${lIdx}`} className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/70 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold text-emerald-400">{lk.label}</p>
                        <p className="truncate font-mono text-[11px] text-muted-foreground">{lk.url}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-[#101113]"
                        >
                          <ExternalLink className="size-3" /> Buka
                        </a>
                        <button
                          type="button"
                          onClick={() => copyText(lk.url)}
                          className="inline-flex items-center rounded-md border border-border/60 px-2 py-1 text-muted-foreground hover:text-foreground"
                        >
                          {copied === lk.url ? <CheckCircle2 className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>
        ) : selected ? (
          <section className="space-y-4 rounded-2xl border border-border/60 bg-card/70 p-5">
            <div className="flex items-center gap-3">
              <AppLogo productKey={selected.key} name={selected.name} />
              <div>
                <h2 className="text-base font-bold">{selected.name}</h2>
                <p className="text-xs text-muted-foreground">
                  {getDisplayUnitPrice(selected) > 0 ? `${formatRp(getDisplayUnitPrice(selected))} / akun` : "Harga sesuai pilihan"}
                </p>
              </div>
            </div>
            {supportsMode && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Pilih Mode Akun</label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={accountMode === "sendiri"}
                    onClick={() => changeAccountMode("sendiri")}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      accountMode === "sendiri"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border/60 bg-background/60 text-muted-foreground"
                    }`}
                  >
                    Akun Sendiri
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={accountMode === "baru"}
                    onClick={() => changeAccountMode("baru")}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      accountMode === "baru"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border/60 bg-background/60 text-muted-foreground"
                    }`}
                  >
                    Akun Baru
                  </Button>
                </div>
              </div>
            )}
            {!supportsMode && <p className="text-xs font-semibold text-muted-foreground">Akun Baru</p>}
            {modeChosen && <>
            {durationChoices.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">Durasi</label>
                <div className="flex flex-wrap gap-2">
                  {durationChoices.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDuration(d)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                        duration === d
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/60 text-muted-foreground"
                      }`}
                    >
                      {d} Hari
                    </button>
                  ))}
                </div>
              </div>
            )}
            {supportsMode && accountMode === "sendiri" && ownAccounts.map((account, index) => (
              <div key={index} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor={`own-email-${index}`} className="text-xs font-semibold text-muted-foreground">Email Akun {qty > 1 ? index + 1 : ""}</label>
                  <Input id={`own-email-${index}`} type="email" autoComplete="off" value={account.email} onChange={(e) => setOwnAccounts((prev) => prev.map((a, i) => i === index ? { ...a, email: e.target.value } : a))} placeholder="Email akun Anda" />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor={`own-password-${index}`} className="text-xs font-semibold text-muted-foreground">Password Akun {qty > 1 ? index + 1 : ""}</label>
                  <Input id={`own-password-${index}`} type="password" autoComplete="new-password" value={account.password} onChange={(e) => setOwnAccounts((prev) => prev.map((a, i) => i === index ? { ...a, password: e.target.value } : a))} placeholder="Password akun Anda" />
                </div>
              </div>
            ))}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-muted-foreground">
                  Jumlah (maks {selected.qty_max || 10})
                </label>
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Kurangi jumlah akun"
                    onClick={() => changeQty(qty - 1)}
                  >
                    -
                  </Button>
                  <span className="min-w-8 text-center text-sm font-bold">{qty}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Tambah jumlah akun"
                    onClick={() => changeQty(qty + 1)}
                  >
                    +
                  </Button>
                </div>
              </div>
            {selected.options?.["password"] && !(supportsMode && accountMode === "sendiri") && (
              <div className="space-y-1.5">
                <label htmlFor="new-account-password" className="text-xs font-semibold text-muted-foreground">
                  Password Akun Baru
                </label>
                <Input
                  id="new-account-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password yang diinginkan"
                />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">Metode Pembayaran</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("qris")}
                  className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                    paymentMethod === "qris"
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border/60 bg-background/60 text-muted-foreground"
                  }`}
                >
                  QRIS
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("balance")}
                  className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                    paymentMethod === "balance"
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border/60 bg-background/60 text-muted-foreground"
                  }`}
                >
                  Saldo Xensyisme
                </button>
              </div>
            </div>
            {getDisplayUnitPrice(selected) > 0 && (
              <div className="flex items-center justify-between border-t border-border/60 pt-3 text-sm font-bold">
                <span className="text-muted-foreground font-normal">Total Bayar</span>
                <span>
                  {formatRp(
                    getDisplayUnitPrice(selected) *
                      qty,
                  )}
                </span>
              </div>
            )}
            <Button className="w-full" disabled={submitting} onClick={submitOrder}>
              {submitting
                ? "Memproses..."
                : paymentMethod === "qris"
                  ? `Bayar QRIS (${qty}x)`
                  : `Bayar Saldo (${qty}x)`}
            </Button>
            </>}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </section>
        ) : tab === "status" ? (
          loadingOrders ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="size-6 animate-spin" />
            </div>
          ) : orders.length === 0 ? (
            <section className="rounded-2xl border border-border/60 bg-card/60 p-8 text-center text-xs text-muted-foreground">
              Belum ada pesanan Jaspay. Pesanan yang Anda buat akan tampil di sini lengkap dengan persentase progresnya.
            </section>
          ) : (
            <div className="space-y-2.5">
              {orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => void openOrderStatus(o)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/70 px-4 py-3.5 text-left transition hover:border-primary/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{o.product_name} ({o.qty}x)</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatRp(o.total)} · {o.payment_method === "qris" ? "QRIS" : "Saldo"}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold uppercase">
                    {o.status}
                  </span>
                </button>
              ))}
            </div>
          )
        ) : loading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
          </div>
        ) : error ? (
          <section className="rounded-2xl border border-border/60 bg-card/60 p-6 text-center space-y-3">
            <AlertCircle className="mx-auto size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button variant="outline" size="sm" onClick={() => void loadProducts(true)}>
              Coba Lagi
            </Button>
          </section>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {products.map((p) => (
              <Button
                key={p.key}
                type="button"
                onClick={() => selectProduct(p)}
                variant="ghost"
                className="h-auto justify-start gap-3 whitespace-normal rounded-2xl border border-border/60 bg-card/70 p-3.5 text-left transition-colors hover:border-foreground/30"
              >
                <AppLogo productKey={p.key} name={p.name} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-foreground">{p.name}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {p.unit_price > 0 ? formatRp(p.unit_price) : "Ready Stok"}
                  </p>
                </div>
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}