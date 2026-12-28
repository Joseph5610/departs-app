import { decodePolyline } from '@/lib/polyline';
import { SHAPE_FORMAT } from '@/config/data';
import type { TripShape } from './layer';

/** A shape in `shape_buckets/` (departs-data `ShapeBucketFile`): its line as an encoded polyline, and its points' distances where the network publishes them. */
type PackedShape = [string] | [string, string];

/** The format before `PackedShape`: segments of `[lon, lat, distance?]`. Read until every network is published in the new one. */
type OldShape = [number, number, number?][][];

const isPacked = (shape: PackedShape | OldShape): shape is PackedShape => typeof shape[0] === 'string';

function unpackShape([line, distances]: PackedShape): TripShape {
    return {
        coordinates: decodePolyline(line, 2, SHAPE_FORMAT.COORD_DECIMALS).map(([lon, lat]) => [lon, lat]),
        distances: distances === undefined ? null : decodePolyline(distances, 1, SHAPE_FORMAT.DIST_DECIMALS).map(([distance]) => distance),
    };
}

function flattenShape(segments: OldShape): TripShape {
    const points = segments.flat();
    const distances = points.flatMap(([, , distance]) => (distance === undefined ? [] : [distance]));
    return { coordinates: points.map(([lon, lat]) => [lon, lat]), distances: distances.length === points.length ? distances : null };
}

/** The trip's line as a shape bucket stores it; null when it lists none, or one too short to draw. */
export function readTripShape(stored: unknown): TripShape | null {
    if (!Array.isArray(stored)) return null;
    const data = stored as PackedShape | OldShape;
    const shape = isPacked(data) ? unpackShape(data) : flattenShape(data);
    return shape.coordinates.length < 2 ? null : shape;
}
