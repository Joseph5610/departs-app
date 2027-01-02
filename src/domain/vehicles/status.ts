import { hasLiveDelay } from '@shared/rides';

/** Why the vehicle panel warns about a trip; each names its `map.vehicleDetails.*` texts. */
export type VehicleNotice = 'canceled' | 'staticFallback' | 'staticFallbackDelayed' | 'beforeTrackDelayed' | 'previousTrip' | 'offTrack';

/**
 * The warning a trip's state calls for, or null; a timetable-only trip warns saying whether its times carry
 * the feed's TripUpdate. An ended trip warns only that it was canceled, as the ended notice replaces the rest.
 */
export const vehicleNotice = (state: string | undefined, isStaticFallback: boolean, hasEnded: boolean, hasTripUpdate = false): VehicleNotice | null => {
    if (hasEnded) return state === 'canceled' ? 'canceled' : null;
    const isFlagged = state === 'canceled' || state === 'before_track' || state === 'before_track_delayed' || state === 'off_track';
    if (!isFlagged && !isStaticFallback) return null;
    if (state === 'canceled') return 'canceled';
    if (isStaticFallback) return hasTripUpdate ? 'staticFallbackDelayed' : 'staticFallback';
    if (state === 'before_track_delayed') return 'beforeTrackDelayed';
    if (state === 'before_track') return 'previousTrip';
    return 'offTrack';
};

/** Where a vehicle's delay comes from, as the detail presents it. */
export type DelaySource = 'live' | 'estimated' | 'standard';

/**
 * `live` from the city's push channel, `estimated` from the timetable and position (the app's own estimate,
 * or the backend's while the push channel has sent nothing), `standard` as the network's feed reports it.
 */
export const delaySourceOf = (vehicle: { is_enriched?: boolean; is_delay_estimated?: boolean; joined?: { carriesLive: boolean } }, hasPushChannel: boolean): DelaySource => {
    if (vehicle.is_enriched) return 'live';
    if (vehicle.is_delay_estimated || (hasPushChannel && !vehicle.joined?.carriesLive)) return 'estimated';
    return 'standard';
};

/** The delay live data reports, or null for a timetable-only trip (a static fallback without the feed's TripUpdate). */
export const liveDelayOf = (vehicle: { is_static_fallback?: boolean; has_trip_update?: true; delay?: number | null }): number | null =>
    hasLiveDelay(vehicle) && typeof vehicle.delay === 'number' ? vehicle.delay : null;
