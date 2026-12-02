/**
 * Plan categories (#67): one colour and one icon per category, used for item
 * cards, chips and (later) map pins. Icons come from Ionicons, with
 * MaterialCommunityIcons for the few it lacks. "Karma" style: the filled icon
 * marks the selected state, the outline icon everything else.
 */
import type { ItemType } from '@/lib/validation/tripItem';

export type IconFamily = 'ion' | 'mci';

export type CategoryIcon = {
  family: IconFamily;
  /** Filled icon, for the selected state. */
  filled: string;
  /** Outline icon, for the default state. */
  outline: string;
};

export type CategoryKey = 'transport' | 'food' | 'sight' | 'event' | 'stay' | 'note';

export type Category = {
  key: CategoryKey;
  /** Same in light and dark theme so a category reads the same everywhere. */
  color: string;
  icon: CategoryIcon;
};

const ion = (name: string): CategoryIcon => ({ family: 'ion', filled: name, outline: `${name}-outline` });
const mci = (name: string): CategoryIcon => ({ family: 'mci', filled: name, outline: `${name}-outline` });

export const CATEGORIES: Record<CategoryKey, Category> = {
  transport: { key: 'transport', color: '#0E8F96', icon: ion('airplane') },
  food: { key: 'food', color: '#EE6A2C', icon: ion('restaurant') },
  sight: { key: 'sight', color: '#2E9E5B', icon: ion('earth') },
  event: { key: 'event', color: '#D0477E', icon: ion('ticket') },
  stay: { key: 'stay', color: '#8A6440', icon: ion('bed') },
  note: { key: 'note', color: '#8C847D', icon: ion('document-text') },
};

export const CATEGORY_ORDER: CategoryKey[] = ['transport', 'food', 'sight', 'event', 'stay', 'note'];

/**
 * Subtype icons that replace the category icon where it says more, e.g. a
 * train instead of the plane. `museum` is ready for when places get subtypes.
 */
export const SUBTYPE_ICONS = {
  flight: ion('airplane'),
  train: ion('train'),
  bus: ion('bus'),
  car: ion('car'),
  museum: mci('bank'),
} as const satisfies Record<string, CategoryIcon>;

/** Maps the stored `trip_items.type` values to the six categories. */
const TYPE_TO_CATEGORY: Record<ItemType, CategoryKey> = {
  place: 'sight',
  restaurant: 'food',
  accommodation: 'stay',
  transport: 'transport',
  flight: 'transport',
  train: 'transport',
  bus: 'transport',
  car: 'transport',
  activity: 'event',
  note: 'note',
};

export function categoryForType(type: string): Category {
  return CATEGORIES[TYPE_TO_CATEGORY[type as ItemType] ?? 'sight'];
}

/** The most specific icon for an item type: its subtype icon, else its category icon. */
export function iconForType(type: string): CategoryIcon {
  return (SUBTYPE_ICONS as Record<string, CategoryIcon>)[type] ?? categoryForType(type).icon;
}
