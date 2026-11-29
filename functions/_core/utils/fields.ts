import type { AppVehicleState } from '../types';
/**
 * Typed reads over an object zod has only shape-checked (or not checked at all), for upstream lists
 * too large to validate field by field within a request's CPU budget (Golemio's fleet, Portabo's
 * traffic): the envelope is checked and every field is read defensively here instead.
 */

export type Fields = Record<string, unknown>;

export const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
export const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
export const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
export const strOrNum = (v: unknown): string | number | undefined => (typeof v === 'string' || typeof v === 'number' ? v : undefined);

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
