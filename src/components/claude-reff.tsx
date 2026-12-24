import { useEffect, useRef, useState } from "react";
import { customerSessionHeaders } from "@/lib/customer-session";
import { Check, Copy, ExternalLink, LoaderCircle, Radio, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type ClaudeLink = {
  id: string;
  url: string;
  source: string;
  note?: string;
  found_at: string;
  created_at: string;
};

function formatTimeWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }) + " WIB";
}

export function ClaudeReff() {
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [watching, setWatching] = useState(false);
  const [links, setLinks] = useState<ClaudeLink[]>([]);
  const [copiedId, setCopiedId] = useState("");
  const content = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = content.current;
    if (!el || window.parent === window) return;
    const observer = new ResizeObserver(() =>
      window.parent.postMessage({ type: "nf-converter-resize", height: el.scrollHeight }, window.location.origin),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  async function fetchLinks(method: "GET" | "POST" = "GET", silent = false) {
    if (!silent) setPending(true);
    try {
      const res = await fetch("/api/public/claude-reff", {
        method,
        credentials: "same-origin",
        headers: customerSessionHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setMessage(data.error || "Silakan masuk atau berlangganan aktif untuk memakai fitur ini.");
        setReady(false);
      } else {
        setMessage("");
        setLinks(Array.isArray(data.links) ? data.links : []);
        setWatching(Boolean(data.watching));
        setReady(true);
      }
    } catch {
      if (!silent) setMessage("Gagal terhubung ke server. Coba lagi.");
    } finally {
      if (!silent) setPending(false);
    }
  }

  useEffect(() => {
    void fetchLinks("GET");
    const timer = window.setInterval(() => {
      void fetchLinks("GET", true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  async function copy(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? "" : cur)), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <main ref={content} className="min-h-screen bg-[#101113] text-[#F1F1F2] px-4 py-6 max-w-2xl mx-auto space-y-5">
      <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 flex items-center gap-4">
        <img src="/logos/apps/claude.svg" alt="Claude AI" className="w-12 h-12 rounded-2xl shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg font-bold text-white">Claude AI (Live Reff)</h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#3DBE9A]/15 text-[#3DBE9A]">
              <Radio className="w-3 h-3" /> REAL-TIME
            </span>
          </div>
          <p className="text-xs text-[#9AA0A6] mt-1">
            Pemantau link referral Claude Pro publik secara otomatis. Siapa cepat dia dapat — notifikasi push dikirim otomatis saat link baru masuk.
          </p>
        </div>
      </div>

      {message && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-2xl p-4 text-xs">
          {message}
        </div>
      )}

      {ready && (
        <>
          <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs text-[#9AA0A6]">
                {watching ? (
                  <span className="inline-flex items-center gap-2 text-[#3DBE9A] font-medium">
                    <span className="w-2 h-2 rounded-full bg-[#3DBE9A] animate-pulse" />
                    Sedang memantau link baru di background...
                  </span>
                ) : (
                  "Klik tombol di bawah untuk cek link terbaru."
                )}
              </div>
              <Button
                type="button"
                onClick={() => void fetchLinks("POST")}
                disabled={pending}
                className="bg-white text-[#101113] hover:bg-white/90 font-bold rounded-xl px-4 h-10 text-xs"
              >
                {pending ? <LoaderCircle className="w-4 h-4 animate-spin mr-1.5" /> : <RefreshCw className="w-4 h-4 mr-1.5" />}
                {pending ? "Mencari..." : "Cari Link Terbaru"}
              </Button>
            </div>
            <p className="text-[11px] text-[#777A80]">
              Catatan: Link referral berasal dari postingan publik (first-come first-served). Jika belum ada link baru, biarkan notifikasi aplikasi aktif agar langsung dapat info saat link masuk.
            </p>
          </div>

          <div className="space-y-3">
            {links.length === 0 ? (
              <div className="bg-[#17181B] border border-white/10 rounded-3xl p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-white">Belum ada link masuk hari ini</p>
                <p className="text-xs text-[#9AA0A6]">
                  Sistem sedang memantau terus di background. Begitu ada link referral Claude baru, otomatis muncul di sini dan dikirim lewat notifikasi HP.
                </p>
              </div>
            ) : (
              links.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-[#17181B] border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {idx === 0 && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#D97757]/20 text-[#F3A88B]">
                          TERBARU
                        </span>
                      )}
                      <span className="text-xs font-semibold text-white">{item.source || "Public"}</span>
                    </div>
                    <span className="text-[11px] text-[#9AA0A6]">{formatTimeWib(item.found_at || item.created_at)}</span>
                  </div>
                  <div className="bg-[#101113] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-[#E2E4E8] break-all">
                    {item.url}
                  </div>
                  {item.note ? <p className="text-[11px] text-[#9AA0A6]">{item.note}</p> : null}
                  <div className="flex items-center gap-2">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl bg-white text-[#101113] text-xs font-bold hover:opacity-90"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Buka &amp; Klaim
                    </a>
                    <button
                      type="button"
                      onClick={() => void copy(item.id, item.url)}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#202125] border border-white/10 text-xs font-semibold text-white hover:bg-[#292B30]"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-[#3DBE9A]" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === item.id ? "Tersalin" : "Salin"}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </main>
  );
}
