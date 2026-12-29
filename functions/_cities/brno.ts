import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.brno,
    networkOperator: CITY_FACTS.brno.networkLabel,
    fleetFields: ['origin_timestamp', 'last_stop_id'],
    feed: {
        realtimeUrl: 'https://kordis-jmk.cz/gtfs/gtfsReal.dat',
        hasTripAliases: true
    }
};

/**
 * Brno (IDS JMK): the GTFS stack with KORDIS's own reading of its realtime feed - recycled trip ids,
 * vehicles repeated under several of them, and padded stop ids.
 */
export const city: City = {
    config,
    load: () => import('./brnoWiring').then(m => m.create),
};
