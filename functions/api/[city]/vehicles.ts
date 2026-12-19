import { Env } from "../../_core/types";
import { withCityResponseRoute } from "../../_cities/route";
import { CACHE_TTL } from "../../_core/config";
import { createJsonBodyResponse } from "../../_core/apiUtils";

// An offline answer must not be held by the edge: every client polls this one URL per city.
const ttl = (offline: boolean) => (offline ? 0 : CACHE_TTL.VEHICLES);

export const onRequest: PagesFunction<Env> = withCityResponseRoute(async (city, context) => {
    const { body, offline } = await city.vehicles.getVehiclesBody(context);
    return createJsonBodyResponse(body, ttl(offline));
});
