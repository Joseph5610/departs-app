import type { Env } from '../../_core/types';
import { CACHE_TTL, ERROR_MESSAGES } from '../../_core/config';
import { UpstreamError } from '../../_core/errors';
import { golemioClient } from './GolemioClient';
import { readInfotext, type GolemioInfotext } from './schemas/infotexts';

/** PID's current infotexts; a malformed one is dropped rather than failing the rest. */
export async function getGolemioInfotexts(env: Env): Promise<GolemioInfotext[]> {
    const response = await golemioClient.fetch("/v3/pid/infotexts", env, {
        cacheTtl: CACHE_TTL.INFOTEXTS
    });

    if (!response.ok) {
        throw new UpstreamError(ERROR_MESSAGES.UPSTREAM_ERROR(response.status), response.status);
    }

    const rawData: unknown = await response.json();
    if (!Array.isArray(rawData)) {
        console.error("Critical Golemio Infotext structural change: not an array");
        throw new UpstreamError(ERROR_MESSAGES.UPSTREAM_ERROR(502));
    }

    const infotexts: GolemioInfotext[] = [];
    for (const raw of rawData) {
        if (raw === null) continue;
        const infotext = readInfotext(raw);
        if (infotext) infotexts.push(infotext);
        else console.warn("Skipping invalid Infotext:", raw);
    }
    return infotexts;
}
