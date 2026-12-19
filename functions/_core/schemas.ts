import { API_LIMITS, ERROR_MESSAGES } from './config';
import { ApiError } from './errors';

/** Validation of the URL query parameters the read endpoints take; any other parameter is ignored. */

// Strips everything but id characters; never allow `.`, so no id can hold `..` (IDZK trip ids contain `/`).
const sanitizeId = (id: string) => id.replace(/[^a-zA-Z0-9_,:/-]/g, '');

const invalid = () => new ApiError(ERROR_MESSAGES.INVALID_REQUEST_PARAMETERS, 400);

/** A parameter that may be given once at most; repeating it is invalid. */
function single(params: URLSearchParams, key: string): string | null {
    const values = params.getAll(key);
    if (values.length > 1) throw invalid();
    return values[0] ?? null;
}

export interface VehicleDetailQuery {
    vehicleId: string | null;
    tripId: string;
}

/** `tripId` (required, non-empty once sanitized) and an optional `vehicleId`; throws a 400 otherwise. */
export function parseVehicleDetailQuery(params: URLSearchParams): VehicleDetailQuery {
    const vehicleId = single(params, 'vehicleId');
    const rawTripId = single(params, 'tripId');
    const tripId = rawTripId === null ? '' : sanitizeId(rawTripId);
    if (!tripId) throw invalid();
    return { vehicleId: vehicleId ? sanitizeId(vehicleId) : null, tripId };
}

export interface DeparturesQuery {
    stopId: string[];
    perLine?: number;
}

/** Repeatable `stopId` (sanitized, at most `DEPARTURE_STOP_IDS`) and an optional integer `perLine`; throws a 400 otherwise. */
export function parseDeparturesQuery(params: URLSearchParams): DeparturesQuery {
    const stopId = params.getAll('stopId').map(sanitizeId).filter(id => id.length > 0);
    if (stopId.length > API_LIMITS.DEPARTURE_STOP_IDS) throw invalid();
    const rawPerLine = single(params, 'perLine');
    if (rawPerLine === null) return { stopId };
    const perLine = Number(rawPerLine);
    if (!Number.isInteger(perLine) || perLine < 1 || perLine > API_LIMITS.DEPARTURE_PER_LINE_MAX) throw invalid();
    return { stopId, perLine };
}
