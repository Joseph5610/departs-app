import { QueryClient } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { routesQueryOptions } from './useRouteMetadata';
import { stopsQueryOptions } from './useStops';

afterEach(() => vi.unstubAllGlobals());

it("takes the routes of the stops' own build over an older copy whose route ids changed", async () => {
    const files: Record<string, unknown> = {
        'current.json': { build: 'b2' },
        'stops.json': { version: 1, stations: [{ id: 'U1', name: 'Trojica', pos: [21, 49] }], platforms: [{ id: '1', station: 'U1', pos: [21, 49], routes: ['1388_1'] }], entrances: [] },
        'routes.json': { '1388_1': { name: '1', type: 'trolleybus', route_color: '#55D400' } },
    };
    vi.stubGlobal('window', { location: { origin: 'https://app.test' } });
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) =>
        Response.json(files[new URL(input instanceof Request ? input.url : String(input)).pathname.split('/').pop()!]));
    const client = new QueryClient();
    client.setQueryData(routesQueryOptions('presov').queryKey, { build: 'a1', file: { '1387_1': { name: '1', type: 'trolleybus', route_color: '#55D400' } } });

    const { select, ...options } = stopsQueryOptions('presov');
    const model = select(await client.fetchQuery({ ...options, persister: undefined }));

    expect(model.stations[0]?.lines).toEqual([{ name: '1', type: 'trolleybus', route_color: '#55D400' }]);
});
