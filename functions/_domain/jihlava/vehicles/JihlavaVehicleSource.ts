import { VehicleStopStatus, type IVehiclePosition } from '../../../_core/gtfsRtTypes';
import type { AppVehicleCollection, AppVehicleFeature } from '../../../_core/types';
import type { CityConfig } from '../../../_core/cityConfig';
import { deriveAsync, type Snapshot } from '../../../_core/feed/source';
import type { FleetBuild, NetworkVehicles } from '../../vehicles/vehicleSource';
import { mapVehicle } from '../../gtfs/vehicles/vehiclesMapper';
import { getGtfsRoutes, getRoutesByName, type GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import { getSchedule, routeIdOf } from '../../../_feeds/gtfs/schedule';
import { TripTimesLookup } from '../../../_feeds/gtfs/stopTimes';
import { getLocalClock } from '../../../_core/utils/time';
import { JIHLAVA_CONFIG } from '../../../_feeds/jihlava/config';
import { getElpStations, getJihlavaVehicleFeed, getJihlavaVehicleSnapshot, type JihlavaVehicleReport } from '../../../_feeds/jihlava/jihlavaVehicleFeed';
import { assignTrips, isAtReportedStop, matchJihlavaTrip, stationOfElp } from './JihlavaTripMatcher';
import type { KnownStop, KnownStopsOf } from '../../gtfs/vehicles/liveOnlyDetail';

/** The mapped fleet per live-layer snapshot: built once per feed read, however many requests read it. */
const collections = new WeakMap<object, AppVehicleCollection>();

/**
 * Vehicles for Jihlava from the city's live ArcGIS layer, matched to the JDF timetable by line,
 * destination and position (see `matchJihlavaTrip`). Vehicles no trip fits are still shown, off track.
 */
export class JihlavaVehicleSource implements NetworkVehicles {
    constructor(private readonly city: CityConfig) {}

    /** The fleet of the latest snapshot; a failed read keeps serving the last good one. */
    async buildFleet(): Promise<FleetBuild | null> {
        const snapshot = await getJihlavaVehicleSnapshot(this.city).catch((err) => {
            console.error(`Jihlava feed error for ${this.city.slug}:`, err.message);
            return null;
        });
        if (!snapshot) return null;
        return { collection: await deriveAsync(snapshot, collections, () => this.build(snapshot)) };
    }

    private async build(snapshot: Snapshot<JihlavaVehicleReport[]>): Promise<AppVehicleCollection> {
        // A failed read keeps serving the last snapshot, so its positions are placed at the time they were read.
        const ctx = getLocalClock(this.city.timezone, snapshot.fetchedAt);
        const [routes, schedule, elpStations] = await Promise.all([
            getGtfsRoutes(this.city),
            getSchedule(this.city, ctx),
            getElpStations(this.city),
        ]);
        const stopTimes = await TripTimesLookup.create(this.city, schedule, ctx.mins);
        const routesByName = getRoutesByName(routes.routes);
        const observedAt = new Date(snapshot.fetchedAt).toISOString();

        const trips = schedule
            ? await assignTrips(snapshot.data, (report, taken) => matchJihlavaTrip(report, schedule, routes.routes, elpStations, tripId => stopTimes.trip(tripId), ctx, taken))
            : [];

        const features = await Promise.all(snapshot.data.map(async (report, i): Promise<AppVehicleFeature> => {
            const trip = trips[i] ?? null;
            const routeId = trip && schedule ? routeIdOf(schedule, trip.tripId) : undefined;
            const route: GtfsRoute = (routeId ? routes.routes[routeId] : undefined)
                ?? routesByName[report.lineName.toUpperCase()]
                ?? { name: report.lineName, type: JIHLAVA_CONFIG.VEHICLE_TYPES.get(report.kind) ?? 'bus' };

            const atStop = trip ? isAtReportedStop(report, await stopTimes.trip(trip.tripId)) : false;
            const vp: IVehiclePosition = {
                position: { latitude: report.latitude, longitude: report.longitude, bearing: report.bearing ?? undefined },
                currentStatus: atStop ? VehicleStopStatus.STOPPED_AT : VehicleStopStatus.IN_TRANSIT_TO,
                timestamp: Math.floor(snapshot.fetchedAt / 1000),
                vehicle: { id: report.vehicleId, label: report.vehicleId },
            };
            // A waiting vehicle's negative delay is the time until it leaves; only a late start is a delay.
            const delaySecs = report.isWaiting ? Math.max(report.delaySecs ?? 0, 0) : report.delaySecs;
            const feature = mapVehicle(vp, trip?.tripId ?? `dummy-${report.vehicleId}`, route, observedAt, delaySecs, report.isWaiting);
            const props = feature.properties;
            if (!trip && !report.isWaiting) props.state_position = 'off_track';
            if (report.finalName) props.trip_headsign = report.finalName;
            props.vehicle_descriptor = { operator: this.city.networkOperator };
            return feature;
        }));

        return { type: 'FeatureCollection', features, last_updated: observedAt };
    }
}

/** The stops the live layer names for a vehicle: the last it reached and its destination, as stations. */
export function knownStopsOfReport(report: JihlavaVehicleReport, elpStations: ReadonlyMap<number, string>): KnownStop[] {
    const stationOf = (elp: number) => stationOfElp(elpStations, elp);
    const stops: KnownStop[] = [];
    if (report.lastStop !== null) stops.push({ id: stationOf(report.lastStop), name: report.lastName || String(report.lastStop) });
    if (report.finalStop !== null && (report.lastStop === null || stationOf(report.finalStop) !== stationOf(report.lastStop))) {
        stops.push({ id: stationOf(report.finalStop), name: report.finalName || String(report.finalStop) });
    }
    return stops;
}

/** Where the live-only detail finds a vehicle's known stops. */
export const jihlavaKnownStops = (city: CityConfig): KnownStopsOf => async (vehicleId) => {
    const [reports, elpStations] = await Promise.all([
        getJihlavaVehicleFeed(city).catch(() => null),
        getElpStations(city),
    ]);
    const report = reports?.find(r => r.vehicleId === vehicleId);
    return report ? knownStopsOfReport(report, elpStations) : [];
};
