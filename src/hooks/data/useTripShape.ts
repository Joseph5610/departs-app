import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useCityConfig } from './useCities';
import { apiFetch } from '@/lib/apiClient';
import { bucketOf } from '@shared/buckets';
import { createTimetablePersister } from '@/lib/deviceCache';
import { QUERY_TIMING_MS, TRIP_SHAPES_CONFIG } from '@/config/data';
import { staticDataUrl } from '@shared/staticData';
import { useDataBuild } from './useDataBuild';
import type { TripShape } from '@/domain/routes';
import { queryKeys } from '@/lib/queryKeys';

/** A trip's route line, with each point's distance along it where the network publishes one (Prague). */

const tripShapeBucketSchema = z.record(z.string(), z.string());
const shapePointSchema = z.union([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number(), z.number()])]);
const shapeSegmentsSchema = z.array(z.array(shapePointSchema));
/** Each shape is validated when selected, so a bucket is checked only for its shape. */
const shapeBucketSchema = z.record(z.string(), z.unknown());

const tripShapeIdsPersister = createTimetablePersister((data) => tripShapeBucketSchema.parse(data));
const shapeBucketPersister = createTimetablePersister((data) => shapeBucketSchema.parse(data));

export interface TripShapeResult {
    /** Null for other cities, or when the trip has no shape. */
    shape: TripShape | null;
    /** Still reading the shape, so an absent one does not mean the trip has none. */
    isLoading: boolean;
}

/**
 * The precise route geometry of a trip, read straight from the static data CDN for cities with
 * `hasTripShapes`: its shape id from `trip_shape_buckets/`, then its segments from `shape_buckets/`,
 * flattened into one line.
 * Both buckets are kept on the device for a few hours.
 */
export function useTripShape(tripId: string | null | undefined): TripShapeResult {
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const cityConfig = useCityConfig();
    const hasTripShapes = Boolean(cityConfig.hasTripShapes);
    const build = useDataBuild(selectedCity, hasTripShapes);

    const tripBucket = tripId ? bucketOf(tripId, TRIP_SHAPES_CONFIG.TRIP_BUCKET_COUNT) : undefined;
    const selectShapeId = useCallback((bucket: Record<string, string>) => (tripId ? bucket[tripId] ?? null : null), [tripId]);

    const { data: shapeId, isLoading: isLoadingId } = useQuery({
        queryKey: queryKeys.tripShapeIds(selectedCity, build, tripBucket),
        queryFn: async ({ signal }) => tripShapeBucketSchema.parse(await apiFetch<unknown>(staticDataUrl(selectedCity, build ?? null, `trip_shape_buckets/${tripBucket}.json`), { signal })),
        enabled: hasTripShapes && !!tripBucket && build !== undefined,
        select: selectShapeId,
        staleTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        gcTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        persister: tripShapeIdsPersister,
    });

    const shapeBucket = shapeId ? bucketOf(shapeId, TRIP_SHAPES_CONFIG.SHAPE_BUCKET_COUNT) : undefined;
    const selectShape = useCallback((bucket: Record<string, unknown>): TripShape | null => {
        const segments = shapeId ? shapeSegmentsSchema.safeParse(bucket[shapeId]) : null;
        if (!segments?.success) return null;
        const points = segments.data.flat();
        if (points.length < 2) return null;
        return {
            coordinates: points.map(p => [p[0], p[1]]),
            distances: points.every((p): p is [number, number, number] => p.length === 3) ? points.map(p => p[2]) : null,
        };
    }, [shapeId]);

    const { data: shape, isLoading: isLoadingShape } = useQuery({
        queryKey: queryKeys.tripShapeGeometry(selectedCity, build, shapeBucket),
        queryFn: ({ signal }) => apiFetch<Record<string, unknown>>(staticDataUrl(selectedCity, build ?? null, `shape_buckets/${shapeBucket}.json`), { signal }),
        enabled: hasTripShapes && !!shapeBucket && build !== undefined,
        select: selectShape,
        staleTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        gcTime: QUERY_TIMING_MS.TRIP_SHAPES_GC,
        persister: shapeBucketPersister,
    });

    if (!hasTripShapes) return { shape: null, isLoading: false };
    return { shape: shape ?? null, isLoading: isLoadingId || isLoadingShape };
}
