import { useCallback, useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import * as A from "@/lib/admin.functions";
import { parseBulkStockCookies, parseBulkStockLinks } from "@/lib/stock-rules";
import { PageHeader, Pill, Spin, errMsg } from "./kit";

async function run<T>(p: Promise<T>, okMsg?: string): Promise<T | null> {
  try {
    const r = await p;
    if (okMsg) toast.success(okMsg);
    return r;
  } catch (e) {
    toast.error(errMsg(e));
    return null;
  }
}

type StockMode = "link" | "email_password" | "cookies";

function parseBulkAccounts(raw: string): { email: string; password: string }[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const sep = line.includes("|") ? "|" : ":";
      const idx = line.indexOf(sep);
      if (idx <= 0) return null;
      const email = line.slice(0, idx).trim();
      const password = line.slice(idx + 1).trim();
      return email && password ? { email, password } : null;
    })
    .filter((v): v is { email: string; password: string } => Boolean(v));
}

export function NfXenV2Admin() {
  const loadFn = useServerFn(A.listNfXenV2Admin);
  const createCountryFn = useServerFn(A.createNfXenV2Country);
  const toggleCountryFn = useServerFn(A.toggleNfXenV2Country);
  const deleteCountryFn = useServerFn(A.deleteNfXenV2Country);
  const addStockFn = useServerFn(A.addNfXenV2Stock);
  const clearStockFn = useServerFn(A.clearNfXenV2CountryStock);

  const [data, setData] = useState<{
    countries: {
      id: string;
      code: string;
      name: string;
      flag: string;
      is_active: boolean;
      display_order: number;
      available_count: number;
      sold_count: number;
    }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    setLoading(true);
    loadFn()
      .then((res) => setData(res))
      .catch((e) => toast.error(errMsg(e)))
      .finally(() => setLoading(false));
  }, [loadFn]);

  useEffect(() => {
    reload();
  }, [reload]);

  const countries = data?.countries ?? [];

  // Add Country form
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [flag, setFlag] = useState("");
  const [addingCountry, setAddingCountry] = useState(false);

  // Add Stock form
  const [selectedCountryId, setSelectedCountryId] = useState("");
  const [stockType, setStockType] = useState<StockMode>("link");
  const [bulkText, setBulkText] = useState("");
  const [notes, setNotes] = useState("");
  const [savingStock, setSavingStock] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const activeCountryId = selectedCountryId || countries[0]?.id || "";
  const activeCountry = countries.find((c) => c.id === activeCountryId);

  const parsedItems = useMemo(() => {
    if (!bulkText.trim()) return [];
    if (stockType === "link") {
      return parseBulkStockLinks(bulkText).map((link) => ({ link, notes }));
    }
    if (stockType === "cookies") {
      return parseBulkStockCookies(bulkText).map((cookies) => ({ cookies, notes }));
    }
    return parseBulkAccounts(bulkText).map((acc) => ({ email: acc.email, password: acc.password, notes }));
  }, [bulkText, notes, stockType]);

  const totalAvailable = countries.reduce((sum, c) => sum + c.available_count, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="NF XEN V2 — Negara & Stok"
        desc="Tambah negara, pantau stok tersedia per negara, dan isi stok secara bulk (Link, Email:Password, atau Cookies)."
        action={
          <div className="flex items-center gap-2">
            <Pill t="gray">{countries.length} Negara</Pill>
            <Pill t="green">Total Stok: {totalAvailable}</Pill>
          </div>
        }
      />

      {/* 1. Tambah Negara */}
      <form
        className="x-card space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!code.trim() || !name.trim()) return;
          setAddingCountry(true);
          try {
            const res = await run(
              createCountryFn({ data: { code: code.trim(), name: name.trim(), flag: flag.trim() } }),
              `Negara ${name.trim()} berhasil ditambahkan`,
            );
            if (res) {
              setCode("");
              setName("");
              setFlag("");
              if (res.id) setSelectedCountryId(res.id);
              reload();
            }
          } finally {
            setAddingCountry(false);
          }
        }}
      >
        <div className="font-bold text-sm">1. Tambah Negara Baru</div>
        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="x-label">Kode Negara</label>
            <input
              required
              minLength={2}
              maxLength={16}
              className="x-input uppercase"
              placeholder="ID / US / SG / JP"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="x-label">Nama Negara</label>
            <input
              required
              minLength={2}
              maxLength={60}
              className="x-input"
              placeholder="Indonesia / United States / Singapore"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="x-label">Bendera (Opsional)</label>
            <input
              maxLength={12}
              className="x-input"
              placeholder="🇮🇩 / 🇺🇸 / 🇸🇬"
              value={flag}
              onChange={(e) => setFlag(e.target.value)}
            />
          </div>
        </div>
        <button disabled={addingCountry || !code.trim() || !name.trim()} className="x-btn-primary">
          {addingCountry ? <><Spin /> Menambah...</> : "+ Tambah Negara"}
        </button>
      </form>

      {/* 2. Track Stok per Negara */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">2. Tracking Stok per Negara</h3>
          <button type="button" className="x-btn-ghost text-xs" onClick={reload}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="x-card text-xs text-muted-foreground">Memuat daftar negara...</div>
        ) : countries.length === 0 ? (
          <div className="x-card text-xs text-muted-foreground">
            Belum ada negara. Tambahkan negara terlebih dahulu di form di atas.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {countries.map((c) => {
              const isSelected = c.id === activeCountryId;
              return (
                <div
                  key={c.id}
                  className={`x-card space-y-3 transition-colors ${isSelected ? "border-emerald-500/60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">
                        {c.flag ? `${c.flag} ` : ""}
                        {c.name} <span className="text-xs font-mono text-muted-foreground">({c.code})</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Pill t={c.available_count > 0 ? "green" : "red"}>
                          {c.available_count > 0 ? `Stok: ${c.available_count}` : "STOK KOSONG"}
                        </Pill>
                        <Pill t="gray">Terpakai: {c.sold_count}</Pill>
                        {!c.is_active && <Pill t="yellow">NONAKTIF</Pill>}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border/50">
                    <button
                      type="button"
                      className="x-btn-primary text-xs py-1.5 px-2.5"
                      onClick={() => setSelectedCountryId(c.id)}
                    >
                      {isSelected ? "Terpilih ✓" : "Isi Stok"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      className="x-btn-ghost text-xs py-1.5 px-2"
                      onClick={async () => {
                        setBusyId(c.id);
                        const ok = await run(
                          toggleCountryFn({ data: { id: c.id, is_active: !c.is_active } }),
                          c.is_active ? `${c.name} dinonaktifkan` : `${c.name} diaktifkan`,
                        );
                        setBusyId(null);
                        if (ok) reload();
                      }}
                    >
                      {c.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    {c.available_count > 0 && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        className="x-btn-ghost text-xs py-1.5 px-2 text-amber-300"
                        onClick={async () => {
                          if (!confirm(`Kosongkan semua ${c.available_count} stok tersedia untuk ${c.name}?`)) return;
                          setBusyId(c.id);
                          const ok = await run(clearStockFn({ data: { country_id: c.id } }), `Stok ${c.name} dikosongkan`);
                          setBusyId(null);
                          if (ok) reload();
                        }}
                      >
                        Kosongkan
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      className="x-btn-danger text-xs py-1.5 px-2"
                      onClick={async () => {
                        if (!confirm(`Hapus negara ${c.name} beserta seluruh stoknya?`)) return;
                        setBusyId(c.id);
                        const ok = await run(deleteCountryFn({ data: { id: c.id } }), `${c.name} dihapus`);
                        setBusyId(null);
                        if (ok) {
                          if (selectedCountryId === c.id) setSelectedCountryId("");
                          reload();
                        }
                      }}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Add Bulk Stok untuk Negara Terpilih */}
      <form
        className="x-card space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!activeCountryId) return;
          if (!parsedItems.length) {
            alert("Isi minimal 1 item stok yang valid.");
            return;
          }
          setSavingStock(true);
          try {
            const res = await run(
              addStockFn({
                data: {
                  country_id: activeCountryId,
                  stock_type: stockType,
                  items: parsedItems,
                },
              }),
              `Berhasil menambahkan ${parsedItems.length} stok ke ${activeCountry?.name || "negara terpilih"}`,
            );
            if (res) {
              setBulkText("");
              setNotes("");
              reload();
            }
          } finally {
            setSavingStock(false);
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-bold text-sm">3. Tambah Stok ke Negara</div>
          {parsedItems.length > 0 && <Pill t="green">{parsedItems.length} item siap disimpan</Pill>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="x-label">Pilih Negara Tujuan</label>
            <select
              className="x-input"
              value={activeCountryId}
              onChange={(e) => setSelectedCountryId(e.target.value)}
              disabled={countries.length === 0}
            >
              {countries.length === 0 ? (
                <option value="">-- Tambah negara dulu --</option>
              ) : (
                countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.flag ? `${c.flag} ` : ""}
                    {c.name} ({c.code}) — Stok: {c.available_count}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label className="x-label">Jenis Stok (Bulk)</label>
            <select
              className="x-input"
              value={stockType}
              onChange={(e) => setStockType(e.target.value as StockMode)}
            >
              <option value="link">Bulk Link (HTTPS, 1 link per baris)</option>
              <option value="email_password">Bulk Akun (email:password atau email|password per baris)</option>
              <option value="cookies">Bulk Cookies (1 per baris, atau pisah ---)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="x-label">
            {stockType === "link"
              ? "Daftar Link HTTPS (1 baris = 1 stok)"
              : stockType === "cookies"
                ? "Daftar Cookies (1 baris = 1 stok, atau pisah dengan baris ---)"
                : "Daftar Akun (format email:password atau email|password per baris)"}
          </label>
          <textarea
            rows={7}
            className="x-input font-mono text-xs"
            placeholder={
              stockType === "link"
                ? "https://www.netflix.com/...\nhttps://www.netflix.com/..."
                : stockType === "cookies"
                  ? "NetflixId=...; SecureNetflixId=...\n---\nNetflixId=...; SecureNetflixId=..."
                  : "user1@mail.com:Pass123!\nuser2@mail.com|Pass456!"
            }
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
        </div>

        <div>
          <label className="x-label">Catatan Opsional (tampil ke user saat create)</label>
          <input
            className="x-input"
            maxLength={300}
            placeholder="Misal: Login via browser / jangan ganti password"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <button
          disabled={savingStock || !activeCountryId || parsedItems.length === 0}
          className="x-btn-primary w-full"
        >
          {savingStock ? (
            <><Spin /> Menyimpan {parsedItems.length} Stok...</>
          ) : (
            `Simpan ${parsedItems.length || ""} Stok ke ${activeCountry?.name || "Negara"}`
          )}
        </button>
      </form>
    </div>
  );
}
