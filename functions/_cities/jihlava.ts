import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { noAlerts } from '../_domain/useCases';
import { JihlavaVehicleSource } from '../_domain/jihlava/vehicles/JihlavaVehicleSource';
import { getJihlavaVehicleFeed } from '../_feeds/jihlava/jihlavaVehicleFeed';

const config: CityConfig = {
    ...CITY_FACTS.jihlava,
    feed: {
        realtimeUrl: 'https://gis.jihlava-city.cz/server1/rest/services/verejnost/Ji_MHD_aktualni/MapServer/47/query',
    },
    networkOperator: 'Dopravní podnik města Jihlavy',
};

/**
 * Jihlava (DPMJ): static data built from the national JDF export and the city's stop layer, served like
 * Brno, with live positions from the city's ArcGIS layer, which carries no service alerts.
 */
export const city: City = {
    config,
    create: () => gtfsUseCases(config, {
        vehicleSource: new JihlavaVehicleSource(config),
        alerts: noAlerts,
        debugFeed: {
            getRawFeed: async (_ctx, type) => (type === 'alerts' ? [] : getJihlavaVehicleFeed(config)),
        },
    }),
};
