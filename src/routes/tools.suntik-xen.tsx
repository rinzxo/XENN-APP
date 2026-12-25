import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";

const ZEFAME_URL = "https://zefame.com/en/free-services";

function SuntikXenZefame() {
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/public/c/bootstrap", {
          method: "POST",
          credentials: "same-origin",
          headers: customerSessionHeaders("application/json"),
          body: JSON.stringify({}),
        });
        const data = await res.json().catch(() => null);
        if (!active) return;
        const ok = Boolean(data?.customer?.reseller?.capabilities?.auto_create);
        if (!ok) {
          setAllowed(false);
          setError("Fitur Suntik Xen hanya tersedia untuk member berlangganan atau Trial aktif.");
        } else {
          setAllowed(true);
        }
      } catch {
        if (active) setError("Gagal memeriksa status langganan. Coba muat ulang.");
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#101113] text-[#F1F1F2] flex flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-white">Suntik Xen</h1>
          <p className="text-[11px] text-[#9AA0A6] truncate">Jalur langsung dari perangkat kamu (Zefame)</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw className="size-3.5 mr-1.5" /> Muat Ulang
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={ZEFAME_URL} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-3.5 mr-1.5" /> Tab Baru
            </a>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title="Tutup"
            aria-label="Tutup"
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
      </header>

      {checking ? (
        <div className="p-6 text-xs text-[#9AA0A6]">Memeriksa akses langganan...</div>
      ) : !allowed ? (
        <div className="p-6 text-xs text-red-300">{error}</div>
      ) : (
        <div className="flex-1 min-h-[720px] flex flex-col">
          <iframe
            key={reloadKey}
            title="Suntik Xen (Zefame)"
            src={ZEFAME_URL}
            className="w-full flex-1 min-h-[720px] border-0 bg-[#101113]"
            allow="clipboard-write"
          />
        </div>
      )}
    </main>
  );
}

export const Route = createFileRoute("/tools/suntik-xen")({
  head: () => ({
    meta: [
      { title: "Suntik Xen — Xensyisme" },
      { name: "description", content: "Suntik Xen (Zefame) langsung dari perangkat kamu di Xensyisme." },
    ],
  }),
  component: SuntikXenZefame,
});
