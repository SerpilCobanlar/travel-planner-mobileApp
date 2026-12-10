import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { getUserLocation, hasLocationPermission } from '@/lib/userLocation';

type Coordinate = { latitude: number; longitude: number };

export type MyLocation =
  /** Not asked yet, or permission not given: show a button to ask. */
  | { status: 'unknown' }
  | { status: 'loading' }
  | { status: 'granted'; coordinate: Coordinate }
  | { status: 'denied' }
  | { status: 'services-off' };

/**
 * Where the user is, for distances on the Today screen (#77). Never asks on
 * its own: with permission already given it reads the position each time the
 * screen comes into focus; otherwise `request()` asks when the user taps.
 */
export function useMyLocation() {
  const [location, setLocation] = useState<MyLocation>({ status: 'unknown' });

  const read = useCallback(async () => {
    try {
      const result = await getUserLocation();
      setLocation(
        result.status === 'granted'
          ? { status: 'granted', coordinate: { longitude: result.coordinate[0], latitude: result.coordinate[1] } }
          : result
      );
    } catch (error) {
      console.warn('TODAY_LOCATION_ERROR', error);
      setLocation({ status: 'services-off' });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      hasLocationPermission()
        .then((granted) => {
          if (granted && active) return read();
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [read])
  );

  const request = useCallback(async () => {
    setLocation({ status: 'loading' });
    await read();
  }, [read]);

  return { location, request };
}
