import { isFields, type Fields } from '../../../_core/utils/fields';

/** All vehicle positions: only the list is checked here; `mapGolemioVehicles` type-checks every field it reads. */
export interface GolemioVehiclePositionsPayload {
    features?: unknown[] | null;
}

/** The positions envelope, or null when the answer is not an object with a `features` list (or none). */
export function readVehiclePositionsPayload(raw: unknown): GolemioVehiclePositionsPayload | null {
    if (!isFields(raw)) return null;
    const { features } = raw;
    return features == null || Array.isArray(features) ? { features } : null;
}

/**
 * One trip's detail: a bare vehicle-properties object or a FeatureCollection, which `mapGolemioVehicleDetail`
 * reads field by field; only that it is an object is checked.
 */
export type GolemioVehicleDetailPayload = Fields;
