/**
 * Hands the result of the stop picker (#104) back to the reservation form,
 * the same way locationStore does for the location picker.
 */
import type { Stop } from '@/lib/transportRoute';

export type PickedStop =
  { field: 'from' | 'to'; stop: Stop } | { field: 'airline'; airline: { name: string; iata: string } };

let picked: PickedStop | null = null;

export const setPickedStop = (value: PickedStop | null) => {
  picked = value;
};

export const getPickedStop = () => {
  const value = picked;
  picked = null; // consume
  return value;
};
