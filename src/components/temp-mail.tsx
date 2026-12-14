import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Inbox, LoaderCircle, Mail, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { customerSessionHeaders } from "@/lib/customer-session";
import { EmailContent } from "@/components/email-content";

type Summary = { id: string; from: string; subject: string; time: string };
type Open = Summary & { html: string; plain: boolean; codes: string[] };
type Result = { email: string; messages: Summary[]; open: Open | null };

const STORE = "xensy_temp_mail_link";

export function TempMail() {
  const [link, setLink] = useState("");
  const [active, setActive] = useState("");
  const [data, setData] = useState<Result | null>(null);
  const [mail, setMail] = useState<Open | null>(null);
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

  useEffect(() => { setLink(localStorage.getItem(STORE) ?? ""); }, []);

  const call = useCallback(async (target: string, id?: string) => {
    const res = await fetch("/api/public/temp-mail", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders("application/json"), body: JSON.stringify({ link: target, id }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Gagal membuka inbox.");
    return json as Result;
  }, []);

  async function connect() {
    if (pending || !link.trim()) return;
    setPending(true); setMessage(""); setMail(null);
    try {
      const result = await call(link.trim());
      setData(result); setActive(link.trim());
      localStorage.setItem(STORE, link.trim());
    } catch (e) { setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan."); }
    finally { setPending(false); }
  }

  const refresh = useCallback(async () => {
    if (!active) return;
    try { setData(await call(active)); } catch { /* keep last inbox */ }
  }, [active, call]);

  useEffect(() => {
    if (!active || mail) return;
    const timer = setInterval(refresh, 8000);
    return () => clearInterval(timer);
  }, [active, mail, refresh]);

  async function openMail(id: string) {
    setPending(true); setMessage("");
    try { const r = await call(active, id); setMail(r.open); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Gagal membuka email."); }
    finally { setPending(false); }
  }

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch { setMessage("Tidak bisa menyalin otomatis."); }
  }

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Mail className="size-6" aria-hidden="true" />
          <div><h1 className="text-base font-bold">Generator Email</h1><p className="mt-1 text-xs text-muted-foreground">Terima kode dan inbox email langsung di sini</p></div>
        </div>
        <Button variant="ghost" size="icon" title="Tutup" aria-label="Tutup" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>

      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); connect(); }}>
        <label htmlFor="ge-link" className="text-xs font-semibold">Link akses</label>
        <Input id="ge-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://generator.email/nama@domain.com" autoComplete="off" />
        <Button type="submit" disabled={pending || !link.trim()} className="w-full">
          {pending && !data ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Inbox />}Buka Inbox
        </Button>
      </form>
      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}

      {data && !mail && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Inbox">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{data.email}</span>
          <Button size="icon" variant="ghost" aria-label="Salin email" onClick={() => copy(data.email, "email")}>{copied === "email" ? <Check /> : <Copy />}</Button>
          <Button size="icon" variant="ghost" aria-label="Muat ulang" onClick={refresh}><RefreshCw /></Button>
        </div>
        <p className="text-xs text-muted-foreground">Inbox diperbarui otomatis setiap beberapa detik.</p>
        {data.messages.length === 0 && <p className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">Belum ada email masuk.</p>}
        {data.messages.map((m) => (
          <button key={m.id} onClick={() => openMail(m.id)} className="block w-full rounded-md border border-input bg-card p-3 text-left transition-colors hover:bg-accent">
            <span className="block truncate text-sm font-semibold">{m.subject || "(tanpa subjek)"}</span>
            <span className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground"><span className="truncate">{m.from}</span><span className="shrink-0">{m.time}</span></span>
          </button>
        ))}
      </section>}

      {mail && <section className="mt-6 space-y-3 border-t border-border pt-5" aria-label="Isi email">
        <Button size="sm" variant="ghost" onClick={() => { setMail(null); refresh(); }}><ArrowLeft />Kembali ke inbox</Button>
        <h2 className="text-sm font-bold">{mail.subject || "(tanpa subjek)"}</h2>
        <p className="text-xs text-muted-foreground">{mail.from} · {mail.time}</p>
        {mail.codes.length > 0 && <div className="flex flex-wrap gap-2">
          {mail.codes.map((c) => <Button key={c} size="sm" variant="secondary" onClick={() => copy(c, c)}>{copied === c ? <Check /> : <Copy />}Kode {c}</Button>)}
        </div>}
        {mail.plain
          ? <pre className="whitespace-pre-wrap break-words rounded-md border border-input bg-card p-3 text-xs">{mail.html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")}</pre>
          : <EmailContent html={mail.html} />}
      </section>}
    </main>
  );
}
