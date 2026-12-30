import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { adminStatus, claimFirstAdmin, logAdminLogin } from "@/lib/admin.functions";
import { errMsg } from "@/components/admin/kit";
import * as S from "@/components/admin/sections";
import logoAsset from "@/assets/xensyisme-logo.png.asset.json";
import { SupportContacts } from '@/components/admin/support-contacts';
import { ReferralAdmin } from '@/components/admin/referrals';
import { MethodsAdmin } from '@/components/admin/methods';
import { NfXenV2Admin } from '@/components/admin/nfxen-v2-admin';

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin Dashboard — XENSYISME" },
      { name: "description", content: "Dashboard pengelolaan katalog, stok, reseller, dan transaksi XENSYISME." },
      { property: "og:title", content: "Admin Dashboard — XENSYISME" },
      { property: "og:description", content: "Dashboard admin XENSYISME." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

const MENU = [
  ["overview", "Overview"], ["catalog", "Katalog Aplikasi"], ["stock", "Stok Aplikasi"], ["stock-delete", "Hapus Stok"],
  ["nfxen-v2", "NF XEN V2 (Negara)"],
  ["prices", "Harga Aplikasi"], ["resellers", "Data Reseller"], ["kick", "Kick / Cabut Reseller"], ["codes", "Trial & Gift Langganan"],
  ["orders", "Data Transaksi"], ["methods", "Method (1 Tahun)"], ["popups", "Popup / Banner"], ["broadcast", "Broadcast Notif"], ["channels", "Link Saluran WhatsApp"], ["library", "Data Library"],
  ["settings", "Pengaturan"], ["referrals", "Referral & Kreator"], ["support", "CS Admin / Tambah CS"], ["admins", "Data Admin / Tambah Admin"], ["audit", "Audit Log"],
] as const;
type Tab = (typeof MENU)[number][0];

function AdminPage() {
  const [session, setSession] = useState<"loading" | "out" | "in">("loading");
  const status = useServerFn(adminStatus);
  const [st, setSt] = useState<{ isAdmin: boolean; adminExists: boolean; email: string } | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSession(data.user ? "in" : "out"));
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setSession(s ? "in" : "out");
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (session !== "in") return setSt(null);
    status().then(setSt).catch((e) => toast.error(errMsg(e)));
  }, [session, status]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster theme="dark" />
      {session === "loading" || (session === "in" && !st) ? (
        <div className="flex min-h-screen items-center justify-center text-xs text-muted-foreground">Memuat...</div>
      ) : session === "out" ? (
        <Login />
      ) : !st!.isAdmin ? (
        <NotAdmin st={st!} onClaimed={() => status().then(setSt)} />
      ) : (
        <Dashboard email={st!.email} />
      )}
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img src={logoAsset.url} alt="XENSYISME" className="h-9 w-9 rounded-xl border border-border object-cover" />
      <div>
        <div className="text-sm font-extrabold tracking-[0.18em] text-foreground">XENSYISME</div>
        <div className="text-[10px] text-muted-foreground">Admin Dashboard</div>
      </div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const logLogin = useServerFn(logAdminLogin);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) toast.error(error.message === "Invalid login credentials" ? "Email atau password salah." : error.message);
    else logLogin().catch(() => { });
    setBusy(false);
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="x-card w-full max-w-sm space-y-4">
        <Brand />
        <div><h1 className="text-lg font-bold">Login Admin</h1><p className="text-xs text-muted-foreground">Halaman khusus pengelola XENSYISME. Akun admin dibuat oleh admin utama.</p></div>
        <div><label className="x-label">Email</label><input required type="email" className="x-input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="x-label">Password</label><input required type="password" className="x-input" value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <button disabled={busy} className="x-btn-primary w-full">{busy ? "Memproses..." : "Login"}</button>
      </form>
    </div>
  );
}

function NotAdmin({ st, onClaimed }: { st: { adminExists: boolean; email: string }; onClaimed: () => void }) {
  const claim = useServerFn(claimFirstAdmin);
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="x-card w-full max-w-sm space-y-4 text-center">
        <Brand />
        <p className="text-xs text-muted-foreground">Masuk sebagai <b className="text-foreground">{st.email}</b>.</p>
        {st.adminExists ? (
          <p className="text-sm">Akun ini tidak memiliki akses admin.</p>
        ) : (
          <>
            <p className="text-sm">Belum ada admin. Jadikan akun ini sebagai admin utama?</p>
            <button className="x-btn-primary w-full" onClick={async () => { try { await claim(); toast.success("Akun kamu sekarang admin utama."); onClaimed(); } catch (e) { toast.error(errMsg(e)); } }}>Jadikan Saya Admin</button>
          </>
        )}
        <button className="x-btn-ghost w-full" onClick={() => supabase.auth.signOut()}>Logout</button>
      </div>
    </div>
  );
}

function Dashboard({ email }: { email: string }) {
  const [tab, setTab] = useState<Tab>("overview");
  const [open, setOpen] = useState(false);
  const view: Record<Tab, React.ReactNode> = {
    overview: <S.Overview />, catalog: <S.Catalog />, stock: <S.StockAdd />, "stock-delete": <S.StockDelete />,
    "nfxen-v2": <NfXenV2Admin />,
    prices: <S.Prices />, resellers: <S.Resellers />, kick: <S.Resellers kickMode />, codes: <S.Codes />,
    orders: <S.Transactions />, methods: <MethodsAdmin />, popups: <S.Popups />, broadcast: <S.BroadcastPush />, channels: <S.Channels />, library: <S.LibraryData />,
    settings: <S.Settings />, referrals: <ReferralAdmin />, support: <SupportContacts />, admins: <S.Admins />, audit: <S.Audit />,
  };
  return (
    <div className="lg:flex">
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/80 p-4 backdrop-blur-xl lg:hidden">
        <Brand />
        <button className="x-btn-ghost" onClick={() => setOpen(!open)}>Menu</button>
      </header>
      <aside className={`${open ? "block" : "hidden"} border-r border-sidebar-border bg-sidebar p-4 lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:overflow-y-auto`}>
        <div className="mb-6 hidden lg:block"><Brand /></div>
        <nav className="space-y-1">
          {MENU.map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setOpen(false); }} className={`w-full rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${tab === k ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`}>{l}</button>
          ))}
        </nav>
        <div className="mt-6 space-y-2 border-t border-sidebar-border pt-4">
          <div className="truncate text-[11px] text-muted-foreground">{email}</div>
          <a href="/" target="_blank" rel="noreferrer" className="x-btn-ghost w-full">Lihat Website</a>
          <button className="x-btn-ghost w-full" onClick={() => supabase.auth.signOut()}>Logout</button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{view[tab]}</main>
    </div>
  );
}
