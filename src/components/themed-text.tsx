import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';

import { fontFamilyFor, Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();
  const composed = [
    { color: type === 'linkPrimary' ? theme.primary : theme[themeColor ?? 'text'] },
    type === 'default' && styles.default,
    type === 'title' && styles.title,
    type === 'small' && styles.small,
    type === 'smallBold' && styles.smallBold,
    type === 'subtitle' && styles.subtitle,
    type === 'link' && styles.link,
    type === 'linkPrimary' && styles.linkPrimary,
    type === 'code' && styles.code,
    style,
  ];

  // Nunito comes as one font per weight (#67), so pick the family from the
  // final fontWeight. The monospace code style keeps its own family.
  const flat: TextStyle | undefined = StyleSheet.flatten(composed);
  const fontStyle = flat?.fontFamily ? null : { fontFamily: fontFamilyFor(flat?.fontWeight), fontWeight: 'normal' as const };

  return <Text style={[composed, fontStyle]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: 44,
    fontWeight: 900,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: 30,
    lineHeight: 40,
    fontWeight: 800,
  },
  link: {
    lineHeight: 30,
    fontSize: 14,
    fontWeight: 600,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: 14,
    fontWeight: 700,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: 12,
  },
});
