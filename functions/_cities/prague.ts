import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.prague,
    networkOperator: CITY_FACTS.prague.networkLabel
};

/**
 * Prague (PID): every endpoint is served from Golemio's API rather than prebuilt GTFS files. Vehicles go
 * through the shared fleet cache and `VehiclesService` like every city's; the rest is Golemio's own.
 */
export const city: City = {
    config,
    load: () => import('./pragueWiring').then(m => m.create),
};
