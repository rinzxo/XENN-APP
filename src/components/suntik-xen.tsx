import { useEffect, useMemo, useRef, useState } from "react";
import { Check, LoaderCircle, Rocket, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";
import { ownerDirect } from "@/lib/owner-direct";
import { OwnerSiteFrame } from "@/components/owner-site-frame";
import { SUNTIK_ORIGIN, readSmmOrder, readSmmServices, validSmmLink } from "@/lib/suntik-xen";
import type { SmmResult, SmmService } from "@/lib/suntik-xen";

export function SuntikXen({ title = "Suntik Xen" }: { title?: string } = {}) {
  const content = useRef<HTMLElement>(null);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [services, setServices] = useState<SmmService[]>([]);
  const [category, setCategory] = useState("");
  const [serviceId, setServiceId] = useState(0);
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<SmmResult | null>(null);
  const [siteMode, setSiteMode] = useState(false);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  async function load() {
    setLoading(true); setMessage("");
    try {
      const res = await fetch("/api/public/suntik-xen", { credentials: "same-origin", headers: customerSessionHeaders() });
      const data = await res.json().catch(() => null);
      if (res.status === 403 || res.status === 503) { setAllowed(false); setMessage(data?.error || "Khusus Reseller."); return; }
      setAllowed(true);
      // Prefer direct browser call first so each user uses their own IP/cooldown; fall back to server list if CORS blocks.
      let list: SmmService[] = [];
      try { const direct = await ownerDirect("/api/smm/services"); if (direct.ok) list = readSmmServices(JSON.parse(direct.text)); } catch { /* fallback to server list */ }
      if (!list.length && res.ok && data) list = data.services;
      setServices(list);
      if (list.length) { setCategory(list[0]!.category); setServiceId((list.find((s) => s.available) ?? list[0]!).id); }
      else setSiteMode(true);
    } catch { setMessage("Tidak dapat memeriksa akses. Coba muat ulang."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  const categories = useMemo(() => [...new Set(services.map((s) => s.category).filter(Boolean))], [services]);
  const shown = services.filter((s) => !category || s.category === category);
  const selected = services.find((s) => s.id === serviceId);

  async function order() {
    if (pending || !selected) return;
    if (!validSmmLink(link)) { setMessage("Isi link https yang benar."); return; }
    setPending(true); setMessage(""); setResult(null);
    try {
      // Try direct browser IP first so each user keeps their own cooldown/limit; fall back to server adapter only if CORS blocks.
      try {
        const direct = await ownerDirect("/api/smm/order", { method: "POST", body: { serviceId: selected.id, link: link.trim(), stream: true }, timeoutMs: 90000 });
        if (direct.status === 429) throw new Error("Sedang cooldown / rate-limit (429). Coba lagi beberapa menit lagi.");
        if (direct.ok) { setResult(readSmmOrder(direct.text)); return; }
      } catch (directErr) {
        if (directErr instanceof Error && directErr.message.includes("429")) throw directErr;
      }
      const res = await fetch("/api/public/suntik-xen", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders("application/json"), body: JSON.stringify({ serviceId: selected.id, link: link.trim() }) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.result) { setResult(data.result); return; }
      throw new Error(data.error || "Gagal mengirim pesanan.");
    } catch (error) {
      setMessage(error instanceof Error && error.name !== "TypeError" ? error.message : "Layanan tidak dapat dihubungi. Coba lagi nanti.");
    } finally { setPending(false); }
  }

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><Rocket className="size-5" /></span>
          <div className="min-w-0"><h1 className="text-base font-bold">{title}</h1><p className="mt-1 text-xs text-muted-foreground">SMM gratis untuk TikTok, Instagram, dan lainnya (jalur IP perangkat)</p></div>
        </div>
        <Button variant="ghost" size="icon" title="Tutup" aria-label="Tutup" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>
      {loading && <p role="status" className="mb-4 text-xs text-muted-foreground">Memuat layanan Suntik Xen...</p>}
      {allowed && siteMode && <OwnerSiteFrame title="Suntik Xen" tab="smm" />}
      {allowed && !siteMode && <aside className="mt-4 mb-4 space-y-2 rounded-lg border border-border p-3">
        <p className="text-xs leading-5 text-muted-foreground">Jika verifikasi sesi gagal (530), coba buka situs asal di tab terpisah. Pesanan belum dinyatakan berhasil; jangan kirim ulang jika statusnya belum jelas.</p>
        <Button asChild variant="outline" className="w-full"><a href={SUNTIK_ORIGIN} target="_blank" rel="noopener noreferrer">Buka Suntik di situs asal</a></Button>
      </aside>}
      {allowed && !siteMode && services.length > 0 && <section className="space-y-4" aria-label="Form Suntik Xen">
        {categories.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Platform">
          {categories.map((c) => <Button key={c} size="sm" variant={c === category ? "default" : "outline"} onClick={() => { setCategory(c); const first = services.find((s) => s.category === c && s.available) ?? services.find((s) => s.category === c); if (first) setServiceId(first.id); }}>{c}</Button>)}
        </div>}
        <div className="space-y-2">
          <label htmlFor="smm-service" className="block text-sm font-semibold">Layanan</label>
          <select id="smm-service" value={serviceId} disabled={pending} onChange={(e) => setServiceId(Number(e.target.value))} className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-3 text-sm">
            {shown.map((s) => <option key={s.id} value={s.id} disabled={!s.available}>{s.label} · ID {s.id}{s.available ? "" : " · Tidak tersedia"}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <label htmlFor="smm-link" className="block text-sm font-semibold">Link Target</label>
          <input id="smm-link" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://vt.tiktok.com/..." className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
        </div>
        <Button className="w-full" onClick={order} disabled={pending || !selected?.available || !link.trim()}>
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Send />}{pending ? "Memproses pesanan..." : "Kirim Pesanan"}
        </Button>
      </section>}
      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}
      {!loading && !siteMode && (!allowed || !services.length) && message && <Button variant="outline" className="mt-3 w-full" onClick={() => void load()}>Coba lagi</Button>}
      {result && <section className="mt-6 space-y-2 border-t border-border pt-5" aria-label="Status pesanan">
        <h2 className={`flex items-center gap-2 text-sm font-semibold ${result.success ? "" : "text-destructive"}`}>{result.success ? <Check className="size-4 text-success" /> : <X className="size-4" />}{result.message}</h2>
        {result.steps.length > 0 && <ol className="space-y-1 text-xs text-muted-foreground">{result.steps.map((s, i) => <li key={i}>• {s}</li>)}</ol>}
      </section>}
    </main>
  );
}
