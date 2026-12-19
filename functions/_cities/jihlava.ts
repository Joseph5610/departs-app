import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.jihlava,
    feed: {
        realtimeUrl: 'https://gis.jihlava-city.cz/server1/rest/services/verejnost/Ji_MHD_aktualni/MapServer/47/query',
    },
    networkOperator: 'Dopravní podnik města Jihlavy',
};

/**
 * Jihlava (DPMJ): static data built from the national JDF export and the city's stop layer, served like
 * Brno, with live positions and closures from the city's ArcGIS layers.
 */
export const city: City = {
    config,
    load: () => import('./jihlavaWiring').then(m => m.create),
};
