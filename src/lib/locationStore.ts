/**
 * Hands the result of the location picker back to the plan form.
 * `name`/`address` are set when the point has a name: a place search result
 * (#14), a labelled place tapped on the map, or the address there (#116).
 */
export interface PickedLocation {
  lat: number;
  lng: number;
  name?: string;
  address?: string | null;
  /** The name is a street address, not a place: it doesn't name the plan. */
  isAddress?: boolean;
  /** Set when it was picked as one end of a transport plan (#118). */
  field?: 'from' | 'to';
}

let pickedLocation: PickedLocation | null = null;

export const setPickedLocation = (location: PickedLocation | null) => {
  pickedLocation = location;
};

export const getPickedLocation = () => {
  const loc = pickedLocation;
  pickedLocation = null; // consume
  return loc;
};
