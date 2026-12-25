import type { AppDeparture, AppDepartureResponse, AppVehicleProperties, CityRequestContext } from "../../../_core/types";
import type { CityConfig } from '../../../_core/cityConfig';
import { ApiError } from '../../../_core/errors';
import { ERROR_MESSAGES } from '../../../_core/config';
import { parseDeparturesQuery } from '../../../_core/schemas';
import { normalizeRouteType } from '../../../_core/utils/routeTypes';
import { boardVehicles, collectDepartureTuples, collectTripIds } from '../../gtfs/departures/DeparturesService';
import type { DeparturesUseCase } from '../../useCases';
import { indexVehiclesByTrip, type DepartureSource } from '../../gtfs/departures/departuresMapper';
import type { VehiclesService } from '../../vehicles/VehiclesService';
import { getGtfsRoutes } from '../../../_feeds/gtfs/gtfsData';
import { getDukStationBoard, type DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';
import { DUK_CONFIG } from '../../../_feeds/duk/config';
import { getStationPlatforms, getStopRelations, type StopRelation } from '../../../_feeds/gtfs/departureRows';
import { platformCode, stationOfRequest, toStopRequest, type StopRequest } from './stopRequests';
import { stationBoard } from './stationBoard';
import { checkRequestedStops } from '../../gtfs/index/stopTargets';
import { distinctEntries, indexTimetable, lineTypeAt, linkBoard, type TimetableLink } from './boardLinks';

/**
 * DÚK departures are Portabo's live boards, as tabule.portabo.cz shows them per platform. Each
 * departure is linked to its timetable trip (`linkBoard`), for the trip's timeline, vehicle and accessibility. Departures come from Portabo only: without its board the request fails.
 *
 * Platforms are `<node>-<post>`; a station's node comes from its platforms, listed in its departure bucket.
 */
export class DukDeparturesService implements DeparturesUseCase {
    constructor(
        private readonly city: CityConfig,
        private readonly vehiclesService?: VehiclesService
    ) {}

    async getDepartures(ctx: CityRequestContext): Promise<AppDepartureResponse> {
        const { stopId: stopIds } = parseDeparturesQuery(ctx.url.searchParams);
        if (!stopIds || stopIds.length === 0) {
            throw new ApiError(ERROR_MESSAGES.MISSING_PARAMS, 400);
        }
        checkRequestedStops(stopIds);
        const relations = await getStopRelations(this.city, stopIds).catch(() => new Map<string, StopRelation>());
        const requests = stopIds.map(id => toStopRequest(id, relations));
        const nodes = [...new Set(requests.map(r => r.node))];

        const stationOf = new Map(stopIds.map(id => [id, stationOfRequest(id, relations)]));
        const stationIds = [...new Set([...stationOf.values()].filter((id): id is string => id !== null))];
        const platformsByStation = await getStationPlatforms(this.city, stationIds).catch(() => new Map<string, string[]>());
        const platformsOf = (request: StopRequest) => platformsByStation.get(stationOf.get(request.id) ?? '') ?? [];
        // Timetable rows are filed under the bare node, which has no station of its own.
        const tuplesRead = collectDepartureTuples(this.city, nodes, new Map(nodes.map(n => [n, n])), new Map()).catch((e): DepartureSource[] => {
            console.warn('[DUK] Timetable unavailable for board linking:', e);
            return [];
        });
        // A board Portabo is slow to answer is finished in the background, for the next poll; this one fails.
        const boardsRead = Promise.all(requests.map(r => this.getBoard(r, ctx)));
        ctx.waitUntil(boardsRead);
        const late = new Promise<null>(resolve => setTimeout(() => resolve(null), DUK_CONFIG.BOARD_ANSWER_DEADLINE_MS));
        const [boardsOrLate, tuples, { routes }, vehicles] = await Promise.all([
            Promise.race([boardsRead, late]),
            tuplesRead,
            getGtfsRoutes(this.city),
            tuplesRead.then(rows => boardVehicles(this.vehiclesService, collectTripIds(rows), ctx.waitUntil)),
        ]);

        const boards = boardsOrLate ?? requests.map(() => null);
        const boardOf = new Map(requests.map((r, i) => [r.id, boards[i]]));
        if (boards.some(board => board === null)) {
            throw new ApiError(ERROR_MESSAGES.UPSTREAM_ERROR(502), 502);
        }
        const vehiclesByTrip = indexVehiclesByTrip(vehicles);

        const timetable = indexTimetable(tuples, routes);
        const departures: AppDeparture[] = [];

        for (const request of requests) {
            const knownPlatforms = new Set(platformsOf(request));
            const entries = distinctEntries(boardOf.get(request.id) ?? []);
            const links = linkBoard(entries, request.node, timetable);
            for (const entry of entries) {
                const link = links.get(entry);
                const platform = platformCode(entry.post, request.node, knownPlatforms);

                // Boards label some through trips "konečná zastávka"; only a timetable link tells them from arrivals.
                const isTerminating = entry.direction === DUK_CONFIG.TERMINATING_DIRECTION;
                if (isTerminating && !link) continue;

                departures.push(this.mapEntry(entry, request.id, platform, isTerminating ? link?.headsign : undefined, link, link ? vehiclesByTrip.get(link.tripId) : undefined, lineTypeAt(timetable, request.node, entry.line)));
            }
        }

        departures.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
        return { departures };
    }

    /**
     * A platform's board is Portabo's board for its post, the virtual one a node's city lines (published as the
     * `CITY_POST_CODE` platform); a stop of several platforms reads each post. A station reads the whole node and its
     * virtual post, which the whole node's board does not always include.
     */
    private async getBoard(request: StopRequest, ctx: CityRequestContext): Promise<DukBoardDeparture[] | null> {
        const schedule = (task: Promise<unknown>) => ctx.waitUntil(task);
        const read = (post: string) => getDukStationBoard(this.city, request.node, post, schedule);
        if (!request.posts) {
            const [whole, virtual] = await Promise.all([read(DUK_CONFIG.WHOLE_STATION_POST), read(String(DUK_CONFIG.VIRTUAL_POST))]);
            return whole && virtual ? stationBoard(whole, virtual) : null;
        }
        const virtualPost = String(DUK_CONFIG.VIRTUAL_POST);
        const posts = request.posts.filter(post => post !== virtualPost);
        const [boards, virtual] = await Promise.all([
            Promise.all(posts.map(read)),
            posts.length < request.posts.length ? read(virtualPost) : Promise.resolve([]),
        ]);
        if (virtual === null || boards.some(board => board === null)) return null;
        return stationBoard(boards.flatMap(board => board ?? []), virtual);
    }

    private mapEntry(
        entry: DukBoardDeparture,
        stopId: string,
        platform: string | null,
        headsignOverride: string | undefined,
        link: TimetableLink | undefined,
        vehicle: AppVehicleProperties | undefined,
        lineType: string | number | undefined
    ): AppDeparture {
        const type = normalizeRouteType(
            (entry.traction !== null ? DUK_CONFIG.TRACTION_ROUTE_TYPES.get(entry.traction) : undefined)
            ?? link?.routeType
            ?? lineType
            ?? 'bus'
        );
        const isStepFree = entry.notes.some(note => note.includes(DUK_CONFIG.STEP_FREE_NOTE));
        // Portabo carries a vehicle's current delay onto all its later trips; only the trip it is on is live.
        const isLive = !link || Boolean(vehicle);
        // Boards carry only timetable times for some operators (DPmÚL); the vehicle on the trip still knows its delay.
        const delay = isLive ? entry.delay ?? vehicle?.delay ?? null : null;
        const expectedMs = entry.delay === null && delay !== null ? entry.scheduledMs + delay * 1000 : entry.expectedMs;

        return {
            tripId: link?.tripId,
            vehicleId: vehicle?.vehicle_id ?? undefined,
            line: entry.line,
            type,
            // Only where the timetable names the line otherwise, so the app can tell it by either name.
            route_id: link && link.line !== entry.line ? link.routeId : undefined,
            directionId: '0',
            headsign: headsignOverride ?? entry.direction,
            scheduled: new Date(entry.scheduledMs).toISOString(),
            timestamp: new Date(isLive ? expectedMs : entry.scheduledMs).toISOString(),
            delay,
            isCanceled: false,
            platform: platform ?? undefined,
            stopId,
            is_air_conditioned: vehicle?.vehicle_descriptor?.is_air_conditioned ?? null,
            is_wheelchair_accessible: isStepFree || vehicle?.vehicle_descriptor?.is_wheelchair_accessible === true ? true : link?.isWheelchairAccessible ?? null,
            is_request_stop: link?.isRequestStop,
        };
    }
}
