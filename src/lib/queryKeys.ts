/**
 * Every React Query key in one place, so a reader of the cache (e.g. a share reading the board's departures)
 * cannot drift from the query that writes it. Persisted queries keep their strings: changing one drops the device cache.
 */
export const queryKeys = {
    dataBuild: (dataset: string) => ['data-build', dataset] as const,
    coverage: (city: string) => ['coverage', city] as const,
    stops: (city: string, version: number | string) => ['stops', city, version] as const,
    routeMetadata: (city: string) => ['route-metadata', city] as const,
    vehicleMetadata: (city: string) => ['vehicle-metadata', city] as const,
    pointsOfSale: (city: string) => ['pointsOfSale', city] as const,
    metroExits: (city: string) => ['metro-exits', city] as const,
    vehicles: (city: string, regions: string, bounds: string | null) => ['vehicles', city, regions, bounds] as const,
    vehicleDetail: (city: string, vehicleId: string | null, tripId: string | null, fleetUpdatedAt: number) => ['vehicle-detail', city, vehicleId, tripId, fleetUpdatedAt] as const,
    departures: (city: string, stopId: string | null) => ['departures', city, stopId] as const,
    boardDepartures: (city: string, stopId: string) => ['departures', 'board', city, stopId] as const,
    /** Sorted, so reordering favourites does not refetch. */
    favoriteDepartures: (city: string, stopIds: string[]) => ['departures', 'bulk', city, [...stopIds].sort().join(',')] as const,
    alerts: (city: string) => ['alerts', city] as const,
    infotexts: (city: string) => ['infotexts', city] as const,
    geocoding: (url: string | null) => ['geocoding', url] as const,
    stopTimeSlice: (city: string, build: string | undefined, hour: string) => ['stop-time-slice', city, build, hour] as const,
    tripShapeIds: (city: string, build: string | undefined, bucket: string | undefined) => ['trip-shape-ids', city, build, bucket] as const,
    networkLines: (city: string) => ['network-lines', city] as const,
    indoorIndex: () => ['indoor-index'] as const,
    platformsIndex: () => ['platforms-index'] as const,
    platforms: (city: string, version: string | undefined) => ['platforms', city, version] as const,
    indoorPlan: (station: string | null, version: string | undefined) => ['indoor-plan', station, version] as const,
    tripShapeGeometry: (city: string, build: string | undefined, bucket: string | undefined) => ['trip-shape-geometry', city, build, bucket] as const,
};
