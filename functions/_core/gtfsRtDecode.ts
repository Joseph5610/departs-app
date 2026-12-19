import type * as GtfsRt from './gtfsRtTypes';
import { ProtobufReader as Reader, WIRE_BYTES, WIRE_VARINT } from './ProtobufReader';

/**
 * GTFS-RT FeedMessage decoding for every network, several times faster than the generated decoder since
 * it builds only the fields read downstream. Field numbers are taken from `gtfs-realtime-bindings`'s own
 * generated encoder, not guessed.
 */

/**
 * A GTFS-RT feed read for vehicles only: vehicle entities decoded to the fields the app reads, alert
 * entities kept as raw bytes for the alerts path to decode on its own schedule.
 */
export interface GtfsRtFeed {
    entity: GtfsRt.IFeedEntity[];
    alertEntities: Uint8Array[];
    /** Trip updates' delays, when decoded with `tripUpdates: true`. */
    tripDelays?: TripDelays;
    /** The upstream's ETag for this publication, when it sends one: a conditional re-read tells whether it is still current. */
    etag?: string;
}

function readTrip(r: Reader, end: number): GtfsRt.ITripDescriptor {
    const trip: GtfsRt.ITripDescriptor = {};
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) trip.tripId = r.string();
        else if (field === 4) trip.scheduleRelationship = r.varint();
        else r.skip(tag & 7);
    }
    return trip;
}

function readPosition(r: Reader, end: number): GtfsRt.IPosition {
    const position: GtfsRt.IPosition = { latitude: 0, longitude: 0 };
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) position.latitude = r.float();
        else if (field === 2) position.longitude = r.float();
        else if (field === 3) position.bearing = r.float();
        else r.skip(tag & 7);
    }
    return position;
}

function readDescriptor(r: Reader, end: number): GtfsRt.IVehicleDescriptor {
    const descriptor: GtfsRt.IVehicleDescriptor = {};
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) descriptor.id = r.string();
        else if (field === 2) descriptor.label = r.string();
        else if (field === 3) descriptor.licensePlate = r.string();
        else r.skip(tag & 7);
    }
    return descriptor;
}

function readVehicle(r: Reader, end: number): GtfsRt.IVehiclePosition {
    const vehicle: GtfsRt.IVehiclePosition = {};
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) vehicle.trip = readTrip(r, r.end());
        else if (field === 2) vehicle.position = readPosition(r, r.end());
        else if (field === 3) vehicle.currentStopSequence = r.varint();
        else if (field === 4) vehicle.currentStatus = r.varint();
        else if (field === 5) vehicle.timestamp = r.varint();
        else if (field === 7) vehicle.stopId = r.string();
        else if (field === 8) vehicle.vehicle = readDescriptor(r, r.end());
        else r.skip(tag & 7);
    }
    return vehicle;
}

/**
 * The FeedHeader's timestamp, read without decoding anything else; undefined when the feed does not
 * lead with a header or the header carries none.
 */
export function feedHeaderTimestamp(bytes: Uint8Array): number | undefined {
    const r = new Reader(bytes);
    if (bytes.length === 0 || r.varint() !== ((1 << 3) | WIRE_BYTES)) return undefined;
    const end = r.end();
    while (r.pos < end) {
        const tag = r.varint();
        if (tag === ((3 << 3) | WIRE_VARINT)) return r.varint();
        r.skip(tag & 7);
    }
    return undefined;
}

/**
 * Decodes the vehicle positions of a GTFS-RT FeedMessage, several times faster than the generated
 * decoder since it builds only the fields read downstream: every string it skips is an allocation a
 * cold isolate would otherwise pay for in GC. Alert entities are returned undecoded; with `vehicles: false`,
 * for the alerts path, vehicle entities are skipped unread. Trip updates are read, to their delays, only
 * with `tripUpdates: true`.
 */
export function decodeGtfsRtFeed(bytes: Uint8Array, { vehicles = true, tripUpdates = false }: { vehicles?: boolean; tripUpdates?: boolean } = {}): GtfsRtFeed {
    const feed: GtfsRtFeed = { entity: [], alertEntities: [] };
    const tripDelays: TripDelays | undefined = tripUpdates ? new Map() : undefined;
    const r = new Reader(bytes);

    while (r.pos < bytes.length) {
        const tag = r.varint();
        if (tag >>> 3 !== 2 || (tag & 7) !== WIRE_BYTES) {
            r.skip(tag & 7);
            continue;
        }

        const entityEnd = r.end();
        const entityStart = r.pos;
        const entity: GtfsRt.IFeedEntity = { id: '' };
        let isAlert = false;
        while (r.pos < entityEnd) {
            const entityTag = r.varint();
            const field = entityTag >>> 3;
            if (vehicles && field === 1) entity.id = r.string();
            else if (vehicles && field === 2) entity.isDeleted = r.varint() !== 0;
            else if (vehicles && field === 4) entity.vehicle = readVehicle(r, r.end());
            else if (tripDelays && field === 3) readTripUpdate(r, r.end(), tripDelays);
            else {
                if (field === 5) isAlert = true;
                r.skip(entityTag & 7);
            }
        }

        if (isAlert) feed.alertEntities.push(bytes.subarray(entityStart, entityEnd));
        else if (entity.vehicle) feed.entity.push(entity);
    }

    if (tripDelays) feed.tripDelays = tripDelays;
    return feed;
}

function readTranslation(r: Reader, end: number): GtfsRt.ITranslation {
    const translation: GtfsRt.ITranslation = { text: '' };
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) translation.text = r.string();
        else if (field === 2) translation.language = r.string();
        else r.skip(tag & 7);
    }
    return translation;
}

function readTranslatedString(r: Reader, end: number): GtfsRt.ITranslatedString {
    const translations: GtfsRt.ITranslation[] = [];
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) translations.push(readTranslation(r, r.end()));
        else r.skip(tag & 7);
    }
    return { translation: translations };
}

function readTimeRange(r: Reader, end: number): GtfsRt.ITimeRange {
    const range: GtfsRt.ITimeRange = {};
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) range.start = r.varint();
        else if (field === 2) range.end = r.varint();
        else r.skip(tag & 7);
    }
    return range;
}

/** Only `routeId` is read anywhere downstream; every other `EntitySelector` field is skipped. */
function readEntitySelector(r: Reader, end: number): GtfsRt.IEntitySelector {
    const selector: GtfsRt.IEntitySelector = {};
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 2) selector.routeId = r.string();
        else r.skip(tag & 7);
    }
    return selector;
}

function readAlert(r: Reader, end: number): GtfsRt.IAlert {
    const alert: GtfsRt.IAlert & { causeDetail?: GtfsRt.ITranslatedString } = {};
    const activePeriod: GtfsRt.ITimeRange[] = [];
    const informedEntity: GtfsRt.IEntitySelector[] = [];
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) activePeriod.push(readTimeRange(r, r.end()));
        else if (field === 5) informedEntity.push(readEntitySelector(r, r.end()));
        // Plain `.decode()` yields the raw number (only toJSON() converts to enum names); do not "fix" this to a name.
        else if (field === 6) alert.cause = r.varint();
        else if (field === 7) alert.effect = r.varint();
        else if (field === 8) alert.url = readTranslatedString(r, r.end());
        else if (field === 10) alert.headerText = readTranslatedString(r, r.end());
        else if (field === 11) alert.descriptionText = readTranslatedString(r, r.end());
        else if (field === 17) alert.causeDetail = readTranslatedString(r, r.end());
        else r.skip(tag & 7);
    }
    if (activePeriod.length > 0) alert.activePeriod = activePeriod;
    if (informedEntity.length > 0) alert.informedEntity = informedEntity;
    return alert;
}

/** One pre-split `FeedEntity` (its `alert` submessage), as `getGtfsRtAlerts` (Brno/KORDIS) reads it. */
export function decodeAlertEntity(bytes: Uint8Array): GtfsRt.IFeedEntity {
    const r = new Reader(bytes);
    const entity: GtfsRt.IFeedEntity = { id: '' };
    while (r.pos < bytes.length) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) entity.id = r.string();
        else if (field === 5) entity.alert = readAlert(r, r.end());
        else r.skip(tag & 7);
    }
    return entity;
}

/** The alert entities of a whole GTFS-RT `FeedMessage`, as Golemio's `alerts.pb` (Prague) is read. */
export function decodeAlertFeed(bytes: Uint8Array): GtfsRt.IFeedEntity[] {
    return decodeGtfsRtFeed(bytes, { vehicles: false }).alertEntities.map(decodeAlertEntity);
}

/** A trip's live delay from a GTFS-RT TripUpdate. */
export interface TripDelay {
    /** The trip's current deviation in seconds: `TripUpdate.delay`, else its first stop update's; null when it states none. */
    delay: number | null;
    /** The delay at each stop the update lists, by stop id: the departure's, else the arrival's. */
    stops?: Map<string, number>;
    /** The trip will not run (`CANCELED`, `DELETED`). */
    canceled?: true;
}

/** Live delays by trip id. */
export type TripDelays = Map<string, TripDelay>;

const TRIP_CANCELED = 3;
const TRIP_DELETED = 7;
const STOP_SCHEDULED = 0;

/** A `StopTimeEvent`'s delay; null when it gives an absolute time only. */
function readEventDelay(r: Reader, end: number): number | null {
    let delay: number | null = null;
    while (r.pos < end) {
        const tag = r.varint();
        if (tag === ((1 << 3) | WIRE_VARINT)) delay = r.int32();
        else r.skip(tag & 7);
    }
    return delay;
}

/** One `StopTimeUpdate` into `stops`, unless it is skipped or has no data; returns the delay it recorded. */
function readStopTimeUpdate(r: Reader, end: number, stops: [string, number][]): number | null {
    let stopId = '';
    let arrival: number | null = null;
    let departure: number | null = null;
    let relationship = STOP_SCHEDULED;
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 2) arrival = readEventDelay(r, r.end());
        else if (field === 3) departure = readEventDelay(r, r.end());
        else if (field === 4) stopId = r.string();
        else if (field === 5) relationship = r.varint();
        else r.skip(tag & 7);
    }
    const delay = departure ?? arrival;
    if (relationship !== STOP_SCHEDULED || delay === null) return null;
    if (stopId) stops.push([stopId, delay]);
    return delay;
}

/** The stops' delays, less the zeros ending an update after a delay: IDZK sends 0 for stops it predicts nothing for. */
function predictedStops(stops: [string, number][]): Map<string, number> {
    let end = stops.length;
    while (end > 0 && stops[end - 1]![1] === 0) end--;
    return new Map(end > 0 ? stops.slice(0, end) : stops);
}

/** One `TripUpdate` into `delays`, under its trip id; an update naming no trip is left out. */
function readTripUpdate(r: Reader, end: number, delays: TripDelays): void {
    let trip: GtfsRt.ITripDescriptor = {};
    let tripDelay: number | null = null;
    // `[start, end, start, end, ...]` of each StopTimeUpdate: a trip's stops are decoded only once asked for.
    const stopRanges: number[] = [];
    while (r.pos < end) {
        const tag = r.varint();
        const field = tag >>> 3;
        if (field === 1) trip = readTrip(r, r.end());
        else if (field === 2) {
            const stopEnd = r.end();
            stopRanges.push(r.pos, stopEnd);
            r.pos = stopEnd;
        }
        else if (field === 5) tripDelay = r.int32();
        else r.skip(tag & 7);
    }
    if (!trip.tripId) return;
    const delay: TripDelay = { delay: tripDelay ?? firstStopDelay(r.buf, stopRanges) };
    if (stopRanges.length > 0) defineLazyStops(delay, r.buf, stopRanges);
    if (trip.scheduleRelationship === TRIP_CANCELED || trip.scheduleRelationship === TRIP_DELETED) delay.canceled = true;
    delays.set(trip.tripId, delay);
}

/** The delay of the first stop update that states one, read up to there only. */
function firstStopDelay(buf: Uint8Array, ranges: number[]): number | null {
    const r = new Reader(buf);
    const ignored: [string, number][] = [];
    for (let i = 0; i < ranges.length; i += 2) {
        r.pos = ranges[i]!;
        const delay = readStopTimeUpdate(r, ranges[i + 1]!, ignored);
        if (delay !== null) return delay;
    }
    return null;
}

/** `delay.stops` as a property decoded on first read and then kept: most trips are never asked for a stop. */
function defineLazyStops(delay: TripDelay, buf: Uint8Array, ranges: number[]): void {
    Object.defineProperty(delay, 'stops', {
        enumerable: true,
        configurable: true,
        get() {
            const r = new Reader(buf);
            const stops: [string, number][] = [];
            for (let i = 0; i < ranges.length; i += 2) {
                r.pos = ranges[i]!;
                readStopTimeUpdate(r, ranges[i + 1]!, stops);
            }
            const value = stops.length > 0 ? predictedStops(stops) : undefined;
            Object.defineProperty(delay, 'stops', { value, enumerable: true, writable: true, configurable: true });
            return value;
        },
    });
}

/** The delays of a GTFS-RT TripUpdates feed by trip id; vehicle and alert entities are skipped unread. */
export function decodeTripUpdates(bytes: Uint8Array): TripDelays {
    return decodeGtfsRtFeed(bytes, { vehicles: false, tripUpdates: true }).tripDelays!;
}
