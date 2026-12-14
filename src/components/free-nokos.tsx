import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Globe, Inbox, LoaderCircle, RefreshCw, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { readPublicNokos } from "@/lib/free-nokos-client";

type Country = { id: string; name: string };
type Sms = { id: string; from: string; text: string; time: string; codes: string[] };
type Data = { countries?: Country[]; numbers?: string[]; messages?: Sms[] };

export function FreeNokos() {
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState("");
  const [numbers, setNumbers] = useState<string[]>([]);
  const [number, setNumber] = useState("");
  const [active, setActive] = useState("");
  const [messages, setMessages] = useState<Sms[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const content = useRef<HTMLElement>(null);
  const selection = useRef(0);

  const call = useCallback(async (action: string, targetCountry = "", targetNumber = ""): Promise<Data> => {
    const token = localStorage.getItem("xensy_token");
    const response = await fetch("/api/public/free-nokos", {
      method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ action, country: targetCountry, number: targetNumber }),
    });
    const data = await response.json();
    if (response.status === 502) {
      try { return await readPublicNokos({ action, country: targetCountry, number: targetNumber }); }
      catch (e) { throw new Error(e instanceof Error && e.name !== "ZodError" ? e.message : "Data nomor layanan belum valid. Coba lagi nanti."); }
    }
    if (!response.ok) throw new Error(data.error || "Layanan nomor sedang tidak tersedia.");
    return data;
  }, []);

  useEffect(() => {
    let mounted = true;
    setPending(true);
    call("countries").then((data) => { if (mounted) setCountries(data.countries ?? []); })
      .catch((e) => { if (mounted) setError(e.message); }).finally(() => { if (mounted) setPending(false); });
    return () => { mounted = false; };
  }, [call]);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const observer = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  async function chooseCountry(value: string) {
    const version = ++selection.current;
    setCountry(value); setNumber(""); setActive(""); setNumbers([]); setMessages([]); setError(""); setPending(true);
    try { const data = await call("numbers", value); if (selection.current === version) setNumbers(data.numbers ?? []); }
    catch (e) { if (selection.current === version) setError(e instanceof Error ? e.message : "Gagal memuat nomor."); }
    finally { if (selection.current === version) setPending(false); }
  }

  const refresh = useCallback(async (target: string, currentCountry: string, version: number) => {
    try {
      const data = await call("messages", currentCountry, target);
      if (selection.current === version) { setMessages(data.messages ?? []); setError(""); }
    } catch (e) { if (selection.current === version) setError(e instanceof Error ? e.message : "Gagal memuat SMS."); }
  }, [call]);

  async function create() {
    if (!number || pending) return;
    const version = ++selection.current;
    setPending(true); setActive(number); setMessages([]); setError("");
    await refresh(number, country, version);
    if (selection.current === version) setPending(false);
  }

  useEffect(() => {
    if (!active) return;
    const version = selection.current;
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(active, country, version); }, 15000);
    return () => clearInterval(timer);
  }, [active, country, refresh]);

  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(value); setTimeout(() => setCopied(""), 1500); }
    catch { setError("Tidak bisa menyalin otomatis."); }
  }

  return <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
    <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
      <div className="flex min-w-0 items-center gap-3"><Smartphone className="size-6 shrink-0" /><h1 className="text-base font-bold">Free Nokos Xen</h1></div>
      <Button variant="ghost" size="icon" aria-label="Tutup" title="Tutup" onClick={() => {
        if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
        else window.location.assign("/");
      }}><X /></Button>
    </header>
    <p className="mb-5 border-l-2 border-warning pl-3 text-xs leading-5 text-muted-foreground">Nomor dan SMS ini bersifat publik, bukan nomor pribadi. Jangan gunakan untuk akun penting atau informasi rahasia. Sebagian layanan mungkin menolak nomor sementara. Inbox hanya mencakup 500 SMS terbaru di layanan.</p>
    <div className="space-y-4">
      <div className="space-y-2"><label className="text-xs font-semibold" htmlFor="nokos-country">Negara</label>
        <Select value={country} onValueChange={chooseCountry} disabled={pending}><SelectTrigger id="nokos-country"><SelectValue placeholder="Pilih negara" /></SelectTrigger><SelectContent>{countries.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
      </div>
      {!pending && !error && !countries.length && <p role="status" className="text-xs leading-5 text-muted-foreground">Belum ada nomor valid yang tersedia dari layanan. Coba lagi nanti.</p>}
      <div className="space-y-2"><label className="text-xs font-semibold" htmlFor="nokos-number">Nomor</label>
        <Select value={number} onValueChange={(value) => { selection.current++; setNumber(value); setActive(""); setMessages([]); setError(""); }} disabled={pending || !numbers.length}><SelectTrigger id="nokos-number"><SelectValue placeholder="Pilih nomor" /></SelectTrigger><SelectContent>{numbers.map((n) => <SelectItem key={n} value={n}>+{n}</SelectItem>)}</SelectContent></Select>
        {country && !pending && !numbers.length && <p className="text-xs text-muted-foreground">Belum ada nomor untuk negara ini.</p>}
      </div>
      <Button className="w-full" disabled={pending || !number} onClick={create}>{pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Globe />}Create</Button>
    </div>
    {(error || (!pending && !countries.length)) && <div className="mt-4 space-y-2">{error && <p role="alert" className="break-words text-xs leading-5 text-destructive">{error}</p>}
      {!countries.length && <Button variant="secondary" size="sm" disabled={pending} onClick={async () => {
        setPending(true); setError("");
        try { const data = await call("countries"); setCountries(data.countries ?? []); }
        catch (e) { setError(e instanceof Error ? e.message : "Daftar negara gagal dimuat."); }
        finally { setPending(false); }
      }}><RefreshCw />Coba lagi</Button>}
    </div>}
    {active && <section className="mt-6 border-t border-border pt-5" aria-label="SMS masuk">
      <div className="mb-4 flex items-center gap-2"><Inbox className="size-5 shrink-0" /><h2 className="min-w-0 flex-1 break-all text-sm font-semibold">+{active}</h2>
        <Button variant="ghost" size="icon" title="Salin nomor" aria-label="Salin nomor" onClick={() => copy(`+${active}`)}>{copied === `+${active}` ? <Check /> : <Copy />}</Button>
        <Button variant="ghost" size="icon" title="Muat ulang SMS" aria-label="Muat ulang SMS" disabled={pending} onClick={() => refresh(active, country, selection.current)}><RefreshCw /></Button>
      </div>
      {!pending && !messages.length && <p className="py-8 text-center text-xs text-muted-foreground">Belum ada SMS masuk.</p>}
      <div className="divide-y divide-border">{messages.map((sms) => <article key={sms.id} className="space-y-2 py-4">
        <div className="flex flex-wrap justify-between gap-2 text-xs"><span className="font-semibold">{sms.from || "Pengirim"}</span><time className="text-muted-foreground">{sms.time}</time></div>
        <p className="whitespace-pre-wrap break-words text-sm leading-6">{sms.text}</p>
        {sms.codes.length > 0 && <div className="flex flex-wrap gap-2">{sms.codes.map((code) => <Button key={code} variant="secondary" size="sm" onClick={() => copy(code)}>{copied === code ? <Check /> : <Copy />}{code}</Button>)}</div>}
      </article>)}</div>
    </section>}
  </main>;
}