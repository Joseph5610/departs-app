import type { CityConfig } from '../../_core/cityConfig';
import { LruCache } from '../../_core/feed/LruCache';
import { currentBuild } from '../../_core/staticData';
import { MEMORY_CACHE_TTL } from '../../_core/feed/cacheManager';
import type { Schedule } from './schedule';
import { indexStopTimes, tripTimesOf, type StopTimesFile, type StopTimesIndex, type TripTimes } from '../../../shared/stopTimes';
import { GTFS_CONFIG, tripBucketId } from './config';
import { getTripStops, isLocated } from './tripStops';
import { timeToSeconds } from '../../../shared/time';

const STOP_TIMES = GTFS_CONFIG.STOP_TIMES;

/** A trip's calls; `sequence` is each one's position in the trip's full stop list, only set when read from a trip bucket. */
export type TripCalls = TripTimes & { sequence?: number[] };

/** Hour files are large, so an isolate keeps only the few it is actually serving from. */
const hourFiles = new LruCache<StopTimesIndex>({
    maxEntries: STOP_TIMES.HOURS_CACHED,
    ttlMs: MEMORY_CACHE_TTL.TWO_HOURS_MS,
});

/** An hour that just failed is not asked for again on the next poll. */
const failedHours = new LruCache<true>({
    maxEntries: STOP_TIMES.HOURS_PER_DAY,
    ttlMs: STOP_TIMES.FAILURE_TTL_MS,
});

/**
 * The timetable positions of every trip running in one hour of the operating day.
 *
 * Read per trip this is one subrequest per candidate vehicle, which on a fresh isolate runs past the
 * Workers subrequest limit; an hour is a single request of a few hundred kilobytes.
 */
async function loadHour(city: CityConfig, hour: number): Promise<StopTimesIndex | null> {
    const name = String(hour).padStart(2, '0');
    const build = await currentBuild(city.slug);
    const cacheKey = `${build.key}:${name}`;
    const cached = hourFiles.get(cacheKey);
    if (cached) return cached;
    if (failedHours.get(cacheKey)) return null;

    const res = await build.fetch(`stop_times/${name}.json`).catch(() => null);
    if (!res || !res.ok) {
        console.warn(`[${city.slug}] No stop times for hour ${name}: ${res?.status ?? 'fetch failed'}`);
        failedHours.set(cacheKey, true);
        return null;
    }

    const file = await res.json().catch(() => null) as StopTimesFile | null;
    if (!file) {
        console.error(`[${city.slug}] Unreadable stop times for hour ${name}`);
        failedHours.set(cacheKey, true);
        return null;
    }

    const index = indexStopTimes(file);
    hourFiles.set(cacheKey, index);
    return index;
}

/**
 * Reads trips out of the hour files, an hour at a time.
 *
 * A vehicle's trip is usually running now, but one waiting at a terminus belongs to an hour still to
 * come. The first few such trips are left to their own small buckets; only an hour asked for more
 * often is loaded whole, and never more than `STOP_TIMES.HOURS_PER_REQUEST` of them.
 */
export class TripTimesLookup {
    /** In-flight loads are shared: every vehicle of a request asks at the same moment. */
    private readonly hours = new Map<number, Promise<StopTimesIndex | null>>();
    private readonly bucketsRead = new Set<string>();
    /** Trips asked for from each hour not loaded yet. */
    private readonly stragglers = new Map<number, Set<string>>();

    private constructor(
        private readonly city: CityConfig,
        private readonly schedule: Schedule | null,
        private readonly currentHour: number,
        private readonly running: StopTimesIndex | null
    ) {
        this.hours.set(currentHour, Promise.resolve(running));
    }

    /** Without a schedule nothing can be matched, so no hour is loaded either. */
    static async create(city: CityConfig, schedule: Schedule | null, minutesOfDay: number): Promise<TripTimesLookup> {
        const hour = Math.floor(minutesOfDay / 60);
        return new TripTimesLookup(city, schedule, hour, schedule ? await loadHour(city, hour) : null);
    }

    /**
     * Whether this request may still read a trip from its own bucket.
     *
     * The hour files exist so a request does not make one subrequest per candidate trip. Stragglers
     * - a trip the file does not carry, or the whole file missing before a data rollout - are still
     * read from their buckets, but only from so many distinct ones, since that is what costs a
     * subrequest. A bucket already read is free.
     */
    allowBucketRead(tripId: string): boolean {
        const bucket = tripBucketId(tripId);
        if (this.bucketsRead.has(bucket)) return true;
        if (this.bucketsRead.size >= STOP_TIMES.BUCKETS_PER_REQUEST) return false;
        this.bucketsRead.add(bucket);
        return true;
    }

    /** The trip's calls from the hour files, else from its own bucket while this request may still read one. */
    async trip(tripId: string): Promise<TripCalls | null> {
        return await this.get(tripId) ?? (this.allowBucketRead(tripId) ? await readTripTimes(this.city, tripId) : null);
    }

    async get(tripId: string): Promise<TripCalls | null> {
        const now = this.running ? tripTimesOf(this.running, tripId) : undefined;
        if (now) return now;
        if (!this.running) return null;

        const window = this.schedule?.trips[tripId];
        if (!window) return null;

        const hour = Math.floor(window[0] / 60) % STOP_TIMES.HOURS_PER_DAY;
        if (hour === this.currentHour) return null;

        let pending = this.hours.get(hour);
        if (!pending) {
            let waiting = this.stragglers.get(hour);
            if (!waiting) this.stragglers.set(hour, waiting = new Set());
            waiting.add(tripId);
            if (waiting.size <= STOP_TIMES.STRAGGLERS_PER_HOUR || this.hours.size >= STOP_TIMES.HOURS_PER_REQUEST) return null;
            pending = loadHour(this.city, hour);
            this.hours.set(hour, pending);
        }
        const index = await pending;
        return (index && tripTimesOf(index, tripId)) ?? null;
    }
}

/** A trip's calls from its own bucket: one read, which also carries the stop sequences. */
export async function readTripTimes(city: CityConfig, tripId: string): Promise<TripCalls | null> {
    const stops = (await getTripStops(city, tripId)).filter(isLocated);
    if (stops.length === 0) return null;
    return {
        stopIds: stops.map(s => s.id),
        sequence: stops.map(s => s.sequence),
        arrivalSecs: stops.map(s => timeToSeconds(s.arrival_time || s.departure_time)),
        departureSecs: stops.map(s => timeToSeconds(s.departure_time || s.arrival_time)),
        coords: stops.map(s => [s.coordinates[0], s.coordinates[1]]),
    };
}
