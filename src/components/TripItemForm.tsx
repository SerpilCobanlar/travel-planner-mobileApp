/**
 * Plan (trip item) add/edit form (#34, #71). Validation lives in
 * src/lib/validation/tripItem.ts; the screen only loads data and saves.
 *
 * One screen in sections, quickest path first: category → subtype → title
 * (filled from the subtype) → location → duration or fixed time. Cost, notes
 * and the subtype's own fields wait under "Details". A breakfast plan takes
 * four taps: Food, Breakfast, 1 h, Save.
 */
import React, { useCallback, useRef, useState } from 'react';
import { StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { RelativePathString, useFocusEffect, useRouter } from 'expo-router';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import {
  CATEGORIES,
  PLAN_CATEGORY_ORDER,
  categoryForType,
  FIXED_TIME_SUBTYPES,
  RESERVATION_CATEGORIES,
  RESERVATION_SUBTYPES,
  iconForType,
  isOtherSubtype,
  otherSubtype,
  type CategoryKey,
  type FieldDef,
  type ItemType,
} from '@/constants/categories';
import { ThemedText } from '@/components/themed-text';
import { TextInput } from '@/components/ui/TextInput';
import { Button } from '@/components/ui/Button';
import { SelectField } from '@/components/ui/SelectField';
import { TimePickerField } from '@/components/ui/TimePickerField';
import { ToggleRow } from '@/components/ui/ToggleRow';
import { FieldError } from '@/components/ui/FieldError';
import { useTranslation, TranslationKey } from '@/localization';
import { useTheme } from '@/hooks/use-theme';
import { getCurrencyOptions } from '@/constants/currencies';
import { getPickedLocation } from '@/lib/locationStore';
import {
  DURATION_PRESETS,
  formatDuration,
  MAX_DURATION_MINUTES,
  parseCost,
  tripItemFormSchema,
  TripItemFormOutput,
  TripItemFormValues,
} from '@/lib/validation/tripItem';

interface TripItemFormProps {
  defaultValues: TripItemFormValues;
  submitLabel: string;
  /** Save the validated values. Throw an Error with a user-facing message to show it. */
  onSubmit: (values: TripItemFormOutput) => Promise<void>;
  /** Shown just above the save button, e.g. the plan's files (#75). */
  extra?: React.ReactNode;
  /**
   * 'idea' (#73): an idea has no day, so no fixed time (only a duration), and
   * it can be made private. Default 'plan'.
   */
  variant?: 'plan' | 'idea';
}

/** Fields that live in the collapsible "Details" section. */
const DETAIL_FIELDS = ['cost', 'currency', 'notes', 'fields'] as const;

function hasDetails(values: TripItemFormValues): boolean {
  return (
    values.cost.trim() !== '' ||
    values.notes.trim() !== '' ||
    Object.values(values.fields).some((v) => v === true || (typeof v === 'string' && v.trim() !== ''))
  );
}

export function TripItemForm({ defaultValues, submitLabel, onSubmit, extra, variant = 'plan' }: TripItemFormProps) {
  const isIdea = variant === 'idea';
  const router = useRouter();
  const { t } = useTranslation();
  const theme = useTheme();
  const [serverError, setServerError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(() => hasDetails(defaultValues));
  const [customDuration, setCustomDuration] = useState(
    () =>
      defaultValues.durationMinutes !== null &&
      !(DURATION_PRESETS as readonly number[]).includes(defaultValues.durationMinutes)
  );
  const isEdit = defaultValues.title !== '';
  // Chips show only what the user picked. A new plan starts with nothing selected
  // (it is saved as "place" if no category is picked), and picking a category
  // doesn't preselect its "other" subtype, so a subtype never looks chosen by itself.
  const [categoryPicked, setCategoryPicked] = useState(isEdit);
  const [subtypePicked, setSubtypePicked] = useState(isEdit);
  // The title we filled in from a subtype; replaced when the subtype changes, kept once edited.
  const autoTitle = useRef<string | null>(null);
  // Once the user picks duration/fixed time themselves, subtypes stop changing it.
  // Ideas have no fixed time, so subtypes never switch to it.
  const timeModeTouched = useRef(isEdit || variant === 'idea');
  // Same for the reservation switch (#76).
  const reservationTouched = useRef(isEdit || defaultValues.reservation);

  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TripItemFormValues, unknown, TripItemFormOutput>({
    resolver: zodResolver(tripItemFormSchema),
    defaultValues,
  });

  const [type, cost, fixedTime, durationMinutes, latitude, longitude, placeName, placeAddress, reservation] = useWatch({
    control,
    name: [
      'type',
      'cost',
      'fixedTime',
      'durationMinutes',
      'latitude',
      'longitude',
      'placeName',
      'placeAddress',
      'reservation',
    ],
  });
  const category = categoryForType(type);
  const parsedCost = parseCost(cost);
  const hasPositiveCost = parsedCost !== null && parsedCost > 0;
  const hasLocation = latitude !== null && longitude !== null;
  // Transport, stay and event plans can be reservations (#76). Their details
  // then get their own open section instead of waiting under "Details".
  const canReserve = !isIdea && categoryPicked && RESERVATION_CATEGORIES.has(category.key);
  const fieldsInline = canReserve && reservation;

  // Pick up the location chosen on the location picker screen when we come back.
  useFocusEffect(
    useCallback(() => {
      const picked = getPickedLocation();
      if (picked) {
        setValue('latitude', picked.lat, { shouldDirty: true });
        setValue('longitude', picked.lng, { shouldDirty: true });
        setValue('placeName', picked.name ?? null, { shouldDirty: true });
        setValue('placeAddress', picked.address ?? null, { shouldDirty: true });
        // A searched place names the plan if the title is empty or was filled from the subtype.
        const title = getValues('title').trim();
        if (picked.name && (!title || title === autoTitle.current)) {
          autoTitle.current = null;
          setValue('title', picked.name, { shouldDirty: true, shouldValidate: true });
        }
      }
    }, [setValue, getValues])
  );

  const subtypeLabel = (subtype: ItemType) => t(`item.types.${subtype}` as TranslationKey);

  const selectSubtype = (subtype: ItemType) => {
    setValue('type', subtype, { shouldDirty: true });

    const title = getValues('title').trim();
    const nextAuto = isOtherSubtype(subtype) ? null : subtypeLabel(subtype);
    if (!title || title === autoTitle.current) {
      autoTitle.current = nextAuto;
      setValue('title', nextAuto ?? '', { shouldDirty: true, shouldValidate: nextAuto !== null });
    }

    if (!timeModeTouched.current) setValue('fixedTime', FIXED_TIME_SUBTYPES.has(subtype));
    if (!reservationTouched.current) setValue('reservation', RESERVATION_SUBTYPES.has(subtype));
  };

  const pickSubtype = (subtype: ItemType) => {
    setSubtypePicked(true);
    selectSubtype(subtype);
  };

  const selectCategory = (key: CategoryKey) => {
    if (categoryPicked && key === category.key) return;
    setCategoryPicked(true);
    setSubtypePicked(false);
    // Until a subtype is picked the plan is saved as the category's "other".
    selectSubtype(otherSubtype(key));
  };

  const setTimeMode = (fixed: boolean) => {
    timeModeTouched.current = true;
    setValue('fixedTime', fixed, { shouldDirty: true });
  };

  const selectDuration = (minutes: number) => {
    timeModeTouched.current = true;
    setCustomDuration(false);
    // Tapping the selected chip again clears it.
    setValue('durationMinutes', durationMinutes === minutes ? null : minutes, { shouldDirty: true });
  };

  const openLocationPicker = () => {
    router.push({
      pathname: '/trips/location-picker' as RelativePathString,
      params: hasLocation
        ? {
            lat: String(latitude),
            lng: String(longitude),
            ...(placeName ? { name: placeName, address: placeAddress ?? '' } : {}),
          }
        : {},
    });
  };

  const clearLocation = () => {
    setValue('latitude', null, { shouldDirty: true });
    setValue('longitude', null, { shouldDirty: true });
    setValue('placeName', null, { shouldDirty: true });
    setValue('placeAddress', null, { shouldDirty: true });
  };

  // Show the hidden section when one of its fields is invalid.
  const onInvalid = (formErrors: FieldErrors<TripItemFormValues>) => {
    if (DETAIL_FIELDS.some((key) => formErrors[key])) setDetailsOpen(true);
  };

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setServerError(err instanceof Error && err.message ? err.message : t('auth.error'));
    }
  }, onInvalid);

  const chipStyle = (selected: boolean, color: string) => [
    styles.chip,
    {
      backgroundColor: selected ? color : theme.backgroundElement,
      borderColor: selected ? color : theme.border,
    },
  ];

  const renderField = (field: FieldDef) => {
    const label = t(`item.fields.${field.key}` as TranslationKey);
    const error = errors.fields?.[field.key]?.message;
    return (
      <View key={field.key} style={styles.fieldBlock}>
        <Controller
          control={control}
          name={`fields.${field.key}`}
          render={({ field: input }) => {
            if (field.kind === 'boolean') {
              return (
                <View style={styles.switchRow}>
                  <ThemedText style={styles.switchLabel}>{label}</ThemedText>
                  <Switch
                    value={input.value === true}
                    onValueChange={input.onChange}
                    trackColor={{ true: category.color, false: theme.border }}
                    thumbColor={theme.surface}
                  />
                </View>
              );
            }
            if (field.kind === 'time') {
              return (
                <TimePickerField
                  label={label}
                  value={typeof input.value === 'string' && input.value ? input.value : null}
                  onChange={(value) => input.onChange(value ?? '')}
                />
              );
            }
            return (
              <>
                <ThemedText style={styles.label}>{label}</ThemedText>
                <TextInput
                  value={typeof input.value === 'string' ? input.value : ''}
                  onChangeText={input.onChange}
                  onBlur={input.onBlur}
                  placeholder={label}
                  maxLength={80}
                />
              </>
            );
          }}
        />
        <FieldError message={error} />
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {serverError && (
        <View style={[styles.errorContainer, { backgroundColor: theme.error + '20' }]}>
          <ThemedText style={styles.errorText} themeColor="error">
            {serverError}
          </ThemedText>
        </View>
      )}

      {/* Category */}
      <ThemedText style={styles.label}>{t('item.category')}</ThemedText>
      <View style={styles.chipsWrap}>
        {PLAN_CATEGORY_ORDER.map((key) => {
          const item = CATEGORIES[key];
          const selected = categoryPicked && key === category.key;
          return (
            <TouchableOpacity
              key={key}
              style={chipStyle(selected, item.color)}
              onPress={() => selectCategory(key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <CategoryIconView icon={item.icon} size={16} color={selected ? '#FFFFFF' : item.color} filled={selected} />
              <ThemedText style={[styles.chipText, { color: selected ? '#FFFFFF' : theme.text }]}>
                {t(`item.categories.${key}` as TranslationKey)}
              </ThemedText>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Subtype */}
      {categoryPicked && category.subtypes.length > 1 && (
        <View
          style={[styles.subtypePanel, { backgroundColor: category.color + '12', borderColor: category.color + '40' }]}
        >
          <View style={styles.subtypeHeader}>
            <View style={[styles.subtypeBar, { backgroundColor: category.color }]} />
            <ThemedText style={[styles.subtypeTitle, { color: category.color }]}>
              {t('item.subtypeTitle').replace('{category}', t(`item.categories.${category.key}` as TranslationKey))}
            </ThemedText>
          </View>
          <View style={styles.subtypeChips}>
            {category.subtypes.map((subtype) => {
              const selected = subtypePicked && subtype === type;
              return (
                <TouchableOpacity
                  key={subtype}
                  style={[styles.subChip, chipStyle(selected, category.color)]}
                  onPress={() => pickSubtype(subtype)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  {!isOtherSubtype(subtype) && (
                    <CategoryIconView
                      icon={iconForType(subtype)}
                      size={14}
                      color={selected ? '#FFFFFF' : category.color}
                      filled={selected}
                    />
                  )}
                  <ThemedText style={[styles.subChipText, { color: selected ? '#FFFFFF' : theme.text }]}>
                    {isOtherSubtype(subtype) ? t('item.otherSubtype') : subtypeLabel(subtype)}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Reservation (#76) */}
      {canReserve && (
        <View style={[styles.reservationRow, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
          <IconSymbol name="ticket" size={20} color={category.color} />
          <View style={styles.reservationText}>
            <ThemedText type="smallBold">{t('item.reservation')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('item.reservationHint')}
            </ThemedText>
          </View>
          <Controller
            control={control}
            name="reservation"
            render={({ field }) => (
              <Switch
                value={field.value}
                onValueChange={(value) => {
                  reservationTouched.current = true;
                  field.onChange(value);
                }}
                trackColor={{ true: category.color, false: theme.border }}
                thumbColor={theme.surface}
              />
            )}
          />
        </View>
      )}

      {/* Title */}
      <ThemedText style={styles.label}>{t('item.title')}</ThemedText>
      <Controller
        control={control}
        name="title"
        render={({ field }) => (
          <TextInput
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            placeholder={t('item.title')}
            maxLength={120}
          />
        )}
      />
      <FieldError message={errors.title?.message} />

      {/* Location */}
      <View style={styles.section}>
        <View style={styles.rowBetween}>
          <ThemedText style={styles.label}>{t('item.location')}</ThemedText>
          {hasLocation && (
            <TouchableOpacity onPress={clearLocation} hitSlop={8}>
              <ThemedText style={[styles.linkText, { color: theme.error }]}>{t('item.removeLocation')}</ThemedText>
            </TouchableOpacity>
          )}
        </View>

        {hasLocation && placeName ? (
          <View style={styles.placeInfo}>
            <View style={styles.placeRow}>
              <IconSymbol name="mappin" size={16} color={theme.primary} filled />
              <ThemedText type="smallBold" numberOfLines={1} style={styles.shrink}>
                {placeName}
              </ThemedText>
            </View>
            {placeAddress ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                {placeAddress}
              </ThemedText>
            ) : null}
          </View>
        ) : (
          <ThemedText style={styles.locationText}>
            {hasLocation ? `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` : t('item.noLocationSelected')}
          </ThemedText>
        )}

        <Button title={t('item.chooseOnMap')} onPress={openLocationPicker} variant="outline" />
      </View>

      {/* Duration or fixed time */}
      <View style={styles.section}>
        <ThemedText style={styles.label}>{t('item.when')}</ThemedText>
        {isIdea ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.ideaHint}>
            {t('ideas.durationHint')}
          </ThemedText>
        ) : (
          <ToggleRow
            labelFalse={t('item.duration')}
            labelTrue={t('item.fixedTime')}
            value={fixedTime}
            onValueChange={setTimeMode}
          />
        )}

        {fixedTime && !isIdea ? (
          <View style={styles.row}>
            <View style={styles.halfCol}>
              <Controller
                control={control}
                name="startTime"
                render={({ field }) => (
                  <TimePickerField label={t('item.startTime')} value={field.value} onChange={field.onChange} />
                )}
              />
              <FieldError message={errors.startTime?.message} />
            </View>
            <View style={styles.halfCol}>
              <Controller
                control={control}
                name="endTime"
                render={({ field }) => (
                  <TimePickerField label={t('item.endTime')} value={field.value} onChange={field.onChange} />
                )}
              />
              <FieldError message={errors.endTime?.message} />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.chipsWrap}>
              {DURATION_PRESETS.map((minutes) => {
                const selected = !customDuration && durationMinutes === minutes;
                const label =
                  minutes === 240 ? t('item.halfDay') : minutes === 480 ? t('item.fullDay') : formatDuration(minutes, t);
                return (
                  <TouchableOpacity
                    key={minutes}
                    style={[styles.subChip, chipStyle(selected, theme.primary)]}
                    onPress={() => selectDuration(minutes)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <ThemedText style={[styles.subChipText, { color: selected ? theme.onPrimary : theme.text }]}>
                      {label}
                    </ThemedText>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[styles.subChip, chipStyle(customDuration, theme.primary)]}
                onPress={() => {
                  timeModeTouched.current = true;
                  setCustomDuration(true);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: customDuration }}
              >
                <ThemedText style={[styles.subChipText, { color: customDuration ? theme.onPrimary : theme.text }]}>
                  {t('item.customDuration')}
                </ThemedText>
              </TouchableOpacity>
            </View>
            {customDuration && (
              <View style={styles.customDuration}>
                <ThemedText style={styles.label}>{t('item.durationInMinutes')}</ThemedText>
                <TextInput
                  value={durationMinutes !== null ? String(durationMinutes) : ''}
                  onChangeText={(text) => {
                    const digits = text.replace(/\D/g, '').slice(0, 4);
                    setValue('durationMinutes', digits ? Math.min(Number(digits), MAX_DURATION_MINUTES) : null, {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }}
                  placeholder="45"
                  keyboardType="number-pad"
                />
              </View>
            )}
            <FieldError message={errors.durationMinutes?.message} />
          </>
        )}
      </View>

      {/* Reservation details, open while the plan is a reservation (#76) */}
      {fieldsInline && category.fields.length > 0 && (
        <View style={styles.section}>
          <ThemedText style={styles.label}>{t('item.reservationDetails')}</ThemedText>
          {category.fields.map(renderField)}
        </View>
      )}

      {/* Details */}
      <TouchableOpacity
        style={[styles.detailsHeader, { borderTopColor: theme.border }]}
        onPress={() => setDetailsOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: detailsOpen }}
      >
        <View>
          <ThemedText style={styles.detailsTitle}>{t('item.details')}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('item.detailsHint')}
          </ThemedText>
        </View>
        <IconSymbol name={detailsOpen ? 'chevron.up' : 'chevron.down'} size={20} color={theme.textSecondary} />
      </TouchableOpacity>

      {detailsOpen && (
        <View style={styles.details}>
          {!fieldsInline && category.fields.map(renderField)}

          <View style={styles.row}>
            <View style={styles.halfCol}>
              <ThemedText style={styles.label}>{t('item.cost')}</ThemedText>
              <Controller
                control={control}
                name="cost"
                render={({ field }) => (
                  <TextInput
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                  />
                )}
              />
              <FieldError message={errors.cost?.message} />
            </View>
            <View style={styles.halfCol}>
              <Controller
                control={control}
                name="currency"
                render={({ field }) => (
                  <SelectField
                    label={t('item.currency')}
                    value={field.value}
                    options={getCurrencyOptions(t)}
                    onChange={field.onChange}
                    disabled={!hasPositiveCost}
                  />
                )}
              />
              <FieldError message={errors.currency?.message} />
            </View>
          </View>

          <ThemedText style={styles.label}>{t('item.notes')}</ThemedText>
          <Controller
            control={control}
            name="notes"
            render={({ field }) => (
              <TextInput
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder={t('item.notes')}
                multiline
                numberOfLines={3}
                style={styles.textArea}
              />
            )}
          />
        </View>
      )}

      {isIdea && (
        <Controller
          control={control}
          name="isPrivate"
          render={({ field }) => (
            <View style={[styles.privateRow, { borderTopColor: theme.border }]}>
              <View style={styles.privateText}>
                <ThemedText style={styles.switchLabel}>{t('ideas.privateLabel')}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('ideas.privateHint')}
                </ThemedText>
              </View>
              <Switch
                value={field.value}
                onValueChange={field.onChange}
                trackColor={{ true: theme.primary, false: theme.border }}
                thumbColor={theme.surface}
              />
            </View>
          )}
        />
      )}

      {extra}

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
  section: {
    marginTop: 16,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  halfCol: {
    flex: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  reservationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  reservationText: {
    flex: 1,
  },
  subtypePanel: {
    marginTop: -4,
    marginBottom: 16,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  subtypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  subtypeBar: {
    width: 3,
    height: 14,
    borderRadius: 2,
  },
  subtypeTitle: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  subtypeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  subChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 4,
  },
  subChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  linkText: {
    fontSize: 14,
    fontWeight: '500',
  },
  placeInfo: {
    marginBottom: 8,
    gap: 2,
  },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shrink: {
    flexShrink: 1,
  },
  locationText: {
    fontSize: 14,
    marginBottom: 8,
    opacity: 0.8,
  },
  customDuration: {
    marginTop: -4,
  },
  detailsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  detailsTitle: {
    fontWeight: '700',
  },
  details: {
    marginTop: 16,
  },
  fieldBlock: {
    marginBottom: 4,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  switchLabel: {
    fontWeight: '600',
  },
  ideaHint: {
    marginBottom: 12,
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  privateText: {
    flex: 1,
    gap: 2,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    marginTop: 24,
  },
});
