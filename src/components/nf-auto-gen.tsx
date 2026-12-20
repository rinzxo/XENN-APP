import { useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, LoaderCircle, Monitor, ShieldCheck, Smartphone, Sparkles, Tv, X } from "lucide-react";
import nfLogo from "@/assets/nf-xen-logo.jpg.asset.json";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";
import { NF_V2_SITEKEY, readCountries, readGeneratedLinks } from "@/lib/nf-v2";
import { ownerDirect } from "@/lib/owner-direct";
import { OwnerSiteFrame } from "@/components/owner-site-frame";
import type { NfCountry } from "@/lib/nf-v2";

type Links = { pc: string | null; android: string | null; tv: string | null };

const DEVICES = [
  { key: "pc", label: "PC", Icon: Monitor },
  { key: "android", label: "Android", Icon: Smartphone },
  { key: "tv", label: "TV", Icon: Tv },
] as const;

export function NfAutoGen() {
  const [pending, setPending] = useState(false);
  const [links, setLinks] = useState<Links | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [quota, setQuota] = useState<{ used: number; limit: number | null; remaining: number | null } | null>(null);
  const [countries, setCountries] = useState<NfCountry[]>([]);
  const [country, setCountry] = useState("RANDOM");
  const [search, setSearch] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [countryWarning, setCountryWarning] = useState("");
  const [loading, setLoading] = useState(true);
  const [siteMode, setSiteMode] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState("");
  const content = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = content.current;
    if (!element || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: element.scrollHeight }, window.location.origin));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  async function loadCountries(signal?: AbortSignal) {
    setLoading(true);
    setMessage("");
    setCountryWarning("");
    let accessGranted = allowed;
    try {
      if (!accessGranted) {
        const accessRes = await fetch("/api/public/c/tool_access", {
          method: "POST",
          credentials: "same-origin",
          headers: customerSessionHeaders("application/json"),
          body: "{}",
          ...(signal ? { signal } : {}),
        });
        const accessData = await accessRes.json().catch(() => ({}));
        if (!accessRes.ok || !accessData.ok) {
          setAllowed(false);
          setMessage(accessData.message || accessData.error || "Khusus Reseller. Silahkan join Reseller.");
          return;
        }
        accessGranted = true;
        setAllowed(true);
        if (accessData.nf_quota) setQuota(accessData.nf_quota);
      }

      const res = await fetch("/api/public/nf-auto-gen", { credentials: "same-origin", headers: customerSessionHeaders(), ...(signal ? { signal } : {}) });
      const data = await res.json().catch(() => null);
      if (data?.nf_quota) setQuota(data.nf_quota);
      if (res.status === 403) { setAllowed(false); setMessage(data?.error || "Khusus Reseller."); return; }
      if (!data || (!res.ok && res.status !== 502)) throw new Error("Gagal memuat layanan.");
      let list = readCountries({ data: { countries: data.countries } });
      if (!list.length) {
        try { const direct = await ownerDirect("/api/countries?limit=250"); if (direct.ok) list = readCountries(JSON.parse(direct.text)); } catch { /* provider blocked */ }
      }
      setCountries(list);
      setCountryWarning("");
      const curQuota = data?.nf_quota ?? quota;
      if (!list.length && curQuota?.limit === null) setSiteMode(true);
      else if (!list.length && curQuota?.remaining === 0) setMessage("Kuota Create Netflix hari ini sudah habis. Reset jam 00:00 WIB.");
    } catch {
      if (!signal?.aborted) {
        if (accessGranted && quota?.limit === null) setSiteMode(true);
        else setMessage("Tidak dapat memeriksa akses atau daftar negara. Coba muat ulang.");
      }
    } finally { if (!signal?.aborted) setLoading(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadCountries(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!allowed || siteMode) return;
    let cancelled = false;
    function render() {
      if (cancelled || !window.hcaptcha || !box.current || widget.current !== null) return;
      widget.current = window.hcaptcha.render(box.current, {
        sitekey: NF_V2_SITEKEY,
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        callback: (token: string) => { setCaptcha(token); setMessage(""); },
        "expired-callback": () => setCaptcha(""),
        "error-callback": () => { setCaptcha(""); setSiteMode(true); },
      });
    }
    let script: HTMLScriptElement | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    if (window.hcaptcha) render();
    else {
      script = document.createElement("script");
      script.src = "https://js.hcaptcha.com/1/api.js?render=explicit&hl=id";
      script.async = true;
      script.onload = () => {
        render();
        if (widget.current !== null) return;
        timer = setInterval(() => { if (window.hcaptcha) { clearInterval(timer); render(); } }, 100);
        timeout = setTimeout(() => { clearInterval(timer); if (!cancelled && widget.current === null) setMessage("CAPTCHA tidak termuat. Silakan muat ulang."); }, 10000);
      };
      script.onerror = () => { if (!cancelled) setMessage("CAPTCHA tidak termuat. Silakan muat ulang."); };
      document.head.appendChild(script);
    }
    return () => { cancelled = true; clearInterval(timer); clearTimeout(timeout); if (script) { script.onload = null; script.onerror = null; } };
  }, [allowed, siteMode]);

  async function generate() {
    if (pending || !captcha) return;
    setPending(true);
    setMessage("");
    setLinks(null);
    setCopied("");
    try {
      const res = await fetch("/api/public/nf-auto-gen", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders("application/json"), body: JSON.stringify({ country, hcaptchaToken: captcha }) });
      const data = await res.json().catch(() => ({}));
      if (data.nf_quota) setQuota(data.nf_quota);
      if (res.ok) { setLinks(data.links); return; }
      if (res.status !== 502) throw new Error(data.error || "Gagal menghasilkan link.");
      if (quota && quota.limit !== null && quota.remaining === 0) {
        throw new Error(`Kuota Auto Create Netflix hari ini (${quota.limit}/${quota.limit}) sudah habis. Reset jam 00:00 WIB.`);
      }
      let direct;
      try { direct = await ownerDirect("/api/generate", { method: "POST", body: { count: 1, country, stream: true, excludeEmails: [], hcaptchaToken: captcha }, timeoutMs: 60000 }); }
      catch { throw new Error(data.error || "Layanan NF V2 tidak dapat dihubungi. Coba lagi nanti."); }
      const found = direct.ok ? readGeneratedLinks(direct.text) : null;
      if (!found) throw new Error(direct.status === 400 || direct.status === 401 ? "CAPTCHA ditolak layanan. Selesaikan ulang CAPTCHA." : "Layanan belum mengembalikan link. Coba lagi.");
      const qRes = await fetch("/api/public/c/nf_quota_consume", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders("application/json"), body: "{}" });
      const qData = await qRes.json().catch(() => ({}));
      if (qData.nf_quota) setQuota(qData.nf_quota);
      if (!qRes.ok) throw new Error(qData.message || "Kuota harian sudah habis.");
      setLinks(found);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Terjadi kesalahan jaringan.");
    } finally {
      setPending(false);
      setCaptcha("");
      if (widget.current !== null) window.hcaptcha?.reset(widget.current);
    }
  }

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <img src={nfLogo.url} alt="" width={40} height={40} className="size-10 rounded-lg object-cover" />
          <div><h1 className="text-base font-bold">NF XEN V2</h1><p className="mt-1 text-xs text-muted-foreground">Link NFToken untuk PC, Android, dan TV</p></div>
        </div>
        <Button variant="ghost" size="icon" title="Tutup" aria-label="Tutup" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>
      {loading && <p role="status" className="mb-4 text-xs text-muted-foreground">Memuat layanan NF V2...</p>}
      {allowed && siteMode && <OwnerSiteFrame title="NF XEN V2" tab="auto" />}
      {allowed && !siteMode && !loading && <section className="space-y-4" aria-label="Generator NF V2">
        {quota && (
          <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <span className="text-muted-foreground">Kuota Create Netflix hari ini</span>
            <span className={quota.remaining === 0 ? "font-bold text-destructive" : "font-bold text-foreground"}>
              {quota.limit === null ? "Tanpa Batas" : `${quota.remaining} / ${quota.limit} tersisa`}
            </span>
          </div>
        )}
        <div className="space-y-2">
          <label htmlFor="nf-country-search" className="block text-sm font-semibold">Pilih Negara Cookie</label>
          <input id="nf-country-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama atau kode negara" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm" />
          <label htmlFor="nf-country" className="sr-only">Negara</label>
          <select id="nf-country" value={country} disabled={pending} onChange={(event) => setCountry(event.target.value)} className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-3 text-sm">
            <option value="RANDOM">Acak (Random Country)</option>
            {countries.filter((item) => item.country_code === country || `${item.country_name} ${item.country_code}`.toLowerCase().includes(search.toLowerCase())).map((item) => <option key={item.country_code} value={item.country_code}>{item.country_name} ({item.country_code}) · {item.count.toLocaleString("id-ID")} stok</option>)}
          </select>
          {countries.length > 0 && <p className="text-xs text-muted-foreground">{countries.length} negara · {countries.reduce((sum, item) => sum + item.count, 0).toLocaleString("id-ID")} stok dari layanan</p>}
          {countryWarning && <p role="status" className="text-xs leading-5 text-muted-foreground">{countryWarning}</p>}
          <Button variant="ghost" size="sm" disabled={loading || pending} onClick={() => void loadCountries()}>Muat ulang negara</Button>
        </div>
        <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="size-4 shrink-0" />Selesaikan CAPTCHA sendiri, lalu tekan Create. Satu link dibuat dari negara pilihanmu.</p>
        <div ref={box} className="flex min-h-[78px] justify-center" />
        <Button onClick={generate} disabled={!captcha || pending || quota?.remaining === 0} className="w-full">
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
          {pending ? "Sedang membuat..." : quota?.remaining === 0 ? "Kuota Hari Ini Habis (Reset 00:00 WIB)" : "Create"}
        </Button>
      </section>}
      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}
      {!allowed && !loading && message && <Button variant="outline" className="mt-3 w-full" onClick={() => void loadCountries()}>Coba lagi</Button>}
      {links && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Hasil generate">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Check className="size-4 text-success" />Link berhasil dibuat</h2>
        {DEVICES.map(({ key, label, Icon }) => {
          const url = links[key];
          if (!url) return null;
          return (
            <div key={key} className="flex items-center gap-2 rounded-md border border-input bg-card p-3">
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-sm font-semibold">{label}</span>
              <Button size="sm" variant="secondary" onClick={async () => {
                try { await navigator.clipboard.writeText(url); setCopied(key); } catch { setMessage("Tidak bisa menyalin otomatis."); }
              }}>{copied === key ? <Check /> : <Copy />}{copied === key ? "Tersalin" : "Salin"}</Button>
              <Button size="sm" variant="outline" asChild><a href={url} target="_blank" rel="noreferrer"><ExternalLink />Buka</a></Button>
            </div>
          );
        })}
      </section>}
    </main>
  );
}
