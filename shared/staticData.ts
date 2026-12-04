/**
 * Addressing of the departs-data static files, as both the app and the server read them. Each dataset (a city,
 * `indoor`, `platforms`) is published one build at a time under `<dataset>/<build>/`, and `<dataset>/current.json`
 * names that build. A build's files never change, so any copy of them is current for as long as its build is.
 */
import { SITE } from './site';

/** How long a dataset's build is used before `current.json` is read again. */
export const DATA_BUILD_CHECK_MS = 60_000;

/** `<dataset>/current.json`, under a URL that changes every `DATA_BUILD_CHECK_MS`, so no cache keeps it longer. */
export const dataBuildUrl = (dataset: string, nowMs: number): string =>
    `${SITE.STATIC_DATA_URL}/${dataset}/current.json?t=${Math.floor(nowMs / DATA_BUILD_CHECK_MS)}`;

/** The build a `current.json` names; null when it names none. */
export function readDataBuild(file: unknown): string | null {
    if (typeof file !== 'object' || file === null || !('build' in file)) return null;
    return typeof file.build === 'string' && /^[0-9a-z]+$/.test(file.build) ? file.build : null;
}

/** A file of a dataset's build; a null build is the unversioned layout data published before builds. */
export const staticDataUrl = (dataset: string, build: string | null, path: string): string =>
    build === null ? `${SITE.STATIC_DATA_URL}/${dataset}/${path}` : `${SITE.STATIC_DATA_URL}/${dataset}/${build}/${path}`;
