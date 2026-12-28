import { describe, expect, it } from 'vitest';
import { decodePolyline } from './polyline';

describe('decodePolyline', () => {
    // The example of Google's format description.
    it('adds each row to the previous one', () => {
        expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 2, 5)).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
    });

    it('reads no rows from an empty line', () => {
        expect(decodePolyline('', 2, 6)).toEqual([]);
    });
});
