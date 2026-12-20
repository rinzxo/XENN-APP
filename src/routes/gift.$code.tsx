import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Gift, LoaderCircle, Lock, Sparkles } from "lucide-react";
import logoAsset from "@/assets/xensyisme-logo.png.asset.json";
import { customerSessionHeaders } from "@/lib/customer-session";

export const Route = createFileRoute("/gift/$code")({
  head: () => ({
    meta: [
      { title: "Klaim Gift Langganan 7 Hari - Xensyisme" },
      { name: "description", content: "Klaim hadiah langganan Xensyisme 7 Hari gratis dari teman." },
    ],
  }),
  component: GiftClaimPage,
});

type PreviewState =
  | { kind: "loading" }
  | { kind: "invalid"; reason: string }
  | { kind: "claimed"; ownerName: string; days: number }
  | { kind: "available"; ownerName: string; days: number };

function GiftClaimPage() {
  const { code: rawCode } = Route.useParams();
  const code = (rawCode || "").trim().toUpperCase();

  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [loggedIn, setLoggedIn] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimedResult, setClaimedResult] = useState<{ days: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pRes, bRes] = await Promise.all([
          fetch("/api/public/c/gift_preview", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ code }),
          }).then((r) => r.json().catch(() => ({}))),
          fetch("/api/public/c/bootstrap", {
            method: "POST",
            credentials: "same-origin",
            headers: customerSessionHeaders("application/json"),
            body: "{}",
          }).then((r) => r.json().catch(() => ({}))),
        ]);
        if (!active) return;
        setLoggedIn(Boolean(bRes?.customer?.email));
        if (!pRes?.ok || pRes.status === "invalid") {
          setPreview({ kind: "invalid", reason: "Link gift tidak valid atau tidak ditemukan." });
        } else if (pRes.status === "claimed" || pRes.status === "revoked") {
          setPreview({
            kind: "claimed",
            ownerName: pRes.owner_name || "Member Xensyisme",
            days: Number(pRes.duration_days ?? 7),
          });
        } else {
          setPreview({
            kind: "available",
            ownerName: pRes.owner_name || "Member Xensyisme",
            days: Number(pRes.duration_days ?? 7),
          });
        }
      } catch {
        if (active) setPreview({ kind: "invalid", reason: "Gagal memeriksa link gift. Muat ulang halaman." });
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  async function claimNow() {
    if (claiming) return;
    setClaiming(true);
    setError("");
    try {
      const res = await fetch("/api/public/c/claim_gift_pass", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.message || data?.error || "Gagal mengklaim gift pass.");
        return;
      }
      setClaimedResult({ days: Number(data.days ?? 7) });
    } catch {
      setError("Gagal terhubung ke server. Coba lagi sebentar.");
    } finally {
      setClaiming(false);
    }
  }

  function goLogin() {
    try {
      localStorage.setItem("xensy_pending_gift", code);
    } catch {}
    location.href = `/masuk?gift=${encodeURIComponent(code)}`;
  }

  return (
    <main className="min-h-dvh bg-[#101113] text-[#F1F1F2] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <img src={logoAsset.url} alt="Xensyisme" className="h-9 w-9 rounded-xl object-contain" />
          <span className="text-base font-extrabold tracking-[0.2em]">XENSYISME</span>
        </div>

        <section className="rounded-3xl border border-white/10 bg-[#17181B] p-6 space-y-5">
          {preview.kind === "loading" && (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <LoaderCircle className="h-7 w-7 animate-spin text-[#3DBE9A]" />
              <p className="text-sm text-[#8E939A]">Memeriksa link gift langganan...</p>
            </div>
          )}

          {preview.kind === "invalid" && (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
                <Lock className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-extrabold text-white">Link Gift Tidak Berlaku</h1>
              <p className="text-xs leading-relaxed text-[#8E939A]">{preview.reason}</p>
              <a
                href="/"
                className="inline-block w-full rounded-xl bg-white py-3 text-center text-sm font-bold text-[#101113]"
              >
                Kembali ke Beranda
              </a>
            </div>
          )}

          {preview.kind === "claimed" && !claimedResult && (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#B4B7BD]">
                <Gift className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-extrabold text-white">Link Gift Sudah Diklaim</h1>
              <p className="text-xs leading-relaxed text-[#8E939A]">
                Hadiah langganan {preview.days} hari dari <strong className="text-white">{preview.ownerName}</strong> sudah digunakan oleh orang lain.
              </p>
              <a
                href="/"
                className="inline-block w-full rounded-xl bg-white py-3 text-center text-sm font-bold text-[#101113]"
              >
                Buka Xensyisme
              </a>
            </div>
          )}

          {claimedResult && (
            <div className="space-y-4 text-center py-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#3DBE9A]/20 text-[#3DBE9A]">
                <Check className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-extrabold text-white">Langganan {claimedResult.days} Hari Aktif!</h1>
              <p className="text-xs leading-relaxed text-[#B4B7BD]">
                Gift Pass berhasil diklaim. Kamu sekarang bisa mengakses seluruh aplikasi premium, Tools member, dan Auto Create Netflix 10x/hari selama {claimedResult.days} hari.
              </p>
              <a
                href="/"
                className="inline-block w-full rounded-xl bg-[#3DBE9A] py-3 text-center text-sm font-extrabold text-[#101113]"
              >
                Mulai Gunakan Xensyisme
              </a>
            </div>
          )}

          {preview.kind === "available" && !claimedResult && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#3DBE9A]/15 text-[#3DBE9A]">
                  <Gift className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#3DBE9A]">
                    Gift Pass Eksklusif
                  </p>
                  <h1 className="text-lg font-extrabold text-white">
                    Langganan {preview.days} Hari Gratis
                  </h1>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-[#B4B7BD]">
                <strong className="text-white">{preview.ownerName}</strong> membagikan akses langganan Xensyisme selama <strong className="text-white">{preview.days} hari gratis</strong> untuk kamu.
              </p>

              <ul className="space-y-2 rounded-2xl border border-white/10 bg-[#101113] p-4 text-xs text-[#E6E7EA]">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#3DBE9A]" />
                  Akses semua aplikasi premium &amp; member Tools
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0 text-[#3DBE9A]" />
                  Auto Create Netflix (10x / hari), Free Nokos &amp; Suntik Xen
                </li>
                <li className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#3DBE9A]" />
                  Aktif instan selama {preview.days} hari (1x klaim per akun)
                </li>
              </ul>

              {error && (
                <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </p>
              )}

              {loggedIn ? (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={claimNow}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#3DBE9A] py-3 text-sm font-extrabold text-[#101113] transition active:scale-[0.98] disabled:opacity-60"
                >
                  {claiming ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
                  {claiming ? "Mengklaim..." : `Klaim Langganan ${preview.days} Hari`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={goLogin}
                  className="w-full rounded-xl bg-white py-3 text-sm font-extrabold text-[#101113] transition active:scale-[0.98]"
                >
                  Masuk / Daftar untuk Klaim
                </button>
              )}
            </div>
          )}
        </section>

        <a href="/" className="block text-center text-xs text-[#8E939A] hover:text-white">
          Kembali ke toko
        </a>
      </div>
    </main>
  );
}
