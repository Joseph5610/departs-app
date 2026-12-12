const BASE = "https://opendata.zilina.sk/api/datasets/v1/public-transport";
const TARGETS = ["vehicles/list", "routes/list", "stops/list"];

async function probe(path: string) {
    const started = Date.now();
    try {
        const res = await fetch(`${BASE}/${path}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
            signal: AbortSignal.timeout(20000),
        });
        const body = await res.text();
        return {
            path,
            status: res.status,
            ms: Date.now() - started,
            bytes: body.length,
            server: res.headers.get("server"),
            head: body.slice(0, 200),
        };
    } catch (error) {
        return { path, ms: Date.now() - started, error: String(error) };
    }
}

export const onRequestGet: PagesFunction = async ({ request }) => {
    const results = await Promise.all(TARGETS.map(probe));
    const colo = (request as Request & { cf?: { colo?: string } }).cf?.colo;
    return Response.json({ colo, results });
};
