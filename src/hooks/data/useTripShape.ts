import '@/lib/zodConfig';
import { z } from 'zod/mini';
import { useCallback } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useCityConfig } from './useCities';
import { bucketOf } from '@shared/buckets';
import { createTimetablePersister } from '@/lib/deviceCache';
import { QUERY_TIMING_MS, TRIP_SHAPES_CONFIG } from '@/config/data';
import { fetchBuildFile } from '@/lib/dataBuild';
import { useDataBuild } from './useDataBuild';
import { readTripShape, type TripShape } from '@/domain/routes';
import { queryKeys } from '@/lib/queryKeys';

const tripShapeBucketSchema = z.record(z.string(), z.string());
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
 * The precise route geometry of a trip of `city`, read straight from the static data CDN for cities with
 * `hasTripShapes`: its shape id from `trip_shape_buckets/`, then its line from `shape_buckets/`.
 * Both buckets are kept on the device for a few hours.
 */
export function useTripShape(city: string, tripId: string | null | undefined): TripShapeResult {
    const cityConfig = useCityConfig(city);
    const hasTripShapes = Boolean(cityConfig.hasTripShapes);
    const build = useDataBuild(city, hasTripShapes);

    const tripBucket = tripId ? bucketOf(tripId, TRIP_SHAPES_CONFIG.TRIP_BUCKET_COUNT) : undefined;
    const selectShapeId = useCallback((bucket: Record<string, string>) => (tripId ? bucket[tripId] ?? null : null), [tripId]);

    const { data: shapeId, isLoading: isLoadingId } = useQuery({
        queryKey: queryKeys.tripShapeIds(city, build, tripBucket),
        queryFn: build === undefined ? skipToken : async ({ client, signal }) => tripShapeBucketSchema.parse(await fetchBuildFile<unknown>(client, city, build, `trip_shape_buckets/${tripBucket}.json`, signal)),
        enabled: hasTripShapes && !!tripBucket,
        select: selectShapeId,
        staleTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        gcTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        persister: tripShapeIdsPersister,
    });

    const shapeBucket = shapeId ? bucketOf(shapeId, TRIP_SHAPES_CONFIG.SHAPE_BUCKET_COUNT) : undefined;
    const selectShape = useCallback((bucket: Record<string, unknown>) => (shapeId ? readTripShape(bucket[shapeId]) : null), [shapeId]);

    const { data: shape, isLoading: isLoadingShape } = useQuery({
        queryKey: queryKeys.tripShapeGeometry(city, build, shapeBucket),
        queryFn: build === undefined ? skipToken : ({ client, signal }) => fetchBuildFile<Record<string, unknown>>(client, city, build, `shape_buckets/${shapeBucket}.json`, signal),
        enabled: hasTripShapes && !!shapeBucket,
        select: selectShape,
        staleTime: QUERY_TIMING_MS.TRIP_SHAPES_STALE,
        gcTime: QUERY_TIMING_MS.TRIP_SHAPES_GC,
        persister: shapeBucketPersister,
    });

    if (!hasTripShapes) return { shape: null, isLoading: false };
    return { shape: shape ?? null, isLoading: isLoadingId || isLoadingShape };
}
