import { describe, expect, it } from 'vitest';
import { mergeTrafficReports, toReport, type DukVehicleReport } from './dukTrafficFeed';

const NOW = Date.parse('2026-11-26T20:40:00Z');
const HOLD = 120_000;

const report = (vehicleId: string, secondsAgo: number | null, latitude = 50.66): DukVehicleReport => ({
    vehicleId, lineNumber: '592452', tripNumber: 12, trainNumber: null, lineName: '452', delay: 0,
    latitude, longitude: 14.04, bearing: null, stationNode: null, stationArrivalMs: null, stationDepartureMs: null,
    finalNode: null, state: null, isLowFloor: null, isAirConditioned: null, feedTripId: null,
    timestamp: secondsAgo === null ? null : new Date(NOW - secondsAgo * 1000).toISOString(),
});

describe('mergeTrafficReports', () => {
    it('takes a vehicle listed again from the new read', () => {
        const merged = mergeTrafficReports([report('1', 30, 50.1)], [report('1', 5, 50.2)], NOW, HOLD);
        expect(merged).toHaveLength(1);
        expect(merged[0]!.latitude).toBe(50.2);
    });

    // Portabo alternates its whole fleet with a part of it.
    it('keeps a vehicle a partial read leaves out while its last report is recent', () => {
        const merged = mergeTrafficReports([report('1', 5), report('2', 30)], [report('1', 2)], NOW, HOLD);
        expect(merged.map(r => r.vehicleId)).toEqual(['1', '2']);
    });

    it('drops a missing vehicle once its last report is older than the hold', () => {
        expect(mergeTrafficReports([report('2', 121)], [], NOW, HOLD)).toEqual([]);
    });

    it('drops a missing vehicle that never said when it reported', () => {
        expect(mergeTrafficReports([report('2', null)], [], NOW, HOLD)).toEqual([]);
    });
});

describe('toReport', () => {
    const raw = (fields: Record<string, unknown>) => ({ ID: 20629, Latitude: 50.5, Longitude: 13.6, CISLineID: 0, ...fields });

    it('reads a bus by its CIS line and spoj', () => {
        expect(toReport(raw({ CISLineID: 582802, LineID: 802, RouteID: 105, qride_linename: '802', qride_tripID: 'CIST-582802-1-105' })))
            .toMatchObject({ lineNumber: '582802', tripNumber: 105, trainNumber: null, lineName: '802' });
    });

    it('reads a train number from the feed trip reference', () => {
        expect(toReport(raw({ LineID: 901, RouteID: 1073, qride_linename: 'U1', qride_tripID: 'Os-6842-1073' })))
            .toMatchObject({ lineNumber: null, trainNumber: 6842, lineName: 'U1' });
    });

    // Portabo sends trains without qride fields since 13 Dec 2026.
    it('takes a train number from RouteID and its U line from LineID when the feed names neither', () => {
        expect(toReport(raw({ LineID: 901, RouteID: 6842, qride_linename: null, qride_tripID: null })))
            .toMatchObject({ trainNumber: 6842, lineName: 'U1' });
    });

    it('names a train outside the U lines by its number', () => {
        expect(toReport(raw({ LineID: 955, RouteID: 675, qride_linename: null, qride_tripID: null })))
            .toMatchObject({ trainNumber: 675, lineName: '675' });
    });
});
