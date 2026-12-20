import { useEffect, useRef, useState } from "react";
import { customerSessionHeaders } from "@/lib/customer-session";
import { Check, Copy, ExternalLink, LoaderCircle, Monitor, ShieldCheck, Smartphone, Sparkles, Tv, X } from "lucide-react";
import nfLogo from "@/assets/nf-xen-logo.jpg.asset.json";
import { Button } from "@/components/ui/button";

type Links = { pc: string; android: string; tv: string };
type HCaptcha = { render: (el: HTMLElement, opts: Record<string, unknown>) => string; reset: (id?: string) => void };
declare global { interface Window { hcaptcha?: HCaptcha } }

const SITEKEY = "82acbbec-0256-453e-8504-b76a08c8dac0";
const DEVICES = [
  { key: "pc", label: "PC", Icon: Monitor },
  { key: "android", label: "Android", Icon: Smartphone },
  { key: "tv", label: "TV", Icon: Tv },
] as const;

function loadHCaptcha() {
  return new Promise<HCaptcha>((resolve, reject) => {
    if (window.hcaptcha) return resolve(window.hcaptcha);
    const script = document.createElement("script");
    script.src = "https://js.hcaptcha.com/1/api.js?render=explicit";
    script.async = true;
    script.onload = () => {
      const wait = setInterval(() => { if (window.hcaptcha) { clearInterval(wait); resolve(window.hcaptcha); } }, 100);
      setTimeout(() => { clearInterval(wait); if (!window.hcaptcha) reject(new Error("CAPTCHA tidak termuat.")); }, 10_000);
    };
    script.onerror = () => reject(new Error("CAPTCHA tidak termuat."));
    document.head.appendChild(script);
  });
}

export function NfXen() {
  const [allowed, setAllowed] = useState(false);
  const [quota, setQuota] = useState<{ used: number; limit: number | null; remaining: number | null } | null>(null);
  const [message, setMessage] = useState("");
  const [captcha, setCaptcha] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ links: Links; expiry: string | null; plan: string | null; country: string | null } | null>(null);
  const [copied, setCopied] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const content = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch("/api/public/c/tool_access", {
          method: "POST",
          credentials: "same-origin",
          headers: customerSessionHeaders("application/json"),
          body: "{}",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.ok) setMessage(data.message || "Silakan join Reseller untuk menggunakan NF XEN.");
        else {
          setAllowed(true);
          if (data.nf_quota) setQuota(data.nf_quota);
        }
      } catch {
        if (!controller.signal.aborted) setMessage("Tidak dapat memeriksa akses. Silakan coba lagi.");
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!allowed || !box.current || widget.current) return;
    loadHCaptcha().then((h) => {
      if (!box.current || widget.current) return;
      widget.current = h.render(box.current, {
        sitekey: SITEKEY,
        theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
        callback: (t: string) => { setCaptcha(t); setMessage(""); },
        "expired-callback": () => setCaptcha(""),
        "error-callback": () => { setCaptcha(""); setMessage("CAPTCHA gagal dimuat. Coba lagi."); },
      });
    }).catch((e: Error) => setMessage(e.message));
  }, [allowed]);

  function resetCaptcha() {
    setCaptcha("");
    if (widget.current) window.hcaptcha?.reset(widget.current);
  }

  async function create() {
    if (!captcha || pending) return;
    setPending(true);
    setMessage("");
    setResult(null);
    setCopied("");
    try {
      const res = await fetch("/api/public/nf-xen", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ htoken: captcha }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.nf_quota) setQuota(data.nf_quota);
      if (!res.ok) throw new Error(data.error || "Gagal membuat link.");
      setResult(data);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan.");
    } finally {
      setPending(false);
      resetCaptcha();
    }
  }

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <img src={nfLogo.url} alt="" width={40} height={40} className="size-10 rounded-lg object-cover" />
          <div><h1 className="text-base font-bold">NF XEN V1</h1><p className="mt-1 text-xs text-muted-foreground">Create link PC, Android, dan TV</p></div>
        </div>
        <Button variant="ghost" size="icon" aria-label="Tutup NF XEN" title="Tutup NF XEN" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>
      {!allowed && !message && <div className="flex justify-center p-8"><LoaderCircle aria-label="Memeriksa akses" className="animate-spin motion-reduce:animate-none" /></div>}
      {allowed && <>
        {quota && (
          <div className="mb-3 flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
            <span className="text-muted-foreground">Kuota Create Netflix hari ini</span>
            <span className={quota.remaining === 0 ? "font-bold text-destructive" : "font-bold text-foreground"}>
              {quota.limit === null ? "Tanpa Batas" : `${quota.remaining} / ${quota.limit} tersisa`}
            </span>
          </div>
        )}
        <p className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4" aria-hidden="true" />Centang CAPTCHA di bawah, lalu tekan Create.</p>
        <div ref={box} className="mb-4 flex min-h-[78px] justify-center" />
        <Button onClick={create} disabled={!captcha || pending || quota?.remaining === 0} className="w-full">
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}
          {pending ? "Sedang membuat..." : quota?.remaining === 0 ? "Kuota Hari Ini Habis (Reset 00:00 WIB)" : "Create"}
        </Button>
      </>}
      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}
      {result && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Hasil create">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Check className="size-4 text-success" />Link berhasil dibuat</h2>
        {(result.plan || result.country) && <p className="text-xs text-muted-foreground">{[result.plan, result.country].filter(Boolean).join(" · ")}</p>}
        {result.expiry && <p className="text-xs text-muted-foreground">Berlaku sampai {result.expiry}</p>}
        {DEVICES.map(({ key, label, Icon }) => {
          const url = result.links[key];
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
