import type { CityConfig } from '../../../_core/cityConfig';
import type { GtfsRoutesData } from '../../../_feeds/gtfs/gtfsData';
import { dayBit, isWithinMatchWindow, operatesOnDay, routeIdOf, type Schedule, type ScheduleTrip } from '../../../_feeds/gtfs/schedule';
import { getTripStops } from '../../../_feeds/gtfs/tripStops';
import { DPMP_CONFIG } from '../../../_feeds/dpmp/config';
import type { DpmpVehicleRow } from '../../../_feeds/dpmp/dpmpCsvFeed';
import { DAY_MINS, type LocalClock } from '../../../_core/utils/time';
import { timeToSeconds } from '../../../../shared/time';

interface Candidate {
    tripId: string;
    window: ScheduleTrip;
}

/** `route|start_mins|direction_id` -> trips sharing that planned start. */
type MatchIndex = Map<string, Candidate[]>;

export interface TripMatch {
    tripId: string;
    /** Planned start in minutes relative to today's local midnight (negative for yesterday's). */
    startRelMins: number;
}

/** Built once per loaded schedule and collected with it. */
const indexes = new WeakMap<Schedule, MatchIndex>();

const matchKey = (route: string, startMins: number, directionId: number) => `${route}|${startMins}|${directionId}`;

const normalizeStopName = (name: string) =>
    name.replace(/\*/g, '').replace(/\.\s*/g, '.').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Resolves DPMP CSV vehicle rows to GTFS trips.
 *
 * The CSV carries no trip id, only the line, direction and planned start at the first stop.
 * Those identify a trip except for a handful of branch variants starting at the same minute,
 * which are told apart by the name of the stop at the reported stop order.
 */
export class DpmpTripMatcher {
    constructor(
        private readonly city: CityConfig,
        private readonly schedule: Schedule,
        private readonly routes: GtfsRoutesData
    ) {}

    private getIndex(): MatchIndex {
        const existing = indexes.get(this.schedule);
        if (existing) return existing;

        const index: MatchIndex = new Map();
        for (const tripId in this.schedule.trips) {
            const window = this.schedule.trips[tripId];
            const directionId = window[4];
            const routeId = routeIdOf(this.schedule, tripId);
            const route = routeId ? this.routes.routes[routeId] : undefined;
            if (directionId === undefined || !route) continue;

            const key = matchKey(String(route.name).toUpperCase(), window[0], directionId);
            const bucket = index.get(key);
            if (bucket) bucket.push({ tripId, window });
            else index.set(key, [{ tripId, window }]);
        }

        indexes.set(this.schedule, index);
        return index;
    }

    async match(row: DpmpVehicleRow, ctx: LocalClock): Promise<TripMatch | null> {
        const directionId = DPMP_CONFIG.DIRECTION_IDS.get(row.direction);
        if (directionId === undefined) return null;

        const start = timeToSeconds(row.plannedStart) / 60;
        const index = this.getIndex();
        const todayBit = dayBit(this.schedule, ctx.date);
        const yesterdayBit = dayBit(this.schedule, ctx.previousDate);

        // A clock time can belong to today's service, to yesterday's service past 24:00, or to a
        // trip yesterday's service started before midnight that is still running.
        const options: Array<{ startMins: number; bit: number; relMins: number }> = [
            { startMins: start, bit: todayBit, relMins: start },
            { startMins: start + DAY_MINS, bit: yesterdayBit, relMins: start },
            { startMins: start, bit: yesterdayBit, relMins: start - DAY_MINS },
        ];

        for (const option of options) {
            if (!option.bit) continue;
            const offsetMins = option.relMins - option.startMins;
            const candidates: Candidate[] = [];
            for (const c of index.get(matchKey(row.routeNumber, option.startMins, directionId)) ?? []) {
                if (operatesOnDay(c.window, option.bit) && isWithinMatchWindow(c.window, ctx.mins, offsetMins)) candidates.push(c);
            }
            if (candidates.length === 0) continue;

            const tripId = candidates.length === 1
                ? candidates[0].tripId
                : await this.disambiguate(candidates, row);
            return { tripId, startRelMins: option.relMins };
        }

        return null;
    }

    private async disambiguate(candidates: Candidate[], row: DpmpVehicleRow): Promise<string> {
        const target = normalizeStopName(row.stopName);
        const stopLists = await Promise.all(candidates.map(c => getTripStops(this.city, c.tripId)));
        for (let i = 0; i < candidates.length; i++) {
            const stop = stopLists[i][row.stopOrder - 1];
            if (stop && normalizeStopName(stop.name) === target) return candidates[i].tripId;
        }
        return candidates[0].tripId;
    }
}
