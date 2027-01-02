import type { Env } from '../_core/types';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { noAlerts, type CityUseCases } from '../_domain/useCases';
import { DpmpVehicleSource } from '../_domain/dpmp/vehicles/DpmpVehicleSource';
import { getDpmpCsvFeed } from '../_feeds/dpmp/dpmpCsvFeed';
import { config } from './presov';

export const create: (env: Env) => CityUseCases = (env) => gtfsUseCases(config, {
    vehicleSource: new DpmpVehicleSource(config, env.DPMP_REALTIME_URL),
    alerts: noAlerts,
    debugFeed: {
        getRawFeed: async (_ctx, type) => (type === 'alerts' ? [] : getDpmpCsvFeed(config, env.DPMP_REALTIME_URL)),
    },
});
