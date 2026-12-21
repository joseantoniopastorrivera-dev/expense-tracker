// src/theme/colors.ts
export const Colors = {
  // Identidad principal
  emerald: '#50C878',
  emeraldDark: '#2E9E55',
  emeraldLight: '#E8F8EE',

  pomegranate: '#C0392B',
  pomegranateDark: '#962D22',
  pomegranateLight: '#FDEDEC',

  // Semánticos
  transfer: '#2980B9',
  transferLight: '#EBF5FB',
  warning: '#E67E22',
  warningLight: '#FEF5E7',

  // Neutros (Modo Claro limpio)
  background: '#F6F8F7',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF2F0',
  border: '#DCE3DF',

  textPrimary: '#1A2421',
  textSecondary: '#5A6B65',
  textMuted: '#8D9E98',
  white: '#FFFFFF',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;
