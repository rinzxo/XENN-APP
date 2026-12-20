import { useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { uploadImage } from "@/lib/admin.functions";

export const rupiah = (n: number | null | undefined) => "Rp" + Number(n || 0).toLocaleString("id-ID");
export const fmt = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";

export function Spin({ className = "size-3.5" }: { className?: string }) {
  return <Loader2 className={`shrink-0 animate-spin ${className}`} aria-hidden="true" />;
}

export function errMsg(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  try {
    const j = JSON.parse(m);
    if (Array.isArray(j)) return j.map((x) => x.message).join(", ");
  } catch {}
  return m.replace(/^Forbidden: /, "");
}

export function PageHeader({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight x-metal-text sm:text-2xl">{title}</h1>
        {desc && <p className="text-xs text-muted-foreground">{desc}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">{text}</div>;
}

export function Loading() {
  return <div className="animate-pulse py-10 text-center text-xs text-muted-foreground">Memuat data...</div>;
}

const tone: Record<string, string> = {
  green: "border-success/30 bg-success/10 text-success",
  amber: "border-warning/30 bg-warning/10 text-warning",
  red: "border-destructive/30 bg-destructive/10 text-destructive",
  gray: "border-border bg-secondary text-muted-foreground",
};
export function Pill({ t, children }: { t: keyof typeof tone; children: ReactNode }) {
  return <span className={`x-pill ${tone[t]}`}>{children}</span>;
}
export function statusPill(s: string) {
  const map: Record<string, [keyof typeof tone, string]> = {
    paid: ["green", "BERHASIL"], pending: ["amber", "PENDING"], expired: ["gray", "EXPIRED"], failed: ["red", "GAGAL"],
    available: ["green", "AVAILABLE"], reserved: ["amber", "RESERVED"], sold: ["gray", "SOLD"], archived: ["red", "ARCHIVED"],
    active: ["green", "AKTIF"], revoked: ["red", "DICABUT"], unused: ["green", "BELUM DIGUNAKAN"], used: ["gray", "SUDAH DIGUNAKAN"],
    cancelled: ["red", "DIBATALKAN"], delivered: ["green", "TERKIRIM"],
  };
  const [t, l] = map[s] ?? ["gray", s.toUpperCase()];
  return <Pill t={t}>{l}</Pill>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-md" onClick={onClose}>
      <div className="x-card max-h-[90vh] w-full max-w-lg overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold">{title}</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground" aria-label="Tutup">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function copy(text: string, msg = "Disalin!") {
  navigator.clipboard.writeText(text).then(() => toast.success(msg), () => toast.error("Gagal menyalin"));
}

/** Image picker: upload a file directly with live busy overlay, or paste an image URL. */
export function ImageInput({ value, onChange, folder }: { value: string; onChange: (v: string) => void; folder: "logos" | "popups" }) {
  const up = useServerFn(uploadImage);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [uploadedOk, setUploadedOk] = useState(false);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast.error("Ukuran gambar maksimal 5MB."); return; }
    setBusy(true);
    setUploadedOk(false);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(f);
      });
      const { url } = await up({ data: { folder, dataUrl } });
      onChange(url);
      setUploadedOk(true);
      toast.success("Gambar berhasil diunggah");
      setTimeout(() => setUploadedOk(false), 3000);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div className="flex items-start gap-3">
      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
        {value ? <img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-[10px] text-muted-foreground">Kosong</span>}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-[2px]">
            <Spin className="size-5 text-primary" />
          </div>
        )}
      </div>
      <div className="flex-1 space-y-2">
        <input className="x-input" placeholder="https://... (link gambar / image to url)" value={value} onChange={(e) => onChange(e.target.value.trim())} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="x-btn-ghost" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? <><Spin /> Mengunggah...</> : "Upload Gambar"}
          </button>
          {value && <button type="button" className="x-btn-ghost" disabled={busy} onClick={() => onChange("")}>Hapus</button>}
          {uploadedOk && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
              <Check className="size-3.5" /> Terunggah
            </span>
          )}
        </div>
        {busy && (
          <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
          </div>
        )}
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
    </div>
  );
}
