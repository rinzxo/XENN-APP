import { useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { uploadImage } from "@/lib/admin.functions";

export const rupiah = (n: number | null | undefined) => "Rp" + Number(n || 0).toLocaleString("id-ID");
export const fmt = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";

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

/** Image picker: upload a file directly, or paste an image URL. */
export function ImageInput({ value, onChange, folder }: { value: string; onChange: (v: string) => void; folder: "logos" | "popups" }) {
  const up = useServerFn(uploadImage);
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) { toast.error("Ukuran gambar maksimal 5MB."); return; }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(f);
      });
      const { url } = await up({ data: { folder, dataUrl } });
      onChange(url);
      toast.success("Gambar berhasil diunggah");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
        {value ? <img src={value} alt="" className="h-full w-full object-contain" /> : <span className="text-[10px] text-muted-foreground">Kosong</span>}
      </div>
      <div className="flex-1 space-y-2">
        <input className="x-input" placeholder="https://... (link gambar / image to url)" value={value} onChange={(e) => onChange(e.target.value.trim())} />
        <div className="flex gap-2">
          <button type="button" className="x-btn-ghost" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? "Mengunggah..." : "Upload Gambar"}
          </button>
          {value && <button type="button" className="x-btn-ghost" onClick={() => onChange("")}>Hapus</button>}
        </div>
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
    </div>
  );
}
