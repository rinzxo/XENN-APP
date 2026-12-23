import { useEffect, useRef, useState } from "react";
import { customerSessionHeaders } from "@/lib/customer-session";
import { Check, Copy, LoaderCircle, Mail, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type Quota = { used: number; limit: number | null; remaining: number | null };
type AutoAccount = Record<string, unknown>;
type VerifyResult = {
  email: string;
  uid: string | null;
  membershipStatus: string;
  planName: string;
  orderId: string | null;
  validUntil: string | null;
};

export function AmXen() {
  const [ready, setReady] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [tab, setTab] = useState<"auto" | "manual">("auto");
  const [message, setMessage] = useState("");
  const [info, setInfo] = useState("");
  const [pending, setPending] = useState(false);
  const [account, setAccount] = useState<AutoAccount | null>(null);
  const [email, setEmail] = useState("");
  const [link, setLink] = useState("");
  const [sent, setSent] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [copied, setCopied] = useState("");
  const content = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const observer = new ResizeObserver(() =>
      window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/public/am-xen", {
          method: "GET",
          credentials: "same-origin",
          headers: customerSessionHeaders(),
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          setMessage(data.error || "Silakan masuk terlebih dahulu untuk memakai AM XEN.");
        } else {
          setSubscribed(Boolean(data.subscribed));
          if (data.quota) setQuota(data.quota);
          setReady(true);
        }
      } catch {
        if (!controller.signal.aborted) setMessage("Tidak dapat memeriksa akses. Silakan coba lagi.");
      }
    })();
    return () => controller.abort();
  }, []);

  async function copy(val: string, key: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(key);
      setTimeout(() => setCopied((prev) => (prev === key ? "" : prev)), 2000);
    } catch {
      setMessage("Tidak bisa menyalin otomatis.");
    }
  }

  async function runAutoCreate() {
    if (pending) return;
    setPending(true);
    setMessage("");
    setInfo("");
    setAccount(null);
    try {
      const res = await fetch("/api/public/am-xen", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ mode: "auto" }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.quota) setQuota(data.quota);
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal membuat akun Alight Motion.");
      setAccount(data.account || {});
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan.");
    } finally {
      setPending(false);
    }
  }

  async function runSendLink() {
    if (pending || !email.trim()) return;
    setPending(true);
    setMessage("");
    setInfo("");
    setVerifyResult(null);
    try {
      const res = await fetch("/api/public/am-xen", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ mode: "send", email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.quota) setQuota(data.quota);
      if (!res.ok || !data.ok) throw new Error(data.error || "Gagal mengirim link verifikasi.");
      setSent(true);
      setInfo(data.message || "Link verifikasi terkirim ke email kamu.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan.");
    } finally {
      setPending(false);
    }
  }

  async function runVerify() {
    if (pending || !email.trim() || !link.trim()) return;
    setPending(true);
    setMessage("");
    setInfo("");
    setVerifyResult(null);
    try {
      const res = await fetch("/api/public/am-xen", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ mode: "verify", email: email.trim(), link: link.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.quota) setQuota(data.quota);
      if (!res.ok || !data.ok) throw new Error(data.error || "Aktivasi Pro gagal.");
      setVerifyResult(data.result);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan.");
    } finally {
      setPending(false);
    }
  }

  const quotaExhausted = !subscribed && quota !== null && quota.remaining === 0;
  const displayFields = account
    ? Object.entries(account).filter(
        ([k, v]) => v !== null && v !== undefined && v !== "" && !["status", "success", "ok"].includes(k),
      )
    : [];

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <img src="/logos/apps/alight-motion.png" alt="Alight Motion" width={40} height={40} className="size-10 rounded-lg object-cover" />
          <div>
            <h1 className="text-base font-bold">Alight Motion (AM XEN)</h1>
            <p className="mt-1 text-xs text-muted-foreground">Auto Create akun Alight Motion Pro instan</p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Tutup AM XEN"
          title="Tutup AM XEN"
          onClick={() => {
            if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
            else window.location.assign("/");
          }}
        >
          <X />
        </Button>
      </header>

      {!ready && !message && (
        <div className="flex justify-center p-8">
          <LoaderCircle aria-label="Memeriksa akses" className="animate-spin motion-reduce:animate-none" />
        </div>
      )}

      {ready && (
        <>
          {quota && (
            <div className="mb-4 flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
              <span className="text-muted-foreground">
                {subscribed ? "Status Langganan Aktif" : "Kuota Free User hari ini"}
              </span>
              <span className={quotaExhausted ? "font-bold text-destructive" : "font-bold text-foreground"}>
                {quota.limit === null ? "Tanpa Batas" : `${quota.remaining} / ${quota.limit} tersisa`}
              </span>
            </div>
          )}

          <div className="mb-4 grid grid-cols-2 gap-2">
            <Button type="button" variant={tab === "auto" ? "default" : "outline"} size="sm" onClick={() => { setTab("auto"); setMessage(""); }}>
              <Sparkles className="size-3.5" />
              Buat Otomatis
            </Button>
            <Button type="button" variant={tab === "manual" ? "default" : "outline"} size="sm" onClick={() => { setTab("manual"); setMessage(""); }}>
              <Mail className="size-3.5" />
              Email Sendiri
            </Button>
          </div>

          {tab === "auto" ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Tekan tombol di bawah untuk membuat akun Alight Motion Pro secara otomatis. Hasil langsung muncul di layar.
              </p>
              <Button onClick={runAutoCreate} disabled={pending || quotaExhausted} className="w-full">
                {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
                {pending
                  ? "Sedang membuat akun..."
                  : quotaExhausted
                    ? "Kuota Hari Ini Habis (Reset 00:00 WIB)"
                    : "Buat Akun Alight Motion Gratis"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="amEmail" className="block text-xs font-medium text-muted-foreground">
                  1. Masukkan Email Kamu
                </label>
                <div className="flex gap-2">
                  <input
                    id="amEmail"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="flex-1 rounded-md border border-input bg-card px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <Button type="button" size="sm" onClick={runSendLink} disabled={pending || !email.trim() || quotaExhausted}>
                    {pending ? <LoaderCircle className="size-3.5 animate-spin" /> : "Kirim Link"}
                  </Button>
                </div>
              </div>

              {(sent || link) && (
                <div className="space-y-1.5">
                  <label htmlFor="amLink" className="block text-xs font-medium text-muted-foreground">
                    2. Tempel Magic Link dari Inbox Email
                  </label>
                  <input
                    id="amLink"
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-md border border-input bg-card px-3 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <Button type="button" onClick={runVerify} disabled={pending || !link.trim() || quotaExhausted} className="w-full">
                    {pending ? <LoaderCircle className="animate-spin" /> : <Check />}
                    {pending ? "Mengaktifkan Pro..." : "Verifikasi & Aktifkan Pro"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {info && <p className="mt-4 rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground">{info}</p>}
      {message && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive">
          <X className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      )}

      {account && (
        <section className="mt-6 space-y-2.5 border-t border-border pt-5" aria-label="Hasil akun Alight Motion">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Check className="size-4 text-success" />
            Akun Alight Motion berhasil dibuat
          </h2>
          {displayFields.map(([k, v]) => {
            const val = typeof v === "string" ? v : JSON.stringify(v);
            return (
              <div key={k} className="flex items-center justify-between gap-2 rounded-md border border-input bg-card p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{k}</div>
                  <div className="truncate font-mono text-xs text-foreground">{val}</div>
                </div>
                <Button size="sm" variant="secondary" onClick={() => copy(val, k)}>
                  {copied === k ? <Check /> : <Copy />}
                  {copied === k ? "Tersalin" : "Salin"}
                </Button>
              </div>
            );
          })}
        </section>
      )}

      {verifyResult && (
        <section className="mt-6 space-y-2 border-t border-border pt-5" aria-label="Hasil aktivasi Alight Motion">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Check className="size-4 text-success" />
            Alight Motion Pro Aktif!
          </h2>
          <div className="space-y-1 rounded-md border border-input bg-card p-3 text-xs">
            <div><span className="text-muted-foreground">Email:</span> <span className="font-mono">{verifyResult.email}</span></div>
            <div><span className="text-muted-foreground">Paket:</span> {verifyResult.planName}</div>
            <div><span className="text-muted-foreground">Status:</span> <span className="font-bold text-success">{verifyResult.membershipStatus}</span></div>
            {verifyResult.validUntil && <div><span className="text-muted-foreground">Berlaku sampai:</span> {verifyResult.validUntil}</div>}
          </div>
        </section>
      )}
    </main>
  );
}
