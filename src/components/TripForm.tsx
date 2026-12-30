/**
 * Trip create/edit form (#34). Validation lives in src/lib/validation/trip.ts;
 * the screen only loads data and saves the validated values.
 */
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ThemedText } from '@/components/themed-text';
import { TextInput } from '@/components/ui/TextInput';
import { Button } from '@/components/ui/Button';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { useScreenScrollTo } from '@/components/ui/Screen';
import { differs, useConfirmLeave } from '@/hooks/use-confirm-leave';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { showDialog } from '@/components/ui/Dialog';
import { FieldError } from '@/components/ui/FieldError';
import { CoverPicker } from '@/components/trip/CoverPicker';
import { DestinationField } from '@/components/trip/DestinationField';
import { useTranslation } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { daysBetween } from '@/lib/reservations';
import { addYears } from 'date-fns/addYears';
import { formatDayRangeLabel, toDayString } from '@/lib/date';
import { Radii } from '@/constants/theme';
import { tripFormSchema, TripFormOutput, TripFormValues } from '@/lib/validation/trip';

interface TripFormProps {
  defaultValues: TripFormValues;
  submitLabel: string;
  /** Save the validated values. Throw an Error with a user-facing message to show it. */
  onSubmit: (values: TripFormOutput) => Promise<void>;
  /** The trip id (or the id the new trip will get): keeps the pattern cover stable. */
  coverSeed: string;
}

export function TripForm({ defaultValues, submitLabel, onSubmit, coverSeed }: TripFormProps) {
  const { t, language } = useTranslation();
  const theme = useTheme();
  const scrollTo = useScreenScrollTo();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TripFormValues, unknown, TripFormOutput>({
    resolver: zodResolver(tripFormSchema),
    defaultValues,
  });
  // Ask before throwing away what was typed (#136).
  useConfirmLeave(differs(useWatch({ control }), defaultValues), isSubmitting);

  const destination = useWatch({ control, name: 'destination' });
  const startDate = useWatch({ control, name: 'startDate' });
  const endDate = useWatch({ control, name: 'endDate' });
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  // Trips from two years back (to log a past one) up to five years ahead.
  const [dateWindow] = React.useState(() => ({
    min: toDayString(addYears(new Date(), -2)),
    max: toDayString(addYears(new Date(), 5)),
  }));
  const dayCount = startDate && endDate ? daysBetween(startDate, endDate) + 1 : 0;

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : t('auth.error');
      setServerError(message);
      // The box is at the top of a long form and the button at the bottom:
      // without the dialog nothing seems to happen.
      showDialog(t('trip.saveFailedTitle'), message);
    }
  }, (formErrors) => {
    // The title is near the top, the button at the bottom: bring its error into view.
    if (formErrors.title) scrollTo(0);
  });

  return (
    <View style={styles.container}>
      {serverError && (
        <View style={[styles.errorContainer, { backgroundColor: theme.error + '20' }]}>
          <ThemedText style={styles.errorText} themeColor="error">
            {serverError}
          </ThemedText>
        </View>
      )}

      <ThemedText style={styles.label}>{t('tripMeta.destination')}</ThemedText>
      <Controller
        control={control}
        name="destination"
        render={({ field }) => (
          <DestinationField
            value={field.value}
            onChange={(next) => {
              field.onChange(next);
              // A fresh form gets the place as its title; the user can still change it.
              if (next && !getValues('title').trim()) {
                setValue('title', next.name, { shouldValidate: true });
              }
            }}
          />
        )}
      />
      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        {t('tripMeta.destinationHint')}
      </ThemedText>

      <ThemedText style={styles.label}>{t('trip.title')}</ThemedText>
      <Controller
        control={control}
        name="title"
        render={({ field }) => (
          <TextInput
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            placeholder={t('trip.titlePlaceholder')}
            maxLength={100}
          />
        )}
      />
      <FieldError message={errors.title?.message} />

      <ThemedText style={styles.label}>{t('tripMeta.cover')}</ThemedText>
      <Controller
        control={control}
        name="cover"
        render={({ field }) => (
          <CoverPicker
            destinationName={destination?.name ?? null}
            value={field.value}
            onChange={field.onChange}
            seed={coverSeed}
          />
        )}
      />
      <View style={styles.spacer} />

      <ThemedText style={styles.label}>{t('trip.description')}</ThemedText>
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextInput
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            placeholder={t('trip.descPlaceholder')}
            multiline
            numberOfLines={3}
            style={styles.textArea}
          />
        )}
      />

      {/* Trip dates: one calendar for the start and the end (#76 look). */}
      <ThemedText style={styles.label}>{t('trip.dates')}</ThemedText>
      <Pressable
        onPress={() => setCalendarOpen(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.dateButton,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          pressed && styles.pressed,
        ]}
      >
        <IconSymbol name="calendar" size={20} color={theme.primary} />
        <ThemedText
          style={styles.dateText}
          themeColor={startDate ? undefined : 'textSecondary'}
          type={startDate ? 'smallBold' : 'default'}
        >
          {startDate && endDate
            ? `${formatDayRangeLabel(startDate, endDate, language)} · ${dayCount === 1 ? t('dates.oneDay') : t('trip.dayCount').replace('{n}', String(dayCount))}`
            : t('trip.pickDates')}
        </ThemedText>
        <IconSymbol name="chevron.down" size={18} color={theme.textSecondary} />
      </Pressable>
      <FieldError message={errors.startDate?.message ?? errors.endDate?.message} />
      <CalendarSheet
        visible={calendarOpen}
        title={t('trip.dates')}
        mode="range"
        allowSameDay
        minDate={startDate && startDate < dateWindow.min ? startDate : dateWindow.min}
        maxDate={endDate && endDate > dateWindow.max ? endDate : dateWindow.max}
        value={{ start: startDate || null, end: endDate || null }}
        onConfirm={({ start, end }) => {
          setCalendarOpen(false);
          setValue('startDate', start ?? '', { shouldValidate: true });
          setValue('endDate', end ?? '', { shouldValidate: true });
        }}
        onClose={() => setCalendarOpen(false)}
      />
      <View style={styles.spacer} />

      <Controller
        control={control}
        name="isPublic"
        render={({ field }) => (
          <ToggleRow
            labelFalse={t('trip.isPrivate')}
            labelTrue={t('trip.isPublic')}
            value={field.value}
            onValueChange={field.onChange}
          />
        )}
      />

      <Button
        title={isSubmitting ? t('common.loading') : submitLabel}
        onPress={submit}
        disabled={isSubmitting}
        style={styles.submitButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  errorContainer: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  errorText: {
    fontSize: 14,
  },
  label: {
    marginBottom: 8,
    fontWeight: '600',
  },
  hint: {
    marginTop: 6,
    marginBottom: 16,
  },
  spacer: {
    height: 12,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  dateText: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  submitButton: {
    marginTop: 24,
  },
});
