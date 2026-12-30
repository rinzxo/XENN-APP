import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Globe, LoaderCircle, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";

type CountryItem = {
  id: string;
  code: string;
  name: string;
  flag: string;
  available_count: number;
  in_stock: boolean;
};

type Quota = { used: number; limit: number | null; remaining: number | null };

type DispenseResult = {
  id: string;
  country_code: string;
  country_name: string;
  country_flag: string;
  stock_type: "link" | "email_password" | "cookies";
  email: string | null;
  password: string | null;
  cookies: string | null;
  link: string | null;
  notes: string;
};

function NfXenV2Page() {
  const [loading, setLoading] = useState(true);
  const [countries, setCountries] = useState<CountryItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [quota, setQuota] = useState<Quota | null>(null);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [result, setResult] = useState<DispenseResult | null>(null);
  const [copiedKey, setCopiedKey] = useState("");

  async function loadCountries() {
    setLoading(true);
    setErr("");
    try {
      const res = await fetch("/api/public/nfxen-v2", {
        method: "GET",
        credentials: "same-origin",
        headers: customerSessionHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Silakan masuk atau berlangganan aktif untuk memakai NF XEN V2.");
        setCountries([]);
      } else {
        const list: CountryItem[] = Array.isArray(data.countries) ? data.countries : [];
        setCountries(list);
        if (data.quota) setQuota(data.quota);
        setSelectedId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return (list.find((c) => c.in_stock) ?? list[0])?.id || "";
        });
      }
    } catch {
      setErr("Gagal memuat daftar negara. Coba muat ulang.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCountries();
  }, []);

  async function handleCreate() {
    if (!selectedId || pending) return;
    setPending(true);
    setErr("");
    setInfo("");
    setResult(null);
    try {
      const res = await fetch("/api/public/nfxen-v2", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ country_id: selectedId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (data.code === "PROCESSING") {
          setInfo(data.error || "Akun negara ini sedang diproses. Coba negara lain atau tunggu sebentar.");
        } else {
          setErr(data.error || "Gagal membuat akun NF XEN V2.");
        }
      } else {
        setResult(data.result);
        if (data.quota) setQuota(data.quota);
        void loadCountries();
      }
    } catch {
      setErr("Gagal terhubung ke server. Coba lagi.");
    } finally {
      setPending(false);
    }
  }

  async function copy(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? "" : cur)), 1800);
    } catch {
      // ignore
    }
  }

  const selected = countries.find((c) => c.id === selectedId);

  return (
    <main className="min-h-screen bg-[#101113] text-[#F1F1F2] px-4 py-6 max-w-2xl mx-auto space-y-5">
      <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <img src="/logos/apps/netflix.svg" alt="NF XEN V2" className="w-12 h-12 rounded-2xl shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white">NF XEN V2</h1>
            <p className="text-xs text-[#9AA0A6] mt-0.5">Pilih negara yang tersedia lalu buat akun / link instan.</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button variant="outline" size="icon" onClick={() => void loadCountries()} title="Refresh">
            <RefreshCw className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Tutup"
            onClick={() => {
              if (window.parent !== window) {
                window.parent.postMessage({ type: "nf-converter-close" }, window.location.origin);
              } else {
                window.location.assign("/");
              }
            }}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {quota && (
        <div className="bg-[#17181B] border border-white/10 rounded-2xl px-4 py-3 flex items-center justify-between text-xs">
          <span className="text-[#9AA0A6]">Status Kuota</span>
          <span className="font-bold text-[#3DBE9A]">
            {quota.limit === null ? "Tanpa Batas" : `Sisa ${quota.remaining ?? 0}/${quota.limit} hari ini`}
          </span>
        </div>
      )}

      {err && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-2xl p-4 text-xs">{err}</div>
      )}
      {info && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-2xl p-4 text-xs">{info}</div>
      )}

      <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#3DBE9A]" />
          <h2 className="text-sm font-bold text-white">Pilih Negara</h2>
        </div>

        {loading ? (
          <div className="text-xs text-[#9AA0A6] py-6 text-center">Memuat daftar negara...</div>
        ) : countries.length === 0 ? (
          <div className="text-xs text-[#9AA0A6] py-6 text-center">
            Belum ada negara yang aktif saat ini. Silakan cek kembali nanti.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {countries.map((c) => {
              const active = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`text-left p-3 rounded-2xl border transition-all ${
                    active
                      ? "bg-white/10 border-[#3DBE9A]"
                      : "bg-[#101113] border-white/10 hover:border-white/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-bold text-white truncate">
                      {c.flag ? `${c.flag} ` : ""}
                      {c.name}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono text-[#9AA0A6]">{c.code}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        c.in_stock
                          ? "bg-[#3DBE9A]/15 text-[#3DBE9A]"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {c.in_stock ? `Tersedia (${c.available_count})` : "Maintenance"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <Button
          type="button"
          disabled={pending || !selected}
          onClick={() => void handleCreate()}
          className="w-full h-11 rounded-2xl bg-white text-[#101113] hover:bg-white/90 font-extrabold text-sm"
        >
          {pending ? (
            <>
              <LoaderCircle className="w-4 h-4 animate-spin mr-2" /> Memproses...
            </>
          ) : selected ? (
            `Buat Akun ${selected.flag ? `${selected.flag} ` : ""}${selected.name}`
          ) : (
            "Pilih Negara Terlebih Dahulu"
          )}
        </Button>
      </div>

      {result && (
        <div className="bg-[#17181B] border border-[#3DBE9A]/40 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#3DBE9A]">
              ✓ Berhasil — {result.country_flag ? `${result.country_flag} ` : ""}
              {result.country_name}
            </span>
          </div>

          {result.link && (
            <div className="space-y-2">
              <div className="bg-[#101113] border border-white/10 rounded-xl p-3 text-xs font-mono break-all text-white">
                {result.link}
              </div>
              <div className="flex gap-2">
                <a
                  href={result.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-white text-[#101113] text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Buka Link
                </a>
                <button
                  type="button"
                  onClick={() => void copy("link", result.link!)}
                  className="px-4 h-10 rounded-xl bg-[#202125] border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5"
                >
                  {copiedKey === "link" ? <Check className="w-3.5 h-3.5 text-[#3DBE9A]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === "link" ? "Tersalin" : "Salin"}
                </button>
              </div>
            </div>
          )}

          {result.email && (
            <div className="bg-[#101113] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-2 text-xs font-mono">
              <span className="break-all">
                {result.email}
                {result.password ? ` | ${result.password}` : ""}
              </span>
              <button
                type="button"
                onClick={() => void copy("acc", `${result.email}|${result.password || ""}`)}
                className="px-3 py-1.5 rounded-lg bg-[#202125] text-white shrink-0"
              >
                {copiedKey === "acc" ? "Tersalin" : "Salin"}
              </button>
            </div>
          )}

          {result.cookies && (
            <div className="space-y-2">
              <div className="bg-[#101113] border border-white/10 rounded-xl p-3 text-xs font-mono break-all max-h-40 overflow-y-auto">
                {result.cookies}
              </div>
              <button
                type="button"
                onClick={() => void copy("cookies", result.cookies!)}
                className="w-full h-10 rounded-xl bg-white text-[#101113] text-xs font-bold"
              >
                {copiedKey === "cookies" ? "Cookies Tersalin ✓" : "Salin Cookies"}
              </button>
            </div>
          )}

          {result.notes ? <p className="text-xs text-[#9AA0A6]">Catatan: {result.notes}</p> : null}
        </div>
      )}
    </main>
  );
}

export const Route = createFileRoute("/tools/nfxen-v2")({
  head: () => ({
    meta: [
      { title: "NF XEN V2 — Pilih Negara | Xensyisme" },
      { name: "description", content: "Buat akun / link NF XEN V2 berdasarkan pilihan negara di Xensyisme." },
    ],
  }),
  component: NfXenV2Page,
});
