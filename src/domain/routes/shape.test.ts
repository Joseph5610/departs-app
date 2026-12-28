import { describe, expect, it } from 'vitest';
import { readTripShape } from './shape';

const coordinates = [[16.6, 49.2], [16.600123, 49.199877]];

describe('readTripShape', () => {
    // The strings departs-data `scripts/lib/shapes.test.ts` writes: change both together.
    it('decodes the line, and its distances where the network publishes them', () => {
        expect(readTripShape(['_{dt^_w|y|AuFtF'])).toEqual({ coordinates, distances: null });
        expect(readTripShape(['_{dt^_w|y|AuFtF', '?a@'])).toEqual({ coordinates, distances: [0, 0.017] });
    });

    it('joins the segments of a shape in the older format', () => {
        expect(readTripShape([[[16.6, 49.2]], [[16.600123, 49.199877]]])).toEqual({ coordinates, distances: null });
        expect(readTripShape([[[16.6, 49.2, 0], [16.600123, 49.199877, 0.017]]])).toEqual({ coordinates, distances: [0, 0.017] });
    });

    it('has no line for a trip without a shape, or with a single point', () => {
        expect(readTripShape(undefined)).toBeNull();
        expect(readTripShape(['_{dt^_w|y|A'])).toBeNull();
    });
});
