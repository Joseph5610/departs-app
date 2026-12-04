import { describe, expect, it } from 'vitest';
import { decodeTripUpdates } from './gtfsRtDecode';

// A minimal protobuf writer for hand-built GTFS-RT messages.
const varint = (value: number | bigint): number[] => {
    let v = BigInt.asUintN(64, BigInt(value));
    const out: number[] = [];
    do {
        const byte = Number(v & 0x7fn);
        v >>= 7n;
        out.push(v > 0n ? byte | 0x80 : byte);
    } while (v > 0n);
    return out;
};
const int = (field: number, value: number) => [...varint(field << 3), ...varint(value)];
const bytes = (field: number, body: number[]) => [...varint((field << 3) | 2), ...varint(body.length), ...body];
const str = (field: number, text: string) => bytes(field, [...new TextEncoder().encode(text)]);

const event = (delay: number) => int(1, delay);
const stopUpdate = (stopId: string, { arrival, departure, skipped }: { arrival?: number; departure?: number; skipped?: boolean }) => [
    ...(arrival !== undefined ? bytes(2, event(arrival)) : []),
    ...(departure !== undefined ? bytes(3, event(departure)) : []),
    ...str(4, stopId),
    ...(skipped ? int(5, 1) : []),
];
const tripUpdate = (tripId: string, body: number[], relationship = 0) => bytes(2, [
    ...str(1, `${tripId}_entity`),
    ...bytes(3, [...bytes(1, [...str(1, tripId), ...int(4, relationship)]), ...body]),
]);
const feed = (...entities: number[][]) => new Uint8Array([...bytes(1, int(3, 1796384378)), ...entities.flat()]);

describe('decodeTripUpdates', () => {
    it('reads the trip delay and each stop delay, departure over arrival', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [
            ...bytes(2, stopUpdate('A', { arrival: 60, departure: 0 })),
            ...bytes(2, stopUpdate('B', { arrival: 120 })),
            ...int(5, 120),
        ])));
        expect(delays.get('t1')).toEqual({ delay: 120, stops: new Map([['A', 0], ['B', 120]]) });
    });

    // IDZK sends 0 for the stops it predicts nothing for; read as on time, a late train looked punctual ahead.
    it('leaves out the zeros that end an update after a delay', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [
            ...bytes(2, stopUpdate('A', { arrival: 840, departure: 840 })),
            ...bytes(2, stopUpdate('B', { arrival: 720, departure: 0 })),
            ...bytes(2, stopUpdate('C', { arrival: 0, departure: 0 })),
            ...int(5, 840),
        ])));
        expect(delays.get('t1')).toEqual({ delay: 840, stops: new Map([['A', 840]]) });
    });

    it('keeps a trip on time at every stop', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [...bytes(2, stopUpdate('A', { departure: 0 })), ...bytes(2, stopUpdate('B', { departure: 0 })), ...int(5, 0)])));
        expect(delays.get('t1')).toEqual({ delay: 0, stops: new Map([['A', 0], ['B', 0]]) });
    });

    it('reads negative delays', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [...bytes(2, stopUpdate('A', { departure: -90 })), ...int(5, -90)])));
        expect(delays.get('t1')).toEqual({ delay: -90, stops: new Map([['A', -90]]) });
    });

    it('falls back to the first stop delay when the update states no trip delay', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [
            ...bytes(2, stopUpdate('A', { departure: 30 })),
            ...bytes(2, stopUpdate('B', { departure: 45 })),
        ])));
        expect(delays.get('t1')?.delay).toBe(30);
    });

    it('leaves skipped stops out', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [...bytes(2, stopUpdate('A', { departure: 30, skipped: true })), ...int(5, 30)])));
        expect(delays.get('t1')).toEqual({ delay: 30 });
    });

    it('marks canceled trips', () => {
        const delays = decodeTripUpdates(feed(tripUpdate('t1', [], 3)));
        expect(delays.get('t1')).toEqual({ delay: null, canceled: true });
    });

    it('skips entities that are not trip updates', () => {
        const vehicle = bytes(2, [...str(1, 'v1'), ...bytes(4, bytes(1, str(1, 't9')))]);
        expect([...decodeTripUpdates(feed(vehicle, tripUpdate('t1', int(5, 0)))).keys()]).toEqual(['t1']);
    });
});
