import type { Env } from '../_core/types';
import type { CityUseCases } from '../_domain/useCases';
import { VehiclesService } from '../_domain/vehicles/VehiclesService';
import { EdgeFleetSource } from '../_domain/vehicles/EdgeFleetSource';
import { GolemioVehicles } from '../_domain/golemio/vehicles/GolemioVehicles';
import { GolemioVehicleDetailService } from '../_domain/golemio/vehicles/GolemioVehicleDetailService';
import { GolemioDeparturesService } from '../_domain/golemio/departures/GolemioDeparturesService';
import { GolemioAlertsService } from '../_domain/golemio/alerts/GolemioAlertsService';
import { InfotextsService } from '../_domain/golemio/infotexts/InfotextsService';
import { config } from './prague';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = (env) => {
    const network = new GolemioVehicles(env);
    const vehicles = new VehiclesService(config, new EdgeFleetSource('golemio_prague', network));
    const alerts = new GolemioAlertsService(config);
    return {
        vehicles,
        departures: new GolemioDeparturesService(config),
        detail: new GolemioVehicleDetailService(vehicles),
        alerts,
        infotexts: new InfotextsService(),
        debugFeed: {
            getRawFeed: (ctx, type) => (type === 'alerts' ? alerts.getRawFeed(ctx.env) : network.rawPayload()),
        },
    };
};
