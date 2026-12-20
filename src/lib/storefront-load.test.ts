import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync('src/customer/app.html', 'utf8');
const reads = html.slice(html.indexOf('        const pendingReadRequests'), html.indexOf('        function escapeHtml'));
function setup() {
  let token = 'customer-one';
  const fetch = vi.fn().mockResolvedValue({ json: async () => ({ ok: true }) });
  const api = runInNewContext(`${reads}\napi`, { Map, JSON, fetch, API: '/api/public/c/', getToken: () => token });
  return { api, fetch, setToken: (value: string) => { token = value; } };
}
describe('storefront surge load', () => {
  it('shares simultaneous bootstrap reads but refreshes after completion', async () => {
    const { api, fetch } = setup();
    const first = api('bootstrap');
    const second = api('bootstrap');
    expect(second).toBe(first);
    await Promise.all([first, second]);
    expect(fetch).toHaveBeenCalledTimes(1);
    await api('bootstrap');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('never coalesces purchases', async () => {
    const { api, fetch } = setup();
    await Promise.all([api('purchase', { quantity: 1 }), api('purchase', { quantity: 1 })]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('never shares reads across sessions', async () => {
    const { api, fetch, setToken } = setup();
    const first = api('bootstrap');
    setToken('customer-two');
    await Promise.all([first, api('bootstrap')]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]?.[1].headers.Authorization).toBe('Bearer customer-two');
  });
  it('releases failed reads so the next attempt can recover', async () => {
    const { api, fetch } = setup();
    fetch.mockRejectedValueOnce(new Error('offline'));
    expect((await api('bootstrap')).ok).toBe(false);
    expect((await api('bootstrap')).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it.each([
    { hidden: true, online: true, name: 'Pengguna' },
    { hidden: false, online: false, name: 'Pengguna' },
    { hidden: false, online: true, name: '' },
  ])('skips restock polling when the store cannot use it: %j', async ({ hidden, online, name }) => {
    const source = html.slice(html.indexOf('        async function checkRestock()'), html.indexOf('        // ===== Push Notification'));
    const api = vi.fn().mockResolvedValue({ ok: false });
    const check = runInNewContext(`${source}\ncheckRestock`, { document: { hidden }, navigator: { onLine: online }, state: { displayName: name }, api });
    await check();
    expect(api).not.toHaveBeenCalled();
  });
  it('continues restock polling for an active visible customer', async () => {
    const source = html.slice(html.indexOf('        async function checkRestock()'), html.indexOf('        // ===== Push Notification'));
    const api = vi.fn().mockResolvedValue({ ok: false });
    const check = runInNewContext(`${source}\ncheckRestock`, { document: { hidden: false }, navigator: { onLine: true }, state: { displayName: 'Pengguna' }, api });
    await check();
    expect(api).toHaveBeenCalledWith('restock_feed', {});
  });
  it('does not load hidden service frames but opens Top Up on demand', async () => {
    const callbacks: (() => Promise<void>)[] = [];
    const frame = { src: '', getAttribute: () => frame.src };
    const fetch = vi.fn();
    const switchTab = vi.fn();
    const window: Record<string, any> = { addEventListener: vi.fn() };
    const document = { getElementById: () => frame, addEventListener: (_event: string, cb: () => void) => cb(), hidden: false };
    runInNewContext(readFileSync('public/ppob-store.js', 'utf8'), { window, document, fetch, switchTab, state: { displayName: '' }, navigator: { onLine: true }, setTimeout: (cb: () => Promise<void>) => callbacks.push(cb), location: { origin: 'https://example.com' } });
    for (const cb of callbacks) await cb();
    expect(fetch).not.toHaveBeenCalled();
    expect(frame.src).toBe('');
    window['openPpob']('game', 'mobile-legends');
    expect(frame.src).toBe('/ppob?category=game&game=mobile-legends');
    expect(switchTab).toHaveBeenCalledWith('ppob');
  });
  it('does not bounce a logged-in customer back to onboarding on transient bootstrap failure', async () => {
    const start = html.indexOf('        async function bootstrapStore()');
    const end = html.indexOf("        document.addEventListener('DOMContentLoaded'");
    const source = html.slice(start, end);
    const onboarding = { classList: { add: vi.fn(), remove: vi.fn() } };
    const main = { classList: { add: vi.fn(), remove: vi.fn() }, style: { opacity: '' } };
    const grid = { innerHTML: '' };
    const updateUIState = vi.fn();
    const showToast = vi.fn();
    const api = vi.fn().mockResolvedValue({ ok: false, status: 503, error: 'Server sibuk' });
    const bootstrapStore = runInNewContext(`${source}\nbootstrapStore`, {
      document: { getElementById: (id: string) => (id === 'productsGrid' ? grid : id === 'onboardingView' ? onboarding : main) },
      getToken: () => 'valid-session-token-1234567890',
      api,
      showToast,
      updateUIState,
      setTimeout: (cb: () => void) => cb(),
      Math,
      Promise,
    });
    await bootstrapStore();
    expect(api).toHaveBeenCalledTimes(3);
    expect(updateUIState).not.toHaveBeenCalled();
    expect(onboarding.classList.add).toHaveBeenCalledWith('hidden');
    expect(grid.innerHTML).toContain('Coba Muat Ulang');
  });
});
