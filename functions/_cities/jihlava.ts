import type { CityConfig } from '../_core/cityConfig';
import { CITY_FACTS } from '../../shared/cities';
import type { City } from './types';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { jihlavaKnownStops, JihlavaVehicleSource } from '../_domain/jihlava/vehicles/JihlavaVehicleSource';
import { LiveOnlyFallbackDetail } from '../_domain/gtfs/vehicles/liveOnlyDetail';
import { getJihlavaVehicleFeed } from '../_feeds/jihlava/jihlavaVehicleFeed';
import { getJihlavaClosures } from '../_feeds/jihlava/jihlavaClosuresFeed';
import { JihlavaAlertsService } from '../_domain/jihlava/alerts/JihlavaAlertsService';

const config: CityConfig = {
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
    create: () => gtfsUseCases(config, {
        vehicleSource: new JihlavaVehicleSource(config),
        detail: (timetable, vehicles) => new LiveOnlyFallbackDetail(timetable, vehicles, config.timezone, jihlavaKnownStops(config)),
        alerts: new JihlavaAlertsService(),
        debugFeed: {
            getRawFeed: async (_ctx, type) => (type === 'alerts' ? (await getJihlavaClosures())?.data ?? [] : getJihlavaVehicleFeed(config)),
        },
    }),
};
