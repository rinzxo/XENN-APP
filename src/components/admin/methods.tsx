import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Link2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { deleteMethod, listMethods, saveMethod } from "@/lib/admin.functions";
import { errMsg, Spin } from "./kit";

type MethodRow = {
  id: string;
  title: string;
  link_url: string;
  description: string;
  is_active: boolean;
  display_order: number;
};

export function MethodsAdmin() {
  const fnList = useServerFn(listMethods);
  const fnSave = useServerFn(saveMethod);
  const fnDelMethod = useServerFn(deleteMethod);

  const [items, setItems] = useState<MethodRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState("0");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const anyBusy = saving || Boolean(busyId);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadErr(null);
    try {
      const res = await fnList();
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

  function resetForm() {
    setEditId(null);
    setTitle("");
    setLinkUrl("");
    setDescription("");
    setIsActive(true);
    setDisplayOrder("0");
  }

  function startEdit(row: MethodRow) {
    setEditId(row.id);
    setTitle(row.title);
    setLinkUrl(row.link_url || "");
    setDescription(row.description || "");
    setIsActive(row.is_active);
    setDisplayOrder(String(row.display_order ?? 0));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanLink = linkUrl.trim();
    if (!cleanTitle) {
      toast.error("Judul Method wajib diisi.");
      return;
    }
    if (!/^https:\/\//i.test(cleanLink)) {
      toast.error("Link Method wajib diawali https://");
      return;
    }
    setSaving(true);
    try {
      await fnSave({
        data: {
          id: editId ?? undefined,
          title: cleanTitle,
          link_url: cleanLink,
          description: description.trim(),
          is_active: isActive,
          display_order: Math.max(0, Number.parseInt(displayOrder || "0", 10) || 0),
        },
      });
      toast.success(editId ? "Perubahan Method disimpan." : "Method baru ditambahkan.");
      resetForm();
      await reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row: MethodRow) {
    if (!window.confirm(`Hapus Method "${row.title}"?`)) return;
    setBusyId(row.id);
    try {
      await fnDelMethod({ data: { id: row.id } });
      if (editId === row.id) resetForm();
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
          <h2 className="text-xl font-bold text-white">Method Eksklusif (Link)</h2>
          <p className="text-xs text-zinc-400">
            Khusus langganan 1 Tahun, Lifetime, Gift 7 Hari &amp; Gift Admin. Cukup masukkan link Google Drive, Telegram, Notion, YouTube, dll.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Muat Ulang
        </button>
      </div>

      {loadErr ? (
        <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-300">{loadErr}</div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form Tambah / Edit Link Method */}
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {editId ? "Edit Method" : "Tambah Method Baru"}
            </h3>
            {editId ? (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-zinc-400 hover:text-white"
              >
                Batal Edit
              </button>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-300">Judul Method</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Method Netflix 2026"
              maxLength={120}
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-300">Link Method (HTTPS)</label>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://drive.google.com/... atau https://t.me/..."
              required
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-zinc-300">Catatan / Deskripsi (opsional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Penjelasan singkat atau password file jika ada..."
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-300">Urutan Tampil</label>
              <input
                type="number"
                min={0}
                max={9999}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 self-end rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-zinc-200">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              Aktif (Tampil di App)
            </label>
          </div>

          <button
            type="submit"
            disabled={anyBusy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-zinc-200 disabled:opacity-50"
          >
            {saving ? <Spin /> : <Link2 className="h-4 w-4" />}
            {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan Method"}
          </button>
        </form>

        {/* Daftar Method */}
        <div className="space-y-3 lg:col-span-7">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/40 p-10 text-sm text-zinc-400">
              <Spin /> <span className="ml-2">Memuat daftar Method...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
              Belum ada Method. Tambahkan judul &amp; link Method di form sebelah kiri.
            </div>
          ) : (
            items.map((row) => (
              <div
                key={row.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-white">{row.title}</h4>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          row.is_active
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {row.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                      <span className="text-[11px] text-zinc-500">#{row.display_order}</span>
                    </div>
                    {row.link_url ? (
                      <a
                        href={row.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 break-all text-xs font-medium text-emerald-400 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        {row.link_url}
                      </a>
                    ) : (
                      <p className="text-xs text-amber-400">Belum ada link (klik Edit untuk tambahkan link).</p>
                    )}
                    {row.description ? (
                      <p className="whitespace-pre-line text-xs text-zinc-400">{row.description}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => startEdit(row)}
                      className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-700 disabled:opacity-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={anyBusy}
                      onClick={() => void handleDelete(row)}
                      className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
                    >
                      {busyId === row.id ? "..." : "Hapus"}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
