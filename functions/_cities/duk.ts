import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.duk,
    feed: {
        baseUrl: 'https://tabule.portabo.cz/api/v1-tabule/cis',
    },
    networkOperator: CITY_FACTS.duk.networkName
};

/**
 * Ústecký kraj (DÚK): static data built from the national JDF export and served like Brno, with
 * realtime positions from the Portabo `/cis` traffic feed, which covers both regional (DÚK) and
 * city (MHD) vehicles. The feed carries no service alerts.
 */
export const city: City = {
    config,
    load: () => import('./dukWiring').then(m => m.create),
};
