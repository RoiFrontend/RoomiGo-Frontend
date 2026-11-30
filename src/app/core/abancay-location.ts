export interface Coordinates {
  latitude: number;
  longitude: number;
}

export const ABANCAY_CENTER: Coordinates = { latitude: -13.6339, longitude: -72.8814 };

// Map starting points only. Publication coordinates come from the GPS or a pin chosen by the owner.
const ZONE_CENTERS: Record<string, [number, number]> = {
  Tamburco: [-13.6150, -72.8700],
  Patibamba: [-13.6280, -72.8750],
  'Americas/Fonavi': [-13.6399, -72.8875],
  'Condebamba/Aymas': [-13.6253, -72.8778],
  'Seguro/Illanya': [-13.6473, -72.8929],
  'Victor Acosta/Bosque': [-13.6275, -72.8905],
  'Senati/Guillermo Diaz': [-13.6420, -72.8784],
  'Vallecito/Circunvalacion': [-13.6245, -72.8850],
  'Malvinas/San Martin': [-13.6420, -72.8840],
  'Olivo/Seoane': [-13.6292, -72.8836],
  'Villa Ampay/4 de Noviembre': [-13.6203, -72.8844]
};

export function zoneCenter(zone?: string | null): Coordinates {
  const center = zone ? ZONE_CENTERS[zone] : undefined;
  return center ? { latitude: center[0], longitude: center[1] } : ABANCAY_CENTER;
}

export function coordinatesOf(source?: { latitude?: number | null; longitude?: number | null } | null): Coordinates | null {
  const { latitude, longitude } = source ?? {};
  return typeof latitude === 'number' && typeof longitude === 'number' &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
