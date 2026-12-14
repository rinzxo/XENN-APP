import fallback from '@/assets/xensyisme-logo.png.asset.json';
import image0 from '@/assets/topup-arena-of-valor.png.asset.json';
import image1 from '@/assets/topup-byu.png.asset.json';
import image2 from '@/assets/topup-call-of-duty.png.asset.json';
import image3 from '@/assets/topup-crossfire-legends.png.asset.json';
import image4 from '@/assets/topup-delta-force.png.asset.json';
import image5 from '@/assets/topup-ea-fc-mobile.png.asset.json';
import image6 from '@/assets/topup-free-fire.png.asset.json';
import image7 from '@/assets/topup-garena.png.asset.json';
import image8 from '@/assets/topup-undawn.png.asset.json';
import image9 from '@/assets/topup-goals.png.asset.json';
import image10 from '@/assets/topup-gojek.png.asset.json';
import image11 from '@/assets/topup-google-play.png.asset.json';
import image12 from '@/assets/topup-gopay.png.asset.json';
import image13 from '@/assets/topup-grab.png.asset.json';
import image14 from '@/assets/topup-honor-of-kings.png.asset.json';
import image15 from '@/assets/topup-linkaja.png.asset.json';
import image16 from '@/assets/topup-love-and-deepspace.png.asset.json';
import image17 from '@/assets/topup-magic-chess.png.asset.json';
import image18 from '@/assets/topup-maxim.png.asset.json';
import image19 from '@/assets/topup-megaxus.png.asset.json';
import image20 from '@/assets/topup-metal-slug.png.asset.json';
import image21 from '@/assets/topup-minecraft.png.asset.json';
import image22 from '@/assets/topup-mobile-legends.png.asset.json';
import image23 from '@/assets/topup-ovo.png.asset.json';
import image24 from '@/assets/topup-pln.png.asset.json';
import image25 from '@/assets/topup-point-blank.png.asset.json';
import image26 from '@/assets/topup-pokemon-unite.png.asset.json';
import image27 from '@/assets/topup-pubg.png.asset.json';
import image28 from '@/assets/topup-ragnarok.png.asset.json';
import image29 from '@/assets/topup-roblox.png.asset.json';
import image30 from '@/assets/topup-sakuku.png.asset.json';
import image31 from '@/assets/topup-speed-drifters.png.asset.json';
import image32 from '@/assets/topup-state-of-survival.png.asset.json';
import image33 from '@/assets/topup-steam.png.asset.json';
import image34 from '@/assets/topup-tiktok.png.asset.json';
import image35 from '@/assets/topup-unipin.png.asset.json';
import image36 from '@/assets/topup-valorant.png.asset.json';
import image37 from '@/assets/topup-axis.png.asset.json';
import image38 from '@/assets/topup-indosat.png.asset.json';
import image39 from '@/assets/topup-smartfren.png.asset.json';
import image40 from '@/assets/topup-telkomsel.png.asset.json';
import image41 from '@/assets/topup-tri.png.asset.json';
import image42 from '@/assets/topup-xl.png.asset.json';
import image43 from '@/assets/topup-dana.png.asset.json';
import image44 from '@/assets/topup-genshin.png.asset.json';

const images: readonly { names: readonly string[]; url: string }[] = [
  { names: ["ARENA OF VALOR"], url: image0.url },
  { names: ["BYU", "BY.U"], url: image1.url },
  { names: ["CALL OF DUTY"], url: image2.url },
  { names: ["CROSSFIRE"], url: image3.url },
  { names: ["DELTA FORCE"], url: image4.url },
  { names: ["EA SPORTS FC"], url: image5.url },
  { names: ["FREE FIRE"], url: image6.url },
  { names: ["GARENA SHELL"], url: image7.url },
  { names: ["GARENA UNDAWN", "UNDAWN"], url: image8.url },
  { names: ["GOALS"], url: image9.url },
  { names: ["GOJEK"], url: image10.url },
  { names: ["GOOGLE PLAY"], url: image11.url },
  { names: ["GOPAY"], url: image12.url },
  { names: ["GRAB"], url: image13.url },
  { names: ["HONOR OF KINGS"], url: image14.url },
  { names: ["LINKAJA"], url: image15.url },
  { names: ["LOVE AND DEEPSPACE"], url: image16.url },
  { names: ["MAGIC CHESS"], url: image17.url },
  { names: ["MAXIM"], url: image18.url },
  { names: ["MEGAXUS"], url: image19.url },
  { names: ["METAL SLUG"], url: image20.url },
  { names: ["MINECRAFT"], url: image21.url },
  { names: ["MOBILE LEGENDS"], url: image22.url },
  { names: ["OVO"], url: image23.url },
  { names: ["PLN"], url: image24.url },
  { names: ["POINT BLANK"], url: image25.url },
  { names: ["POKEMON UNITE"], url: image26.url },
  { names: ["PUBG"], url: image27.url },
  { names: ["RAGNAROK"], url: image28.url },
  { names: ["ROBLOX"], url: image29.url },
  { names: ["SAKUKU"], url: image30.url },
  { names: ["SPEED DRIFTER"], url: image31.url },
  { names: ["STATE OF SURVIVAL"], url: image32.url },
  { names: ["STEAM"], url: image33.url },
  { names: ["TIKTOK"], url: image34.url },
  { names: ["UNIPIN"], url: image35.url },
  { names: ["VALORANT"], url: image36.url },
  { names: ["AXIS"], url: image37.url },
  { names: ["INDOSAT", "IM3"], url: image38.url },
  { names: ["SMARTFREN"], url: image39.url },
  { names: ["TELKOMSEL", "SIMPATI", "HALO"], url: image40.url },
  { names: ["THREE", "TRI"], url: image41.url },
  { names: ["XL"], url: image42.url },
  { names: ["DANA"], url: image43.url },
  { names: ["GENSHIN"], url: image44.url },
];

/** Resolve the full catalog, with the store logo for newly added providers. */
export const ppobFallbackImage = fallback.url;
export function ppobImage(name: string): string {
  const normalized = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  return images.find(image => image.names.some(prefix => normalized === prefix || normalized.startsWith(`${prefix} `) || normalized.startsWith(`${prefix}:`)))?.url ?? ppobFallbackImage;
}
