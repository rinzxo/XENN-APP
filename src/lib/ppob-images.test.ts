import { describe, expect, it } from 'vitest';
import { ppobImage, ppobFallbackImage } from './ppob-images';

describe('PPOB image resolution', () => {
  const names = ['ARENA OF VALOR', 'AXIS', 'BYU', 'CALL OF DUTY MOBILE', 'CROSSFIRE: LEGENDS', 'DANA', 'DELTA FORCE', 'EA SPORTS FC MOBILE', 'FREE FIRE', 'GARENA SHELL', 'GARENA UNDAWN', 'GOALS', 'GOJEK', 'GOJEK DRIVER', 'GOOGLE PLAY', 'GOPAY', 'GRAB DRIVER', 'HONOR OF KINGS', 'INDOSAT', 'LINKAJA', 'LOVE AND DEEPSPACE', 'MAGIC CHESS GO GO', 'MAXIM DRIVER', 'MEGAXUS', 'METAL SLUG', 'MINECRAFT (MICROSOFT)', 'MOBILE LEGENDS', 'OVO', 'PLN', 'POINT BLANK', 'POKEMON UNITE', 'PUBG MOBILE', 'RAGNAROK M: ETERNAL LOVE', 'ROBLOX', 'SAKUKU', 'SMARTFREN', 'SPEED DRIFTER', 'STATE OF SURVIVAL', 'STEAM', 'TELKOMSEL', 'THREE', 'TIKTOK LIVE GIFT CARD', 'UNIPIN', 'VALORANT', 'XL'];
  it.each(names)('resolves %s to its own product image', name => {
    expect(ppobImage(name)).not.toBe(ppobFallbackImage);
  });
  it('keeps Magic Chess separate from Mobile Legends', () => {
    expect(ppobImage('MAGIC CHESS GO GO')).not.toBe(ppobImage('MOBILE LEGENDS'));
  });
  it('gives new providers the store image rather than a missing URL', () => {
    expect(ppobImage('NEW PROVIDER')).toBe(ppobFallbackImage);
  });
});