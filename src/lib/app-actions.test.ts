import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync('public/app-actions.js', 'utf8');
const storefront = readFileSync('src/customer/app.html', 'utf8');
function setup(android = false, available = true) {
  const actions = { openExternal: vi.fn().mockResolvedValue({}), saveText: vi.fn().mockResolvedValue({ saved: true }) };
  const window = {
    Capacitor: { getPlatform: () => android ? 'android' : 'web', isPluginAvailable: () => available, Plugins: { AppActions: actions } },
    open: vi.fn(),
    openXensyChannel: (_url: string): Promise<unknown> => Promise.resolve(),
    saveXensyText: (_content: string, _filename: string): Promise<unknown> => Promise.resolve(),
  };
  runInNewContext(source, { window, URL, Blob });
  return { window, actions };
}
describe('Android file and channel delivery', () => {
  it('uses the channel when the tutorial URL is absent, not the storefront itself', () => {
    const safeUrl = storefront.match(/function safeUrl\(u\) \{[^\n]+/)?.[0];
    const getTutorialUrl = storefront.match(/function getTutorialUrl\(\) \{[\s\S]*?\n        \}/)?.[0];
    expect(safeUrl).toBeTruthy();
    expect(getTutorialUrl).toBeTruthy();
    const url = runInNewContext(`${safeUrl}\n${getTutorialUrl}\ngetTutorialUrl()`, {
      SETTINGS: {}, CHANNELS: [{ url: 'https://whatsapp.com/channel/example' }], URL, location: { origin: 'https://xensyismesupply.web.id' },
    });
    expect(url).toBe('https://whatsapp.com/channel/example');
  });
  it('passes TXT only to native document picker, without any session fields', async () => {
    const { window, actions } = setup(true);
    await window.saveXensyText('akun contoh', 'order.txt');
    expect(actions.saveText).toHaveBeenCalledWith({ content: 'akun contoh', filename: 'order.txt' });
  });
  it('opens a channel through Android instead of a blocked popup', async () => {
    const { window, actions } = setup(true);
    await window.openXensyChannel('https://whatsapp.com/channel/example');
    expect(actions.openExternal).toHaveBeenCalledWith({ url: 'https://whatsapp.com/channel/example' });
    expect(window.open).not.toHaveBeenCalled();
  });
  it('opens browser channel synchronously during the tap', () => {
    const { window } = setup();
    void window.openXensyChannel('https://whatsapp.com/channel/example');
    expect(window.open).toHaveBeenCalledOnce();
  });
  it('rejects executable links and URLs containing credentials', async () => {
    const { window, actions } = setup(true);
    await expect(window.openXensyChannel('javascript:alert(1)')).rejects.toThrow();
    await expect(window.openXensyChannel('https://user:pass@whatsapp.com/')).rejects.toThrow();
    expect(actions.openExternal).not.toHaveBeenCalled();
  });
  it('asks for an app update rather than pretending older APKs can save', async () => {
    const { window } = setup(true, false);
    await expect(window.saveXensyText('uji', 'order.txt')).rejects.toThrow('Perbarui aplikasi');
    await expect(window.openXensyChannel('https://whatsapp.com/channel/example')).rejects.toThrow('Perbarui aplikasi');
  });
});