/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// Palette "Gün batımı ve Ege" (#67): sunset orange as the main colour,
// Aegean turquoise as support and sand yellow as the accent.
export const Colors = {
  light: {
    text: '#22170F',
    textSecondary: '#76685C',
    background: '#FFF8F1',
    /** Cards and sheets that sit on the background. */
    surface: '#FFFFFF',
    /** Inputs, chips and secondary buttons. */
    backgroundElement: '#F7EBDF',
    backgroundSelected: '#F0DCC9',
    primary: '#EE6A2C',
    primaryPressed: '#D4561C',
    /** Light tint of the primary colour for selected chips and badges. */
    primarySoft: '#FDE5D7',
    /** Text and icons on top of the primary colour. */
    onPrimary: '#FFFFFF',
    secondary: '#0E9AA0',
    accent: '#FFC24B',
    /** Text on top of the accent colour. */
    accentInk: '#7A4A00',
    accentTurquoise: '#0E9AA0',
    accentLilac: '#D0477E',
    accentOrange: '#FFC24B',
    border: '#EADCCD',
    error: '#D63B2F',
    success: '#2E9E5B',
  },
  dark: {
    text: '#F8EEE6',
    textSecondary: '#B3A79C',
    background: '#141413',
    surface: '#22201D',
    backgroundElement: '#2B2825',
    backgroundSelected: '#3A3530',
    primary: '#FF8A4F',
    primaryPressed: '#EE6A2C',
    primarySoft: '#3D2619',
    onPrimary: '#1F1209',
    secondary: '#2FBFC4',
    accent: '#FFC24B',
    accentInk: '#3D2600',
    accentTurquoise: '#2FBFC4',
    accentLilac: '#E8679A',
    accentOrange: '#FFC24B',
    border: '#38332E',
    error: '#FF6B5E',
    success: '#4CC27D',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;

export const BorderRadius = {
  sm: 6,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  full: 9999,
} as const;

/** Soft corners (#67): cards 16, buttons and inputs 12. */
export const Radii = {
  card: BorderRadius.lg,
  control: BorderRadius.md,
  chip: BorderRadius.full,
} as const;

/**
 * Nunito (#67). Android cannot pick a weight from one family name, so every
 * weight is its own font; `fontFamilyFor` turns a `fontWeight` into the right one.
 */
export const NunitoFamily = {
  regular: 'Nunito_400Regular',
  medium: 'Nunito_500Medium',
  semiBold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extraBold: 'Nunito_800ExtraBold',
  black: 'Nunito_900Black',
} as const;

export function fontFamilyFor(weight?: string | number | null): string {
  const w = weight === 'bold' ? 700 : weight === 'normal' || weight == null ? 400 : Number(weight) || 400;
  if (w >= 900) return NunitoFamily.black;
  if (w >= 800) return NunitoFamily.extraBold;
  if (w >= 700) return NunitoFamily.bold;
  if (w >= 600) return NunitoFamily.semiBold;
  if (w >= 500) return NunitoFamily.medium;
  return NunitoFamily.regular;
}

/** Light theme: a soft warm shadow. Dark theme: a thin border instead (#67). */
export function elevation(scheme: 'light' | 'dark') {
  return scheme === 'dark'
    ? { borderWidth: 1, borderColor: Colors.dark.border }
    : {
        shadowColor: '#7A3A12',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 2,
      };
}
