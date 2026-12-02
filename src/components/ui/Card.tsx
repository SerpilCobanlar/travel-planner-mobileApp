import React from 'react';
import { View, StyleSheet, ViewProps } from 'react-native';
import { useTheme } from '@/hooks/use-theme';
import { elevation, Radii } from '@/constants/theme';
import { usePreferences } from '@/context/PreferencesContext';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  padded?: boolean;
}

export function Card({ children, padded = true, style, ...props }: CardProps) {
  const theme = useTheme();
  const { activeTheme } = usePreferences();

  return (
    <View 
      style={[
        styles.card,
        { backgroundColor: theme.surface },
        elevation(activeTheme),
        padded && styles.padded,
        style
      ]} 
      {...props}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.card,
    marginBottom: 16,
  },
  padded: {
    padding: 16,
  }
});
