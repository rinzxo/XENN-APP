import { useEffect, useRef, useState } from "react";
import { ArrowRightLeft, Check, Copy, ExternalLink, FileUp, LoaderCircle, RotateCcw, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { converterRequest, netflixLoginUrl, NF_CONVERTER_URL, readConverterToken } from "@/lib/nf-converter";

export function NfConverter() {
  const [cookie, setCookie] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const content = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = content.current;
    if (!element || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: element.scrollHeight }, window.location.origin));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function reset() {
    controller.current?.abort();
    controller.current = null;
    setPending(false);
    setCookie("");
    setToken("");
    setMessage("");
    setCopied(false);
    setConsent(false);
    if (input.current) input.current.value = "";
  }

  async function convert(event: React.FormEvent) {
    event.preventDefault();
    if (!cookie.trim() || !consent || pending) return;
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setMessage("");
    setToken("");
    setCopied(false);
    const timeout = window.setTimeout(() => request.abort(), 60000);
    try {
      const response = await fetch(NF_CONVERTER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(converterRequest(cookie)),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: request.signal,
      });
      if (!response.ok) throw new Error("Layanan converter sedang tidak tersedia. Coba lagi nanti.");
      const result = readConverterToken(await response.json());
      setToken(result);
      setCookie("");
      if (input.current) input.current.value = "";
    } catch (error) {
      if (controller.current !== request) return;
      setMessage(request.signal.aborted
        ? "Konversi terlalu lama. Silakan coba lagi."
        : error instanceof TypeError
          ? "Tidak dapat terhubung ke converter. Periksa koneksi atau coba lagi nanti."
          : error instanceof Error ? error.message : "Konversi gagal. Silakan coba lagi.");
    } finally {
      window.clearTimeout(timeout);
      if (controller.current === request) {
        controller.current = null;
        setPending(false);
      }
    }
  }

  const loginUrl = netflixLoginUrl(token);
  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <ArrowRightLeft className="size-6 text-foreground" aria-hidden="true" />
          <div><h1 className="text-base font-bold">NF Converter</h1><p className="mt-1 text-xs text-muted-foreground">Cookie to Token</p></div>
        </div>
        <Button variant="ghost" size="icon" title="Tutup converter" aria-label="Tutup converter" onClick={() => {
          reset();
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>
      <form onSubmit={convert} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="nf-cookie" className="text-xs font-semibold">Cookie Netflix</label>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" title="Unggah file TXT" aria-label="Unggah file TXT" disabled={pending} onClick={() => input.current?.click()}><FileUp /></Button>
            <Button type="button" variant="ghost" size="icon-sm" title="Bersihkan" aria-label="Bersihkan" onClick={reset}><RotateCcw /></Button>
          </div>
        </div>
        <input ref={input} className="hidden" type="file" accept=".txt,.json,text/plain,application/json" onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          try { setCookie(await file.text()); setMessage(""); setToken(""); }
          catch { setMessage("File tidak dapat dibaca."); }
          event.target.value = "";
        }} />
        <textarea id="nf-cookie" value={cookie} disabled={pending} onChange={event => { setCookie(event.target.value); setToken(""); setMessage(""); }} placeholder="Tempel cookie akun milikmu" autoComplete="off" autoCapitalize="off" spellCheck={false} className="min-h-36 w-full resize-y rounded-md border border-input bg-card p-3 font-mono text-xs leading-6 placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50" />
        <div className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><p>Cookie memberi akses akun. Xensyisme tidak menyimpannya; proses dilakukan oleh <a href="https://cknetflix.vercel.app/" target="_blank" rel="noreferrer" className="underline">cknetflix.vercel.app</a>.</p></div>
        <label className="flex cursor-pointer items-start gap-2 text-xs leading-5"><input type="checkbox" checked={consent} disabled={pending} onChange={event => setConsent(event.target.checked)} className="mt-1 size-4 shrink-0 accent-primary" /><span>Saya pemilik akun atau mendapat izin, dan setuju cookie dikirim ke layanan tersebut.</span></label>
        <Button type="submit" disabled={!cookie.trim() || !consent || pending} className="w-full">{pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <ArrowRightLeft />}{pending ? "Memproses..." : "Konversi ke Token"}</Button>
        {message && <p role="alert" className="flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}
      </form>
      {token && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Hasil konversi">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Check className="size-4 text-success" />Token berhasil dibuat</h2>
        <textarea aria-label="Token hasil konversi" readOnly value={token} className="min-h-24 w-full resize-y rounded-md border border-input bg-card p-3 font-mono text-xs leading-5" />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(token); setCopied(true); setMessage(""); }
            catch { setMessage("Tidak bisa menyalin otomatis. Salin token dari kolom hasil."); }
          }}>{copied ? <Check /> : <Copy />}{copied ? "Tersalin" : "Salin Token"}</Button>
          {loginUrl && <Button variant="outline" asChild><a href={loginUrl} target="_blank" rel="noreferrer"><ExternalLink />Buka Netflix</a></Button>}
        </div>
      </section>}
    </main>
  );
}