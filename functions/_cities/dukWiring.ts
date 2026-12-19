import type { Env } from '../_core/types';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { noAlerts, type CityUseCases } from '../_domain/useCases';
import { dukKnownStops, DukVehicleSource } from '../_domain/duk/vehicles/DukVehicleSource';
import { LiveOnlyFallbackDetail } from '../_domain/gtfs/vehicles/liveOnlyDetail';
import { DukDeparturesService } from '../_domain/duk/departures/DukDeparturesService';
import { getDukTrafficFeed } from '../_feeds/duk/dukTrafficFeed';
import { config } from './duk';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = () => gtfsUseCases(config, {
    vehicleSource: new DukVehicleSource(config),
    departures: (vehicles) => new DukDeparturesService(config, vehicles),
    detail: (timetable, vehicles) => new LiveOnlyFallbackDetail(timetable, vehicles, config.timezone, dukKnownStops(config)),
    alerts: noAlerts,
    debugFeed: {
        getRawFeed: async (_ctx, type) => (type === 'alerts' ? [] : getDukTrafficFeed(config)),
    },
});
