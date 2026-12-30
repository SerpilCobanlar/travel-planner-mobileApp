/**
 * Plan categories and subtypes (#67, #71): the single source for item cards,
 * the plan form, chips and (later) map pins.
 *
 * - A category has one colour and one icon. Icons come from Ionicons, with
 *   MaterialCommunityIcons for the few it lacks. "Karma" style: the filled
 *   icon marks the selected state, the outline icon everything else.
 * - `trip_items.type` stores a subtype. Each category has an "other" subtype,
 *   which is one of the ten types stored before #71, so old plans stay valid.
 * - Subtype specific fields are stored in `trip_items.details.fields`.
 *
 * The subtype list must match the CHECK constraint on trip_items.type.
 */

export type IconFamily = 'ion' | 'mci';

export type CategoryIcon = {
  family: IconFamily;
  /** Filled icon, for the selected state. */
  filled: string;
  /** Outline icon, for the default state. */
  outline: string;
};

export type CategoryKey = 'transport' | 'food' | 'sight' | 'event' | 'stay' | 'note';

export type FieldKind = 'text' | 'time' | 'boolean';

/** A subtype specific field; its label is `item.fields.<key>`. */
export type FieldDef = { key: FieldKey; kind: FieldKind };

export type FieldKey =
  | 'company'
  | 'number'
  | 'from'
  | 'to'
  | 'seat'
  | 'gate'
  | 'cuisine'
  | 'ticketRequired'
  | 'venue'
  | 'checkIn'
  | 'checkOut'
  // Reservation details (#76)
  | 'pnr'
  | 'passengers'
  | 'bookingNo'
  | 'room'
  | 'contact'
  | 'ticketNo'
  | 'partySize';

export type Category = {
  key: CategoryKey;
  /** Same in light and dark theme so a category reads the same everywhere. */
  color: string;
  icon: CategoryIcon;
  /** Subtypes in display order; the last one is the category's "other". */
  subtypes: readonly ItemType[];
  /** Fields shown under "Details" for every subtype of this category. */
  fields: readonly FieldDef[];
};

const ion = (name: string): CategoryIcon => ({ family: 'ion', filled: name, outline: `${name}-outline` });
const mci = (name: string): CategoryIcon => ({ family: 'mci', filled: name, outline: `${name}-outline` });
/** MaterialCommunityIcons without an outline variant. */
const mciSolid = (name: string): CategoryIcon => ({ family: 'mci', filled: name, outline: name });

/** Every value `trip_items.type` may hold. */
export const ITEM_TYPES = [
  'flight', 'bus', 'train', 'metro', 'taxi', 'car', 'bicycle', 'ferry', 'walk', 'transport',
  'breakfast', 'lunch', 'dinner', 'cafe', 'snack', 'bar', 'restaurant',
  'museum', 'historic', 'nature', 'shopping', 'viewpoint', 'place',
  'concert', 'theater', 'workshop', 'tour', 'activity',
  'hotel', 'home', 'hostel', 'camping', 'accommodation',
  'note',
] as const;

export type ItemType = (typeof ITEM_TYPES)[number];

export const CATEGORIES: Record<CategoryKey, Category> = {
  transport: {
    key: 'transport',
    color: '#0E8F96',
    icon: ion('airplane'),
    subtypes: ['flight', 'bus', 'train', 'metro', 'taxi', 'car', 'bicycle', 'ferry', 'walk', 'transport'],
    fields: [
      { key: 'company', kind: 'text' },
      { key: 'number', kind: 'text' },
      { key: 'pnr', kind: 'text' },
      { key: 'from', kind: 'text' },
      { key: 'to', kind: 'text' },
      { key: 'seat', kind: 'text' },
      { key: 'gate', kind: 'text' },
      { key: 'passengers', kind: 'text' },
    ],
  },
  food: {
    key: 'food',
    color: '#EE6A2C',
    icon: ion('restaurant'),
    subtypes: ['breakfast', 'lunch', 'dinner', 'cafe', 'snack', 'bar', 'restaurant'],
    fields: [
      { key: 'cuisine', kind: 'text' },
      { key: 'bookingNo', kind: 'text' },
      { key: 'partySize', kind: 'text' },
      { key: 'contact', kind: 'text' },
    ],
  },
  sight: {
    key: 'sight',
    color: '#2E9E5B',
    icon: ion('earth'),
    subtypes: ['museum', 'historic', 'nature', 'shopping', 'viewpoint', 'place'],
    fields: [{ key: 'ticketRequired', kind: 'boolean' }],
  },
  event: {
    key: 'event',
    color: '#D0477E',
    icon: ion('ticket'),
    subtypes: ['concert', 'theater', 'workshop', 'tour', 'activity'],
    fields: [
      { key: 'venue', kind: 'text' },
      { key: 'ticketNo', kind: 'text' },
      { key: 'seat', kind: 'text' },
    ],
  },
  stay: {
    key: 'stay',
    color: '#8A6440',
    icon: ion('bed'),
    subtypes: ['hotel', 'home', 'hostel', 'camping', 'accommodation'],
    // Check-in is the day the stay belongs to; dates and times are asked by
    // the reservation form, these are the rest (#76).
    fields: [
      { key: 'bookingNo', kind: 'text' },
      { key: 'room', kind: 'text' },
      { key: 'contact', kind: 'text' },
    ],
  },
  note: {
    key: 'note',
    color: '#8C847D',
    icon: ion('document-text'),
    subtypes: ['note'],
    fields: [],
  },
};

export const CATEGORY_ORDER: CategoryKey[] = ['transport', 'food', 'sight', 'event', 'stay', 'note'];

/**
 * Categories in the plan form. Stays aren't plans in the day's flow (#76):
 * they are added as reservations and show as check-in, tonight and check-out.
 * "Note" isn't offered for new plans any more (#117): the to-do list (#79)
 * and each plan's notes cover it. Existing notes still show and can be edited.
 */
export const PLAN_CATEGORY_ORDER: CategoryKey[] = CATEGORY_ORDER.filter((key) => key !== 'stay' && key !== 'note');

/** Longest name typed for an "other" subtype (#117). */
export const CUSTOM_TYPE_MAX_LENGTH = 40;

/** Subtype icons where they say more than the category icon. */
const SUBTYPE_ICONS: Partial<Record<ItemType, CategoryIcon>> = {
  flight: ion('airplane'),
  bus: ion('bus'),
  train: ion('train'),
  metro: ion('subway'),
  taxi: mciSolid('taxi'),
  car: ion('car'),
  bicycle: ion('bicycle'),
  ferry: ion('boat'),
  walk: ion('walk'),
  breakfast: mciSolid('food-croissant'),
  lunch: ion('fast-food'),
  dinner: ion('restaurant'),
  cafe: ion('cafe'),
  snack: ion('ice-cream'),
  bar: ion('beer'),
  museum: mci('bank'),
  historic: mciSolid('castle'),
  nature: ion('leaf'),
  shopping: ion('bag-handle'),
  viewpoint: ion('camera'),
  concert: ion('musical-notes'),
  theater: mciSolid('drama-masks'),
  workshop: ion('color-palette'),
  tour: ion('flag'),
  hotel: ion('business'),
  home: ion('home'),
  hostel: mci('bunk-bed'),
  camping: mciSolid('tent'),
};

/** Subtypes that usually happen at a set time, so the form starts with "fixed time" on. */
export const FIXED_TIME_SUBTYPES: ReadonlySet<ItemType> = new Set<ItemType>([
  'flight',
  'bus',
  'train',
  'ferry',
  'concert',
  'theater',
]);

/**
 * Reservations (#76): plans of these categories can be marked as a reservation
 * (`details.reservation`) and then also show in the Reservations tab.
 */
export const RESERVATION_CATEGORIES: ReadonlySet<CategoryKey> = new Set<CategoryKey>([
  'transport',
  'stay',
  'food',
  'event',
]);

/** Subtypes that are usually booked, so a new plan starts as a reservation. */
export const RESERVATION_SUBTYPES: ReadonlySet<ItemType> = new Set<ItemType>([
  'flight',
  'bus',
  'train',
  'ferry',
  'hotel',
  'home',
  'hostel',
  'camping',
  'accommodation',
  'concert',
  'theater',
]);

/**
 * Fields kept out of trip_items.details, which visitors of a public trip can
 * read: they are saved in trip_item_secrets, readable by members only (#76).
 */
export const SECRET_FIELDS: ReadonlySet<FieldKey> = new Set<FieldKey>([
  'pnr',
  'passengers',
  'bookingNo',
  'room',
  'contact',
  'ticketNo',
  'seat',
]);

/** Fields people copy during a trip (long press on the Reservations tab). */
export const COPYABLE_FIELDS: ReadonlySet<FieldKey> = new Set<FieldKey>([
  'pnr',
  'number',
  'bookingNo',
  'ticketNo',
  'seat',
  'gate',
  'room',
  'contact',
]);

const TYPE_TO_CATEGORY = Object.fromEntries(
  CATEGORY_ORDER.flatMap((key) => CATEGORIES[key].subtypes.map((type) => [type, key]))
) as Record<ItemType, CategoryKey>;

export function isItemType(type: string): type is ItemType {
  return (ITEM_TYPES as readonly string[]).includes(type);
}

export function categoryForType(type: string): Category {
  return CATEGORIES[isItemType(type) ? TYPE_TO_CATEGORY[type] : 'sight'];
}

/**
 * Travelling on your own (car, bike, on foot) or by taxi has no company,
 * flight number, seat or gate (#136): only these of the transport fields.
 */
const OWN_TRANSPORT_FIELDS: Partial<Record<ItemType, readonly FieldKey[]>> = {
  car: ['passengers'],
  taxi: ['company', 'passengers'],
  bicycle: [],
  walk: [],
};

/** The detail fields asked for this type. */
export function fieldsForType(type: string): readonly FieldDef[] {
  const { fields } = categoryForType(type);
  const only = isItemType(type) ? OWN_TRANSPORT_FIELDS[type] : undefined;
  return only ? fields.filter((f) => only.includes(f.key)) : fields;
}

/** The category's "other" subtype (the last in its list). */
export function otherSubtype(category: CategoryKey): ItemType {
  const { subtypes } = CATEGORIES[category];
  return subtypes[subtypes.length - 1];
}

export function isOtherSubtype(type: ItemType): boolean {
  return otherSubtype(TYPE_TO_CATEGORY[type]) === type;
}

/**
 * `details.customType` (#117): the name typed for an "other" subtype, e.g.
 * "Spa" or "Cable car". Ignored once the plan has a named subtype.
 */
export function readCustomType(type: string, details: unknown): string | null {
  if (!isItemType(type) || !isOtherSubtype(type)) return null;
  const value =
    details && typeof details === 'object' && !Array.isArray(details)
      ? (details as Record<string, unknown>).customType
      : null;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** The most specific icon for an item type: its subtype icon, else its category icon. */
export function iconForType(type: string): CategoryIcon {
  return (isItemType(type) && SUBTYPE_ICONS[type]) || categoryForType(type).icon;
}
