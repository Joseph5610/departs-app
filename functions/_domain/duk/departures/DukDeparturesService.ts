import type { AppDeparture, AppDepartureResponse, AppVehicleProperties, CityRequestContext } from "../../../_core/types";
import type { CityConfig } from '../../../_core/cityConfig';
import { ApiError } from '../../../_core/errors';
import { ERROR_MESSAGES } from '../../../_core/config';
import { departuresQuerySchema, parseSearchParams } from '../../../_core/schemas';
import { normalizeRouteType } from '../../../_core/utils/routeTypes';
import { boardVehicles, collectDepartureTuples, collectTripIds } from '../../gtfs/departures/DeparturesService';
import type { DeparturesUseCase } from '../../useCases';
import { indexVehiclesByTrip, type DepartureSource } from '../../gtfs/departures/departuresMapper';
import type { GtfsDepartureTuple } from '../../../_feeds/gtfs/types';
import type { VehiclesService } from '../../vehicles/VehiclesService';
import { getGtfsRoutes, type GtfsRoute } from '../../../_feeds/gtfs/gtfsData';
import { getDukStationBoard, type DukBoardDeparture } from '../../../_feeds/duk/dukStationBoard';
import { DUK_CONFIG } from '../../../_feeds/duk/config';
import { getStationPlatforms, getStopRelations, type StopRelation } from '../../../_feeds/gtfs/departureRows';
import { platformCode, stationOfRequest, toStopRequest, type StopRequest } from './stopRequests';
import { stationBoard } from './stationBoard';
import { checkRequestedStops } from '../../gtfs/index/stopTargets';
import { nameKey } from '../../../../shared/text';

const minuteOf = (epochMs: number) => Math.round(epochMs / 60_000);
const linkKey = (node: string, line: string, epochMs: number) => `${node}|${line.toUpperCase()}|${minuteOf(epochMs)}`;
const lineKey = (node: string, line: string) => `${node}|${line.toUpperCase()}`;

interface TimetableLink {
    tripId: string;
    headsign: string;
    routeType: string | number;
    isWheelchairAccessible: boolean | null;
    isRequestStop: boolean;
}

/**
 * DÚK departures are Portabo's live boards, as tabule.portabo.cz shows them per platform. Each
 * departure is linked to the CIS JŘ timetable trip of the same line and minute, for the trip's
 * timeline, vehicle and accessibility. Departures come from Portabo only: without its board the request fails.
 *
 * Platforms are `<node>-<post>`; a station's node comes from its platforms, listed in its departure bucket.
 */
export class DukDeparturesService implements DeparturesUseCase {
    constructor(
        private readonly city: CityConfig,
        private readonly vehiclesService?: VehiclesService
    ) {}

    async getDepartures(ctx: CityRequestContext): Promise<AppDepartureResponse> {
        const { stopId: stopIds } = parseSearchParams(ctx.url.searchParams, departuresQuerySchema);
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

        const links = new Map<string, TimetableLink[]>();
        /** The mode of each line the timetable has at a station, for board entries that link to no trip and carry no traction. */
        const lineTypes = new Map<string, string | number>();
        for (const { stopId: node, tuple } of tuples) {
            const route = routes[tuple[1]];
            if (!route) continue;
            const ofLine = lineKey(node, String(route.name));
            if (!lineTypes.has(ofLine)) lineTypes.set(ofLine, route.type);
            const key = linkKey(node, String(route.name), tuple[3]);
            const bucket = links.get(key);
            const link = toLink(tuple, route);
            if (bucket) bucket.push(link);
            else links.set(key, [link]);
        }

        const departures: AppDeparture[] = [];

        for (const request of requests) {
            const knownPlatforms = new Set(platformsOf(request));
            const board = boardOf.get(request.id) ?? [];
            const directionsAt = new Map<string, Set<string>>();
            for (const entry of board) {
                const key = linkKey(request.node, entry.line, entry.scheduledMs);
                const directions = directionsAt.get(key) ?? new Set<string>();
                directions.add(directionKey(entry.direction));
                directionsAt.set(key, directions);
            }
            const used = new Set<TimetableLink>();
            const seen = new Set<string>();
            for (const entry of board) {
                // Portabo repeats a trip it knows from two sources, not always with the platform; the live copy comes first.
                const identity = `${entry.line}|${directionKey(entry.direction)}|${entry.scheduledMs}`;
                if (seen.has(identity)) continue;
                seen.add(identity);

                const key = linkKey(request.node, entry.line, entry.scheduledMs);
                const isOneWay = (directionsAt.get(key)?.size ?? 0) <= 1;
                const link = pickLink(links.get(key), entry, used, isOneWay) ?? nearbyLink(links, entry, request.node, used);
                if (link) used.add(link);

                const platform = platformCode(entry.post, request.node, knownPlatforms);

                // Boards label some through trips "konečná zastávka"; only a timetable link tells them from arrivals.
                const isTerminating = entry.direction === DUK_CONFIG.TERMINATING_DIRECTION;
                if (isTerminating && !link) continue;

                departures.push(this.mapEntry(entry, request.id, platform, isTerminating ? link?.headsign : undefined, link, link ? vehiclesByTrip.get(link.tripId) : undefined, lineTypes.get(lineKey(request.node, entry.line))));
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

/** A stop name reduced to its last part for comparison: "Ústí n.L.,Dobětice točna" -> "dobeticetocna". */
function directionKey(name: string): string {
    const last = name.split(',').pop() ?? name;
    return nameKey(last);
}

/**
 * The timetable departure a board entry is: the same line and minute can leave in both directions,
 * so the one heading where the board says wins. A trip heading elsewhere is still the entry's when
 * the board shows that minute going one way only (through-running beyond the timetable's end).
 */
function pickLink(
    candidates: TimetableLink[] | undefined,
    entry: DukBoardDeparture,
    used: Set<TimetableLink>,
    isOneWay: boolean
): TimetableLink | undefined {
    const direction = directionKey(entry.direction);
    let fallback: TimetableLink | undefined;
    for (const link of candidates ?? []) {
        if (used.has(link)) continue;
        const headsign = directionKey(link.headsign);
        if (direction && headsign && (direction.includes(headsign) || headsign.includes(direction))) return link;
        if (isOneWay) fallback ??= link;
    }
    return fallback;
}

/** A timetable departure heading the same way within a couple of minutes, where JDF and Portabo times differ. */
function nearbyLink(
    links: Map<string, TimetableLink[]>,
    entry: DukBoardDeparture,
    node: string,
    used: Set<TimetableLink>
): TimetableLink | undefined {
    for (let offset = 1; offset <= DUK_CONFIG.LINK_TOLERANCE_MINS; offset++) {
        for (const sign of [-1, 1]) {
            const candidates = links.get(linkKey(node, entry.line, entry.scheduledMs + sign * offset * 60_000));
            const link = pickLink(candidates, entry, used, false);
            if (link) return link;
        }
    }
    return undefined;
}

function toLink(tuple: GtfsDepartureTuple, route: GtfsRoute): TimetableLink {
    const wheelchair = tuple[4];
    return {
        tripId: tuple[0],
        headsign: tuple[2],
        routeType: route.type,
        isWheelchairAccessible: wheelchair === 1 ? true : wheelchair === 2 ? false : null,
        isRequestStop: tuple[5] === 1,
    };
}
