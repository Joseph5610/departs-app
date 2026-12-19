import { describe, expect, it } from 'vitest';
import { CachedFleet } from './vehicleCache';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
const json = JSON.stringify({ type: 'FeatureCollection', features: [{ properties: { trip_headsign: 'Ústí nad Labem' } }] });

describe('CachedFleet answer', () => {
    it('appends last_updated and status to the stored JSON, multi-byte text included', () => {
        const fleet = new CachedFleet(1, json, '2026-12-19T12:00:00.000Z', undefined);
        expect(JSON.parse(text(fleet.answerBytes('ok')))).toEqual({ ...JSON.parse(json), last_updated: '2026-12-19T12:00:00.000Z', status: 'ok' });
    });

    it('reads the same from bytes as from text, and without last_updated', () => {
        const fromBytes = new CachedFleet(1, new TextEncoder().encode(json), undefined, undefined);
        expect(text(fromBytes.answerBytes('delayed'))).toBe(`${json.slice(0, -1)},"status":"delayed"}`);
        expect(fromBytes.json).toBe(json);
    });

    it('builds a new answer when the status changes', () => {
        const fleet = new CachedFleet(1, json, undefined, undefined);
        const ok = fleet.answerBytes('ok');
        expect(fleet.answerBytes('ok')).toBe(ok);
        expect(text(fleet.answerBytes('stale'))).toContain('"status":"stale"}');
    });
});
