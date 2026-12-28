import { describe, expect, it } from 'vitest';
import type { GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import type { GtfsDepartureTuple } from '../../../_feeds/gtfs/types';
import { boardConnections, boardPlatforms, boardRowOf } from './boardConnections';

const AT = Date.parse('2026-12-19T19:46:00+01:00');
const DAY = 24 * 60 * 60 * 1000;
const routes: Record<string, GtfsRoute> = { L93: { name: '93', type: 'tram' }, L6: { name: '6', type: 'tram' } };

const row = (tripId: string, ts: number, extras?: NonNullable<GtfsDepartureTuple[6]>): GtfsDepartureTuple =>
    extras ? [tripId, 'L5', 'Nádraží Holešovice', ts, 0, 0, extras] : [tripId, 'L5', 'Nádraží Holešovice', ts, 0, 0];

describe('boardRowOf', () => {
    // A PID trip id runs on several days; the row of the day Golemio shows is the one scheduled nearest.
    it('picks the trip row scheduled closest to the departure, on its own platform', () => {
        const today = row('t1', AT, { continues: ['t2', 'L6', '6', 'Kubánské náměstí', '20:10:00'] });
        const rows = new Map([['U553Z1P', [row('t1', AT - DAY), row('t1', AT - 40 * 60_000), today, row('t1', AT + DAY)]], ['U553Z2P', [row('t1', AT)]]]);
        expect(boardRowOf(rows, 'U553Z1P', 't1', AT + 30_000)).toBe(today);
    });

    it('matches nothing past the window or for another trip', () => {
        const rows = new Map([['U553Z1P', [row('t1', AT - 2 * 60 * 60 * 1000), row('t9', AT)]]]);
        expect(boardRowOf(rows, 'U553Z1P', 't1', AT)).toBeUndefined();
        expect(boardRowOf(rows, 'U553Z1P', undefined, AT)).toBeUndefined();
    });
});

describe('boardConnections', () => {
    it('gives feeders with their hold from the departure and the continuation with its route', () => {
        const r = row('t1', AT, { feeders: [['f1', 'L93', AT - 3 * 60_000, 60, 600]], continues: ['t2', 'L6', '6', 'Kubánské náměstí', '20:10:00'] });
        expect(boardConnections(r, AT, routes)).toEqual({
            connections: [{ line: '93', type: 'tram', route_id: 'L93', trip_id: 'f1', base_hold_s: -120, max_wait_s: 600 }],
            continues_as: { trip_id: 't2', vehicle_id: undefined, route_id: 'L6', line: '6', headsign: 'Kubánské náměstí', departure_time: '20:10:00' },
        });
    });

    it('adds nothing for a row without connections', () => {
        expect(boardConnections(row('t1', AT), AT, routes)).toEqual({});
        expect(boardConnections(undefined, AT, routes)).toEqual({});
    });
});

describe('boardPlatforms', () => {
    it('reads each platform under the station its value names', () => {
        expect(boardPlatforms(['U553-1:U553Z1P,U553Z2P', 'U981Z1P'])).toEqual({
            platformIds: ['U553Z1P', 'U553Z2P', 'U981Z1P'],
            parentOf: new Map([['U553Z1P', 'U553-1'], ['U553Z2P', 'U553-1']]),
        });
    });

    it('reads no more buckets than one request may fetch', () => {
        const values = Array.from({ length: 40 }, (_, i) => `U${i + 1}-1:U${i + 1}Z1P`);
        const { platformIds } = boardPlatforms(values);
        expect(platformIds.length).toBeGreaterThan(0);
        expect(platformIds.length).toBeLessThanOrEqual(8);
    });
});
