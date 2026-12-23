import type { PickedLocation } from '@/lib/locationStore';
import type { Stop } from '@/lib/transportRoute';

/** A point picked on the map as one end of a transport plan (#118). */
export function stopFromLocation(picked: PickedLocation): Stop {
  return {
    // Offline a point has no name; its coordinates still tell where it is.
    name: picked.name ?? `${picked.lat.toFixed(4)}, ${picked.lng.toFixed(4)}`,
    code: null,
    address: picked.address ?? null,
    latitude: picked.lat,
    longitude: picked.lng,
  };
}
