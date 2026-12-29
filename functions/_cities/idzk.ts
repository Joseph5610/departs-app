import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';

export const config: CityConfig = {
    ...CITY_FACTS.idzk,
    networkOperator: CITY_FACTS.idzk.networkLabel,
    fleetFields: ['route_id'],
    feed: {
        realtimeUrl: 'https://datahub.idzk.cz/gtfs-rt/vehicle_positions.pb',
        alertsUrl: 'https://datahub.idzk.cz/gtfs-rt/alerts.pb',
        tripUpdatesUrl: 'https://datahub.idzk.cz/gtfs-rt/trip_updates.pb',
    },
};

/**
 * Zlínský kraj (IDZK): the plain GTFS stack. Its GTFS-RT reports the static feed's own trip ids, with
 * delays in TripUpdates and alerts each published as a feed of their own; exclusions the alerts leave out
 * come from its RSS.
 */
export const city: City = {
    config,
    load: () => import('./idzkWiring').then(m => m.create),
};
