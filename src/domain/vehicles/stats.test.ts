import { describe, expect, it } from 'vitest';
import { vehicle } from '@/test/factories';
import { aggregateCityStats } from './stats';

describe('aggregateCityStats', () => {
    // S5 is one line in IDS JMK and another in IDZK.
    it('counts two networks\' lines of one name apart, each with the network it opens in', () => {
        const stats = aggregateCityStats([
            vehicle('a', { route_short_name: 'S5' }),
            vehicle('b', { route_short_name: 'S5' }),
            vehicle('c', { route_short_name: 'S5', city_slug: 'idzk', delay: 900 }),
        ]);

        expect(stats.total_vehicles).toBe(3);
        expect(stats.total_lines).toBe(2);
        expect(stats.busiest_lines.map(l => [l.line, l.count, l.city])).toEqual([['S5', 2, undefined], ['S5', 1, 'idzk']]);
        expect(stats.most_delayed.map(v => [v.gtfs_trip_id, v.city])).toEqual([['c', 'idzk']]);
    });
});
