import type { Env } from '../_core/types';
import type { CityUseCases } from '../_domain/useCases';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { jihlavaKnownStops, JihlavaVehicleSource } from '../_domain/jihlava/vehicles/JihlavaVehicleSource';
import { LiveOnlyFallbackDetail } from '../_domain/gtfs/vehicles/liveOnlyDetail';
import { getJihlavaVehicleFeed } from '../_feeds/jihlava/jihlavaVehicleFeed';
import { getJihlavaClosures } from '../_feeds/jihlava/jihlavaClosuresFeed';
import { JihlavaAlertsService } from '../_domain/jihlava/alerts/JihlavaAlertsService';
import { config } from './jihlava';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = () => gtfsUseCases(config, {
    vehicleSource: new JihlavaVehicleSource(config),
    detail: (timetable, vehicles) => new LiveOnlyFallbackDetail(timetable, vehicles, config.timezone, jihlavaKnownStops(config)),
    alerts: new JihlavaAlertsService(),
    debugFeed: {
        getRawFeed: async (_ctx, type) => (type === 'alerts' ? (await getJihlavaClosures())?.data ?? [] : getJihlavaVehicleFeed(config)),
    },
});
