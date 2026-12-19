import { describe, expect, it } from 'vitest';
import { parseDeparturesQuery, parseVehicleDetailQuery } from './schemas';

const q = (s: string) => new URLSearchParams(s);

describe('parseVehicleDetailQuery', () => {
    it('sanitizes the ids and reads an empty vehicle id as none', () => {
        expect(parseVehicleDetailQuery(q('tripId=a/b:c%20d&vehicleId=v..1'))).toEqual({ tripId: 'a/b:cd', vehicleId: 'v1' });
        expect(parseVehicleDetailQuery(q('tripId=t&vehicleId='))).toEqual({ tripId: 't', vehicleId: null });
    });

    it('rejects a missing, empty or repeated trip id and a repeated vehicle id', () => {
        for (const s of ['', 'tripId=..', 'tripId=a&tripId=b', 'tripId=t&vehicleId=a&vehicleId=b']) {
            expect(() => parseVehicleDetailQuery(q(s))).toThrow('Invalid request parameters');
        }
    });
});

describe('parseDeparturesQuery', () => {
    it('collects sanitized stop ids and reads perLine as a number', () => {
        expect(parseDeparturesQuery(q('stopId=U1&stopId=..&stopId=U2&perLine=10'))).toEqual({ stopId: ['U1', 'U2'], perLine: 10 });
        expect(parseDeparturesQuery(q(''))).toEqual({ stopId: [] });
    });

    it('rejects too many stops and a perLine outside 1–10, fractional or repeated', () => {
        const many = Array.from({ length: 51 }, (_, i) => `stopId=s${i}`).join('&');
        for (const s of [many, 'perLine=0', 'perLine=11', 'perLine=2.5', 'perLine=', 'perLine=1&perLine=2']) {
            expect(() => parseDeparturesQuery(q(s))).toThrow('Invalid request parameters');
        }
    });
});
