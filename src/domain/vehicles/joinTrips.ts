import type { JoinedTrip, StopTimeFeature, TripTwin, VehicleDetail } from '@/types';
import { SHARED_GROUND } from '@/config/map';
import { calculateDistance, hasPosition } from '@/lib/geo';
import { CITY_FACTS } from '@shared/cities';
import { hasLiveDelay } from '@shared/rides';
import { DAY_S, timeToSeconds, wrapDaySeconds } from '@shared/time';
import { hasFullTimetable, realZone } from './timeline';

type Descriptor = VehicleDetail['vehicle_descriptor'];

const gapS = (a: string | undefined, b: string | undefined): number =>
    a && b ? Math.abs(wrapDaySeconds((timeToSeconds(a) - timeToSeconds(b)) % DAY_S)) : Infinity;

const isLocated = (stop: StopTimeFeature): boolean => hasPosition(stop.geometry?.coordinates);

/** How far apart two networks' times of one call of a vehicle are; null where the stops are not one: another place or time, or another minute where one has no position. */
const callGapS = (a: StopTimeFeature, b: StopTimeFeature): number | null => {
    const p = a.properties, q = b.properties;
    const gap = Math.min(gapS(p.departure_time, q.departure_time), gapS(p.arrival_time, q.arrival_time));
    const from = a.geometry?.coordinates, to = b.geometry?.coordinates;
    if (!hasPosition(from) || !hasPosition(to)) return gap < 60 ? gap : null;
    return gap <= SHARED_GROUND.TWIN_TRIP.maxGapS && calculateDistance(from, to) <= SHARED_GROUND.TWIN_TRIP.stopRadiusM ? gap : null;
};

/** The index in `twin` of each of `own`'s calls, in travel order, the closest in time where stops stand close together; -1 where the other network lists none. */
const pairCalls = (own: StopTimeFeature[], twin: StopTimeFeature[]): number[] => {
    let next = 0;
    return own.map(stop => {
        let best = -1, bestGap = Infinity;
        for (let i = next; i < twin.length; i++) {
            const gap = callGapS(stop, twin[i]);
            if (gap !== null && gap < bestGap) [best, bestGap] = [i, gap];
        }
        if (best >= 0) next = best + 1;
        return best;
    });
};

/** What feeds write as the operator where they do not know it: the network itself. */
const NETWORK_NAMES: ReadonlySet<string> = new Set(Object.values(CITY_FACTS).flatMap(city => [city.networkLabel, city.networkName]));

/** The fields a description knows; a network's own name stands for no operator. */
const knownOf = (descriptor: Descriptor): Descriptor => Object.fromEntries(Object.entries(descriptor ?? {})
    .filter(([key, value]) => value != null && value !== '' && !(key === 'operator' && NETWORK_NAMES.has(String(value)))));

/** Whether the other network describes the vehicle better: it knows the model where the open one does not, or it alone names the vehicle. */
const isBetterDescribed = (own: VehicleDetail, twin: VehicleDetail): boolean =>
    !!twin.vehicle_id && !!twin.vehicle_descriptor && (!own.vehicle_id || (!own.vehicle_descriptor?.vehicle_type && !!twin.vehicle_descriptor.vehicle_type));

/** The vehicle's description from both networks. The number is `lead`'s alone: each network numbers a vehicle its own way. */
const describe = (lead: VehicleDetail, spare: VehicleDetail): Descriptor => {
    const ofLead = lead.vehicle_descriptor, ofSpare = spare.vehicle_descriptor;
    if (!ofLead && !ofSpare) return undefined;
    return {
        operator: ofLead?.operator ?? ofSpare?.operator,
        ...knownOf(ofSpare),
        ...knownOf(ofLead),
        vehicle_registration_number: ofLead?.vehicle_registration_number,
    };
};

/** How much a detail knows of the vehicle now: 2 its position, 1 the feed's delay, 0 the timetable only. */
const liveness = (vehicle: VehicleDetail): 0 | 1 | 2 =>
    !vehicle.is_static_fallback || hasPosition(vehicle.geometry?.coordinates) ? 2 : hasLiveDelay(vehicle) ? 1 : 0;

/** Whether both reports list their whole timetable, so `joinTrips` leaving them apart means they are two trips. */
export const canTellApart = (own: VehicleDetail | null, twin: VehicleDetail | null): boolean =>
    [own, twin].every(vehicle => hasFullTimetable(vehicle?.stop_times?.features ?? []));

/** The zone at each stop, with a gap between two stops of one zone filled: a stop the network does not list is no change of it. */
const zonesAcrossGaps = (zones: Array<string | undefined>): Array<string | undefined> => {
    const filled = [...zones];
    let last = -1;
    zones.forEach((zone, i) => {
        if (!zone) return;
        if (last >= 0 && zones[last] === zone) filled.fill(zone, last, i);
        last = i;
    });
    return filled;
};

const withZoneGapsFilled = (stops: StopTimeFeature[]): StopTimeFeature[] => {
    const own = zonesAcrossGaps(stops.map(s => realZone(s.properties.zone_id)));
    const twin = zonesAcrossGaps(stops.map(s => realZone(s.properties.twin_zone_id)));
    return stops.map((stop, i) => ({ ...stop, properties: { ...stop.properties, zone_id: own[i], twin_zone_id: twin[i] } }));
};

/** Whether the trip already shows its vehicle's position, so the other network's needs no refreshing. */
export const isTracked = (vehicle: VehicleDetail | null): boolean => hasPosition(vehicle?.geometry?.coordinates);

/**
 * `own` with what another network knows of the same trip added: its zones, request stops and transfers, the stops it
 * lists before and after `own`'s, and its live data where `own` has less. The timetables decide whether it is the same trip:
 * `own` itself is returned when they do not agree. `own`'s stops keep their sequences, which rides and shared links name.
 */
export const joinTrips = (own: VehicleDetail | null, city: string | undefined, twin: VehicleDetail | null): VehicleDetail | null => {
    const ownStops = own?.stop_times?.features, twinStops = twin?.stop_times?.features;
    if (!own || !city || !twin || !ownStops?.length || !twinStops?.length) return own;

    const pairs = pairCalls(ownStops, twinStops);
    // DÚK has no position for most stops outside its region, so only the stops both networks place are evidence.
    const evidence = pairs.filter((i, n) => i >= 0 && isLocated(ownStops[n]) && isLocated(twinStops[i])).length;
    const { minStops, minShare } = SHARED_GROUND.TWIN_TRIP;
    if (evidence < minStops || evidence < minShare * Math.min(ownStops.filter(isLocated).length, twinStops.filter(isLocated).length)) return own;

    // The twin's vehicle may run as another trip, so it never overrules its own network's cancellation.
    const takesLive = own.state_position !== 'canceled' && liveness(twin) > liveness(own);
    const takesDescription = isBetterDescribed(own, twin);
    const sequenceOfTwin = new Map<number, number>();

    const stops = ownStops.map((stop, i) => {
        const other = twinStops[pairs[i]]?.properties;
        const p = stop.properties;
        if (!other) return realZone(p.zone_id) === p.zone_id ? stop : { ...stop, properties: { ...p, zone_id: undefined } };
        sequenceOfTwin.set(Number(other.stop_sequence), Number(p.stop_sequence));
        const connections = p.connections?.length ? p.connections : other.connections?.map(c => ({ ...c, city }));
        return {
            ...stop,
            properties: {
                ...p,
                zone_id: realZone(p.zone_id),
                twin_zone_id: realZone(other.zone_id),
                is_request_stop: p.is_request_stop || other.is_request_stop,
                ...(connections && { connections }),
                ...(takesLive && { realtime_arrival_time: other.realtime_arrival_time, realtime_departure_time: other.realtime_departure_time }),
            },
        };
    });

    const extra = (stop: StopTimeFeature, sequence: number): StopTimeFeature => {
        const { zone_id, connections, ...p } = stop.properties;
        delete p.continues_as;
        sequenceOfTwin.set(Number(p.stop_sequence), sequence);
        return {
            ...stop,
            properties: { ...p, stop_sequence: sequence, city, twin_zone_id: realZone(zone_id), ...(connections && { connections: connections.map(c => ({ ...c, city })) }) },
        };
    };
    // Numbered outwards from `own`'s ends, so its own sequences stay as they are.
    const first = Number(ownStops[0].properties.stop_sequence), last = Number(ownStops[ownStops.length - 1].properties.stop_sequence);
    const start = pairs[0], end = pairs[pairs.length - 1];
    const before = start > 0 ? twinStops.slice(0, start).map((stop, i) => extra(stop, first - start + i)) : [];
    const after = end >= 0 ? twinStops.slice(end + 1).map((stop, i) => extra(stop, last + 1 + i)) : [];

    const hasOwnZones = stops.some(s => realZone(s.properties.zone_id));
    const hasTwinZones = [...before, ...stops, ...after].some(s => s.properties.twin_zone_id);
    const joined: JoinedTrip = {
        city, tripId: twin.gtfs_trip_id ?? '', vehicleId: twin.vehicle_id ?? null,
        hasBothZones: hasOwnZones && hasTwinZones,
        carriesLive: takesLive,
        describesVehicle: takesDescription,
        stops: withZoneGapsFilled([...before, ...stops, ...after]),
    };

    // A stop only the other network lists midway has no sequence here, so the vehicle stays at the last one before it.
    const lastSequence = twin.last_stop_sequence;
    const reached = lastSequence == null ? lastSequence
        : [...sequenceOfTwin].reduce<number | null>((at, [theirs, ours]) => (theirs <= Number(lastSequence) && (at === null || ours > at) ? ours : at), null);
    const isBetweenStops = lastSequence != null && !sequenceOfTwin.has(Number(lastSequence));
    return {
        ...own,
        delay: own.delay ?? (hasLiveDelay(twin) ? twin.delay : null),
        stop_times: { ...own.stop_times, features: stops },
        trip_headsign: (after.length > 0 && twin.trip_headsign) || own.trip_headsign,
        ...(twin.state_position === 'canceled' && liveness(own) < 2 && { state_position: 'canceled' as const }),
        ...(takesLive && {
            delay: twin.delay ?? own.delay,
            has_trip_update: twin.has_trip_update,
            is_static_fallback: twin.is_static_fallback,
            state_position: isBetweenStops && twin.state_position === 'at_stop' ? 'on_track' : twin.state_position,
            origin_timestamp: twin.origin_timestamp,
            last_stop_sequence: reached,
            is_enriched: twin.is_enriched,
            is_delay_estimated: twin.is_delay_estimated,
            ...(hasPosition(twin.geometry?.coordinates) && { geometry: twin.geometry, bearing: twin.bearing }),
        }),
        vehicle_descriptor: takesDescription ? describe(twin, own) : describe(own, twin),
        run_number: own.run_number ?? twin.run_number,
        joined,
    };
};

/** Every stop of the trip that some network lists: the open one's, with those only the other network knows. */
export const allStopsOf = (vehicle: VehicleDetail | null | undefined): StopTimeFeature[] =>
    vehicle?.joined?.stops ?? vehicle?.stop_times?.features ?? NO_STOPS;
const NO_STOPS: StopTimeFeature[] = [];

/** The trip whose vehicle the map leaves out, as the `open` one stands for both: the joined one, else the one paired `onMap`; none while the open one has no position to draw. */
export const replacedTwinTripId = (open: (Pick<VehicleDetail, 'geometry'> & { joined?: TripTwin }) | null, onMap: TripTwin | null): string | undefined =>
    hasPosition(open?.geometry?.coordinates) ? (open?.joined ?? onMap)?.tripId : undefined;
