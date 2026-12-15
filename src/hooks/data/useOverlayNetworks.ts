import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import type { StopModel, VehicleCollection, RouteInfo } from '@/types';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { enrichVehicleRouteMetadata, filterVehiclesToView, fleetOf } from '@/domain/vehicles';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import { concatCollections, stopsInCity, tagCity } from '@/domain/cities';
import { buildRouteMetadata, routesQueryOptions, unlistedLineColors } from './useRouteMetadata';
import { useModeColorsOf } from './useNetworkCoverage';
import { networkVehiclesReaderOptions } from './useVehicles';
import { useFleetRegions } from './useFleetRegions';
import { stopsQueryOptions } from './useStops';

const NO_ROUTES = new Map<string, RouteInfo>();
const NONE: readonly string[] = [];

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
 * The vehicles in view of the networks sharing the selected city's ground, wherever they run, each carrying
 * its `city_slug` so opening one moves the selection to its network. They come with the selected city's own
 * fleet in its one poll (`useVehicles` polls it; this only reads it).
 */
export const useNeighbourVehicles = (): VehicleCollection | null => {
    const bounds = useViewportStore(s => s.debouncedBounds);
    const routeFilter = useViewportStore(s => s.routeFilter);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const regions = useFleetRegions();
    const neighbours = useMemo(() => (regions ? regions.split(',').filter(city => city !== selectedCity) : NONE), [regions, selectedCity]);

    const { data: fleets } = useQuery({ ...networkVehiclesReaderOptions(selectedCity, regions), enabled: !!regions });
    const routes = useQueries({ queries: neighbours.map(city => routesQueryOptions(city)) });
    const modeColors = useModeColorsOf(neighbours);

    // No bounds zoomed out too far for vehicles: none is shown, as for the selected city's own.
    return concatVehicles(...neighbours.map((city, i) => {
        if (!bounds) return null;
        const p = pipelineOf(city);
        const routeData = routes[i]?.data;
        const metadata = routeData ? buildRouteMetadata(routeData, unlistedLineColors(city, modeColors[i])) : null;
        const branded = p.brand(fleetOf(fleets, city), metadata?.byShortName ?? NO_ROUTES, metadata?.byId);
        return p.tagVehicles(p.view(branded, bounds, routeFilter, routeTypeFilter), city);
    }));
};

/** The stops of the other networks with stops in the map view, each carrying its `city`. */
export const useOverlayStops = (cities: readonly string[]): StopModel[] => {
    const stops = useQueries({ queries: cities.map(city => stopsQueryOptions(city)) });
    return presentModels(...cities.map((city, i) => pipelineOf(city).tagStops(stops[i]?.data, city)));
};
