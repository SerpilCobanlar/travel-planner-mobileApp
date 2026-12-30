import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/localization';

const ITEM_HEIGHT = 44;
const VISIBLE_ROWS = 5;
const PAD = ITEM_HEIGHT * Math.floor(VISIBLE_ROWS / 2);

const pad2 = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
// Five-minute steps like the duration picker (#136); a saved odd minute is kept in the list.
const MINUTE_STEPS = Array.from({ length: 12 }, (_, i) => i * 5);
const minutesWith = (minute: number) =>
  MINUTE_STEPS.includes(minute) ? MINUTE_STEPS : [...MINUTE_STEPS, minute].sort((a, b) => a - b);

/** One hour after "HH:mm", at most 23:55: where an end time picker opens. */
export function hourAfter(time: string | null | undefined): string | undefined {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return undefined;
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(h * 60 + m + 60, 23 * 60 + 55);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/** One scrolling column that snaps to a row; the middle row is the value. */
export function Wheel({
  values,
  value,
  onChange,
  label,
  format = pad2,
}: {
  values: number[];
  value: number;
  onChange: (v: number) => void;
  label: string;
  format?: (v: number) => string;
}) {
  const theme = useTheme();
  const ref = useRef<ScrollView>(null);
  const settled = useRef(value);

  // Jump to the value when the sheet opens with another one.
  useEffect(() => {
    if (settled.current === value) return;
    settled.current = value;
    ref.current?.scrollTo({ y: values.indexOf(value) * ITEM_HEIGHT, animated: false });
  }, [value, values]);

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.max(0, Math.min(values.length - 1, Math.round(e.nativeEvent.contentOffset.y / ITEM_HEIGHT)));
    const next = values[index];
    if (next !== settled.current) {
      settled.current = next;
      onChange(next);
    }
  };

  return (
    <View style={wheelStyles.wheel} accessibilityLabel={label} accessibilityValue={{ text: format(value) }}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_HEIGHT}
        decelerationRate="fast"
        nestedScrollEnabled
        contentOffset={{ x: 0, y: values.indexOf(value) * ITEM_HEIGHT }}
        contentContainerStyle={{ paddingVertical: PAD }}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
      >
        {values.map((v) => {
          const selected = v === value;
          return (
            <Pressable
              key={v}
              onPress={() => {
                ref.current?.scrollTo({ y: values.indexOf(v) * ITEM_HEIGHT, animated: true });
                settled.current = v;
                onChange(v);
              }}
              style={wheelStyles.item}
            >
              <ThemedText
                style={[
                  wheelStyles.itemText,
                  { color: selected ? theme.text : theme.textSecondary },
                  selected && wheelStyles.itemSelected,
                ]}
              >
                {format(v)}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * The app's time picker (no system clock dialog): hour and minute wheels in
 * the shared bottom sheet. `value` is "HH:mm"; empty opens at `fallback`.
 */
export function TimeSheet({
  visible,
  title,
  value,
  fallback = '12:00',
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: string | null;
  fallback?: string;
  onConfirm: (time: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { t } = useTranslation();
  const parse = (time: string) => time.split(':').map(Number) as [number, number];
  const [draft, setDraft] = useState(() => parse(value ?? fallback));

  // Start from the given value each time the sheet opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(parse(value ?? fallback));
  }

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <View style={wheelStyles.wheels}>
        {/* The band behind the chosen row. */}
        <View pointerEvents="none" style={[wheelStyles.band, { backgroundColor: theme.primarySoft }]} />
        <Wheel values={HOURS} value={draft[0]} onChange={(h) => setDraft(([, m]) => [h, m])} label={t('common.hour')} />
        <ThemedText style={wheelStyles.colon}>:</ThemedText>
        <Wheel
          values={minutesWith(parse(value ?? fallback)[1])}
          value={draft[1]}
          onChange={(m) => setDraft(([h]) => [h, m])}
          label={t('common.minute')}
        />
      </View>
      <Button title={t('common.done')} onPress={() => onConfirm(`${pad2(draft[0])}:${pad2(draft[1])}`)} />
    </BottomSheet>
  );
}

export const wheelStyles = StyleSheet.create({
  wheels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: ITEM_HEIGHT * VISIBLE_ROWS,
    marginVertical: 16,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PAD,
    height: ITEM_HEIGHT,
    borderRadius: 12,
  },
  wheel: {
    width: 88,
    height: ITEM_HEIGHT * VISIBLE_ROWS,
  },
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '500',
  },
  itemSelected: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
  },
  colon: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    marginHorizontal: 8,
  },
});
