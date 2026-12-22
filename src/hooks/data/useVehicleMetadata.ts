import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { QUERY_TIMING_MS } from '@/config/data';
import { memoizeLast } from '@/lib/memoize';
import { buildFileQuery, type BuildCopy } from '@/lib/dataBuild';
import { useCityConfig } from './useCities';
import type { FleetLookup } from '@/types';
import { fleetLookup, fleetRanges, type FleetRange } from '@/domain/vehicles';
import { queryKeys } from '@/lib/queryKeys';

/** The register groups contiguous vehicle-number ranges under the operator that runs them. */
const fleetFileSchema = z.record(z.string(), z.array(z.object({
    min: z.number(),
    max: z.number(),
    vehicle_type: z.string(),
    is_air_conditioned: z.optional(z.boolean()),
    is_wheelchair_accessible: z.optional(z.boolean()),
})));

const fleetQuery = buildFileQuery({
    queryKey: queryKeys.vehicleMetadata,
    load: read => read('vehicles.json'),
    parse: data => fleetFileSchema.parse(data),
    checkMs: QUERY_TIMING_MS.STATIC_METADATA_STALE,
    gcTime: QUERY_TIMING_MS.STATIC_METADATA_GC,
    onDevice: true,
});

/** Ranges sorted once per loaded register. */
const buildRanges = memoizeLast(fleetRanges);
const selectRanges = (copy: BuildCopy<z.infer<typeof fleetFileSchema>>): FleetRange[] => buildRanges(copy.file);

/** One lookup per loaded register, so memoized consumers see a stable function. */
const buildLookup = memoizeLast(fleetLookup);

const NO_RANGES: FleetRange[] = [];

/**
 * Operator, model and equipment by vehicle id, from the city's fleet register on the static data CDN.
 * Undefined for a city without a register.
 */
export function useFleetLookup(): FleetLookup | undefined {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const hasRegister = useCityConfig().hasFleetRegister;

    const { data: ranges } = useQuery({ ...fleetQuery(selectedCity), enabled: !!selectedCity && !!hasRegister, select: selectRanges });

    return hasRegister ? buildLookup(ranges ?? NO_RANGES) : undefined;
}
