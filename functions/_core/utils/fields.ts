import type { AppVehicleState } from '../types';
/**
 * Typed reads over upstream feeds: only the envelope is checked (`listOf`), and every field is read
 * defensively here, as validating thousands of items per request costs more CPU than it has.
 */

export type Fields = Record<string, unknown>;

export const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
export const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
export const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
export const strOrNum = (v: unknown): string | number | undefined => (typeof v === 'string' || typeof v === 'number' ? v : undefined);

/** An envelope's list under `key`: empty when it is missing or null, null when the envelope is not an object or the field not a list. */
export function listOf(envelope: unknown, key: string): unknown[] | null {
    if (!isFields(envelope)) return null;
    const list = envelope[key];
    if (list == null) return [];
    return Array.isArray(list) ? list : null;
}

/** A GeoJSON Point, read field-by-field; anything else (wrong type, missing coordinate) is null. */
export function readPoint(v: unknown): { type: 'Point'; coordinates: [number, number] } | null {
    if (!isFields(v) || v.type !== 'Point' || !Array.isArray(v.coordinates) || v.coordinates.length !== 2) return null;
    const [lon, lat]: unknown[] = v.coordinates;
    return typeof lon === 'number' && typeof lat === 'number' ? { type: 'Point', coordinates: [lon, lat] } : null;
}

const VEHICLE_STATES = ['at_stop', 'before_track', 'before_track_delayed', 'canceled', 'off_track', 'on_track', 'unknown'] as const satisfies readonly AppVehicleState[];

/** A feed's position state, or `unknown` for anything the app does not know. */
export const vehicleState = (v: unknown): AppVehicleState => VEHICLE_STATES.find(state => state === v) ?? 'unknown';

/** GeoJSON coordinates of a point or a line: numbers, or pairs of numbers. */
export const isCoordinates = (v: unknown): v is number[] | number[][] =>
    Array.isArray(v) && (v.every(c => typeof c === 'number') || v.every(c => Array.isArray(c) && c.every(n => typeof n === 'number')));
