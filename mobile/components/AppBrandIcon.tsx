import { Image, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { resolveMediaUrl } from '@/lib/config';

type Props = {
  name: string;
  logoUrl?: string | null;
  size?: number;
};

function matchBrandKey(name: string, logoUrl?: string | null): string | null {
  const src = `${name} ${logoUrl || ''}`.toLowerCase();
  if (src.includes('netflix') || src.includes('nf-xen')) return 'netflix';
  if (src.includes('alight') || src.includes('am-xen')) return 'alight-motion';
  if (src.includes('disney')) return 'disney-plus';
  if (src.includes('crunchyroll')) return 'crunchyroll';
  if (src.includes('prime')) return 'prime-video';
  if (src.includes('hbo')) return 'hbo-max';
  if (src.includes('deezer') || src.includes('dezzer')) return 'deezer';
  if (src.includes('spotify')) return 'spotify';
  if (src.includes('manus')) return 'manus';
  if (src.includes('pia')) return 'pia-vpn';
  if (src.includes('popvpn') || src.includes('pop vpn')) return 'popvpn';
  return null;
}

/** Native-safe app brand icon (Android <Image> cannot render .svg URLs; uses bundled react-native-svg). */
export function AppBrandIcon({ name, logoUrl, size = 38 }: Props) {
  const resolved = resolveMediaUrl(logoUrl);
  // If admin uploaded a raster image (PNG/JPG/WebP), render it directly.
  if (resolved && !/\.svg(\?.*)?$/i.test(resolved)) {
    return (
      <Image
        source={{ uri: resolved }}
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.25) }}
        resizeMode="cover"
      />
    );
  }

  const brand = matchBrandKey(name, logoUrl);

  switch (brand) {
    case 'netflix':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#141414" />
          <Path d="M19 12h9v40h-9V12Z" fill="#B20710" />
          <Path d="M36 12h9v40h-9V12Z" fill="#B20710" />
          <Path d="M19 12h9.5l16.5 40h-9.5L19 12Z" fill="#E50914" />
        </Svg>
      );
    case 'alight-motion':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id="amg" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
              <Stop stopColor="#00E5A0" />
              <Stop offset="1" stopColor="#00A878" />
            </LinearGradient>
          </Defs>
          <Rect width="64" height="64" rx="16" fill="#0B1F1A" />
          <Circle cx="32" cy="32" r="20" stroke="url(#amg)" strokeWidth="4.5" fill="none" />
          <Circle cx="32" cy="32" r="12" stroke="#00E5A0" strokeWidth="3" strokeOpacity="0.7" fill="none" />
          <Path d="M26 39l6-15 6 15M28.2 34.5h7.6" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
    case 'disney-plus':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id="dg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <Stop stopColor="#051348" />
              <Stop offset="1" stopColor="#113CCF" />
            </LinearGradient>
          </Defs>
          <Rect width="64" height="64" rx="16" fill="url(#dg)" />
          <Path d="M11 29C17 17 34 13 48 21" stroke="#66D1FF" strokeWidth="3" strokeLinecap="round" fill="none" />
          <SvgText x="8" y="43" fill="#FFFFFF" fontWeight="bold" fontSize="13">Disney</SvgText>
          <Path d="M53 29v12M47 35h12" stroke="#66D1FF" strokeWidth="3.2" strokeLinecap="round" />
        </Svg>
      );
    case 'crunchyroll':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#F47521" />
          <Circle cx="32" cy="32" r="18" fill="#FFFFFF" />
          <Circle cx="35.5" cy="32" r="12.5" fill="#F47521" />
          <Circle cx="39.5" cy="28" r="4.5" fill="#FFFFFF" />
        </Svg>
      );
    case 'prime-video':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#0F171E" />
          <SvgText x="32" y="33" textAnchor="middle" fill="#FFFFFF" fontWeight="bold" fontSize="14">prime</SvgText>
          <Path d="M16 42c9.5 6.5 22.5 6.5 32 0" stroke="#00A8E1" strokeWidth="3.6" strokeLinecap="round" fill="none" />
          <Path d="M44 39.5l5 2-2.2 5" stroke="#00A8E1" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
    case 'hbo-max':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id="hbog" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <Stop stopColor="#2D0C6B" />
              <Stop offset="1" stopColor="#7B2FF7" />
            </LinearGradient>
          </Defs>
          <Rect width="64" height="64" rx="16" fill="url(#hbog)" />
          <SvgText x="32" y="31" textAnchor="middle" fill="#FFFFFF" fontWeight="bold" fontSize="16">HBO</SvgText>
          <SvgText x="32" y="47" textAnchor="middle" fill="#D8B4FE" fontWeight="bold" fontSize="13">MAX</SvgText>
        </Svg>
      );
    case 'deezer':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#121216" />
          <Path d="M32 50C25 44.5 14 36.5 14 25.5c0-6.5 5-11.5 11-11.5 3.6 0 6.8 1.9 7 4.7.2-2.8 3.4-4.7 7-4.7 6 0 11 5 11 11.5C50 36.5 39 44.5 32 50Z" fill="#A238FF" />
        </Svg>
      );
    case 'spotify':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#1DB954" />
          <Path d="M16 25.5c10-3 22.5-2.6 32.5 2.5" stroke="#121212" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <Path d="M19 34.5c8.5-2.4 18.5-2 26.5 2.2" stroke="#121212" strokeWidth="4" strokeLinecap="round" fill="none" />
          <Path d="M22 43c6.8-1.7 14.5-1.4 20.5 1.8" stroke="#121212" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </Svg>
      );
    case 'manus':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#18181B" />
          <Path d="M16 45V19h6.2l9.8 14.5L41.8 19H48v26h-6.2V29.5L32 43.2 22.2 29.5V45H16Z" fill="#FFFFFF" />
          <Circle cx="48" cy="16" r="4" fill="#3DBE9A" />
        </Svg>
      );
    case 'pia-vpn':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Rect width="64" height="64" rx="16" fill="#152B17" />
          <Path d="M32 10l18 7v14c0 11.2-7.6 19.6-18 23-10.4-3.4-18-11.8-18-23V17l18-7Z" fill="#4BB749" />
          <Rect x="25" y="29" width="14" height="12" rx="3" fill="#152B17" />
          <Path d="M28 29v-4a4 4 0 0 1 8 0v4" stroke="#152B17" strokeWidth="3" strokeLinecap="round" fill="none" />
          <Circle cx="32" cy="35" r="2" fill="#4BB749" />
        </Svg>
      );
    case 'popvpn':
      return (
        <Svg width={size} height={size} viewBox="0 0 64 64">
          <Defs>
            <LinearGradient id="popg" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
              <Stop stopColor="#FF5E3A" />
              <Stop offset="1" stopColor="#FF2A68" />
            </LinearGradient>
          </Defs>
          <Rect width="64" height="64" rx="16" fill="url(#popg)" />
          <Circle cx="32" cy="29" r="13" stroke="#FFFFFF" strokeWidth="3.5" fill="none" />
          <Path d="M27 29.5c0-3 2.2-5 5-5s5 2 5 5c0 2.6-2 4.6-5 4.6h-2v6.4" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <SvgText x="32" y="54" textAnchor="middle" fill="#FFFFFF" fontWeight="bold" fontSize="9.5">VPN</SvgText>
        </Svg>
      );
    default:
      return (
        <View
          style={{
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.25),
            backgroundColor: '#202125',
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text style={{ color: '#F1F1F2', fontWeight: '800', fontSize: Math.round(size * 0.34) }}>
            {name.slice(0, 2).toUpperCase()}
          </Text>
        </View>
      );
  }
}
