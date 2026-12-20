import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import logoAsset from "@/assets/xensyisme-logo.png.asset.json";
import charAsset from "@/assets/onboarding-character.jpg.asset.json";

export const Route = createFileRoute("/masuk")({
  head: () => ({ meta: [
    { title: "Masuk atau Daftar — Xensyisme" },
    { name: "description", content: "Masuk atau daftar akun Xensyisme dengan email dan kata sandi." },
    { property: "og:title", content: "Masuk atau Daftar — Xensyisme" },
    { property: "og:description", content: "Akun Xensyisme dengan email, kode verifikasi, dan lupa kata sandi." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Masuk,
});

type Tab = "masuk" | "daftar" | "lupa";
type Step = "form" | "verify" | "resetCode" | "newPass";
const TABS: { id: Tab; label: string }[] = [{ id: "masuk", label: "Masuk" }, { id: "daftar", label: "Daftar" }, { id: "lupa", label: "Lupa Sandi" }];

function msg(e: string) {
  const m = e.toLowerCase();
  if (m.includes("signups not allowed")) return "Pendaftaran sedang ditutup, coba lagi nanti.";
  if (m.includes("invalid login")) return "Email atau kata sandi salah.";
  if (m.includes("not confirmed")) return "Email belum diverifikasi. Daftar ulang untuk kirim kode lagi.";
  if (m.includes("already registered")) return "Email sudah terdaftar, silakan masuk.";
  if (m.includes("expired") || m.includes("invalid")) return "Kode salah atau sudah kedaluwarsa.";
  if (m.includes("rate") || m.includes("429")) return "Terlalu sering, tunggu sebentar lalu coba lagi.";
  if (m.includes("weak") || m.includes("pwned")) return "Kata sandi terlalu lemah, gunakan yang lain.";
  return e;
}

function Masuk() {
  const [tab, setTab] = useState<Tab>("masuk");
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [code, setCode] = useState("");
  const [refCode, setRefCode] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [cap, setCap] = useState<{ question: string; challenge: string } | null>(null);
  const [capAns, setCapAns] = useState("");
  const done = useRef(false);
  const recovering = useRef(false);
  const [verifyMode, setVerifyMode] = useState(false);

  async function finish(accessToken: string) {
    if (done.current || recovering.current) return;
    done.current = true; setBusy(true); setErr("");
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      const t = localStorage.getItem("xensy_token");
      if (t) headers["authorization"] = "Bearer " + t;
      const savedRef = (refCode || localStorage.getItem("xensy_signup_ref") || "").trim().toUpperCase();
      const payload = JSON.stringify({ access_token: accessToken, ...(savedRef ? { referral_code: savedRef } : {}) });
      let data: { ok?: boolean; token?: string; is_new?: boolean; error?: string } = { ok: false };
      for (let attempt = 0; attempt < 2; attempt++) {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 20_000);
        try {
          const res = await fetch("/api/public/c/google_login", { method: "POST", headers, body: payload, signal: ac.signal });
          data = await res.json().catch(() => ({ ok: false }));
          if (data.ok) break;
          if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
            await new Promise((r) => setTimeout(r, 800 + Math.floor(Math.random() * 700)));
            continue;
          }
          break;
        } catch {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 800 + Math.floor(Math.random() * 700)));
            continue;
          }
          data = { ok: false, error: "Server sedang ramai atau koneksi terputus. Silakan coba lagi." };
        } finally {
          clearTimeout(timer);
        }
      }
      if (!data.ok || !data.token) {
        done.current = false; setBusy(false);
        setErr(data.error || "Gagal masuk. Coba lagi.");
        return;
      }
      localStorage.setItem("xensy_token", data.token);
      localStorage.removeItem("xensy_signup_ref");
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      const spGift = new URLSearchParams(location.search).get("gift") || localStorage.getItem("xensy_pending_gift") || "";
      const cleanGift = spGift.trim().toUpperCase();
      if (/^GIFT-[A-F0-9]{12}$/.test(cleanGift)) {
        localStorage.removeItem("xensy_pending_gift");
        location.replace(`/gift/${cleanGift}`);
        return;
      }
      location.replace(data.is_new ? "/#setup" : "/#profile");
    } catch {
      done.current = false; setBusy(false);
      setErr("Gagal menyelesaikan login. Silakan coba lagi.");
    }
  }

  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const urlGift = (sp.get("gift") || "").trim().toUpperCase();
    if (/^GIFT-[A-F0-9]{12}$/.test(urlGift)) {
      localStorage.setItem("xensy_pending_gift", urlGift);
      setTab("daftar");
    }
    const urlRef = (sp.get("ref") || "").trim().toUpperCase();
    if (/^XEN[A-F0-9]{8}$/i.test(urlRef)) { setRefCode(urlRef); setTab("daftar"); }
    else { const stored = localStorage.getItem("xensy_signup_ref") || ""; if (/^XEN[A-F0-9]{8}$/i.test(stored)) setRefCode(stored); }
    const isReset = sp.get("mode") === "reset" || location.hash.includes("type=recovery");
    if (isReset) { recovering.current = true; setTab("lupa"); setStep("newPass"); }
    if (sp.get("mode") === "verify") {
      recovering.current = true;
      setVerifyMode(true);
      const qEmail = (sp.get("email") || "").trim().toLowerCase();
      if (qEmail) setEmail(qEmail);
      setStep("verify");
    }
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === "PASSWORD_RECOVERY") { recovering.current = true; setTab("lupa"); setStep("newPass"); return; }
      if (s?.access_token && e === "SIGNED_IN") finish(s.access_token);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session?.access_token && !isReset && sp.get("mode") !== "verify") finish(data.session.access_token); });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadCap() {
    setCapAns("");
    const r = await fetch("/api/public/c/captcha", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((x) => x.json()).catch(() => null);
    if (r?.ok) setCap({ question: r.question, challenge: r.challenge });
  }
  useEffect(() => { if (tab === "lupa" && step === "form") loadCap(); }, [tab, step]);

  function go(t: Tab) { setTab(t); setStep("form"); setErr(""); setInfo(""); setCode(""); }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setInfo("");
    const em = email.trim().toLowerCase();
    try {
      setBusy(true);
      if (tab === "masuk") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: em, password: pass });
        if (error) throw error;
        if (data.session) return finish(data.session.access_token);
      } else if (tab === "daftar" && step === "form") {
        if (pass.length < 8) throw new Error("Kata sandi minimal 8 karakter.");
        if (pass !== pass2) throw new Error("Konfirmasi kata sandi tidak sama.");
        const cleanRef = refCode.trim().toUpperCase();
        if (cleanRef && !/^XEN[A-F0-9]{8}$/i.test(cleanRef)) throw new Error("Format kode undangan tidak valid (contoh: XEN1234ABCD).");
        if (cleanRef) localStorage.setItem("xensy_signup_ref", cleanRef);
        else localStorage.removeItem("xensy_signup_ref");
        const { data, error } = await supabase.auth.signUp({ email: em, password: pass, options: { emailRedirectTo: location.origin + "/masuk", data: cleanRef ? { referral_code: cleanRef } : {} } });
        if (error) throw error;
        if (data.user && data.user.identities?.length === 0) throw new Error("Email sudah terdaftar, silakan masuk.");
        if (data.session) return finish(data.session.access_token);
        setStep("verify"); setInfo("Kode verifikasi sudah dikirim ke " + em + ". Cek juga folder spam.");
      } else if (step === "verify" && verifyMode) {
        const { data, error } = await supabase.auth.verifyOtp({ email: em, token: code.trim(), type: "email" });
        if (error || !data.session?.access_token) throw error ?? new Error("Kode verifikasi salah atau kedaluwarsa.");
        const t = localStorage.getItem("xensy_token") || "";
        const r = await fetch("/api/public/c/confirm_email_verify", {
          method: "POST",
          headers: { "content-type": "application/json", ...(t ? { authorization: "Bearer " + t } : {}) },
          body: JSON.stringify({ access_token: data.session.access_token }),
        }).then((x) => x.json());
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        if (!r?.ok) throw new Error(r?.error || "Gagal menyimpan status verifikasi.");
        location.replace("/#profile");
        return;
      } else if (step === "verify") {
        const { data, error } = await supabase.auth.verifyOtp({ email: em, token: code.trim(), type: "signup" });
        if (error) throw error;
        if (data.session) return finish(data.session.access_token);
      } else if (tab === "lupa" && step === "form") {
        if (!cap) throw new Error("Captcha belum dimuat.");
        const r = await fetch("/api/public/c/reset_request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: em, answer: capAns, challenge: cap.challenge }) }).then((x) => x.json());
        if (!r.ok) { loadCap(); throw new Error(r.error || "Gagal mengirim kode."); }
        setStep("resetCode"); setInfo("Kode reset dikirim ke " + em + ". Cek juga folder spam.");
      } else if (step === "resetCode") {
        recovering.current = true;
        const { error } = await supabase.auth.verifyOtp({ email: em, token: code.trim(), type: "recovery" });
        if (error) { recovering.current = false; throw error; }
        setStep("newPass"); setPass(""); setPass2("");
      } else if (step === "newPass") {
        if (pass.length < 8) throw new Error("Kata sandi minimal 8 karakter.");
        if (pass !== pass2) throw new Error("Konfirmasi kata sandi tidak sama.");
        const { error } = await supabase.auth.updateUser({ password: pass });
        if (error) throw error;
        const { data } = await supabase.auth.getSession();
        recovering.current = false;
        if (data.session) return finish(data.session.access_token);
        go("masuk"); setInfo("Kata sandi diganti. Silakan masuk.");
      }
    } catch (x) { setErr(msg(x instanceof Error ? x.message : String(x))); }
    setBusy(false);
  }

  const idx = TABS.findIndex((t) => t.id === tab);
  const input = "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm outline-none transition focus:border-primary";
  const title = step === "verify" ? "Verifikasi Email" : step === "resetCode" ? "Masukkan Kode Reset" : step === "newPass" ? "Buat Kata Sandi Baru" : tab === "masuk" ? "Selamat Datang Kembali" : tab === "daftar" ? "Buat Akun Baru" : "Lupa Kata Sandi";

  return (
    <main className="relative overflow-hidden min-h-dvh bg-background text-foreground flex flex-col items-center px-4 pt-6 pb-10">
      <style>{`@keyframes mcFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}@keyframes mcIn{from{opacity:0}to{opacity:.28}}.mc-char{position:absolute;right:-38%;top:12%;height:58vh;max-height:520px;pointer-events:none;mix-blend-mode:screen;filter:invert(1);opacity:.28;-webkit-mask-image:radial-gradient(ellipse 60% 55% at 65% 45%,#000 40%,transparent 100%);mask-image:radial-gradient(ellipse 60% 55% at 65% 45%,#000 40%,transparent 100%);animation:mcIn 1.4s ease-out both,mcFloat 6s ease-in-out 1.4s infinite}`}</style>
      <img src={charAsset.url} alt="" aria-hidden="true" className="mc-char" />
      <div className="relative mx-auto w-full max-w-md">
        <div className="masuk-logo mb-5 flex items-center justify-center gap-2">
          <img src={logoAsset.url} alt="Xensyisme" className="h-10 w-10 rounded-xl object-contain" />
          <span className="text-lg font-extrabold tracking-[0.2em]">XENSYISME</span>
        </div>
        <nav aria-label="Pilih menu akun" className="masuk-nav relative mb-5 grid grid-cols-3 rounded-full border border-border bg-card p-1">
          <span aria-hidden="true" className="absolute top-1 bottom-1 left-1 rounded-full bg-primary shadow-lg transition-transform duration-500"
            style={{ width: "calc((100% - .5rem) / 3)", transform: `translateX(${idx * 100}%)`, transitionTimingFunction: "cubic-bezier(.34,1.56,.64,1)" }} />
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => go(t.id)}
              className={"relative z-10 rounded-full py-2 text-xs font-semibold transition-colors duration-300 " + (tab === t.id ? "text-primary-foreground" : "text-muted-foreground")}>{t.label}</button>
          ))}
        </nav>
        <form key={tab + step} onSubmit={submit} className="masuk-card rounded-3xl border border-border bg-card p-6 shadow-2xl space-y-3">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          {(step === "form" || step === "verify" || step === "resetCode") && (
            <input className={input} type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={step !== "form"} />
          )}
          {((step === "form" && tab !== "lupa") || step === "newPass") && (
            <div className="relative">
              <input className={input + " pr-16"} type={show ? "text" : "password"} required minLength={tab === "masuk" ? 1 : 8} autoComplete={tab === "masuk" ? "current-password" : "new-password"} placeholder={step === "newPass" ? "Kata sandi baru" : "Kata sandi"} value={pass} onChange={(e) => setPass(e.target.value)} />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-primary">{show ? "Sembunyi" : "Lihat"}</button>
            </div>
          )}
          {((tab === "daftar" && step === "form") || step === "newPass") && (
            <input className={input} type={show ? "text" : "password"} required placeholder="Ulangi kata sandi" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
          )}
          {tab === "daftar" && step === "form" && (
            <div className="space-y-1">
              <input className={input + " font-mono uppercase tracking-wider"} type="text" maxLength={11} placeholder="Kode undangan (opsional)" value={refCode} onChange={(e) => setRefCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
              <p className="px-1 text-[11px] text-muted-foreground">Masukkan kode referral saat daftar untuk langsung dapat Saldo Xensyisme Rp800.</p>
            </div>
          )}
          {(step === "verify" || step === "resetCode") && (
            <div className="space-y-2">
              {verifyMode && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setErr(""); setInfo(""); setBusy(true);
                    try {
                      const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
                      if (error) throw error;
                      setInfo("Kode verifikasi dikirim ke " + email.trim().toLowerCase() + ". Cek inbox atau folder spam.");
                    } catch (x) { setErr(msg(x instanceof Error ? x.message : String(x))); }
                    setBusy(false);
                  }}
                  className="w-full rounded-xl border border-primary/40 bg-primary/10 py-2 text-xs font-semibold text-primary">
                  Kirim Kode Verifikasi ke Email
                </button>
              )}
              <input className={input + " text-center tracking-[0.5em] text-lg font-bold"} inputMode="numeric" required maxLength={8} placeholder="Kode" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </div>
          )}
          {tab === "lupa" && step === "form" && (
            <div className="rounded-xl border border-border bg-background p-3">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Captcha keamanan</span>
                <button type="button" onClick={loadCap} className="text-primary">Ganti soal</button>
              </div>
              <div className="flex items-center gap-3">
                <span className="select-none whitespace-nowrap rounded-lg bg-primary/15 px-3 py-2 font-mono text-base font-bold text-primary">{cap?.question || "..."}</span>
                <input className={input} inputMode="numeric" required placeholder="Jawaban" value={capAns} onChange={(e) => setCapAns(e.target.value.replace(/\D/g, ""))} />
              </div>
            </div>
          )}
          {info && <p className="text-xs text-primary">{info}</p>}
          {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground transition active:scale-[.98] disabled:opacity-60">
            {busy ? "Memproses..." : step === "verify" || step === "resetCode" ? "Verifikasi Kode" : step === "newPass" ? "Simpan Kata Sandi" : tab === "masuk" ? "Masuk" : tab === "daftar" ? "Daftar Sekarang" : "Kirim Kode Reset"}
          </button>
          {tab === "masuk" && step === "form" && <button type="button" onClick={() => go("lupa")} className="block w-full text-center text-xs text-muted-foreground">Lupa kata sandi?</button>}
        </form>
        <a href="/" className="mt-6 block text-center text-xs text-muted-foreground hover:text-foreground">Kembali ke toko</a>
      </div>
      <style>{`.masuk-logo{animation:m-drop .6s cubic-bezier(.22,1,.36,1) both}.masuk-nav{animation:m-drop .6s .1s cubic-bezier(.22,1,.36,1) both}.masuk-card{animation:m-up .45s cubic-bezier(.22,1,.36,1) both}@keyframes m-drop{from{opacity:0;transform:translateY(-16px)}to{opacity:1;transform:none}}@keyframes m-up{from{opacity:0;transform:translateY(24px) scale(.98)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.masuk-logo,.masuk-nav,.masuk-card{animation:none}}`}</style>
    </main>
  );
}
