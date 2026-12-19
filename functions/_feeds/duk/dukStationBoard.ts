import * as z from 'zod/mini';
import { appClient } from '../../_core/ApiClient';
import type { CityConfig } from '../../_core/cityConfig';
import { LruCache } from '../../_core/feed/LruCache';
import { bool, isFields, num, str, strOrNum } from '../../_core/utils/fields';
import { DUK_CONFIG } from './config';

/** Shape check only: each departure is read field by field by `readBoardDeparture`. */
const boardSchema = z.lazy(() => z.object({ DeparturesList: z.nullish(z.array(z.unknown())) }));

/** One departure from a Portabo station board. */
export interface DukBoardDeparture {
    line: string;
    direction: string;
    /** Portabo post; `VIRTUAL_POST` when the board does not know the platform. */
    post: string | null;
    scheduledMs: number;
    expectedMs: number;
    /** Seconds; null when the time is timetable-only, without live tracking. */
    delay: number | null;
    traction: number | null;
    notes: string[];
}

/** Boards per node and post, bounded because the keyspace grows with every stop a user opens. */
const boardCache = new LruCache<{ board: DukBoardDeparture[]; fetchedAt: number }>({
    maxEntries: DUK_CONFIG.BOARD_CACHE_MAX_ENTRIES,
    ttlMs: DUK_CONFIG.BOARD_MAX_STALE_MS,
});

/** `H:MM:SS`, optionally negative, to seconds. */
function parseDelay(value: string | null | undefined): number | null {
    const m = /^(-)?(\d+):(\d{2}):(\d{2})$/.exec(value?.trim() ?? '');
    if (!m) return null;
    const secs = Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4]);
    return m[1] ? -secs : secs;
}

/**
 * A Portabo station board: the authoritative DÚK departures, including trains and trolleybuses,
 * with live delays. Post `0` is the whole station, any other post that platform only. Null when the
 * upstream fails. Portabo needs seconds for a busy station, so a board held past `BOARD_FRESH_MS`
 * is still answered with and refreshed through `schedule` (the request's `waitUntil`) where given.
 */
export async function getDukStationBoard(
    city: CityConfig,
    node: string,
    post: string,
    schedule?: (task: Promise<unknown>) => void
): Promise<DukBoardDeparture[] | null> {
    const cacheKey = `${city.slug}:${node}:${post}`;
    const cached = boardCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < DUK_CONFIG.BOARD_FRESH_MS) return cached.board;
    if (cached && schedule) {
        schedule(loadBoard(city, node, post, cacheKey));
        return cached.board;
    }
    return loadBoard(city, node, post, cacheKey);
}

/** An empty board is Portabo's answer, not a failure; only an unreachable upstream is retried. */
async function loadBoard(city: CityConfig, node: string, post: string, cacheKey: string): Promise<DukBoardDeparture[] | null> {
    const baseUrl = city.feed?.baseUrl;
    if (typeof baseUrl !== 'string') return null;

    for (let attempt = 1; attempt <= DUK_CONFIG.BOARD_FETCH_ATTEMPTS; attempt++) {
        const board = await fetchBoard(baseUrl, node, post);
        if (board) {
            boardCache.set(cacheKey, { board, fetchedAt: Date.now() });
            return board;
        }
    }
    return null;
}

async function fetchBoard(baseUrl: string, node: string, post: string): Promise<DukBoardDeparture[] | null> {
    try {
        const res = await appClient.fetch(`${baseUrl}/GetStationDeparturesWCount/${encodeURIComponent(node)}/${encodeURIComponent(post)}/${DUK_CONFIG.BOARD_DEPARTURE_COUNT}/0`, {
            timeoutMs: DUK_CONFIG.BOARD_TIMEOUT_MS,
            headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
            console.warn(`[DUK] Board fetch failed for node ${node}: ${res.status}`);
            return null;
        }
        const parsed = boardSchema.safeParse(await res.json());
        if (!parsed.success) return null;

        const board: DukBoardDeparture[] = [];
        for (const raw of parsed.data.DeparturesList ?? []) {
            const departure = readBoardDeparture(raw);
            if (departure) board.push(departure);
        }
        return board;
    } catch (e) {
        console.warn(`[DUK] Board fetch error for node ${node}:`, e);
        return null;
    }
}

/** One departure of a Portabo board, every field type-checked as it is read; null without a line or a readable timetable time. */
export function readBoardDeparture(raw: unknown): DukBoardDeparture | null {
    if (!isFields(raw)) return null;
    const line = strOrNum(raw.LineName);
    const scheduled = str(raw.TODepartureDT);
    if (line === undefined || scheduled === undefined) return null;
    const scheduledMs = Date.parse(scheduled);
    if (Number.isNaN(scheduledMs)) return null;

    const expected = str(raw.DepartureDT);
    const expectedMs = expected ? Date.parse(expected) : NaN;
    const post = num(raw.StationPost);
    const notes = Array.isArray(raw.informations) ? raw.informations.filter((note): note is string => typeof note === 'string') : [];
    return {
        line: String(line).trim(),
        direction: str(raw.Direction)?.trim() ?? '',
        post: post === undefined ? null : String(post),
        scheduledMs,
        expectedMs: Number.isNaN(expectedMs) ? scheduledMs : expectedMs,
        delay: bool(raw.DepartureTimeOnlyByTO) === false ? parseDelay(str(raw.Delay)) : null,
        traction: num(raw.Traction) ?? null,
        notes,
    };
}
