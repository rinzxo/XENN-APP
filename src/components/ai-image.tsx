import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, LoaderCircle, RectangleHorizontal, RectangleVertical, Sparkles, Square, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { customerSessionHeaders } from "@/lib/customer-session";

const RATIOS = [
  { id: "square", label: "Kotak", icon: Square },
  { id: "portrait", label: "Potret", icon: RectangleVertical },
  { id: "landscape", label: "Lebar", icon: RectangleHorizontal },
] as const;
const IDEAS = ["Logo toko premium huruf X warna perak, latar gelap", "Kucing astronot di bulan, gaya foto realistis", "Pemandangan kota Jakarta malam hari gaya cyberpunk"];

export function AiImage() {
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState<(typeof RATIOS)[number]["id"]>("square");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [results, setResults] = useState<{ src: string; prompt: string }[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const content = useRef<HTMLElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const o = new ResizeObserver(() => window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function generate() {
    if (pending || prompt.trim().length < 3) return;
    setPending(true); setMessage("");
    const body = new FormData();
    body.set("prompt", prompt.trim());
    body.set("ratio", ratio);
    if (file) body.set("image", file);
    try {
      const res = await fetch("/api/public/ai-image", { method: "POST", credentials: "same-origin", headers: customerSessionHeaders(), body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.image) throw new Error(json.error || "Gagal membuat gambar.");
      setResults((r) => [{ src: json.image, prompt: prompt.trim() }, ...r].slice(0, 6));
    } catch (e) { setMessage(e instanceof Error ? e.message : "Terjadi kesalahan jaringan."); }
    finally { setPending(false); }
  }

  const aspect = ratio === "portrait" ? "aspect-[2/3]" : ratio === "landscape" ? "aspect-[3/2]" : "aspect-square";

  return (
    <main ref={content} className="bg-background p-4 text-foreground sm:p-6">
      <header className="mb-5 flex items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-secondary"><Sparkles className="size-5" aria-hidden="true" /></span>
          <div><h1 className="text-base font-bold">AI Generate Gambar</h1><p className="mt-1 text-xs text-muted-foreground">Tulis ide, AI yang menggambar</p></div>
        </div>
        <Button variant="ghost" size="icon" aria-label="Tutup" onClick={() => {
          if (window.parent !== window) window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
          else window.location.assign("/");
        }}><X /></Button>
      </header>

      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); generate(); }}>
        <div className="space-y-2">
          <label htmlFor="ai-prompt" className="text-xs font-semibold">Deskripsi gambar</label>
          <Textarea id="ai-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={1000} rows={4}
            placeholder={file ? "Contoh: ubah latarnya jadi pantai saat senja" : "Contoh: kucing astronot di bulan, gaya foto realistis"}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); }} />
          {!prompt && <div className="flex flex-wrap gap-2">
            {IDEAS.map((i) => <button type="button" key={i} onClick={() => setPrompt(i)} className="rounded-full border border-border px-3 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">{i}</button>)}
          </div>}
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold">Ukuran</span>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Ukuran">
            {RATIOS.map((r) => (
              <button type="button" role="radio" aria-checked={ratio === r.id} key={r.id} onClick={() => setRatio(r.id)}
                className={`flex flex-col items-center gap-1 rounded-md border p-3 text-xs transition-colors ${ratio === r.id ? "border-primary bg-secondary font-semibold" : "border-input text-muted-foreground hover:bg-accent"}`}>
                <r.icon className="size-5" aria-hidden="true" />{r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold">Gambar referensi <span className="font-normal text-muted-foreground">(opsional, untuk edit foto)</span></span>
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {preview ? (
            <div className="flex items-center gap-3 rounded-md border border-input p-2">
              <img src={preview} alt="Referensi" className="size-14 rounded object-cover" />
              <span className="min-w-0 flex-1 truncate text-xs">{file?.name}</span>
              <Button type="button" size="icon" variant="ghost" aria-label="Hapus referensi" onClick={() => { setFile(null); if (picker.current) picker.current.value = ""; }}><Trash2 /></Button>
            </div>
          ) : (
            <button type="button" onClick={() => picker.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-input p-4 text-xs text-muted-foreground transition-colors hover:bg-accent">
              <ImagePlus className="size-4" />Pilih foto
            </button>
          )}
        </div>

        <Button type="submit" disabled={pending || prompt.trim().length < 3} className="w-full">
          {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}{pending ? "Sedang menggambar..." : file ? "Edit Gambar" : "Generate Gambar"}
        </Button>
      </form>

      {message && <p role="alert" className="mt-4 flex items-start gap-2 text-xs leading-5 text-destructive"><X className="mt-0.5 size-4 shrink-0" />{message}</p>}

      {(pending || results.length > 0) && <section className="mt-6 space-y-4 border-t border-border pt-5" aria-label="Hasil">
        {pending && <div className={`${aspect} w-full animate-pulse rounded-lg bg-secondary motion-reduce:animate-none flex items-center justify-center`}><span className="text-xs text-muted-foreground">Biasanya 20–60 detik</span></div>}
        {results.map((r, i) => (
          <figure key={i} className="overflow-hidden rounded-lg border border-border bg-card animate-in fade-in zoom-in-95 duration-300">
            <img src={r.src} alt={r.prompt} className="w-full" />
            <figcaption className="flex items-center gap-2 p-3">
              <span className="min-w-0 flex-1 line-clamp-2 text-xs text-muted-foreground">{r.prompt}</span>
              <Button size="sm" variant="secondary" asChild><a href={r.src} download={`xensyisme-ai-${Date.now()}.jpg`}><Download />Simpan</a></Button>
            </figcaption>
          </figure>
        ))}
      </section>}
    </main>
  );
}
