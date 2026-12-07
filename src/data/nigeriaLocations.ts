import statesLgasData from './nigeria-states-lgas.json';

const locationMap: Record<string, string[]> = statesLgasData;

export const NIGERIAN_STATES: string[] = Object.keys(locationMap).sort((a, b) =>
  a.localeCompare(b)
);

export function getLgasForState(state: string): string[] {
  if (!state) return [];
  return locationMap[state] ?? [];
}

export function isValidStateLga(state: string, lga: string): boolean {
  const lgas = getLgasForState(state);
  return lgas.includes(lga);
}
