export const XENSY_COLORS = {
  dark: true,
  bg: '#101113',
  surface: '#17181B',
  card: '#17181B',
  cardAlt: '#202125',
  elevated: '#292B30',
  cover: '#0B1013',
  ring: '#465155',
  border: 'rgba(255, 255, 255, 0.10)',
  borderStrong: 'rgba(255, 255, 255, 0.18)',
  borderSolid: '#30383B',
  text: '#F1F1F2',
  silverLight: '#B4B7BD',
  muted: '#8E939A',
  mutedAlt: '#959DA1',
  primary: '#3DBE9A',
  primaryText: '#101113',
  primaryBg: 'rgba(61, 190, 154, 0.14)',
  whiteBtnBg: '#FFFFFF',
  whiteBtnText: '#101113',
  gold: '#C6A276',
  success: '#3DBE9A',
  successBg: 'rgba(61, 190, 154, 0.14)',
  danger: '#F87171',
  dangerBg: 'rgba(248, 113, 113, 0.14)',
  warn: '#FBBF24',
  warnBg: 'rgba(251, 191, 36, 0.14)',
} as const;

export function useThemeColors() {
  return XENSY_COLORS;
}
