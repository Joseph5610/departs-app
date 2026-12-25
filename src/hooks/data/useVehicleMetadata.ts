import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { QUERY_TIMING_MS } from '@/config/data';
import { getOrCreate } from '@/lib/memoize';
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

type FleetFile = z.infer<typeof fleetFileSchema>;

/** Ranges sorted once per loaded register. */
const ranges = new WeakMap<FleetFile, FleetRange[]>();
const selectRanges = ({ file }: BuildCopy<FleetFile>): FleetRange[] => getOrCreate(ranges, file, () => fleetRanges(file));

/** One lookup per loaded register, so memoized consumers see a stable function. */
const lookups = new WeakMap<FleetRange[], FleetLookup>();

const NO_RANGES: FleetRange[] = [];

/**
 * Operator, model and equipment by vehicle id, from a city's fleet register on the static data CDN (the selected city's by default).
 * Undefined for a city without a register.
 */
export function useFleetLookup(ofCity?: string): FleetLookup | undefined {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const city = ofCity ?? selectedCity;
    const hasRegister = useCityConfig(city).hasFleetRegister;

    const { data = NO_RANGES } = useQuery({ ...fleetQuery(city), enabled: !!city && !!hasRegister, select: selectRanges });

    return hasRegister ? getOrCreate(lookups, data, () => fleetLookup(data)) : undefined;
}
