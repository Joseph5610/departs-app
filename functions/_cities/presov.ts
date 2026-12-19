import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.presov,
    networkOperator: 'Dopravný podnik mesta Prešov',
    feed: {
        realtimeUrl: 'https://egov.presov.sk/geodatakatalog/dpmp.csv',
    }
};

/**
 * Prešov (DPMP): static GTFS served like Brno, with realtime positions from DPMP's CSV export
 * instead of a GTFS-RT feed. The export carries no service alerts.
 */
export const city: City = {
    config,
    load: () => import('./presovWiring').then(m => m.create),
};
