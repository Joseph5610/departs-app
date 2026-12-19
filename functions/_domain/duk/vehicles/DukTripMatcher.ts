import { dayBit, isWithinMatchWindow, operatesOnDay, runningTrips, type Schedule, type TripOnClock } from '../../../_feeds/gtfs/schedule';
import { DAY_MINS, type LocalClock } from '../../../_core/utils/time';
import { DUK_CONFIG } from '../../../_feeds/duk/config';
import type { DukVehicleReport } from '../../../_feeds/duk/dukTrafficFeed';

const ANY_DAY = -1;

export type TripMatch = TripOnClock;

/** line -> ids of its trips in the hour's schedule, built once per loaded schedule and collected with it. */
const indexes = new WeakMap<Schedule, Map<string, string[]>>();

/** line -> spoj number -> that line's trips under it, in schedule order; built per line on its first match. */
const numberIndexes = new WeakMap<Schedule, Map<string, Map<string, string[]>>>();

function addTrip(byNumber: Map<string, string[]>, number: string, tripId: string): void {
    const list = byNumber.get(number);
    if (!list) byNumber.set(number, [tripId]);
    else if (list[list.length - 1] !== tripId) list.push(tripId);
}

/**
 * Resolves Portabo vehicles to static trips by CIS JŘ line and trip number.
 *
 * Static trip ids are `<spoj>-<line>-<timetable>` (departs-data `build-duk.ts`); trains are
 * `<numbers>-rail-<variant>`, matched by train number under the line `rail`. A number can exist in
 * several timetables, but the build lets only one of them run on a given service day, so the
 * candidate operating on the day whose window contains now wins.
 */
export class DukTripMatcher {
    constructor(private readonly schedule: Schedule) {}

    /** Indexed by line alone: a line has few enough trips to scan for a number, and one map is half the build. */
    private tripsOf(lineNumber: string): string[] | undefined {
        let index = indexes.get(this.schedule);
        if (!index) {
            index = new Map();
            for (const tripId in this.schedule.trips) {
                const lineStart = tripId.indexOf('-') + 1;
                const lineEnd = tripId.indexOf('-', lineStart);
                const end = lineEnd === -1 ? tripId.length : lineEnd;
                if (lineStart <= 1 || end <= lineStart) continue;
                const line = tripId.slice(lineStart, end);
                const trips = index.get(line);
                if (trips) trips.push(tripId);
                else index.set(line, [tripId]);
            }
            indexes.set(this.schedule, index);
        }
        return index.get(lineNumber);
    }

    /** The line's trips by spoj number, so a match looks its candidates up instead of scanning the line per vehicle. */
    private tripsByNumber(lineNumber: string): Map<string, string[]> | undefined {
        let byLine = numberIndexes.get(this.schedule);
        if (!byLine) {
            byLine = new Map();
            numberIndexes.set(this.schedule, byLine);
        }
        let byNumber = byLine.get(lineNumber);
        if (!byNumber) {
            const trips = this.tripsOf(lineNumber);
            if (!trips) return undefined;
            byNumber = new Map();
            // A spoj answers to itself and, for a train, to every number it joins.
            for (const tripId of trips) {
                const spoj = tripId.slice(0, tripId.indexOf('-'));
                addTrip(byNumber, spoj, tripId);
                if (spoj.includes(DUK_CONFIG.TRIP_NUMBER_SEPARATOR)) {
                    for (const number of spoj.split(DUK_CONFIG.TRIP_NUMBER_SEPARATOR)) addTrip(byNumber, number, tripId);
                }
            }
            byLine.set(lineNumber, byNumber);
        }
        return byNumber;
    }

    /** The trip a report names: a bus by its CIS line and spoj, a train by its number. */
    matchReport(report: Pick<DukVehicleReport, 'lineNumber' | 'tripNumber' | 'trainNumber'>, ctx: LocalClock): TripMatch | null {
        if (report.lineNumber) return report.tripNumber !== null ? this.match(report.lineNumber, report.tripNumber, ctx) : null;
        return report.trainNumber !== null ? this.match(DUK_CONFIG.TRAIN_TRIP_LINE, report.trainNumber, ctx) : null;
    }

    match(lineNumber: string, tripNumber: number, ctx: LocalClock): TripMatch | null {
        const candidates = this.tripsByNumber(lineNumber)?.get(String(tripNumber));
        if (!candidates?.length) return null;

        // Yesterday's trips are shifted back a day, so one still running past midnight is placed correctly.
        // The last option trusts the feed over the timetable calendar: operators do run trips on days
        // their JDF codes exclude, and line, number and time together still identify the trip.
        const options = [
            { bit: dayBit(this.schedule, ctx.date), offsetMins: 0 },
            { bit: dayBit(this.schedule, ctx.previousDate), offsetMins: -DAY_MINS },
            { bit: ANY_DAY, offsetMins: 0 },
            { bit: ANY_DAY, offsetMins: -DAY_MINS },
        ];

        for (const option of options) {
            if (!option.bit) continue;
            for (const tripId of candidates) {
                const window = this.schedule.trips[tripId];
                if (option.bit !== ANY_DAY && !operatesOnDay(window, option.bit)) continue;
                if (isWithinMatchWindow(window, ctx.mins, option.offsetMins)) {
                    return { tripId, offsetMins: option.offsetMins };
                }
            }
        }

        return null;
    }

    /** The line's trips the timetable runs today (or yesterday past midnight) within `marginMins` of now. */
    runningNow(lineNumber: string, ctx: LocalClock, marginMins: number): TripMatch[] {
        return runningTrips(this.schedule, this.tripsOf(lineNumber) ?? [], ctx, marginMins);
    }
}
