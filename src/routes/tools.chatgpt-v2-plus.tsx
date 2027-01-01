import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";

const CHATGPT_V2_PLUS_URL =
  "https://chatgpt.com/?cta_tab=personal&highlight_plan=plus&promo_campaign=plus-1-month-free#pricing";

const STEPS = [
  "Kelayakan promo ChatGPT Plus 1 bulan gratis tergantung masing-masing akun — biasanya akun lama lebih sering kebagian promo.",
  "Klik tombol Claim Plus di bawah. Jika otomatis terlempar ke aplikasi ChatGPT, klik Salin Link lalu tempel langsung di browser Chrome.",
  "Pilih paket ChatGPT Plus (promo 1 bulan gratis) apabila tersedia di akun Anda.",
  "Selesaikan pembayaran menggunakan Google Pay / VCC.",
];

function ChatGptV2PlusPage() {
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [copied, setCopied] = useState(false);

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
          setError("Fitur Claim ChatGPT V2 Plus hanya tersedia untuk member berlangganan atau Trial aktif.");
        } else {
          setAllowed(true);
        }
      } catch {
        if (active) setError("Gagal memeriksa akses. Coba muat ulang.");
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function handleConfirmClaim() {
    setConfirmOpen(false);
    window.open(CHATGPT_V2_PLUS_URL, "_blank", "noopener,noreferrer");
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(CHATGPT_V2_PLUS_URL);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = CHATGPT_V2_PLUS_URL;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <main className="min-h-screen bg-[#101113] text-[#F1F1F2] px-4 py-6 max-w-xl mx-auto space-y-5">
      <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <img src="/logos/apps/chatgpt.svg" alt="ChatGPT V2 Plus" className="w-12 h-12 rounded-2xl shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-white">ChatGPT V2 Plus</h1>
            <p className="text-xs text-[#9AA0A6] mt-0.5">Promo Plus 1 bulan gratis (tergantung akun, akun lama biasanya lebih sering dapat).</p>
          </div>
        </div>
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

      {checking ? (
        <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 text-xs text-[#9AA0A6]">
          Memeriksa status langganan...
        </div>
      ) : !allowed ? (
        <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-2xl p-4 text-xs">
          {error}
        </div>
      ) : (
        <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 space-y-5">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-white">Cara Penggunaannya:</h2>
            <ul className="space-y-2.5">
              {STEPS.map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 text-xs text-[#D5D7DC]">
                  <CheckCircle2 className="w-4 h-4 text-[#10A37F] shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="w-full h-11 rounded-2xl bg-white text-[#101113] hover:bg-white/90 font-extrabold text-sm"
            >
              <ExternalLink className="w-4 h-4 mr-2" /> Claim Plus
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopyLink()}
              className="w-full h-11 rounded-2xl bg-[#202125] border-white/15 text-white hover:bg-[#292B30] hover:text-white font-bold text-sm"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-2 text-[#10A37F]" /> Link Disalin!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-2" /> Salin Link (Chrome)
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xs rounded-3xl bg-[#17181B] border border-white/15 p-6 space-y-5 text-center shadow-2xl">
            <h3 className="text-lg font-extrabold text-white">Siap Claim?</h3>
            <p className="text-xs text-[#9AA0A6]">
              Promo tergantung kelayakan akun (akun lama biasanya lebih sering dapat). Jika terlempar ke aplikasi ChatGPT, gunakan tombol Salin Link lalu tempel di Chrome.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="h-11 rounded-2xl bg-[#202125] border border-white/10 text-xs font-bold text-[#D5D7DC] hover:bg-[#292B30]"
              >
                Tidak
              </button>
              <button
                type="button"
                onClick={handleConfirmClaim}
                className="h-11 rounded-2xl bg-white text-xs font-extrabold text-[#101113] hover:opacity-90"
              >
                Siap
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export const Route = createFileRoute("/tools/chatgpt-v2-plus")({
  head: () => ({
    meta: [
      { title: "ChatGPT V2 Plus — Claim Xensyisme" },
      { name: "description", content: "Panduan dan tombol Claim promo ChatGPT Plus 1 bulan gratis di Xensyisme." },
    ],
  }),
  component: ChatGptV2PlusPage,
});
