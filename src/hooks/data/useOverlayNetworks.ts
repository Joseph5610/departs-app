import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import type { StopModel, VehicleCollection, RouteInfo } from '@/types';
import { useViewportStore } from '@/state/viewportStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { enrichVehicleRouteMetadata, filterVehiclesToView, type NetworkFleet } from '@/domain/vehicles';
import { getOrCreate, memoizeLast } from '@/lib/memoize';
import type { Places } from '@/domain/stops';
import { concatCollections, stopsInCity, tagCity } from '@/domain/cities';
import { buildRouteMetadata, routesQueryOptions, unlistedLineColors } from './useRouteMetadata';
import { useModeColorsOf } from './useNetworkCoverage';
import { networkVehiclesReaderOptions } from './useVehicles';
import { useFleetRegions } from './useFleetRegions';
import { stopsQueryOptions } from './useStops';
import { usePlaces } from './usePlaces';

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

const listFleets = memoizeLast((cities: readonly string[], ...fleets: Array<VehicleCollection | null | undefined>): NetworkFleet[] =>
    cities.flatMap((city, i) => { const vehicles = fleets[i]; return vehicles ? [{ city, vehicles }] : []; }));

/** The other networks' whole fleets the map polls (`useFleetPoll`; this only reads them), branded with their lines. */
export const useOverlayFleets = (): readonly NetworkFleet[] => {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const regions = useFleetRegions();
    const others = useMemo(() => (regions ? regions.split(',').filter(city => city !== selectedCity) : NONE), [regions, selectedCity]);

    const fleets = useQueries({ queries: others.map(city => networkVehiclesReaderOptions(city)) });
    const routes = useQueries({ queries: others.map(city => routesQueryOptions(city)) });
    const modeColors = useModeColorsOf(others);

    return listFleets(others, ...others.map((city, i) => {
        const routeData = routes[i]?.data;
        const metadata = routeData ? buildRouteMetadata(routeData, unlistedLineColors(city, modeColors[i])) : null;
        return pipelineOf(city).brand(fleets[i]?.data ?? null, metadata?.byShortName ?? NO_ROUTES, metadata?.byId);
    }));
};

/** The other networks' vehicles in view, each carrying its `city_slug`, the network it opens in. */
export const useOverlayVehicles = (): VehicleCollection | null => {
    const bounds = useViewportStore(s => s.debouncedBounds);
    const routeFilter = useViewportStore(s => s.routeFilter);
    const routeTypeFilter = usePreferencesStore(s => s.routeTypeFilter);
    // Narrowed exactly as the selected city's own fleet (`useVehicles`): zoomed out, with no bounds, the whole fleet shows.
    return concatVehicles(...useOverlayFleets().map(({ city, vehicles }) => {
        const p = pipelineOf(city);
        return p.tagVehicles(p.view(vehicles, bounds, routeFilter, routeTypeFilter), city);
    }));
};

const NO_MODELS: StopModel[] = [];

/**
 * The stops of the other networks with stops in the map view, each carrying its `city`, with the places they
 * share. They wait for the places, so a shared stop is never drawn twice for a moment. Not `enabled`, it gives only
 * those already loaded; `isLoading` while more are on their way.
 */
export const useOverlayStops = (cities: readonly string[], enabled = true): { networks: StopModel[]; places: Places; isLoading: boolean } => {
    const stops = useQueries({ queries: cities.map(city => ({ ...stopsQueryOptions(city), enabled })) });
    const { places, isPending } = usePlaces(cities.length > 0);
    const networks = presentModels(...cities.map((city, i) => pipelineOf(city).tagStops(stops[i]?.data, city)));
    return { networks: isPending ? NO_MODELS : networks, places, isLoading: isPending || stops.some(query => query.isLoading) };
};
