import React, { createContext, useContext, useRef } from 'react';
import { ScrollView, StyleSheet, View, ViewStyle, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/use-theme';

/**
 * Lets content inside a scrollable Screen scroll it, e.g. a form bringing an
 * invalid field at the top back into view. A no-op outside a scrollable Screen.
 */
const ScreenScrollContext = createContext<(y: number) => void>(() => {});

export function useScreenScrollTo() {
  return useContext(ScreenScrollContext);
}

interface ScreenProps {
  children: React.ReactNode;
  scrollable?: boolean;
  padded?: boolean;
  style?: ViewStyle;
  /**
   * true: pad for top and bottom safe areas (screens without a header).
   * 'bottom': only the bottom inset (screens with a native header, which
   * already handles the top inset).
   * false: no padding (e.g. full-bleed maps).
   */
  safeArea?: boolean | 'bottom';
}

export function Screen({
  children,
  scrollable = false,
  padded = true,
  style,
  safeArea = true,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const content = (
    <View style={[
      styles.container,
      padded && styles.padded,
      style,
    ]}>
      {children}
    </View>
  );

  const wrapperStyle = [
    styles.wrapper,
    {
      backgroundColor: theme.background,
      paddingTop: safeArea === true ? insets.top : 0,
      paddingBottom: safeArea ? insets.bottom : 0,
    }
  ];

  const scrollTo = (y: number) => scrollRef.current?.scrollTo({ y, animated: true });

  if (scrollable) {
    return (
      <View style={wrapperStyle}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <ScreenScrollContext.Provider value={scrollTo}>{content}</ScreenScrollContext.Provider>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={wrapperStyle}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  scrollContent: {
    flexGrow: 1,
  }
});
