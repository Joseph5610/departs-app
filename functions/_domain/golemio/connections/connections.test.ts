import { describe, expect, it } from 'vitest';
import type { AppVehicleDetail } from '../../../_core/types';
import type { LiveConnections } from '../../../_feeds/golemio/connections';
import { attachTripConnections } from './connections';

const detail = (): AppVehicleDetail => ({
    gtfs_trip_id: '97_1981_260810',
    route_short_name: '97',
    route_type: 'tram',
    bearing: null,
    delay: null,
    is_static_fallback: false,
    stop_times: {
        features: [
            { type: 'Feature', properties: { stop_id: 'U997Z4P', stop_name: 'Lazarská', stop_sequence: 26, arrival_time: '00:23:00', departure_time: '00:30:00' } },
            { type: 'Feature', properties: { stop_id: 'U31Z4P', stop_name: 'Bílá Hora', stop_sequence: 47, arrival_time: '01:03:00', departure_time: '01:03:00' } },
        ],
    },
});

const file: LiveConnections = {
    days: ['20261218', '20261219'],
    trips: {
        '97_1981_260810': {
            d: 0b01,
            out: { '26': [['94_2523_261019', '94', 'tram', 'Lehovec', '24:30:00', 0, 600, 0b01]] },
            continues: ['97_2000_260810', '97', 'tram', 'Divoká Šárka', '25:05:00'],
        },
    },
};

const clock = { date: '20261219', previousDate: '20261218', secs: 40 * 60, mins: 40 };

describe('attachTripConnections', () => {
    it('gives onward connections and the continuation as times of the day, like the stop times', () => {
        const d = detail();
        attachTripConnections(d, file, clock);
        const [lazarska, last] = d.stop_times!.features;
        expect(lazarska.properties.connections).toMatchObject([{ trip_id: '94_2523_261019', departure_time: '00:30:00' }]);
        expect(last.properties.continues_as).toMatchObject({ trip_id: '97_2000_260810', departure_time: '01:05:00' });
    });
});
