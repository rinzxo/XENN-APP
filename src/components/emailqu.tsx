import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Inbox, KeyRound, LoaderCircle, Mail, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { QuMail } from "@/lib/emailqu";
import { customerSessionHeaders } from "@/lib/customer-session";
import { EmailContent } from "@/components/email-content";

type Result = { email: string; mails: QuMail[] };
type Mode = "inbox" | "outlook";

const STORE = "xensy_emailqu_address";

export function EmailQu() {
  const [mode, setMode] = useState<Mode>("inbox");
  const [address, setAddress] = useState("");
  const [combo, setCombo] = useState("");
  const [consent, setConsent] = useState(false);
  const [active, setActive] = useState("");
  const [data, setData] = useState<Result | null>(null);
  const [mail, setMail] = useState<QuMail | null>(null);
  const [pending, setPending] = useState(false);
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

  useEffect(() => { setAddress(localStorage.getItem(STORE) ?? ""); }, []);

  const call = useCallback(async (payload: Record<string, string>) => {
    const res = await fetch("/api/public/emailqu", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders("application/json"), body: JSON.stringify(payload) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Gagal membuka inbox.");
    return json as Result;
  }, []);

  function switchMode(next: Mode) {
    setMode(next); setData(null); setMail(null); setMessage(""); setActive("");
  }

  async function connect() {
    if (pending) return;
    setMessage(""); setMail(null);
    if (mode === "inbox" && !address.trim()) return;
    if (mode === "outlook" && (!combo.trim() || !consent)) return;
    setPending(true);
    try {
      if (mode === "inbox") {
        const result = await call({ mode, address: address.trim() });
        setData(result); setActive(address.trim());
        localStorage.setItem(STORE, address.trim());
      } else {
        // Outlook combos are sent once, never saved in the browser.
        setData(await call({ mode, combo: combo.trim() }));
      }
    } catch (e) { setData(null); setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan."); }
    finally { setPending(false); }
  }

  const refresh = useCallback(async () => {
    if (!active) return;
    try { setData(await call({ mode: "inbox", address: active })); } catch { /* keep last inbox */ }
  }, [active, call]);

  useEffect(() => {
    if (mode !== "inbox" || !active || mail) return;
    const timer = setInterval(refresh, 8000);
    return () => clearInterval(timer);
  }, [mode, active, mail, refresh]);

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch { setMessage("Tidak bisa menyalin otomatis."); }
  }

  const tab = (value: Mode, label: string) => (
    <button type="button" role="tab" aria-selected={mode === value} onClick={() => switchMode(value)}
      className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${mode === value ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{label}</button>
  );

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Mail className="size-6" aria-hidden="true" />
          <div><h1 className="text-base font-bold">EmailQu</h1><p className="mt-1 text-xs text-muted-foreground">Inbox email dan Outlook Reader</p></div>
        </div>
        <Button variant="ghost" size="icon" title="Tutup" aria-label="Tutup" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>

      <div role="tablist" className="mb-4 flex gap-1 rounded-lg border border-border p-1">
        {tab("inbox", "Inbox EmailQu")}
        {tab("outlook", "Outlook Reader")}
      </div>

      {mode === "inbox" ? (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); connect(); }}>
          <label htmlFor="eq-address" className="text-xs font-semibold">Alamat email</label>
          <Input id="eq-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="nama@domain.com" autoComplete="off" />
          <Button type="submit" disabled={pending || !address.trim()} className="w-full">
            {pending && !data ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Inbox />}Buka Inbox
          </Button>
        </form>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); connect(); }}>
          <label htmlFor="eq-combo" className="text-xs font-semibold">Combo Outlook</label>
          <Textarea id="eq-combo" rows={3} value={combo} onChange={(e) => setCombo(e.target.value)} placeholder="email@outlook.com|password|token" autoComplete="off" spellCheck={false} />
          <label className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
            <span>Saya setuju combo ini dikirim ke layanan EmailQu untuk membaca inbox. Combo tidak disimpan di toko.</span>
          </label>
          <Button type="submit" disabled={pending || !combo.trim() || !consent} className="w-full">
            {pending && !data ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <KeyRound />}Baca Inbox
          </Button>
        </form>
      )}
      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}

      {data && !mail && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Inbox">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{data.email} · {data.mails.length} email</span>
          <Button size="icon" variant="ghost" aria-label="Salin email" onClick={() => copy(data.email, "email")}>{copied === "email" ? <Check /> : <Copy />}</Button>
          {mode === "inbox" && <Button size="icon" variant="ghost" aria-label="Muat ulang" onClick={refresh}><RefreshCw /></Button>}
        </div>
        {mode === "inbox" && <p className="text-xs text-muted-foreground">Inbox diperbarui otomatis setiap beberapa detik.</p>}
        {data.mails.length === 0 && <p className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Belum ada email masuk.</p>}
        {data.mails.map((m) => (
          <button key={m.id} onClick={() => setMail(m)} className="block w-full rounded-md border border-input bg-card p-3 text-left transition-colors hover:bg-accent">
            <span className="block truncate text-sm font-semibold">{m.subject || "(tanpa subjek)"}</span>
            <span className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{m.from}</span><span className="shrink-0">{m.time}</span></span>
            {m.codes.length > 0 && <span className="mt-2 block text-xs font-semibold text-foreground">Kode: {m.codes.join(", ")}</span>}
          </button>
        ))}
      </section>}

      {mail && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Isi email">
        <Button size="sm" variant="ghost" onClick={() => { setMail(null); if (mode === "inbox") refresh(); }}><ArrowLeft />Kembali ke inbox</Button>
        <h2 className="text-sm font-bold">{mail.subject || "(tanpa subjek)"}</h2>
        <p className="text-xs text-muted-foreground">{mail.from} · {mail.time}</p>
        {mail.codes.length > 0 && <div className="flex flex-wrap gap-2">
          {mail.codes.map((c) => <Button key={c} size="sm" variant="secondary" onClick={() => copy(c, c)}>{copied === c ? <Check /> : <Copy />}Kode {c}</Button>)}
        </div>}
        {mail.plain
          ? <pre className="whitespace-pre-wrap break-words rounded-md border border-input bg-card p-3 text-xs">{mail.text || "(Tidak ada isi)"}</pre>
          : <EmailContent html={mail.html} />}
      </section>}
    </main>
  );
}
