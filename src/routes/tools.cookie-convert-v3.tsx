import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRightLeft, Check, Copy, ExternalLink, FileCode2, LoaderCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { customerSessionHeaders } from "@/lib/customer-session";

type V3Result = {
  rawCookie?: string;
  token: string | null;
  links: { pc: string | null; android: string | null; tv: string | null };
};

function CookieConvertV3Page() {
  const [tab, setTab] = useState<"convert" | "netscape">("convert");
  const [cookieInput, setCookieInput] = useState("");
  const [netscapeInput, setNetscapeInput] = useState("");
  const [parsedRaw, setParsedRaw] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<V3Result | null>(null);
  const [copiedKey, setCopiedKey] = useState("");

  async function callApi(payload: Record<string, string>) {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/public/nf-convert-v3", {
        method: "POST",
        credentials: "same-origin",
        headers: customerSessionHeaders("application/json"),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal memproses cookie. Coba lagi.");
        return null;
      }
      return data as V3Result;
    } catch {
      setError("Gagal terhubung ke server. Coba lagi.");
      return null;
    } finally {
      setPending(false);
    }
  }

  async function handleConvert() {
    if (!cookieInput.trim() || pending) return;
    setResult(null);
    const data = await callApi({ mode: "convert", cookie: cookieInput.trim() });
    if (data) setResult(data);
  }

  async function handleParseNetscape() {
    if (!netscapeInput.trim() || pending) return;
    setParsedRaw("");
    setResult(null);
    const data = await callApi({ mode: "netscape", netscape: netscapeInput.trim() });
    if (data?.rawCookie) setParsedRaw(data.rawCookie);
  }

  async function handleNetscapeAndConvert() {
    if (!netscapeInput.trim() || pending) return;
    setResult(null);
    const data = await callApi({ mode: "netscape_convert", netscape: netscapeInput.trim() });
    if (data) {
      if (data.rawCookie) setParsedRaw(data.rawCookie);
      setResult(data);
    }
  }

  async function copy(key: string, val: string) {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? "" : c)), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <main className="min-h-screen bg-[#101113] text-[#F1F1F2] px-4 py-6 max-w-2xl mx-auto space-y-5">
      <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#202125] border border-white/10 flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5 text-[#3DBE9A]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-bold text-white">Cookie Convert V3</h1>
            <p className="text-xs text-[#9AA0A6] mt-0.5">
              Parse Netscape &amp; Convert cookie Netflix ke NFToken (PC, Android, TV). Cookie tidak disimpan.
            </p>
          </div>
        </div>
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

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setTab("convert");
            setError("");
          }}
          className={`h-11 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 ${
            tab === "convert"
              ? "bg-white text-[#101113]"
              : "bg-[#17181B] border border-white/10 text-[#9AA0A6] hover:text-white"
          }`}
        >
          <ArrowRightLeft className="w-4 h-4" /> Converter
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("netscape");
            setError("");
          }}
          className={`h-11 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 ${
            tab === "netscape"
              ? "bg-white text-[#101113]"
              : "bg-[#17181B] border border-white/10 text-[#9AA0A6] hover:text-white"
          }`}
        >
          <FileCode2 className="w-4 h-4" /> Netscape + Convert
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-2xl p-4 text-xs">{error}</div>
      )}

      {tab === "convert" ? (
        <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 space-y-4">
          <label className="block text-xs font-bold text-white">Cookie Netflix (Raw)</label>
          <textarea
            rows={6}
            value={cookieInput}
            onChange={(e) => setCookieInput(e.target.value)}
            placeholder="Tempel cookie Netflix (NetflixId=...; SecureNetflixId=...) di sini..."
            className="w-full rounded-2xl bg-[#101113] border border-white/10 p-3.5 text-xs font-mono text-white focus:outline-none focus:border-[#3DBE9A]"
          />
          <Button
            type="button"
            disabled={pending || !cookieInput.trim()}
            onClick={() => void handleConvert()}
            className="w-full h-11 rounded-2xl bg-white text-[#101113] hover:bg-white/90 font-extrabold text-sm"
          >
            {pending ? (
              <>
                <LoaderCircle className="w-4 h-4 animate-spin mr-2" /> Mengonversi...
              </>
            ) : (
              "Convert ke NFToken"
            )}
          </Button>
        </div>
      ) : (
        <div className="bg-[#17181B] border border-white/10 rounded-3xl p-5 space-y-4">
          <label className="block text-xs font-bold text-white">Cookie Format Netscape (.txt)</label>
          <textarea
            rows={6}
            value={netscapeInput}
            onChange={(e) => setNetscapeInput(e.target.value)}
            placeholder={"# Netscape HTTP Cookie File\n.netflix.com\tTRUE\t/\tTRUE\t...\tNetflixId\t..."}
            className="w-full rounded-2xl bg-[#101113] border border-white/10 p-3.5 text-xs font-mono text-white focus:outline-none focus:border-[#3DBE9A]"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={pending || !netscapeInput.trim()}
              onClick={() => void handleParseNetscape()}
              className="h-11 rounded-2xl border-white/15 bg-[#202125] text-white hover:bg-[#292B30] font-bold text-xs"
            >
              Parse ke Raw Saja
            </Button>
            <Button
              type="button"
              disabled={pending || !netscapeInput.trim()}
              onClick={() => void handleNetscapeAndConvert()}
              className="h-11 rounded-2xl bg-white text-[#101113] hover:bg-white/90 font-extrabold text-xs"
            >
              {pending ? <LoaderCircle className="w-4 h-4 animate-spin mr-1.5" /> : null}
              Parse &amp; Convert
            </Button>
          </div>

          {parsedRaw && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#3DBE9A]">Hasil Raw Cookie</span>
                <button
                  type="button"
                  onClick={() => void copy("raw", parsedRaw)}
                  className="text-[11px] font-bold text-white hover:text-[#3DBE9A] inline-flex items-center gap-1"
                >
                  {copiedKey === "raw" ? <Check className="w-3.5 h-3.5 text-[#3DBE9A]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === "raw" ? "Tersalin" : "Salin Raw"}
                </button>
              </div>
              <div className="bg-[#101113] border border-white/10 rounded-xl p-3 text-[11px] font-mono break-all max-h-32 overflow-y-auto text-[#D5D7DC]">
                {parsedRaw}
              </div>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="bg-[#17181B] border border-[#3DBE9A]/40 rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-[#3DBE9A]">✓ NFToken Berhasil Dibuat</span>
            {result.token && (
              <button
                type="button"
                onClick={() => void copy("token", result.token!)}
                className="text-xs font-bold text-white bg-[#202125] border border-white/10 px-3 py-1 rounded-xl"
              >
                {copiedKey === "token" ? "Token Tersalin ✓" : "Salin Token"}
              </button>
            )}
          </div>

          {(
            [
              { key: "pc", label: "Link PC / Web", url: result.links.pc },
              { key: "android", label: "Link Android / HP", url: result.links.android },
              { key: "tv", label: "Link TV", url: result.links.tv },
            ] as const
          )
            .filter((item) => Boolean(item.url))
            .map((item) => (
              <div key={item.key} className="bg-[#101113] border border-white/10 rounded-2xl p-3 space-y-2">
                <div className="text-[11px] font-bold text-[#3DBE9A]">{item.label}</div>
                <div className="text-[11px] font-mono text-[#D5D7DC] break-all">{item.url}</div>
                <div className="flex gap-2">
                  <a
                    href={item.url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-9 rounded-xl bg-white text-[#101113] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Buka
                  </a>
                  <button
                    type="button"
                    onClick={() => void copy(item.key, item.url!)}
                    className="px-4 h-9 rounded-xl bg-[#202125] border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1.5"
                  >
                    {copiedKey === item.key ? <Check className="w-3.5 h-3.5 text-[#3DBE9A]" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === item.key ? "Tersalin" : "Salin"}
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}
    </main>
  );
}

export const Route = createFileRoute("/tools/cookie-convert-v3")({
  head: () => ({
    meta: [
      { title: "Cookie Convert V3 — Tools Xensyisme" },
      { name: "description", content: "Parse Netscape dan convert cookie Netflix ke NFToken (PC, Android, TV) di Xensyisme." },
    ],
  }),
  component: CookieConvertV3Page,
});
