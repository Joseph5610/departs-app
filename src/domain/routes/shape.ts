import { decodePolyline } from '@/lib/polyline';
import { SHAPE_FORMAT } from '@/config/data';
import type { TripShape } from './layer';

/** A shape in `shape_buckets/` (departs-data `ShapeBucketFile`): its line as an encoded polyline, and its points' distances where the network publishes them. */
type PackedShape = [string] | [string, string];

function unpackShape([line, distances]: PackedShape): TripShape {
    return {
        coordinates: decodePolyline(line, 2, SHAPE_FORMAT.COORD_DECIMALS).map(([lon, lat]) => [lon, lat]),
        distances: distances === undefined ? null : decodePolyline(distances, 1, SHAPE_FORMAT.DIST_DECIMALS).map(([distance]) => distance),
    };
}

/** The trip's line as a shape bucket stores it; null when it lists none, or one too short to draw. */
export function readTripShape(stored: unknown): TripShape | null {
    if (!Array.isArray(stored)) return null;
    const shape = unpackShape(stored as PackedShape);
    return shape.coordinates.length < 2 ? null : shape;
}
