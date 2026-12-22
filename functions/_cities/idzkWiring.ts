import type { Env } from '../_core/types';
import type { CityUseCases } from '../_domain/useCases';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { createGtfsAlertsMapper } from '../_domain/gtfs/alerts/alertsMapper';
import { AlertsService } from '../_domain/gtfs/alerts/AlertsService';
import { IdzkAlertsService } from '../_domain/idzk/alerts/IdzkAlertsService';
import { config } from './idzk';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = () => gtfsUseCases(config, {
    alerts: new IdzkAlertsService(new AlertsService(config, createGtfsAlertsMapper()), config.timezone),
});
