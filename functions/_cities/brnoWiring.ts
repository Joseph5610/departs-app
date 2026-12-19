import type { Env } from '../_core/types';
import type { CityUseCases } from '../_domain/useCases';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { GtfsRtVehicleSource } from '../_domain/gtfs/vehicles/GtfsRtVehicleSource';
import { KordisVehicleMapping } from '../_domain/kordis/index/KordisVehicleMapping';
import { createKordisAlertsMapper } from '../_domain/kordis/alerts/kordisAlertsMapper';
import { KordisAlertsService } from '../_domain/kordis/alerts/KordisAlertsService';
import { AlertsService } from '../_domain/gtfs/alerts/AlertsService';
import { config } from './brno';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = () => gtfsUseCases(config, {
    vehicleSource: new GtfsRtVehicleSource(config, new KordisVehicleMapping()),
    alerts: new KordisAlertsService(new AlertsService(config, createKordisAlertsMapper()), config.timezone),
});
