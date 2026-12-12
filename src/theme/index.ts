/**
 * Design tokens for the Site Execution app.
 *
 * Field-first design decisions:
 * - light canvas and near-black ink: readable in direct sunlight
 * - one accent (amber) reserved for the primary action on a screen
 * - 48pt minimum touch targets, 16pt base gutter
 */

export const colors = {
  canvas: '#F4F6F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F7',
  surfaceSunken: '#E7ECF3',

  ink: '#0E1B2C',
  ink2: '#3A4A5E',
  ink3: '#6B7C93',
  inkInverse: '#FFFFFF',

  line: '#E3E8EF',
  lineStrong: '#CFD8E3',

  navy: '#0B1B33',
  navySoft: '#16294A',
  navyLine: '#24395E',

  accent: '#F5A524',
  accentSoft: '#FEF3D8',
  accentInk: '#7A4E00',

  success: '#0E9F6E',
  successSoft: '#E3F7EF',
  danger: '#E02424',
  dangerSoft: '#FDE8E8',
  warning: '#C27803',
  warningSoft: '#FDF0DA',
  info: '#1E6FD9',
  infoSoft: '#E7F0FD',
  neutralSoft: '#EEF2F7',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const type = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.3 },
  h2: { fontSize: 18, lineHeight: 24, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 15, lineHeight: 20, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  smallStrong: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const },
  caption: { fontSize: 11, lineHeight: 15, fontWeight: '600' as const, letterSpacing: 0.6 },
  mono: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const, letterSpacing: 0.4 },
};

export const shadow = {
  card: {
    shadowColor: '#0B1B33',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  floating: {
    shadowColor: '#0B1B33',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 8,
  },
} as const;
