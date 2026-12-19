import { Env } from "../../_core/types";
import { withCityRoute } from "../../_cities/route";
import { CACHE_TTL } from "../../_core/config";
import { parseDeparturesQuery } from "../../_core/schemas";
import { capPerLine } from "../../_domain/departures/perLine";

export const onRequest: PagesFunction<Env> = withCityRoute(
    async (city, context) => {
        const { perLine } = parseDeparturesQuery(context.url.searchParams);
        const response = await city.departures.getDepartures(context);
        return perLine ? capPerLine(response, perLine) : response;
    },
    CACHE_TTL.DEPARTURES
);
