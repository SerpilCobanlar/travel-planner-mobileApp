import { RelativePathString, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { differs, useConfirmLeave } from '@/hooks/use-confirm-leave';
import { hourAfter } from '@/components/ui/TimeSheet';
import { Pressable, StyleSheet, TouchableOpacity, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { StopField } from '@/components/trip/StopField';
import { Button } from '@/components/ui/Button';
import { CalendarSheet } from '@/components/ui/CalendarSheet';
import { showDialog } from '@/components/ui/Dialog';
import { FieldError } from '@/components/ui/FieldError';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import { SelectField } from '@/components/ui/SelectField';
import { TextInput } from '@/components/ui/TextInput';
import { TimePickerField } from '@/components/ui/TimePickerField';
import {
  CATEGORIES,
  CUSTOM_TYPE_MAX_LENGTH,
  iconForType,
  isOtherSubtype,
  otherSubtype,
  type ItemType,
  fieldsForType,
} from '@/constants/categories';
import { getCurrencyOptions } from '@/constants/currencies';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDayLabel, formatDayRangeLabel } from '@/lib/date';
import { getPickedLocation } from '@/lib/locationStore';
import { getPickedStop } from '@/lib/stopStore';
import { stopFromLocation } from '@/lib/stopFromLocation';
import { stopKindFor, stopLabel, type Stop } from '@/lib/transportRoute';
import { daysBetween, RESERVATION_ORDER, type ReservationCategory } from '@/lib/reservations';
import {
  reservationCategory,
  validateReservation,
  type ReservationErrors,
  type ReservationFormValues,
} from '@/lib/validation/reservation';
import { parseCost } from '@/lib/validation/tripItem';
import { useTranslation, type TranslationKey } from '@/localization';

/** Subtypes offered per kind; walking is never booked. */
const SUBTYPES: Record<ReservationCategory, readonly ItemType[]> = {
  transport: CATEGORIES.transport.subtypes.filter((s) => s !== 'walk'),
  stay: CATEGORIES.stay.subtypes,
  food: CATEGORIES.food.subtypes,
  event: CATEGORIES.event.subtypes,
};

/** Text fields the transport pickers fill in instead (#104). */
const PICKED_FIELDS = new Set(['from', 'to']);

/** Labels of the two time fields per kind. */
const TIME_LABELS: Record<ReservationCategory, [TranslationKey, TranslationKey]> = {
  transport: ['reservations.departureTime', 'reservations.arrivalTime'],
  stay: ['reservations.checkInTime', 'reservations.checkOutTime'],
  food: ['reservations.time', 'item.endTime'],
  event: ['item.startTime', 'item.endTime'],
};

/**
 * Add or edit a reservation (#76): pick what it is, then the questions for
 * that kind. Dates come from a calendar of the trip's days; a stay asks for
 * check-in and check-out instead of a time or a duration.
 */
export function ReservationForm({
  defaultValues,
  tripStart,
  tripEnd,
  submitLabel,
  onSubmit,
  findStayOverlaps,
  extra,
  footer,
}: {
  defaultValues: ReservationFormValues;
  tripStart: string;
  tripEnd: string;
  submitLabel: string;
  /** Throw an Error with a user-facing message to show it. */
  onSubmit: (values: ReservationFormValues) => Promise<void>;
  /** Titles of other stays sharing a night with these dates; saving them asks first. */
  findStayOverlaps?: (checkIn: string, checkOut: string) => string[];
  /** Shown above the save button, e.g. the files. */
  extra?: React.ReactNode;
  /** Shown below the save button, e.g. delete. */
  footer?: React.ReactNode;
}) {
  const theme = useTheme();
  const { t, language } = useTranslation();
  const router = useRouter();
  // The screen's trip: the location picker opens at its destination (#116).
  const { id: tripId } = useLocalSearchParams<{ id?: string }>();
  const [values, setValues] = useState(defaultValues);
  // After the first save attempt the messages follow the fields, so one goes
  // away as soon as it is fixed (#136).
  const [triedSave, setTriedSave] = useState(false);
  const errors: ReservationErrors = triedSave ? validateReservation(values) : {};
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(() => !!defaultValues.notes || !!defaultValues.cost);
  // The title we filled in from a subtype; replaced when the subtype changes, kept once edited.
  const autoTitle = useRef<string | null>(null);
  // Whether the user wrote the title (or it was saved before), not us.
  const [titleTyped, setTitleTyped] = useState(() => !!defaultValues.title.trim());
  // The title we filled in from a picked place; another place replaces it (#116).
  const placeTitle = useRef<string | null>(null);
  // Picking a kind saves it as its "other" without selecting that chip; once
  // "Other" is tapped (or it was named before), it asks for a name (#117).
  const [otherPicked, setOtherPicked] = useState(
    () => !!defaultValues.type && isOtherSubtype(defaultValues.type) && !!defaultValues.customType.trim()
  );

  const category = reservationCategory(values) as ReservationCategory | null;
  const isStay = category === 'stay';
  const set = (patch: Partial<ReservationFormValues>) => setValues((v) => ({ ...v, ...patch }));
  // Ask before throwing away what was typed (#136).
  useConfirmLeave(differs(values, defaultValues), saving);
  const subtypeLabel = (type: ItemType) => t(`item.types.${type}` as TranslationKey);

  const withStop = (v: ReservationFormValues, field: 'from' | 'to', stop: Stop): ReservationFormValues => {
    const next = { ...v, [field]: stop };
    // Name the trip leg after its route ("IST → FCO") until the user writes a title.
    if (next.from && next.to && (!v.title.trim() || v.title === autoTitle.current)) {
      const title = `${stopLabel(next.from)} → ${stopLabel(next.to)}`.slice(0, 120);
      autoTitle.current = title;
      next.title = title;
    }
    return next;
  };

  // Pick up the stop or airline chosen on the stop picker when we come back.
  useFocusEffect(
    useCallback(() => {
      const picked = getPickedStop();
      if (!picked) return;
      setValues((v) => {
        if (picked.field === 'airline') {
          return { ...v, fields: { ...v.fields, company: picked.airline.name } };
        }
        return withStop(v, picked.field, picked.stop);
      });
    }, [])
  );

  // Pick up the place chosen on the location picker when we come back.
  useFocusEffect(
    useCallback(() => {
      const picked = getPickedLocation();
      if (!picked) return;
      // Picked on the map as one end of the route (#118).
      if (picked.field) {
        const { field } = picked;
        setValues((v) => withStop(v, field, stopFromLocation(picked)));
        return;
      }
      setValues((v) => {
        const fillTitle =
          picked.name &&
          !picked.isAddress &&
          (!v.title.trim() || v.title === autoTitle.current || v.title === placeTitle.current);
        if (fillTitle) {
          autoTitle.current = null;
          placeTitle.current = picked.name!;
        }
        return {
          ...v,
          latitude: picked.lat,
          longitude: picked.lng,
          placeName: picked.name ?? null,
          placeAddress: picked.address ?? null,
          title: fillTitle ? picked.name! : v.title,
        };
      });
    }, [])
  );

  const selectType = (type: ItemType) => {
    const nextAuto = isOtherSubtype(type) ? null : subtypeLabel(type);
    const keepTitle = values.title.trim() && values.title !== autoTitle.current;
    if (!keepTitle) autoTitle.current = nextAuto;
    const wasStay = isStay;
    const nowStay = CATEGORIES.stay.subtypes.includes(type);
    set({
      type,
      title: keepTitle ? values.title : (nextAuto ?? ''),
      // Times mean different things for a stay and the rest.
      ...(wasStay !== nowStay && values.type ? { startTime: null, endTime: null, endDate: null } : {}),
    });
  };

  const openStopPicker = (field: 'from' | 'to' | 'airline') => {
    const other = field === 'from' ? values.to : field === 'to' ? values.from : null;
    router.push({
      pathname: '/trips/stop-picker' as RelativePathString,
      params: {
        field,
        kind: field === 'airline' ? 'airline' : stopKindFor(values.type),
        type: values.type ?? '',
        ...(tripId ? { tripId } : {}),
        ...(other?.latitude != null && other.longitude != null ? { near: `${other.longitude},${other.latitude}` } : {}),
      },
    });
  };

  const isFlight = values.type === 'flight';
  // Stops (and a flight's airline) have their own pickers.
  const isDetailField = (f: { key: string; kind: string }) =>
    f.kind === 'text' && !(category === 'transport' && PICKED_FIELDS.has(f.key)) && !(isFlight && f.key === 'company');
  const company = typeof values.fields.company === 'string' ? values.fields.company : '';

  const openLocationPicker = () => {
    const has = values.latitude !== null && values.longitude !== null;
    router.push({
      pathname: '/trips/location-picker' as RelativePathString,
      params: {
        ...(tripId ? { tripId } : {}),
        ...(has
          ? {
              lat: String(values.latitude),
              lng: String(values.longitude),
              ...(values.placeName ? { name: values.placeName, address: values.placeAddress ?? '' } : {}),
            }
          : {}),
      },
    });
  };

  const submit = async () => {
    const found = validateReservation(values);
    setTriedSave(true);
    if (Object.keys(found).length > 0) return;

    // Two stays on the same nights can be on purpose (a backup booking, a split
    // group), so this asks instead of blocking.
    const overlaps = isStay && values.date && values.endDate ? findStayOverlaps?.(values.date, values.endDate) : [];
    if (overlaps?.length) {
      const proceed = await new Promise<boolean>((resolve) =>
        showDialog(
          t('reservations.stayOverlapTitle'),
          t('reservations.stayOverlap').replace('{names}', overlaps.join(', ')),
          [
            { text: t('trip.cancel'), style: 'cancel', onPress: () => resolve(false) },
            { text: t('reservations.saveAnyway'), onPress: () => resolve(true) },
          ]
        )
      );
      if (!proceed) return;
    }

    setServerError(null);
    setSaving(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setServerError(err instanceof Error && err.message ? err.message : t('auth.error'));
    } finally {
      setSaving(false);
    }
  };

  const dateText = (() => {
    if (isStay) {
      if (!values.date || !values.endDate) return t('reservations.pickDate');
      const nights = daysBetween(values.date, values.endDate);
      const nightsText =
        nights === 1 ? t('reservations.oneNight') : t('reservations.nights').replace('{n}', String(nights));
      return `${formatDayRangeLabel(values.date, values.endDate, language)} · ${nightsText}`;
    }
    return values.date ? formatDayLabel(values.date, language) : t('reservations.pickDate');
  })();

  const color = category ? CATEGORIES[category].color : theme.primary;
  const hasPositiveCost = (parseCost(values.cost) ?? 0) > 0;

  return (
    <View style={styles.container}>
      {serverError && (
        <View style={[styles.errorBox, { backgroundColor: theme.error + '20' }]}>
          <ThemedText themeColor="error">{serverError}</ThemedText>
        </View>
      )}

      {/* What is it */}
      <ThemedText style={styles.label}>{t('reservations.kindTitle')}</ThemedText>
      <View style={styles.kinds}>
        {RESERVATION_ORDER.map((key) => {
          const selected = category === key;
          const c = CATEGORIES[key];
          return (
            <Pressable
              key={key}
              onPress={() => {
                if (category === key) return;
                setOtherPicked(false);
                selectType(otherSubtype(key));
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.kind,
                {
                  backgroundColor: selected ? c.color : theme.backgroundElement,
                  borderColor: selected ? c.color : theme.border,
                },
                pressed && styles.pressed,
              ]}
            >
              <CategoryIconView icon={c.icon} size={22} color={selected ? '#FFFFFF' : c.color} filled={selected} />
              <ThemedText type="smallBold" style={{ color: selected ? '#FFFFFF' : theme.text }}>
                {t(`reservations.${key}` as TranslationKey)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      <FieldError message={errors.type} />

      {category && (
        <>
          {/* Subtype */}
          <View style={[styles.subtypes, { backgroundColor: color + '12', borderColor: color + '40' }]}>
            {SUBTYPES[category].map((type) => {
              const other = isOtherSubtype(type);
              const selected = values.type === type && (!other || otherPicked);
              return (
                <TouchableOpacity
                  key={type}
                  onPress={() => {
                    setOtherPicked(other);
                    selectType(type);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? color : theme.backgroundElement,
                      borderColor: selected ? color : theme.border,
                    },
                  ]}
                >
                  {!other && (
                    <CategoryIconView
                      icon={iconForType(type)}
                      size={14}
                      color={selected ? '#FFFFFF' : color}
                      filled={selected}
                    />
                  )}
                  <ThemedText style={[styles.chipText, { color: selected ? '#FFFFFF' : theme.text }]}>
                    {other ? t('item.otherSubtype') : subtypeLabel(type)}
                  </ThemedText>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* "Other": name it (#117); the card shows this name. */}
          {otherPicked && values.type && isOtherSubtype(values.type) && (
            <>
              <ThemedText style={styles.label}>{t('item.customType')}</ThemedText>
              <TextInput
                value={values.customType}
                onChangeText={(customType) => set({ customType })}
                placeholder={t(`item.customTypePlaceholder.${category}` as TranslationKey)}
                maxLength={CUSTOM_TYPE_MAX_LENGTH}
              />
            </>
          )}

          {/* Title */}
          <ThemedText style={styles.label}>{t('item.title')}</ThemedText>
          <TextInput
            value={values.title}
            onChangeText={(title) => {
              setTitleTyped(true);
              set({ title });
            }}
            placeholder={t('item.title')}
            maxLength={120}
            // A title we filled in is selected on tap, so typing replaces it
            // instead of making "OtelIlica Otel" (#136).
            selectTextOnFocus={!!values.title && !titleTyped}
          />
          <FieldError message={errors.title} />

          {/* Route: where a transport leaves from and arrives at (#104) */}
          {category === 'transport' && (
            <View style={[styles.section, styles.routeStops]}>
              {(['from', 'to'] as const).map((field) => (
                <StopField
                  key={field}
                  field={field}
                  stop={values[field]}
                  color={color}
                  onPress={() => openStopPicker(field)}
                  onClear={() => set({ [field]: null })}
                />
              ))}
              {isFlight && (
                <Pressable
                  onPress={() => openStopPicker('airline')}
                  accessibilityRole="button"
                  accessibilityLabel={t('stops.airline')}
                  style={({ pressed }) => [
                    styles.dateButton,
                    { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <IconSymbol name="ticket" size={20} color={color} />
                  <View style={styles.dateText}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('stops.airline')}
                    </ThemedText>
                    {company ? (
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {company}
                      </ThemedText>
                    ) : (
                      <ThemedText themeColor="textSecondary">{t('stops.chooseAirline')}</ThemedText>
                    )}
                  </View>
                  {company ? (
                    <Pressable
                      onPress={() => set({ fields: { ...values.fields, company: '' } })}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('common.clear')}: ${t('stops.airline')}`}
                    >
                      <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
                    </Pressable>
                  ) : (
                    <IconSymbol name="chevron.right" size={18} color={theme.textSecondary} />
                  )}
                </Pressable>
              )}
            </View>
          )}

          {/* Date(s) */}
          <ThemedText style={[styles.label, styles.section]}>
            {isStay ? t('reservations.stayDates') : t('reservations.date')}
          </ThemedText>
          <Pressable
            onPress={() => setCalendarOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.dateButton,
              { backgroundColor: theme.backgroundElement, borderColor: errors.date ? theme.error : theme.border },
              pressed && styles.pressed,
            ]}
          >
            <IconSymbol name="calendar" size={20} color={color} />
            <ThemedText
              style={styles.dateText}
              themeColor={values.date ? undefined : 'textSecondary'}
              type={values.date ? 'smallBold' : 'default'}
            >
              {dateText}
            </ThemedText>
            <IconSymbol name="chevron.down" size={18} color={theme.textSecondary} />
          </Pressable>
          <FieldError message={errors.date} />

          {/* Times */}
          <View style={[styles.row, styles.section]}>
            <View style={styles.half}>
              <TimePickerField
                label={t(TIME_LABELS[category][0])}
                value={values.startTime}
                onChange={(startTime) => set({ startTime })}
              />
              <FieldError message={errors.startTime} />
            </View>
            <View style={styles.half}>
              <TimePickerField
                label={t(TIME_LABELS[category][1])}
                value={values.endTime}
                onChange={(endTime) => set({ endTime })}
                // A stay's check-out is another day; other bookings end later that day.
                fallback={isStay ? undefined : hourAfter(values.startTime)}
              />
            </View>
          </View>

          {/* Place: hotels, restaurants and venues. Transport has its route above. */}
          {category !== 'transport' && (
            <View style={styles.section}>
              <ThemedText style={styles.label}>{t('reservations.location')}</ThemedText>
              <Pressable
                onPress={openLocationPicker}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.dateButton,
                  { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                  pressed && styles.pressed,
                ]}
              >
                <IconSymbol name="mappin" size={20} color={color} />
                <View style={styles.dateText}>
                  {values.latitude !== null ? (
                    <>
                      <ThemedText type="smallBold" numberOfLines={1}>
                        {values.placeName ?? `${values.latitude.toFixed(4)}, ${values.longitude!.toFixed(4)}`}
                      </ThemedText>
                      {values.placeAddress ? (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {values.placeAddress}
                        </ThemedText>
                      ) : null}
                    </>
                  ) : (
                    <ThemedText themeColor="textSecondary">{t('reservations.chooseLocation')}</ThemedText>
                  )}
                </View>
                {values.latitude !== null ? (
                  <Pressable
                    onPress={() => set({ latitude: null, longitude: null, placeName: null, placeAddress: null })}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('item.removeLocation')}
                  >
                    <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
                  </Pressable>
                ) : null}
              </Pressable>
            </View>
          )}

          {/* Kind specific details */}
          {(values.type ? fieldsForType(values.type) : CATEGORIES[category].fields).some(isDetailField) && (
            <View style={styles.section}>
              <ThemedText style={styles.label}>{t('reservations.details')}</ThemedText>
              <View style={styles.fieldGrid}>
                {(values.type ? fieldsForType(values.type) : CATEGORIES[category].fields).filter(isDetailField).map((field) => (
                  <View key={field.key} style={styles.fieldCell}>
                    <ThemedText style={styles.fieldLabel} themeColor="textSecondary">
                      {t(`item.fields.${field.key}` as TranslationKey)}
                    </ThemedText>
                    <TextInput
                      value={typeof values.fields[field.key] === 'string' ? (values.fields[field.key] as string) : ''}
                      onChangeText={(text) => set({ fields: { ...values.fields, [field.key]: text } })}
                      accessibilityLabel={t(`item.fields.${field.key}` as TranslationKey)}
                      maxLength={80}
                      autoCapitalize={field.key === 'pnr' ? 'characters' : 'sentences'}
                    />
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Price and notes */}
          <TouchableOpacity
            style={[styles.moreHeader, { borderTopColor: theme.border }]}
            onPress={() => setMoreOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
          >
            <ThemedText style={styles.label}>{t('reservations.more')}</ThemedText>
            <IconSymbol name={moreOpen ? 'chevron.up' : 'chevron.down'} size={20} color={theme.textSecondary} />
          </TouchableOpacity>
          {moreOpen && (
            <View>
              <View style={styles.row}>
                <View style={styles.half}>
                  <ThemedText style={styles.label}>{t('item.cost')}</ThemedText>
                  <TextInput
                    value={values.cost}
                    onChangeText={(cost) => set({ cost })}
                    placeholder="0.00"
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.half}>
                  <SelectField
                    label={t('item.currency')}
                    value={values.currency}
                    options={getCurrencyOptions(t)}
                    onChange={(currency) => set({ currency })}
                    disabled={!hasPositiveCost}
                  />
                </View>
              </View>
              <FieldError message={errors.cost} />
              <ThemedText style={[styles.label, styles.section]}>{t('item.notes')}</ThemedText>
              <TextInput
                value={values.notes}
                onChangeText={(notes) => set({ notes })}
                placeholder={t('item.notes')}
                multiline
                numberOfLines={3}
                style={styles.textArea}
              />
            </View>
          )}

          {extra}
        </>
      )}

      <Button
        title={saving ? t('common.loading') : submitLabel}
        onPress={submit}
        disabled={saving}
        style={styles.submit}
      />
      {footer}

      <CalendarSheet
        visible={calendarOpen}
        title={isStay ? t('reservations.stayDates') : t('reservations.pickDate')}
        hint={isStay ? t('reservations.stayHint') : undefined}
        mode={isStay ? 'range' : 'single'}
        countUnit="nights"
        minDate={tripStart}
        maxDate={tripEnd}
        value={{ start: values.date, end: isStay ? values.endDate : null }}
        onConfirm={({ start, end }) => {
          set({ date: start, endDate: isStay ? end : null });
          setCalendarOpen(false);
        }}
        onClose={() => setCalendarOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
  },
  errorBox: {
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  label: {
    marginBottom: 8,
    fontWeight: '600',
  },
  section: {
    marginTop: 16,
  },
  kinds: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kind: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    paddingHorizontal: 14,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  subtypes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    marginTop: 12,
    marginBottom: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radii.control,
    borderWidth: 1,
  },
  dateText: {
    flex: 1,
  },
  routeStops: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
  },
  fieldGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  fieldCell: {
    width: '48.5%',
  },
  fieldLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  moreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submit: {
    marginTop: 24,
  },
});
