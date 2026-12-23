import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';

/**
 * Fills its parent and ends where the keyboard starts. A plain
 * KeyboardAvoidingView measures itself inside its parent, so one below a
 * header or a cover makes too little room and the field being typed in stays
 * behind the keyboard (#128); this one adds how far down the window it sits.
 */
export function KeyboardFill({ children }: { children: React.ReactNode }) {
  const ref = useRef<View>(null);
  const [top, setTop] = useState(0);

  return (
    <View
      ref={ref}
      style={styles.fill}
      collapsable={false}
      onLayout={() => ref.current?.measureInWindow((_x, y) => setTop(Math.max(0, y)))}
    >
      <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={top}>
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
