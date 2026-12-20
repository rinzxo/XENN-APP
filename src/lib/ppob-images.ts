import fallback from '@/assets/xensyisme-logo.png.asset.json';
import imageDeltaForce from '@/assets/topup-delta-force.png.asset.json';
import imageGoals from '@/assets/topup-goals.png.asset.json';
import imageSmartfren from '@/assets/topup-smartfren.png.asset.json';

const images: readonly { names: readonly string[]; url: string }[] = [
  { names: ['ARENA OF VALOR'], url: '/logos/ppob/arenavalor.webp' },
  { names: ['BLOOD STRIKE'], url: '/logos/ppob/blood_strike.webp' },
  { names: ['BYU', 'BY.U'], url: '/logos/ppob/byu.webp' },
  { names: ['CALL OF DUTY'], url: '/logos/ppob/callofduty.webp' },
  { names: ['CROSSFIRE'], url: '/logos/ppob/crossfire.webp' },
  { names: ['DELTA FORCE'], url: imageDeltaForce.url },
  { names: ['EA SPORTS FC', 'FC MOBILE'], url: '/logos/ppob/sportmobile.webp' },
  { names: ['FREE FIRE'], url: '/logos/ppob/ff.jpg' },
  { names: ['GARENA SHELL'], url: '/logos/ppob/shell.webp' },
  { names: ['GARENA UNDAWN', 'UNDAWN'], url: '/logos/ppob/garenaundawn.webp' },
  { names: ['GOALS'], url: imageGoals.url },
  { names: ['GOJEK'], url: '/logos/ppob/gojek.png' },
  { names: ['GOOGLE PLAY'], url: '/logos/ppob/play.webp' },
  { names: ['GOPAY'], url: '/logos/ppob/gopay.jpg' },
  { names: ['GRAB'], url: '/logos/ppob/grab.jpg' },
  { names: ['HONKAI'], url: '/logos/ppob/honkai.webp' },
  { names: ['HONOR OF KINGS'], url: '/logos/ppob/honor.webp' },
  { names: ['LINKAJA'], url: '/logos/ppob/linkaja.png' },
  { names: ['LOVE AND DEEPSPACE'], url: '/logos/ppob/love.webp' },
  { names: ['MAGIC CHESS'], url: '/logos/ppob/magic.webp' },
  { names: ['MAXIM'], url: '/logos/ppob/maxim.webp' },
  { names: ['MEGAXUS'], url: '/logos/ppob/megaxus.webp' },
  { names: ['METAL SLUG'], url: '/logos/ppob/metal_slug.webp' },
  { names: ['MINECRAFT'], url: '/logos/ppob/minecraft.webp' },
  { names: ['MOBILE LEGENDS'], url: '/logos/ppob/ml.jpg' },
  { names: ['MONSTER HUNTER'], url: '/logos/ppob/monsterhunter.webp' },
  { names: ['OVO'], url: '/logos/ppob/ovo.jpg' },
  { names: ['PLN'], url: '/logos/ppob/pln.png' },
  { names: ['POINT BLANK'], url: '/logos/ppob/pb.jpg' },
  { names: ['POKEMON UNITE'], url: '/logos/ppob/pokemon_united.webp' },
  { names: ['PUBG'], url: '/logos/ppob/pubg.jpg' },
  { names: ['RAGNAROK'], url: '/logos/ppob/ragnarok.webp' },
  { names: ['ROBLOX'], url: '/logos/ppob/roblox.jpg' },
  { names: ['SAKUKU'], url: '/logos/ppob/sakuku.webp' },
  { names: ['SHOPEEPAY'], url: '/logos/ppob/shopeepay.png' },
  { names: ['SPEED DRIFTER'], url: '/logos/ppob/speed-drifter.webp' },
  { names: ['STATE OF SURVIVAL'], url: '/logos/ppob/statesurvival.webp' },
  { names: ['STEAM'], url: '/logos/ppob/steam.webp' },
  { names: ['SUPER SUS'], url: '/logos/ppob/supersus.webp' },
  { names: ['TIKTOK'], url: '/logos/ppob/tiktok.webp' },
  { names: ['UNIPIN'], url: '/logos/ppob/unipin.webp' },
  { names: ['VALORANT'], url: '/logos/ppob/valorant.webp' },
  { names: ['WHERE WINDS MEET'], url: '/logos/ppob/where.webp' },
  { names: ['AXIS'], url: '/logos/ppob/axis.png' },
  { names: ['INDOSAT', 'IM3'], url: '/logos/ppob/indosat.png' },
  { names: ['SMARTFREN'], url: imageSmartfren.url },
  { names: ['TELKOMSEL', 'SIMPATI', 'HALO'], url: '/logos/ppob/telkomsel.jpg' },
  { names: ['THREE', 'TRI'], url: '/logos/ppob/tri.jpg' },
  { names: ['XL'], url: '/logos/ppob/xl.png' },
  { names: ['DANA'], url: '/logos/ppob/dana.png' },
  { names: ['GENSHIN'], url: '/logos/ppob/genshin.jpg' },
];

/** Resolve the full catalog, with the store logo for newly added providers. */
export const ppobFallbackImage = fallback.url;
export function ppobImage(name: string): string {
  const normalized = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  return images.find(image => image.names.some(prefix => normalized === prefix || normalized.startsWith(`${prefix} `) || normalized.startsWith(`${prefix}:`)))?.url ?? ppobFallbackImage;
}
