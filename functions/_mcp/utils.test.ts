import { describe, expect, it } from 'vitest';
import type { AppDeparture, AppInfotext } from '../_core/types';
import { fillPlatformCodes, toMcpDeparture, toMcpStopInfotexts } from './utils';

const NOW = Date.parse('2026-10-07T12:00:00Z');

const departure = (overrides: Partial<AppDeparture> = {}): AppDeparture => ({
    timestamp: '2026-10-07T12:05:00.000Z',
    scheduled: '2026-10-07T12:03:00.000Z',
    delay: 120,
    line: '1',
    type: 'tram',
    directionId: '0',
    headsign: 'Ečerova',
    isCanceled: false,
    tripId: 't1',
    ...overrides,
});

describe('toMcpDeparture', () => {
    it('shows times in the city timezone with minutes until departure and delay in minutes', () => {
        expect(toMcpDeparture(departure(), 'Europe/Prague', NOW)).toMatchObject({
            local_time: '14:05',
            scheduled_local_time: '14:03',
            minutes_until: 5,
            delay_seconds: 120,
            delay_minutes: 2,
            platform: null,
            trip_id: 't1',
        });
    });

    it('keeps an unknown delay null, not zero', () => {
        expect(toMcpDeparture(departure({ delay: null }), 'Europe/Prague', NOW)).toMatchObject({ delay_seconds: null, delay_minutes: null });
    });
});

describe('fillPlatformCodes', () => {
    const codes = new Map([['U1146Z2', '2'], ['U1146Z1', '1']]);

    it('names the platform of a departure whose feed sends only its stop id', () => {
        expect(fillPlatformCodes([departure({ stopId: 'U1146Z2' })], codes)[0].platform).toBe('2');
    });

    it('prefers the platform stop over the station a board was asked for', () => {
        expect(fillPlatformCodes([departure({ stopId: 'U1146', platformStopId: 'U1146Z1' })], codes)[0].platform).toBe('1');
    });

    it('keeps a platform the feed sent', () => {
        expect(fillPlatformCodes([departure({ stopId: 'U1146Z2', platform: 'B' })], codes)[0].platform).toBe('B');
    });

    it('leaves a departure of an unknown stop without a platform', () => {
        expect(fillPlatformCodes([departure({ stopId: 'X' })], codes)[0].platform).toBeUndefined();
    });
});

describe('toMcpStopInfotexts', () => {
    const info = (id: string, relatedStopIds: string[]) => ({ id, text: id, relatedStopIds }) as AppInfotext;

    it('keeps the notices naming any platform of a comma-joined stop id', () => {
        const all = [info('a', ['U1Z1P']), info('b', ['U2Z1P']), info('c', ['u1z2p'])];
        expect(toMcpStopInfotexts(all, 'U1Z1P,U1Z2P').map(i => i.id)).toEqual(['a', 'c']);
    });
});
