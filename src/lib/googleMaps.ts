/**
 * Google Maps links (#74). Navigation is handed to Google Maps; planning stays
 * in Tripath. These are Google's documented cross-platform "Maps URLs":
 * https://developers.google.com/maps/documentation/urls/get-started
 * On Android they open the Google Maps app when it's installed, otherwise the
 * browser. Nothing is sent to Google until the user taps a link.
 */
import { Linking } from 'react-native';

export type LatLng = { latitude: number; longitude: number };
/** A saved place; name and address are known when it came from the place search (#14). */
export type MapPlace = LatLng & { name?: string | null; address?: string | null };
export type GoogleTravelMode = 'walking' | 'driving';

/** Google accepts up to 9 waypoints between the origin and the destination. */
export const MAX_GOOGLE_WAYPOINTS = 9;
export const MAX_GOOGLE_ROUTE_STOPS = MAX_GOOGLE_WAYPOINTS + 2;

const point = (p: LatLng) => `${p.latitude},${p.longitude}`;

/**
 * What Google should look up: "name, address" when we have both, so Google
 * shows the place by name; otherwise the exact coordinates. A name alone
 * (or the plan's own title) could match another branch or an unrelated place.
 * We have no Google place ids, since places are searched with Mapbox.
 */
function lookup(place: MapPlace): string {
  const name = place.name?.trim();
  const address = place.address?.trim();
  if (!name || !address) return point(place);
  return address.toLowerCase().startsWith(name.toLowerCase()) ? address : `${name}, ${address}`;
}

/** The place on Google Maps, by name and address when known. */
export function placeUrl(place: MapPlace): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: lookup(place) })}`;
}

/** Directions from where the user is now to the place. */
export function directionsUrl(destination: MapPlace, mode: GoogleTravelMode): string {
  return `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1',
    destination: lookup(destination),
    travelmode: mode,
  })}`;
}

/**
 * A day's stops in order: the first is the origin, the last the destination,
 * the rest waypoints. Null when there are fewer than 2 or more than Google takes.
 * Always coordinates: with several stops, one name Google resolves to the
 * wrong place would spoil the whole route.
 */
export function routeUrl(stops: LatLng[], mode: GoogleTravelMode): string | null {
  if (stops.length < 2 || stops.length > MAX_GOOGLE_ROUTE_STOPS) return null;
  const params = new URLSearchParams({
    api: '1',
    origin: point(stops[0]),
    destination: point(stops[stops.length - 1]),
    travelmode: mode,
  });
  if (stops.length > 2) params.set('waypoints', stops.slice(1, -1).map(point).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}

export async function openGoogleMaps(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch (error) {
    console.warn('OPEN_GOOGLE_MAPS_ERROR', error);
    return false;
  }
}
