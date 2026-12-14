import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Smartphone, Wifi, Gamepad2, Zap, ArrowLeft, RefreshCw, Search, CheckCircle2, Clock, AlertCircle, ReceiptText, X, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ppobImage, ppobFallbackImage } from '@/lib/ppob-images';
import { maintenanceMessage } from '@/lib/feature-rules';
import { ppobCategory, type PpobCategory, type publicCatalog } from '@/lib/ppob-rules';

export const Route = createFileRoute('/ppob')({
  validateSearch: (search: Record<string, unknown>) => ({ category: ppobCategory.catch('pulsa').parse(search['category']), wallet: search['wallet'] === true || search['wallet'] === 'true', history: search['history'] === true || search['history'] === 'true', game: typeof search['game'] === 'string' ? search['game'].slice(0, 80) : '' }),
  head: () => ({ meta: [
    { title: 'Xensyisme PPOB — Pilih Produk & Cek Pesanan' },
    { name: 'description', content: 'Pilih pulsa, paket data, layanan PPOB dan top up game di Xensyisme. Pembayaran QRIS atau saldo Xensyisme, pelacakan pesanan dan pengembalian saldo top up gagal.' },
    { property: 'og:title', content: 'Xensyisme PPOB — Pilih Produk & Cek Pesanan' },
    { property: 'og:description', content: 'Pulsa, kuota dan top up game dengan QRIS atau saldo Xensyisme.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: PpobPage,
});
type Game = ReturnType<typeof publicCatalog>[number];
type Order = { id: string; code: string; product: string; target: string; total: number; payment: string; status: string; qr: string | null; expires: string | null; voucher: string | null; created: string; method: string; refunded: string | null };
const categories = [ { id: 'pulsa', name: 'Pulsa', icon: Smartphone }, { id: 'kuota', name: 'Kuota', icon: Wifi }, { id: 'game', name: 'Top Up Game', icon: Gamepad2 }, { id: 'ppob', name: 'PPOB', icon: Zap } ] as const;
type CatalogHost = Window & { xensyPpobCache?: { at: number; games: Game[] }; xensyFeatureClosed?: (feature: string) => boolean };
const money = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
function ProductImage({ name, className }: { name: string; className: string }) {
  return <img src={ppobImage(name)} alt={name} className={className} loading="lazy" onError={event => {
    if (event.currentTarget.getAttribute('src') !== ppobFallbackImage) event.currentTarget.src = ppobFallbackImage;
  }} />;
}
async function call(body: object) {
  const token = localStorage.getItem('xensy_token');
  const response = await fetch('/api/public/ppob', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, credentials: 'same-origin', body: JSON.stringify(body) });
  const data = await response.json() as { ok: boolean; error?: string; games?: Game[]; order?: Order; orders?: Order[]; balance?: number };
  if (!data.ok) throw new Error(data.error || 'Layanan PPOB belum tersedia.');
  return data;
}
function PpobPage() {
  const search = Route.useSearch();
  const [category, setCategory] = useState<PpobCategory>(search.category);
  const [history, setHistory] = useState(search.history);
  const [walletView, setWalletView] = useState(search.wallet);
  const [balance, setBalance] = useState<number | null>(null);
  const balanceText = balance === null ? '—' : money(balance);
  const checking = useRef(false);
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'balance'>('qris');
  async function loadBalance() { const data = await call({ action: 'wallet' }); if (typeof data.balance !== 'number') throw new Error('Saldo belum dapat dimuat.'); setBalance(data.balance); }
  async function topupBalance() {
    const value = Number(amount);
    if (!Number.isInteger(value) || value < 1000 || value > 1000000) { setError('Nominal isi saldo Rp1.000 – Rp1.000.000.'); return; }
    setBusy(true); setError('');
    try {
      const host = window.parent as Window & { openBalanceTopup?: (value: number) => Promise<string | null> };
      if (!host.openBalanceTopup) throw new Error('Buka menu Saldo Anda dari Profil Xensyisme.');
      const failure = await host.openBalanceTopup(value);
      if (failure) throw new Error(failure);
    } catch (e) { setError(e instanceof Error ? e.message : 'Isi saldo belum tersedia.'); }
    finally { setBusy(false); }
  }
  const [games, setGames] = useState<Game[]>([]);
  const [game, setGame] = useState<Game | null>(null);
  const [denom, setDenom] = useState<number | null>(null);
  const [target, setTarget] = useState('');
  const [server, setServer] = useState('');
  const [query, setQuery] = useState(search.game);
  const [order, setOrder] = useState<Order | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState('');
  const [confirming, setConfirming] = useState(false);
  async function load(showHistory = history) {
    let cached: Game[] | undefined;
    const host = window.parent as CatalogHost;
    if (!showHistory && host.xensyPpobCache && Date.now() - host.xensyPpobCache.at < 300000) cached = host.xensyPpobCache.games;
    if (cached) setGames(cached);
    setBusy(!cached); setError('');
    try { const data = await call({ action: showHistory ? 'history' : 'catalog', category }); if (data.games) { setGames(data.games); host.xensyPpobCache = { at: Date.now(), games: data.games }; } if (data.orders) setOrders(data.orders); }
    catch (e) { setError(e instanceof Error ? e.message : 'Layanan belum tersedia.'); }
    finally { setBusy(false); }
  }
  // The legacy storefront identity is restored after hydration, never during SSR.
  useEffect(() => { if (!search.wallet) void load(search.history); void loadBalance().catch(e => setError(e instanceof Error ? e.message : 'Saldo belum dapat dimuat.')); const refresh = () => { void loadBalance().catch(() => {}); }; window.addEventListener('focus', refresh); const timer = window.setInterval(refresh, 15000); return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); }; }, []);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== 'ppob-navigate') return;
      const nextCat = event.data.category ? ppobCategory.catch('pulsa').parse(event.data.category) : null;
      const nextWallet = Boolean(event.data.wallet);
      const nextHistory = Boolean(event.data.history);
      const nextGame = typeof event.data.game === 'string' ? event.data.game.slice(0, 80) : '';
      setWalletView(nextWallet);
      setHistory(nextHistory);
      setOrder(null);
      setGame(null);
      setError('');
      if (nextCat) setCategory(nextCat);
      setQuery(nextGame);
      if (nextHistory) void load(true);
      else if (!nextWallet && games.length === 0) void load(false);
      if (nextWallet) void loadBalance().catch(() => {});
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [games.length]);
  useEffect(() => { if (!order || order.status === 'success' || order.refunded || ['failed', 'expired'].includes(order.payment)) return; const timer = window.setInterval(() => { void check(order); }, 10000); return () => window.clearInterval(timer); }, [order?.id, order?.status, order?.payment, order?.refunded]);
  function choose(g: Game) { if ((window.parent as CatalogHost).xensyFeatureClosed?.(g.category)) { setError(maintenanceMessage); return; } setGame(g); setDenom(null); setTarget(''); setServer(''); setError(''); setRequestId(crypto.randomUUID()); setConfirming(false); }
  async function buy() {
    if (!game || !denom) return;
    setBusy(true); setError('');
    try { const data = await call({ action: 'create', request_id: requestId, game_id: game.id, denom_id: denom, target_id: target, server_id: server, payment_method: paymentMethod }); if (data.order) { setOrder(data.order); setConfirming(false); } }
    catch (e) { setError(e instanceof Error ? e.message : 'Pesanan gagal dibuat.'); }
    finally { setBusy(false); }
  }
  async function check(o: Order) {
    if (checking.current) return;
    checking.current = true;
    setBusy(true); setError('');
    try { const data = await call({ action: 'status', order_id: o.id }); if (data.order) setOrder(current => current?.id === o.id ? data.order ?? current : current); await loadBalance(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Status belum dapat dimuat.'); }
    finally { checking.current = false; setBusy(false); }
  }
  const selected = game?.denoms.find(d => d.id === denom);
  const filtered = games.filter(g => g.category === category && g.name.toLowerCase().includes(query.toLowerCase()));
  const goBack = () => { if (order) setOrder(null); else if (game) { setGame(null); setConfirming(false); } else { window.top?.postMessage({ type: 'ppob-close' }, window.location.origin); if (window.top === window) location.href = '/'; } };
  return <main className="ppob-enter mx-auto min-h-dvh max-w-4xl bg-background px-4 py-5 text-foreground sm:px-6">
    <header className="mb-6 flex items-center gap-3">
      <Button variant="ghost" size="icon" onClick={goBack} aria-label="Kembali"><ArrowLeft /></Button>
      <div className="min-w-0 flex-1"><h1 className="text-xl font-bold">{walletView ? 'Saldo Anda' : history ? 'Riwayat Transaksi' : 'Pulsa & Top Up'}</h1><p className="text-xs text-muted-foreground">Xensyisme</p></div>
      <Button variant="ghost" size="icon" aria-label="Muat ulang" onClick={() => { if (order) void check(order); else if (walletView) void loadBalance().catch(e => setError(e instanceof Error ? e.message : 'Saldo belum dapat dimuat.')); else void load(); }} disabled={busy}><RefreshCw className={busy ? 'animate-spin' : ''} /></Button>
    </header>
    {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm"><AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" /><div className="min-w-0 flex-1"><p>{error}</p><Button variant="link" size="sm" onClick={() => { if (order) void check(order); else if (walletView) void loadBalance().catch(e => setError(e instanceof Error ? e.message : 'Saldo belum dapat dimuat.')); else void load(); }} disabled={busy}>Coba lagi</Button></div></div>}
    {error === maintenanceMessage && !order ? <section className="py-12 text-center"><AlertCircle className="mx-auto mb-4 size-9 text-muted-foreground" /><h2 className="text-lg font-semibold">{maintenanceMessage}</h2><Button variant="outline" className="mt-6" onClick={goBack}>Kembali</Button></section> : order ? <section className="mx-auto max-w-md space-y-5">
      <div className="text-center">{order.status === 'failed' || order.payment === 'failed' ? <AlertCircle className="mx-auto mb-3 size-10 text-destructive" /> : order.status === 'success' ? <CheckCircle2 className="mx-auto mb-3 size-10 text-foreground" /> : <Clock className="mx-auto mb-3 size-10 text-foreground" />}<h2 className="text-lg font-bold">{order.status === 'success' ? 'Top Up Berhasil' : order.status === 'review' ? 'Perlu Pemeriksaan CS' : order.status === 'failed' ? 'Top Up Gagal' : order.payment === 'failed' ? 'Pembayaran Gagal' : order.payment === 'expired' ? 'Pembayaran Kedaluwarsa' : order.payment === 'paid' ? 'Top Up Diproses' : 'Pembayaran QRIS'}</h2><p className="mt-2 break-all text-xs text-muted-foreground">{order.code}</p></div>
      <dl className="space-y-3 border-y border-border py-4 text-sm"><div className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">Produk</dt><dd className="min-w-0 break-words text-right">{order.product}</dd></div><div className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">Tujuan</dt><dd className="min-w-0 break-all text-right">{order.target}</dd></div><div className="flex justify-between font-bold"><dt>Total Bayar</dt><dd className="text-foreground">{money(order.total)}</dd></div></dl>
      {order.refunded && <div role="status" className="space-y-2 border-y border-border py-4 text-sm"><p>Top up gagal. Saldo {money(order.total)} telah dikembalikan ke saldo Xensyisme Anda.</p><p className="font-semibold">Saldo Anda: {balanceText}</p><Button variant="outline" className="w-full" onClick={() => { setOrder(null); setHistory(false); setWalletView(false); setRequestId(crypto.randomUUID()); setConfirming(false); void load(false); }}>Beli Lagi</Button></div>}
      {order.payment === 'pending' && order.qr && <><img className="mx-auto aspect-square w-64 rounded-lg bg-primary p-2" src={order.qr} alt="Kode QRIS pembayaran" /><p className="text-center text-xs text-muted-foreground">Scan kode QRIS untuk menyelesaikan pembayaran.</p></>}
      {order.payment === 'pending' && !order.qr && <p className="text-sm text-muted-foreground">QRIS belum siap. Hubungi CS dengan kode pesanan ini sebelum membuat pesanan baru.</p>}
      {order.voucher && <div className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">Kode Voucher</p><p className="mt-2 break-all font-mono">{order.voucher}</p></div>}
      {order.status !== 'success' && <Button className="w-full" onClick={() => void check(order)} disabled={busy}><RefreshCw />{busy ? 'Memproses...' : 'Cek Status'}</Button>}
      <Button variant="outline" className="w-full" onClick={() => { setOrder(null); setHistory(true); void load(true); }}><ReceiptText />Riwayat Transaksi</Button>
    </section> : walletView ? <section className="mx-auto max-w-md space-y-5"><Wallet className="size-8" /><div className="border-y border-border py-5"><p className="text-sm text-muted-foreground">Saldo Xensyisme Anda</p><p className="mt-2 text-3xl font-bold">{balanceText}</p></div><label className="block space-y-2 text-sm"><span>Nominal Isi Saldo</span><Input type="number" inputMode="numeric" min={1000} max={1000000} value={amount} onChange={e => setAmount(e.target.value)} placeholder="Rp1.000 – Rp1.000.000" /></label><Button className="w-full" disabled={busy} onClick={() => void topupBalance()}>Isi Saldo via QRIS</Button><Button variant="outline" className="w-full" onClick={() => { setWalletView(false); setHistory(false); void load(false); }}>Beli Pulsa / Top Up</Button><Button variant="ghost" className="w-full" onClick={() => { setWalletView(false); setHistory(true); void load(true); }}>Riwayat Transaksi</Button></section> : history ? <section className="space-y-3">{!orders.length && !busy && !error && <div className="py-20 text-center"><ReceiptText className="mx-auto mb-4 size-10 text-muted-foreground" /><h2 className="font-semibold">Belum Ada Transaksi</h2><Button variant="link" onClick={() => { setHistory(false); void load(false); }}>Mulai Top Up</Button></div>}{orders.map(o => <Button key={o.id} variant="outline" className="h-auto w-full justify-start gap-3 whitespace-normal p-4 text-left" onClick={() => setOrder(o)}><ReceiptText className="text-foreground" /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{o.product}</span><span className="mt-1 block text-xs text-muted-foreground">{o.target} · {new Date(o.created).toLocaleDateString('id-ID')}</span></span><span className="text-right"><span className="block text-sm">{money(o.total)}</span><span className="block text-xs text-muted-foreground">{o.refunded ? 'Gagal · Saldo dikembalikan' : o.status === 'failed' ? 'Top Up Gagal' : o.payment === 'failed' ? 'Pembayaran Gagal' : o.status === 'success' ? 'Berhasil' : o.payment === 'paid' ? 'Diproses' : o.payment === 'pending' ? 'Menunggu' : 'Kedaluwarsa'}</span></span></Button>)}</section> : game ? <section className="space-y-6">
      <div className="flex items-center gap-4"><ProductImage name={game.name} className="size-16 shrink-0 rounded-lg object-cover" /><div><p className="text-xs text-muted-foreground">{categories.find(c => c.id === category)?.name}</p><h2 className="mt-1 text-2xl font-bold">{game.name}</h2></div></div>
      <label className="block space-y-2 text-sm font-medium"><span>{category === 'pulsa' || category === 'kuota' ? 'Nomor HP' : 'ID Tujuan'}</span><Input value={target} onChange={e => { setTarget(e.target.value); setConfirming(false); }} placeholder={category === 'pulsa' || category === 'kuota' ? '08xxxxxxxxxx' : 'Masukkan ID tujuan'} maxLength={80} inputMode={category === 'pulsa' || category === 'kuota' ? 'tel' : 'text'} /></label>
      {game.targetType === 'server' && <label className="block space-y-2 text-sm font-medium"><span>Zone ID</span><Input value={server} onChange={e => { setServer(e.target.value.replace(/\D/g, '')); setConfirming(false); }} placeholder="Contoh: 2345" maxLength={10} inputMode="numeric" /></label>}
      <div><h3 className="mb-3 text-sm font-semibold">Pilih Nominal</h3><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{game.denoms.map(d => <Button variant="outline" key={d.id} onClick={() => { setDenom(d.id); setConfirming(false); }} className={`h-auto min-h-24 flex-col items-start justify-center whitespace-normal p-4 text-left ${denom === d.id ? 'border-foreground bg-secondary' : ''}`}><span className="text-xs">{d.name}</span><span className="mt-2 font-bold text-foreground">{money(d.price)}</span></Button>)}</div></div>
      <fieldset className="space-y-3 border-t border-border pt-4"><legend className="text-sm font-semibold">Metode Pembayaran</legend><RadioGroup value={paymentMethod} onValueChange={value => { if (value === 'qris' || value === 'balance') setPaymentMethod(value); }}><label className="flex items-center gap-3 text-sm"><RadioGroupItem value="qris" />QRIS</label><label className="flex items-center gap-3 text-sm"><RadioGroupItem value="balance" />Saldo Xensyisme · {balanceText}</label></RadioGroup></fieldset>
      {confirming && selected && <div className="space-y-3 border-t border-border pt-5"><h3 className="font-semibold">Konfirmasi Pesanan</h3><p className="text-sm">{selected.name} · {target}{server ? ` (${server})` : ''}</p><p className="text-lg font-bold text-foreground">{money(selected.price)}</p><Button className="w-full" onClick={() => void buy()} disabled={busy}>{busy ? 'Memproses...' : paymentMethod === 'balance' ? 'Bayar dengan Saldo' : 'Buat QRIS'}</Button><Button variant="ghost" className="w-full" onClick={() => setConfirming(false)}><X />Batal</Button></div>}
      {!confirming && <Button className="w-full" disabled={!selected || target.length < 3 || (game.targetType === 'server' && !server) || busy} onClick={() => setConfirming(true)}>Lanjutkan{selected ? ` · ${money(selected.price)}` : ''}</Button>}
    </section> : <>
      <Button variant="outline" className="mb-4 h-auto w-full justify-between py-3" onClick={() => setWalletView(true)}><span className="flex items-center gap-2"><Wallet className="size-4" />Saldo Anda</span>{balanceText}</Button>
      <div className="mb-5 grid grid-cols-4 gap-2">{categories.map(c => <Button key={c.id} variant="ghost" className={`h-20 flex-col gap-2 px-1 text-[11px] ${category === c.id ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`} onClick={() => { setCategory(c.id); setQuery(''); setError((window.parent as CatalogHost).xensyFeatureClosed?.(c.id) ? maintenanceMessage : ''); }}><c.icon className="size-5" />{c.name}</Button>)}</div>
      <div className="relative mb-6"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input className="pl-9" placeholder="Cari produk..." value={query} onChange={e => setQuery(e.target.value)} /></div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{filtered.map(g => <Button key={g.id} variant="outline" className="h-auto min-h-32 flex-col items-start justify-between gap-4 whitespace-normal p-4 text-left" onClick={() => choose(g)}><span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary"><ProductImage name={g.name} className="size-full object-cover" /></span><span className="block font-semibold">{g.name}</span><span className="text-xs text-muted-foreground">Mulai {money(Math.min(...g.denoms.map(d => d.price)))}</span></Button>)}</div>
      {!filtered.length && !busy && !error && <p className="py-16 text-center text-sm text-muted-foreground">Produk kategori ini belum tersedia.</p>}
      {busy && <div role="status" className="py-14 text-center text-sm text-muted-foreground">Memuat produk...</div>}
    </>}
  </main>;
}