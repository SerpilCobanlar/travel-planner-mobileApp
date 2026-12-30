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
import { ActivityIndicator, StyleSheet, Switch, TouchableOpacity, View } from 'react-native';
import { RelativePathString, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm, useWatch, type FieldErrors } from 'react-hook-form';
import { differs, useConfirmLeave } from '@/hooks/use-confirm-leave';
import { hourAfter } from '@/components/ui/TimeSheet';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { CategoryIconView, IconSymbol } from '@/components/ui/IconSymbol';
import {
  CATEGORIES,
  CUSTOM_TYPE_MAX_LENGTH,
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
  fieldsForType,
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
import { StopField } from '@/components/trip/StopField';
import type { RouteResponse } from '@/lib/mapboxDirections';
import { useIsOnline } from '@/lib/network';
import { directionsQuery } from '@/lib/queries/directions';
import { useTripItems } from '@/lib/queries/trips';
import { isStay } from '@/lib/reservations';
import { stopFromLocation } from '@/lib/stopFromLocation';
import { getPickedStop } from '@/lib/stopStore';
import {
  endStop,
  hasStopLocation,
  roadProfileFor,
  sameEnds,
  stopKindFor,
  stopLabel,
  type RouteTravel,
  type Stop,
} from '@/lib/transportRoute';
import { DurationField } from '@/components/ui/DurationField';
import { useScreenScrollTo } from '@/components/ui/Screen';
import {
  BREAK_STEPS,
  formatDistance,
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

/** Text fields the transport stops fill in instead (#118). */
const STOP_FIELDS = new Set(['from', 'to']);

function hasDetails(values: TripItemFormValues): boolean {
  return (
    values.cost.trim() !== '' ||
    values.notes.trim() !== '' ||
    Object.entries(values.fields).some(
      ([key, v]) => !STOP_FIELDS.has(key) && (v === true || (typeof v === 'string' && v.trim() !== ''))
    )
  );
}

/** A road from the map as the plan's travel time; null when it takes over a day. */
function toTravel(profile: RouteTravel['profile'], route: RouteResponse | null | undefined): RouteTravel | null {
  if (!route) return null;
  const minutes = Math.max(1, Math.round(route.duration / 60));
  return minutes > MAX_DURATION_MINUTES
    ? null
    : { profile, minutes, meters: Math.round(route.distance), breakMinutes: 0 };
}

export function TripItemForm({ defaultValues, submitLabel, onSubmit, extra, variant = 'plan' }: TripItemFormProps) {
  const isIdea = variant === 'idea';
  const router = useRouter();
  // The screen's trip and day: the location picker opens near the day's plans (#116).
  const { id: tripId, dayId, itemId } = useLocalSearchParams<{ id?: string; dayId?: string; itemId?: string }>();
  const { t, language } = useTranslation();
  const queryClient = useQueryClient();
  const online = useIsOnline();
  const theme = useTheme();
  const [serverError, setServerError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(() => hasDetails(defaultValues));
  const scrollTo = useScreenScrollTo();
  const isEdit = defaultValues.title !== '';
  // Chips show only what the user picked. A new plan starts with nothing
  // selected and can't be saved until a category is picked (#117); picking a
  // category doesn't preselect its "other" subtype, so a subtype never looks
  // chosen by itself.
  const [categoryPicked, setCategoryPicked] = useState(isEdit);
  const [categoryMissing, setCategoryMissing] = useState(false);
  // "Note" is no longer offered (#117); a plan that already is one keeps its chip.
  const categoryOrder: CategoryKey[] =
    isEdit && categoryForType(defaultValues.type).key === 'note' ? [...PLAN_CATEGORY_ORDER, 'note'] : PLAN_CATEGORY_ORDER;
  const [subtypePicked, setSubtypePicked] = useState(isEdit);
  // The title we filled in from a subtype; replaced when the subtype changes, kept once edited.
  const autoTitle = useRef<string | null>(null);
  // Whether the user wrote the title (or it was saved before), not us.
  const [titleTyped, setTitleTyped] = useState(() => !!defaultValues.title.trim());
  // The title we filled in from a picked place; another place replaces it (#116).
  const placeTitle = useRef<string | null>(null);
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

  // Ask before throwing away what was typed (#136).
  const allValues = useWatch({ control });

  const [
    type,
    cost,
    fixedTime,
    durationMinutes,
    latitude,
    longitude,
    placeName,
    placeAddress,
    reservation,
    from,
    to,
  ] = useWatch({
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
      'from',
      'to',
    ],
  });
  const category = categoryForType(type);
  const isTransport = categoryPicked && category.key === 'transport';

  // A trip by road takes the time the map gives (#118). The time saved with
  // the plan is kept while its stops are the same.
  const roadProfile = isTransport ? roadProfileFor(type) : null;
  const roadEnds: [number, number][] | null =
    hasStopLocation(from) && hasStopLocation(to)
      ? [
          [from.longitude, from.latitude],
          [to.longitude, to.latitude],
        ]
      : null;
  const savedTravel =
    defaultValues.travel?.profile === roadProfile && sameEnds(defaultValues, { from, to }) ? defaultValues.travel : null;
  const needsRoad = roadProfile !== null && roadEnds !== null && !savedTravel;
  const roadQuery = useQuery({ ...directionsQuery(roadProfile ?? 'driving', roadEnds ?? []), enabled: needsRoad });
  const [breakMinutes, setBreakMinutes] = useState(defaultValues.travel?.breakMinutes ?? 0);
  const [preparing, setPreparing] = useState(false);
  const travel = savedTravel ?? (needsRoad ? toTravel(roadProfile, roadQuery.data) : null);
  const travelLoading = needsRoad && online && roadQuery.isPending;
  const travelFailed = needsRoad && !travel && !travelLoading;

  // "Start from the previous plan": where the day's plan before this one ends.
  const itemsQuery = useTripItems(tripId);
  const previousStop = (() => {
    if (!isTransport || from || !dayId || stopKindFor(type) === 'airport') return null;
    const dayPlans = (itemsQuery.data ?? []).filter((i) => i.trip_day_id === dayId && !isStay(i));
    const own = itemId ? dayPlans.findIndex((i) => i.id === itemId) : -1;
    const before = own === -1 ? dayPlans : dayPlans.slice(0, own);
    return before.map(endStop).filter(hasStopLocation).pop() ?? null;
  })();
  const parsedCost = parseCost(cost);
  const hasPositiveCost = parsedCost !== null && parsedCost > 0;
  const hasLocation = latitude !== null && longitude !== null;
  // Transport, stay and event plans can be reservations (#76). Their details
  // then get their own open section instead of waiting under "Details".
  const canReserve = !isIdea && categoryPicked && RESERVATION_CATEGORIES.has(category.key);
  const fieldsInline = canReserve && reservation;

  const setStop = useCallback(
    (field: 'from' | 'to', stop: Stop | null) => {
      setValue(field, stop, { shouldDirty: true });
      const [start, end] = getValues(['from', 'to']);
      const title = getValues('title').trim();
      // Name the plan after its route until the user writes a title.
      if (start && end && (!title || title === autoTitle.current)) {
        const routeTitle = `${stopLabel(start)} → ${stopLabel(end)}`.slice(0, 120).trim();
        autoTitle.current = routeTitle;
        setValue('title', routeTitle, { shouldDirty: true, shouldValidate: true });
      }
    },
    [setValue, getValues]
  );

  // Pick up what was chosen on the location or stop picker when we come back.
  useFocusEffect(
    useCallback(() => {
      const pickedStop = getPickedStop();
      if (pickedStop && pickedStop.field !== 'airline') setStop(pickedStop.field, pickedStop.stop);
      const picked = getPickedLocation();
      if (picked?.field) {
        setStop(picked.field, stopFromLocation(picked));
      } else if (picked) {
        setValue('latitude', picked.lat, { shouldDirty: true });
        setValue('longitude', picked.lng, { shouldDirty: true });
        setValue('placeName', picked.name ?? null, { shouldDirty: true });
        setValue('placeAddress', picked.address ?? null, { shouldDirty: true });
        // A named place names the plan if the title is empty or was filled in
        // by us (from the subtype or an earlier place), never over the user's own.
        const title = getValues('title').trim();
        if (
          picked.name &&
          !picked.isAddress &&
          (!title || title === autoTitle.current || title === placeTitle.current)
        ) {
          autoTitle.current = null;
          placeTitle.current = picked.name;
          setValue('title', picked.name, { shouldDirty: true, shouldValidate: true });
        }
      }
    }, [setValue, getValues, setStop])
  );

  const openStopPicker = (field: 'from' | 'to') => {
    const other = field === 'from' ? to : from;
    const near = hasStopLocation(other) ? other : previousStop;
    router.push({
      pathname: '/trips/stop-picker' as RelativePathString,
      params: {
        field,
        kind: stopKindFor(type),
        type,
        ...(tripId ? { tripId } : {}),
        ...(dayId ? { dayId } : {}),
        ...(near ? { near: `${near.longitude},${near.latitude}` } : {}),
      },
    });
  };

  const subtypeLabel = (subtype: ItemType) => t(`item.types.${subtype}` as TranslationKey);

  const selectSubtype = (subtype: ItemType) => {
    setValue('type', subtype, { shouldDirty: true });

    const title = getValues('title').trim();
    // A route already names the trip, whatever it's by.
    const keepsRoute = categoryForType(subtype).key === 'transport' && from !== null && to !== null;
    const nextAuto = keepsRoute
      ? autoTitle.current
      : isOtherSubtype(subtype)
        ? null
        : subtypeLabel(subtype);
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
    setCategoryMissing(false);
    setSubtypePicked(false);
    // Until a subtype is picked the plan is saved as the category's "other".
    selectSubtype(otherSubtype(key));
  };

  const setTimeMode = (fixed: boolean) => {
    timeModeTouched.current = true;
    setValue('fixedTime', fixed, { shouldDirty: true });
  };

  const selectDuration = (minutes: number | null) => {
    timeModeTouched.current = true;
    setValue('durationMinutes', minutes, { shouldDirty: true, shouldValidate: true });
  };

  const openLocationPicker = () => {
    router.push({
      pathname: '/trips/location-picker' as RelativePathString,
      params: {
        ...(tripId ? { tripId } : {}),
        ...(dayId ? { dayId } : {}),
        ...(hasLocation
          ? {
              lat: String(latitude),
              lng: String(longitude),
              ...(placeName ? { name: placeName, address: placeAddress ?? '' } : {}),
            }
          : {}),
      },
    });
  };

  const clearLocation = () => {
    setValue('latitude', null, { shouldDirty: true });
    setValue('longitude', null, { shouldDirty: true });
    setValue('placeName', null, { shouldDirty: true });
    setValue('placeAddress', null, { shouldDirty: true });
  };

  // The category is at the top of the form: show its error there and scroll up.
  const flagMissingCategory = () => {
    if (categoryPicked) return false;
    setCategoryMissing(true);
    scrollTo(0);
    return true;
  };

  // Show the hidden section when one of its fields is invalid.
  const onInvalid = (formErrors: FieldErrors<TripItemFormValues>) => {
    if (DETAIL_FIELDS.some((key) => formErrors[key])) setDetailsOpen(true);
    flagMissingCategory();
  };

  // Saving before the map has answered waits for it, so the time isn't lost.
  const resolveTravel = async (): Promise<RouteTravel | null> => {
    if (!roadProfile || !roadEnds) return null;
    let result = travel;
    if (!result && travelLoading) {
      try {
        result = toTravel(roadProfile, await queryClient.fetchQuery(directionsQuery(roadProfile, roadEnds)));
      } catch {
        // Saved without a map time, like a trip the map has no road for.
        result = null;
      }
    }
    return result ? { ...result, breakMinutes } : null;
  };

  const save = handleSubmit(async (values) => {
    if (flagMissingCategory()) return;
    setServerError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setServerError(err instanceof Error && err.message ? err.message : t('auth.error'));
    }
  }, onInvalid);

  const submit = async () => {
    setPreparing(true);
    try {
      setValue('travel', await resolveTravel());
      await save();
    } finally {
      setPreparing(false);
    }
  };
  const busy = isSubmitting || preparing;
  useConfirmLeave(differs(allValues, defaultValues) || breakMinutes !== (defaultValues.travel?.breakMinutes ?? 0), busy);

  const addBreak = (minutes: number) => {
    if (travel) setBreakMinutes((b) => Math.min(b + minutes, MAX_DURATION_MINUTES - travel.minutes));
  };

  const chipStyle = (selected: boolean, color: string) => [
    styles.chip,
    {
      backgroundColor: selected ? color : theme.backgroundElement,
      borderColor: selected ? color : theme.border,
    },
  ];

  const typeFields = fieldsForType(type);
  const shownFields = isTransport ? typeFields.filter((f) => !STOP_FIELDS.has(f.key)) : typeFields;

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
        {categoryOrder.map((key) => {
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
      <FieldError message={categoryMissing ? 'item.categoryRequired' : undefined} />

      {/* Subtype */}
      {categoryPicked && category.subtypes.length > 1 && (
        <View
          style={[styles.subtypePanel, { backgroundColor: category.color + '12', borderColor: category.color + '40' }]}
        >
          <View style={styles.subtypeHeader}>
            <View style={[styles.subtypeBar, { backgroundColor: category.color }]} />
            <ThemedText style={[styles.subtypeTitle, { color: category.color }]}>
              {t('item.subtypeTitle')
                .replace('{category}', t(`item.categories.${category.key}` as TranslationKey))
                .toLocaleUpperCase(language)}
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

          {/* "Other": name it (#117); the card shows this name. */}
          {subtypePicked && isOtherSubtype(type) && (
            <View style={styles.customType}>
              <ThemedText style={styles.label}>{t('item.customType')}</ThemedText>
              <Controller
                control={control}
                name="customType"
                render={({ field }) => (
                  <TextInput
                    value={field.value}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t(`item.customTypePlaceholder.${category.key}` as TranslationKey)}
                    maxLength={CUSTOM_TYPE_MAX_LENGTH}
                  />
                )}
              />
              <FieldError message={errors.customType?.message} />
            </View>
          )}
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
            onChangeText={(text) => {
              setTitleTyped(true);
              field.onChange(text);
            }}
            onBlur={field.onBlur}
            placeholder={t('item.title')}
            maxLength={120}
            // A title we filled in is selected on tap, so typing replaces it (#136).
            selectTextOnFocus={!!field.value && !titleTyped}
          />
        )}
      />
      <FieldError message={errors.title?.message} />

      {/* Transport: from → to (#118) */}
      {isTransport && (
        <View style={[styles.section, styles.stops]}>
          <StopField
            field="from"
            stop={from}
            color={category.color}
            onPress={() => openStopPicker('from')}
            onClear={() => setStop('from', null)}
          />
          {previousStop && (
            <TouchableOpacity
              onPress={() => setStop('from', previousStop)}
              accessibilityRole="button"
              style={[styles.previousStop, { backgroundColor: theme.primarySoft }]}
            >
              <IconSymbol name="stop.from" size={16} color={theme.primary} />
              <ThemedText type="small" style={[styles.shrink, { color: theme.primary }]} numberOfLines={1}>
                {t('stops.startFromPrevious').replace('{name}', previousStop.name)}
              </ThemedText>
            </TouchableOpacity>
          )}
          <StopField
            field="to"
            stop={to}
            color={category.color}
            onPress={() => openStopPicker('to')}
            onClear={() => setStop('to', null)}
          />
        </View>
      )}

      {/* Location */}
      {!isTransport && (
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
      )}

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
                  <TimePickerField
                    label={t(isTransport ? 'reservations.departureTime' : 'item.startTime')}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
              <FieldError message={errors.startTime?.message} />
            </View>
            {/* With a time from the map the arrival is computed. */}
            {!travel && !travelLoading && (
            <View style={styles.halfCol}>
              <Controller
                control={control}
                name="endTime"
                render={({ field }) => (
                  <TimePickerField
                    label={t(isTransport ? 'reservations.arrivalTime' : 'item.endTime')}
                    value={field.value}
                    onChange={field.onChange}
                    fallback={hourAfter(allValues.startTime)}
                  />
                )}
              />
              <FieldError message={errors.endTime?.message} />
            </View>
            )}
          </View>
        ) : travel || travelLoading ? null : (
          <>
            <DurationField value={durationMinutes} onChange={selectDuration} />
            <FieldError message={errors.durationMinutes?.message} />
          </>
        )}

        {/* The time the map gives for a trip by road, and its breaks (#118). */}
        {travelLoading && (
          <View style={styles.travelRow}>
            <ActivityIndicator size="small" color={theme.primary} />
            <ThemedText type="small" themeColor="textSecondary">
              {t('travel.loading')}
            </ThemedText>
          </View>
        )}
        {travelFailed && (
          <ThemedText type="small" themeColor="error" style={styles.travelNote}>
            {t('travel.failed')}
          </ThemedText>
        )}
        {travel && (
          <View style={[styles.travelBox, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <View style={styles.travelRow}>
              <CategoryIconView icon={iconForType(type)} size={18} color={category.color} filled />
              <View style={styles.shrink}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('travel.fromMap')}
                </ThemedText>
                <ThemedText type="smallBold">
                  {`${formatDuration(travel.minutes, t)} · ${formatDistance(travel.meters, language)}`}
                </ThemedText>
              </View>
            </View>
            <View style={styles.breakRow}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('travel.addBreak')}
              </ThemedText>
              {BREAK_STEPS.map((minutes) => (
                <TouchableOpacity
                  key={minutes}
                  onPress={() => addBreak(minutes)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('travel.addBreak')}: ${formatDuration(minutes, t)}`}
                  style={[styles.breakChip, { borderColor: theme.border, backgroundColor: theme.surface }]}
                >
                  <ThemedText type="small">{`+${formatDuration(minutes, t)}`}</ThemedText>
                </TouchableOpacity>
              ))}
            </View>
            {breakMinutes > 0 && (
              <View style={styles.travelRow}>
                <ThemedText type="smallBold" style={styles.shrink}>
                  {t('travel.total')
                    .replace('{break}', formatDuration(breakMinutes, t))
                    .replace('{total}', formatDuration(travel.minutes + breakMinutes, t))}
                </ThemedText>
                <TouchableOpacity
                  onPress={() => setBreakMinutes(0)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('travel.clearBreak')}
                >
                  <IconSymbol name="xmark" size={16} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Reservation details, open while the plan is a reservation (#76) */}
      {fieldsInline && shownFields.length > 0 && (
        <View style={styles.section}>
          <ThemedText style={styles.label}>{t('item.reservationDetails')}</ThemedText>
          {shownFields.map(renderField)}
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
          {!fieldsInline && shownFields.map(renderField)}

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
        title={busy ? t('common.loading') : submitLabel}
        onPress={submit}
        disabled={busy}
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
  stops: {
    gap: 8,
  },
  previousStop: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  travelBox: {
    marginTop: 12,
    padding: 12,
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  travelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  travelNote: {
    marginTop: 8,
  },
  breakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  breakChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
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
  customType: {
    marginTop: 12,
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
