import { LOCATION_PRIVACY } from '@/config/data';
import { distanceMeters } from '@shared/geo';

export const DEG = Math.PI / 180;

/** A real position: present and not the feeds' `[0, 0]` placeholder. */
export const hasPosition = (coords: readonly number[] | null | undefined): coords is [number, number] =>
    !!coords && (coords[0] !== 0 || coords[1] !== 0);

/** `[west, south, east, north]` */
export type Box = [number, number, number, number];

/** Whether two boxes overlap or touch; a position is the box `[lng, lat, lng, lat]`. */
export const boxesOverlap = ([west, south, east, north]: Box, [minLng, minLat, maxLng, maxLat]: Box): boolean =>
    west <= maxLng && east >= minLng && south <= maxLat && north >= minLat;

const SAVED_FACTOR = 10 ** LOCATION_PRIVACY.SAVED_LOCATION_DECIMALS;
/** A coordinate coarsened before it is kept on the device. */
export const coarsenDegrees = (degrees: number): number => Math.round(degrees * SAVED_FACTOR) / SAVED_FACTOR;

/** Great-circle distance in metres between two `[lon, lat]` positions. */
export const calculateDistance = ([lon1, lat1]: [number, number], [lon2, lat2]: [number, number]): number =>
    distanceMeters(lat1, lon1, lat2, lon2);
