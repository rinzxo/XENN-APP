import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  deleteMethod,
  deleteMethodMedia,
  listMethods,
  saveMethod,
  updateMethodMediaCaption,
} from "@/lib/admin.functions";
import { errMsg, Spin } from "./kit";

type MediaItem = {
  id: string;
  media_type: string;
  storage_provider: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  caption: string;
  display_order: number;
  url: string | null;
};

type MethodRow = {
  id: string;
  title: string;
  description: string;
  is_active: boolean;
  display_order: number;
  media: MediaItem[];
};

type UploadProgressState = {
  fileName: string;
  index: number;
  total: number;
  loaded: number;
  size: number;
  percent: number;
  stage: "uploading" | "storing";
};

type UploadOutcome = {
  ok: boolean;
  text: string;
};

const MAX_IMAGE_MB = 5;

function fmtMb(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Upload via XMLHttpRequest so browser reports real 0-100% upload progress. */
function uploadMethodWithProgress(
  form: FormData,
  accessToken: string,
  onProgress: (loaded: number, total: number) => void,
): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/method-upload");
    xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) onProgress(ev.loaded, ev.total);
    };
    xhr.onload = () => {
      let data: { ok?: boolean; error?: string } | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON response
      }
      if (xhr.status >= 200 && xhr.status < 300 && data?.ok) {
        resolve({ ok: true });
      } else {
        reject(new Error(data?.error || `Upload gagal (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Koneksi terputus saat mengunggah file."));
    xhr.ontimeout = () => reject(new Error("Waktu unggah habis (timeout)."));
    xhr.send(form);
  });
}

export function MethodsAdmin() {
  const fnList = useServerFn(listMethods);
  const fnSave = useServerFn(saveMethod);
  const fnUpdateCaption = useServerFn(updateMethodMediaCaption);
  const fnDelMedia = useServerFn(deleteMethodMedia);
  const fnDelMethod = useServerFn(deleteMethod);

  const [r2Ready, setR2Ready] = useState(false);
  const [items, setItems] = useState<MethodRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState("0");
  const [caption, setCaption] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadProg, setUploadProg] = useState<UploadProgressState | null>(null);
  const [uploadOutcome, setUploadOutcome] = useState<UploadOutcome | null>(null);

  const maxVideoMb = r2Ready ? 100 : 50;
  const anyBusy = saving || Boolean(busyId) || Boolean(uploadProg);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadErr(null);
    try {
      const res = await fnList();
      setR2Ready(res.r2_configured);
      setItems(res.methods as MethodRow[]);
    } catch (e) {
      const m = errMsg(e);
      setLoadErr(m);
      toast.error(m);
    } finally {
      setLoading(false);
    }
  }, [fnList]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const currentEditing = editId ? items.find((x) => x.id === editId) ?? null : null;

  function resetForm() {
    setEditId(null);
    setTitle("");
    setDescription("");
    setIsActive(true);
    setDisplayOrder("0");
    setCaption("");
    setUploadProg(null);
    setUploadOutcome(null);
  }

  function startEdit(row: MethodRow) {
    setEditId(row.id);
    setTitle(row.title);
    setDescription(row.description);
    setIsActive(row.is_active);
    setDisplayOrder(String(row.display_order ?? 0));
    setCaption("");
    setUploadOutcome(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Judul Method wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const res = await fnSave({
        data: {
          ...(editId ? { id: editId } : {}),
          title: title.trim(),
          description,
          is_active: isActive,
          display_order: Number(displayOrder) || 0,
        },
      });
      toast.success(editId ? "Method diperbarui." : "Method dibuat! Sekarang kamu bisa tambah foto/video.");
      await reload();
      setEditId(res.id);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadFiles(files: File[]) {
    if (!files.length) return;
    setUploadOutcome(null);
    let targetMethodId = editId;
    if (!targetMethodId) {
      if (!title.trim()) {
        toast.error("Isi judul Method terlebih dahulu sebelum upload foto/video.");
        return;
      }
      setSaving(true);
      try {
        const created = await fnSave({
          data: {
            title: title.trim(),
            description,
            is_active: isActive,
            display_order: Number(displayOrder) || 0,
          },
        });
        targetMethodId = created.id;
        setEditId(created.id);
      } catch (err) {
        setSaving(false);
        toast.error(errMsg(err));
        return;
      } finally {
        setSaving(false);
      }
    }

    const { data: sess } = await supabase.auth.getSession();
    const accessToken = sess.session?.access_token;
    if (!accessToken) {
      toast.error("Sesi admin habis. Silakan login ulang.");
      return;
    }

    let uploaded = 0;
    let skipped = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]!;
        const isVideo = file.type.startsWith("video/");
        const maxBytes = (isVideo ? maxVideoMb : MAX_IMAGE_MB) * 1024 * 1024;
        if (file.size > maxBytes) {
          skipped++;
          toast.error(`${file.name} terlalu besar (maks ${isVideo ? maxVideoMb : MAX_IMAGE_MB} MB).`);
          continue;
        }
        setUploadProg({
          fileName: file.name,
          index: i + 1,
          total: files.length,
          loaded: 0,
          size: file.size,
          percent: 0,
          stage: "uploading",
        });

        const form = new FormData();
        form.append("method_id", targetMethodId);
        form.append("caption", caption.trim());
        form.append("file", file);

        await uploadMethodWithProgress(form, accessToken, (loaded, total) => {
          const pct = total > 0 ? Math.min(95, Math.round((loaded / total) * 95)) : 0;
          setUploadProg({
            fileName: file.name,
            index: i + 1,
            total: files.length,
            loaded: Math.min(loaded, file.size),
            size: file.size,
            percent: pct,
            stage: loaded >= total ? "storing" : "uploading",
          });
        });
        uploaded++;
      }

      if (uploaded > 0) {
        setCaption("");
        const summary = `${uploaded} file berhasil diunggah ke ${r2Ready ? "Cloudflare R2" : "Storage"}${skipped ? ` (${skipped} dilewati)` : ""}.`;
        setUploadOutcome({ ok: true, text: summary });
        toast.success(summary);
        await reload();
      }
    } catch (err) {
      const m = errMsg(err);
      setUploadOutcome({ ok: false, text: m });
      toast.error(m);
    } finally {
      setUploadProg(null);
    }
  }

  async function handleEditCaption(media: MediaItem) {
    const next = window.prompt("Ubah keterangan media:", media.caption || "");
    if (next === null) return;
    setBusyId(`cap:${media.id}`);
    try {
      await fnUpdateCaption({ data: { id: media.id, caption: next } });
      toast.success("Keterangan media diperbarui.");
      await reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveMedia(mediaId: string) {
    if (!confirm("Hapus foto/video ini?")) return;
    setBusyId(`delm:${mediaId}`);
    try {
      await fnDelMedia({ data: { id: mediaId } });
      toast.success("Media dihapus.");
      await reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveMethod(id: string) {
    if (!confirm("Hapus Method ini beserta seluruh foto & videonya?")) return;
    setBusyId(`del:${id}`);
    try {
      await fnDelMethod({ data: { id } });
      if (editId === id) resetForm();
      toast.success("Method dihapus.");
      await reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Method (Khusus Langganan 1 Tahun / Lifetime)</h1>
          <p className="text-xs text-muted-foreground">
            Storage aktif: <strong>{r2Ready ? "Cloudflare R2 (Privat · Proxy Server)" : "Supabase Storage (Privat)"}</strong> · Maks Foto {MAX_IMAGE_MB} MB · Maks Video {maxVideoMb} MB
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" disabled={loading} onClick={() => void reload()} className="x-btn-ghost">
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Memuat..." : "Muat Ulang"}
          </button>
          {editId && (
            <button type="button" disabled={anyBusy} onClick={resetForm} className="x-btn-ghost">
              + Buat Method Baru
            </button>
          )}
        </div>
      </div>

      {loadErr && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <span>{loadErr}</span>
          <button type="button" onClick={() => void reload()} className="x-btn-ghost">
            Coba Lagi
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="text-sm font-bold">{editId ? "Edit Method & Tambah Media" : "Tambah Method Baru"}</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul Method (contoh: Method Auto Create V3)"
            className="x-input sm:col-span-2"
            required
          />
          <input
            type="number"
            min={0}
            value={displayOrder}
            onChange={(e) => setDisplayOrder(e.target.value)}
            placeholder="Urutan (0)"
            className="x-input"
          />
        </div>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          placeholder="Keterangan / langkah-langkah method..."
          className="x-input w-full"
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Aktif (tampil ke member 1 Tahun / Lifetime)
          </label>
          <div className="flex items-center gap-2">
            {editId && (
              <button type="button" disabled={anyBusy} onClick={resetForm} className="x-btn-ghost">
                Batal Edit
              </button>
            )}
            <button type="submit" disabled={anyBusy} className="x-btn-primary">
              {saving ? (
                <><Spin /> Menyimpan...</>
              ) : editId ? (
                "Simpan Perubahan"
              ) : (
                "Simpan Method"
              )}
            </button>
          </div>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div className="text-xs font-semibold">Tambah Foto / Video (bisa pilih banyak file sekaligus, termasuk saat Edit)</div>
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Keterangan media (opsional, misal: Part 2 - Tutorial)"
              className="x-input"
              disabled={anyBusy}
            />
            <label className={`x-btn-ghost flex items-center justify-center text-center ${anyBusy ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
              {uploadProg ? (
                <span className="inline-flex items-center gap-2">
                  <Spin />
                  {uploadProg.stage === "storing"
                    ? `Menyimpan ke ${r2Ready ? "R2" : "Storage"}...`
                    : `Mengunggah ${uploadProg.percent}% (${uploadProg.index}/${uploadProg.total})`}
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <Upload className="size-3.5" /> + Pilih Foto / Video
                </span>
              )}
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                disabled={anyBusy}
                className="hidden"
                onChange={(e) => {
                  // Snapshot FileList into an array BEFORE resetting input.value (FileList is a live DOM list!).
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (picked.length > 0) void handleUploadFiles(picked);
                }}
              />
            </label>
          </div>

          {uploadProg && (
            <div className="space-y-2 rounded-xl border border-primary/30 bg-background p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <Spin className="size-3.5 text-primary" />
                  <span className="truncate">
                    ({uploadProg.index}/{uploadProg.total}) {uploadProg.fileName}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {uploadProg.stage === "storing"
                    ? "Menyimpan ke R2..."
                    : `${fmtMb(uploadProg.loaded)} / ${fmtMb(uploadProg.size)} (${uploadProg.percent}%)`}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full bg-primary transition-all duration-150 ${uploadProg.stage === "storing" ? "animate-pulse" : ""}`}
                  style={{ width: `${uploadProg.stage === "storing" ? 98 : Math.max(4, uploadProg.percent)}%` }}
                />
              </div>
            </div>
          )}

          {!uploadProg && uploadOutcome && (
            <div
              className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs ${
                uploadOutcome.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}>
              {uploadOutcome.ok ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
              <span>{uploadOutcome.text}</span>
            </div>
          )}

          {currentEditing && currentEditing.media.length > 0 && (
            <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              {currentEditing.media.map((m) => (
                <div key={m.id} className="space-y-2 rounded-xl border border-border bg-background p-2.5">
                  {m.media_type === "video" ? (
                    m.url ? <video src={m.url} controls playsInline className="aspect-video w-full rounded-lg bg-black" /> : <div className="text-xs text-muted-foreground">Video tersimpan</div>
                  ) : m.url ? (
                    <img src={m.url} alt={m.caption || "Foto method"} className="aspect-video w-full rounded-lg object-cover" />
                  ) : null}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate text-muted-foreground">
                      {m.media_type.toUpperCase()} · {fmtMb(m.size_bytes)} {m.caption ? `· ${m.caption}` : ""}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void handleEditCaption(m)}
                        className="inline-flex items-center gap-1 text-foreground hover:underline disabled:opacity-50">
                        {busyId === `cap:${m.id}` ? <Spin className="size-3" /> : "Caption"}
                      </button>
                      <button
                        type="button"
                        disabled={anyBusy}
                        onClick={() => void handleRemoveMedia(m.id)}
                        className="inline-flex items-center gap-1 text-red-400 hover:underline disabled:opacity-50">
                        {busyId === `delm:${m.id}` ? <Spin className="size-3" /> : "Hapus"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      <div className="space-y-3">
        <div className="text-sm font-bold">Daftar Method ({items.length})</div>
        {loading && items.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spin /> Memuat daftar Method...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
            Belum ada Method. Tambahkan Method pertama di atas.
          </div>
        ) : (
          items.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{row.title}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${row.is_active ? "bg-emerald-500/15 text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                    {row.is_active ? "AKTIF" : "NONAKTIF"}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.description || "Tanpa keterangan"}</p>
                <div className="mt-1 text-[11px] text-muted-foreground">
                  {row.media.filter((m) => m.media_type === "video").length} video · {row.media.filter((m) => m.media_type === "image").length} foto
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" disabled={anyBusy} onClick={() => startEdit(row)} className="x-btn-ghost">
                  Edit / Tambah Video
                </button>
                <button type="button" disabled={anyBusy} onClick={() => void handleRemoveMethod(row.id)} className="x-btn-danger">
                  {busyId === `del:${row.id}` ? <><Spin /> Menghapus...</> : "Hapus"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
