import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { SymbolWeight } from 'expo-symbols';
import React from 'react';
import { OpaqueColorValue, StyleProp, TextStyle } from 'react-native';
import type { CategoryIcon } from '@/constants/categories';

type IonName = keyof typeof Ionicons.glyphMap;
type MciName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * App icon names (kept from the SF Symbols era so call sites stay readable)
 * mapped to Ionicons (#67). The value is the filled icon; the outline variant
 * is `<name>-outline` where Ionicons has one.
 * Browse: https://icons.expo.fyi (filter by Ionicons).
 */
const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'compass',
  'chevron.left.forwardslash.chevron.right': 'code-slash',
  'chevron.right': 'chevron-forward',
  'chevron.left': 'chevron-back',
  'chevron.down': 'chevron-down',
  'chevron.up': 'chevron-up',
  'gearshape.fill': 'settings',
  'gearshape': 'settings',
  'sun.max.fill': 'sunny',
  'moon.fill': 'moon',
  'globe': 'globe',
  'rectangle.portrait.and.arrow.right': 'log-out',
  'pencil': 'create',
  'trash': 'trash',
  'map': 'map',
  'person.fill': 'person',
  'person.2.fill': 'people',
  'calendar': 'calendar',
  'clock': 'time',
  'timer': 'hourglass',
  'arrow.down.doc': 'download',
  'creditcard': 'wallet',
  'doc.text.image': 'newspaper',
  'xmark': 'close',
  'location.fill': 'locate',
  'mappin': 'location',
  'plus': 'add',
  'lock': 'lock-closed',
  'cloud.offline': 'cloud-offline',
  'magnifyingglass': 'search',
  'line.3.horizontal': 'reorder-three',
  'calendar.day.timeline.left': 'calendar-clear',
  'lightbulb': 'bulb',
  'ticket': 'ticket',
  'stop.from': 'radio-button-on',
  'stop.to': 'flag',
  'checklist': 'checkbox',
  'checkmark': 'checkmark',
  'checkmark.circle': 'checkmark-circle',
  'xmark.circle': 'close-circle',
  'circle': 'ellipse',
  'calendar.today': 'today',
  'weather.clear': 'sunny',
  'weather.partly': 'partly-sunny',
  'weather.cloudy': 'cloudy',
  'weather.rain': 'rainy',
  'weather.snow': 'snow',
  'weather.storm': 'thunderstorm',
  'weather.drop': 'water',
  'book': 'book',
  'mail.open': 'mail-open',
  'share': 'share-social',
  'link': 'link',
  'doc.on.doc': 'copy',
  'doc.text': 'document-text',
  'camera': 'camera',
  'photo': 'images',
  'envelope': 'mail',
  'at': 'at',
  'key': 'key',
  'bell': 'notifications',
  'questionmark.circle': 'help-circle',
  'shield': 'shield-checkmark',
} as const satisfies Record<string, IonName>;

export type IconSymbolName = keyof typeof MAPPING;

function ionName(base: IonName, filled: boolean): IonName {
  const outline = `${base}-outline` as IonName;
  return !filled && outline in Ionicons.glyphMap ? outline : base;
}

/**
 * The app's icon. "Karma" style (#67): outline by default, filled when
 * `filled` is set (selected tab, active state). Names ending in `.fill`
 * are always filled.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
  filled,
}: {
  name: IconSymbolName;
  size?: number;
  color: string | OpaqueColorValue;
  style?: StyleProp<TextStyle>;
  filled?: boolean;
  /** Ignored; kept so iOS-style call sites still compile. */
  weight?: SymbolWeight;
}) {
  const base: IonName = MAPPING[name] ?? 'help-circle';
  return <Ionicons color={color} size={size} name={ionName(base, filled ?? name.endsWith('.fill'))} style={style} />;
}

/** Icon of a plan category or subtype (see `constants/categories`). */
export function CategoryIconView({
  icon,
  size = 20,
  color,
  filled = false,
  style,
}: {
  icon: CategoryIcon;
  size?: number;
  color: string | OpaqueColorValue;
  filled?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const name = filled ? icon.filled : icon.outline;
  return icon.family === 'mci' ? (
    <MaterialCommunityIcons name={name as MciName} size={size} color={color} style={style} />
  ) : (
    <Ionicons name={name as IonName} size={size} color={color} style={style} />
  );
}
