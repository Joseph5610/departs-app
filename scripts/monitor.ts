/**
 * Health check of every city (`.github/workflows/monitor.yml`): live vehicles from production and the
 * data build named in `current.json`. It posts to Discord only when a city goes down or recovers, plus one
 * summary each morning. The previous state is a JSON file the workflow keeps in the Actions cache.
 *
 * Run locally: `node scripts/monitor.ts` (no `DISCORD_WEBHOOK_URL` = print instead of posting).
 */
import fs from 'node:fs';
import { CITY_FACTS } from '../shared/cities.ts';
import { SITE } from '../shared/site.ts';

const STATE_FILE = process.env.MONITOR_STATE_FILE ?? 'monitor-state.json';
const WEBHOOK = process.env.DISCORD_WEBHOOK_URL;
/** Positions older than this mean the feed stopped, even when the API still answers. */
const STALE_AFTER_MIN = 20;
/** Local hours in which a city with no vehicle at all counts as down; at night an empty map is normal. */
const SERVICE_HOURS = { from: 6, to: 22 };
/** The day's summary goes out with the first run after this hour (Europe/Prague); GitHub skips many scheduled runs. */
const SUMMARY_HOUR = 7;
/** Discord refuses longer messages. */
const MAX_MESSAGE_LENGTH = 2000;

interface Check {
    ok: boolean;
    /** One line for the message: what is wrong, or how many vehicles run. */
    text: string;
}

/** Failing checks by `<city>:<check>`. */
type Outages = Record<string, { downSince: string; text: string } | undefined>;

interface State {
    outages: Outages;
    /** Prague date (YYYY-MM-DD) of the last summary. */
    summaryDate?: string;
}

const localHour = (timezone: string, now: Date): number =>
    Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone }).format(now));

async function getJson(url: string): Promise<unknown> {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'departs-monitor' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** Newest position time in the answer; `last_updated` only where features carry none, since some feeds set it to the response time. */
function newestPositionMs(features: unknown[], lastUpdated: string | undefined): number {
    let newest = NaN;
    for (const feature of features) {
        const stamp = (feature as { properties?: { origin_timestamp?: unknown } }).properties?.origin_timestamp;
        const ms = typeof stamp === 'string' ? Date.parse(stamp) : NaN;
        if (Number.isFinite(ms) && !(ms <= newest)) newest = ms;
    }
    return Number.isFinite(newest) ? newest : lastUpdated ? Date.parse(lastUpdated) : NaN;
}

async function checkVehicles(slug: string, timezone: string, now: Date): Promise<Check> {
    let body: { features?: unknown[]; status?: string; last_updated?: string } | null;
    try {
        body = await getJson(`${SITE.URL}/api/${slug}/vehicles`) as typeof body;
    } catch (err) {
        return { ok: false, text: `API vozidiel neodpovedá (${message(err)})` };
    }
    if (body === null || typeof body !== 'object') return { ok: false, text: 'API vozidiel vrátilo neplatnú odpoveď' };
    if (body.status === 'upstream_offline') return { ok: false, text: 'feed dopravcu je offline (upstream_offline)' };
    const features = Array.isArray(body.features) ? body.features : [];
    const hour = localHour(timezone, now);
    const inService = hour >= SERVICE_HOURS.from && hour < SERVICE_HOURS.to;
    if (features.length === 0) return inService ? { ok: false, text: '0 vozidiel v prevádzkovom čase' } : { ok: true, text: '0 vozidiel (mimo prevádzky)' };
    const newest = newestPositionMs(features, body.last_updated);
    const ageMin = Math.round((now.getTime() - newest) / 60_000);
    if (Number.isFinite(newest) && ageMin > STALE_AFTER_MIN) return { ok: false, text: `najnovšia poloha je stará ${ageMin} min` };
    return { ok: true, text: `${features.length} vozidiel` };
}

async function checkData(slug: string): Promise<Check> {
    let file: { build?: string; failure?: { code?: string; detail?: string } } | null;
    try {
        file = await getJson(`${SITE.STATIC_DATA_URL}/${slug}/current.json?t=${Date.now()}`) as typeof file;
    } catch (err) {
        return { ok: false, text: `current.json sa nenačítal (${message(err)})` };
    }
    if (!file?.build) return { ok: false, text: 'current.json nemenuje žiadny build' };
    if (file.failure) return { ok: false, text: `posledný build dát zlyhal: \`${file.failure.code}\` ${file.failure.detail ?? ''}`.trim() };
    return { ok: true, text: 'dáta OK' };
}

async function post(content: string): Promise<void> {
    if (!WEBHOOK) {
        console.log(`--- Discord ---\n${content}`);
        return;
    }
    const res = await fetch(WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Texts come from feeds and builds: never let them ping @everyone or a role.
        body: JSON.stringify({ username: 'departs monitor', content: content.slice(0, MAX_MESSAGE_LENGTH), allowed_mentions: { parse: [] } }),
        signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Discord HTTP ${res.status}: ${await res.text()}`);
}

const duration = (fromIso: string, now: Date): string => {
    const min = Math.round((now.getTime() - Date.parse(fromIso)) / 60_000);
    return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

async function main(): Promise<void> {
    const now = new Date();
    const saved: Partial<State> = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<State> : {};
    const previous = saved.outages ?? {};
    const next: Outages = {};
    const alerts: string[] = [];
    const summary: string[] = [];

    const cities = Object.values(CITY_FACTS);
    const results = await Promise.all(cities.map(async city => {
        const [vehicles, data] = await Promise.all([checkVehicles(city.slug, city.timezone, now), checkData(city.slug)]);
        return { city, checks: { vehicles, data } };
    }));

    for (const { city, checks } of results) {
        console.log(`${city.slug}: ${checks.vehicles.text}; ${checks.data.text}`);
        const down: string[] = [];
        // Each check keeps its own state, so a new outage in a city already down for another reason is still posted.
        for (const [name, check] of Object.entries(checks)) {
            const key = `${city.slug}:${name}`;
            const was = previous[key];
            if (!check.ok) {
                const downSince = was?.downSince ?? now.toISOString();
                next[key] = { downSince, text: check.text };
                if (!was) alerts.push(`🔴 **${city.name}**: ${check.text}`);
                down.push(`${check.text} (od ${duration(downSince, now)})`);
            } else if (was) {
                alerts.push(`✅ **${city.name}** OK po ${duration(was.downSince, now)}: ${check.text}`);
            }
        }
        summary.push(down.length > 0 ? `🔴 ${city.name}: ${down.join('; ')}` : `✅ ${city.name}: ${checks.vehicles.text}`);
    }

    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(now);
    const isSummaryDue = saved.summaryDate !== today && localHour('Europe/Prague', now) >= SUMMARY_HOUR;
    const isSummaryRun = process.env.MONITOR_SUMMARY === '1' || isSummaryDue;
    const parts = [...alerts];
    if (isSummaryRun) parts.push('**Denný prehľad departs.app**', ...summary);
    if (parts.length > 0) await post(parts.join('\n'));
    // Only after the post went out: a failed post leaves the old state, so the next run reports it again.
    const state: State = { outages: next, summaryDate: isSummaryRun ? today : saved.summaryDate };
    fs.writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
}

await main();
