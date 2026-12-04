import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { StopModel, VehicleCollection, RouteInfo } from '@/types';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { enrichVehicleRouteMetadata, filterVehiclesToView } from '@/domain/vehicles';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import { concatCollections, stopsInCity, tagCity } from '@/domain/cities';
import { buildRouteMetadata, routesQueryOptions, unlistedLineColors } from './useRouteMetadata';
import { useModeColorsOf } from './useNetworkCoverage';
import { networkVehiclesQueryOptions } from './useVehicles';
import { stopsQueryOptions } from './useStops';

const NO_ROUTES = new Map<string, RouteInfo>();

/** One network's pipeline, memoized per network so two networks in view do not evict each other's results. */
const createPipeline = () => ({
    brand: memoizeLast(enrichVehicleRouteMetadata),
    view: memoizeLast(filterVehiclesToView),
    tagVehicles: memoizeLast(tagCity<VehicleCollection>),
    tagStops: memoizeLast(stopsInCity),
});
const pipelines = new Map<string, ReturnType<typeof createPipeline>>();
const pipelineOf = (city: string) => getOrCreate(pipelines, city, createPipeline);

const concatVehicles = memoizeLast(concatCollections<VehicleCollection>);
const presentModels = memoizeLast((...models: Array<StopModel | null>): StopModel[] => models.filter((m): m is StopModel => !!m));

/**
 * The vehicles in view and the stops of the other networks that run where the map is, each vehicle
 * carrying its `city_slug` and each stop its `city`, so opening one moves the selection to its network.
 */
export const useOverlayNetworks = (cities: readonly string[]) => {
    const bounds = useViewportStore(s => s.debouncedBounds);
    const routeFilter = useViewportStore(s => s.routeFilter);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const refreshMs = usePreferencesStore(s => s.refreshIntervalS) * 1000;

    // No bounds zoomed out too far for vehicles: their fleets are not polled, while their stops still show.
    const vehicles = useQueries({ queries: cities.map(city => ({ ...networkVehiclesQueryOptions(city, refreshMs), enabled: !!bounds })) });
    const stops = useQueries({ queries: cities.map(city => stopsQueryOptions(city)) });
    const routes = useQueries({ queries: cities.map(city => routesQueryOptions(city)) });
    const modeColors = useModeColorsOf(cities);

    const perNetwork = cities.map((city, i) => {
        const p = pipelineOf(city);
        const routeData = routes[i]?.data;
        const metadata = routeData ? buildRouteMetadata(routeData, unlistedLineColors(city, modeColors[i])) : null;
        const branded = p.brand(vehicles[i]?.data, metadata?.byShortName ?? NO_ROUTES, metadata?.byId);
        return {
            vehicles: p.tagVehicles(p.view(branded, bounds, routeFilter, routeTypeFilter), city),
            stops: p.tagStops(stops[i]?.data, city),
        };
    });

    const allVehicles = concatVehicles(...perNetwork.map(n => n.vehicles));
    const networks = presentModels(...perNetwork.map(n => n.stops));

    return useMemo(() => ({ vehicles: allVehicles, networks }), [allVehicles, networks]);
};
