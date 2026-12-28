/**
 * Addressing of the departs-data static files, as both the app and the server read them. Each dataset (a city,
 * `indoor`, `platforms`) is published one build at a time under `<dataset>/<build>/`, and `<dataset>/current.json`
 * names that build. A build's files never change, so any copy of them is current for as long as its build is.
 */
import { SITE } from './site';

/** How long a dataset's build is used before `current.json` is read again. */
export const DATA_BUILD_CHECK_MS = 3 * 60_000;

/** A file missing from a build has `current.json` read again, but not sooner than this after the last read. */
export const DATA_BUILD_RECHECK_MS = 10_000;

/** `<dataset>/current.json`, under a URL that changes every `maxAgeMs`, so no cache keeps it longer; `DATA_BUILD_RECHECK_MS` after a missing file, or a cached copy would name the replaced build again. */
export const dataBuildUrl = (dataset: string, nowMs: number, maxAgeMs = DATA_BUILD_CHECK_MS): string =>
    `${SITE.STATIC_DATA_URL}/${dataset}/current.json?t=${Math.floor(nowMs / maxAgeMs)}`;

/** The build a `current.json` names; null when it names none. */
export function readDataBuild(file: unknown): string | null {
    if (typeof file !== 'object' || file === null || !('build' in file)) return null;
    return typeof file.build === 'string' && /^[0-9a-z]+$/.test(file.build) ? file.build : null;
}

/** Why a dataset stopped updating, as departs-data `scripts/lib/failure.ts` names it. */
export const DATA_BUILD_FAILURE_CODES = ['source_unreachable', 'source_broken', 'source_expired', 'suspicious_data', 'build_error'] as const;
export type DataBuildFailureCode = (typeof DATA_BUILD_FAILURE_CODES)[number];

/** A failed build: the published one stays, and `current.json` says why no newer one came. */
export interface DataBuildFailure {
    code: DataBuildFailureCode;
    /** One line from the build, in English, for riders curious about the cause. */
    detail: string;
    /** ISO time of the first failed run since the published build. */
    since: string;
}

const isFailureCode = (code: unknown): code is DataBuildFailureCode =>
    (DATA_BUILD_FAILURE_CODES as readonly unknown[]).includes(code);

/** The failure a `current.json` reports; null while its builds succeed. An unknown code reads as `build_error`. */
export function readDataBuildFailure(file: unknown): DataBuildFailure | null {
    if (typeof file !== 'object' || file === null || !('failure' in file)) return null;
    const { failure } = file;
    if (typeof failure !== 'object' || failure === null) return null;
    const { code, detail, since } = failure as Record<string, unknown>;
    if (typeof since !== 'string' || Number.isNaN(Date.parse(since))) return null;
    return {
        code: isFailureCode(code) ? code : 'build_error',
        detail: typeof detail === 'string' ? detail : '',
        since,
    };
}

/** A file of a dataset's build. */
export const staticDataUrl = (dataset: string, build: string, path: string): string =>
    `${SITE.STATIC_DATA_URL}/${dataset}/${build}/${path}`;
