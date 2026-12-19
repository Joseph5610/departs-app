import { describe, expect, it } from 'vitest';
import { decodeTrack } from './tripTracks';

const stops = ['A', 'B'];
const raw = [3600, [0, 1], [3000, 600], [50_000_000, 10_000], [14_000_000, -20_000]];
const track = { stopIds: ['A', 'B'], lastArrivalSecs: 3600, departureSecs: [3000, 3600], lat: [50, 50.01], lon: [14, 13.98] };

describe('decodeTrack', () => {
    it('reads a track stored as an array or as its JSON string alike', () => {
        expect(decodeTrack(stops, raw)).toEqual(track);
        expect(decodeTrack(stops, JSON.stringify(raw))).toEqual(track);
    });

    it('rejects a string that is not a track', () => {
        expect(decodeTrack(stops, '[3600,[0,1]')).toBeNull();
        expect(decodeTrack(stops, '"x"')).toBeNull();
    });
});
