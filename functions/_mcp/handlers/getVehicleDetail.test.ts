import { describe, expect, it } from 'vitest';
import type { CityUseCases } from '../../_domain/useCases';
import type { AppVehicleDetail } from '../../_core/types';
import type { McpContext } from '../types';
import { ApiError } from '../../_core/errors';
import { handleGetVehicleDetail } from './getVehicleDetail';

const ctx = { env: {}, waitUntil: () => undefined } as unknown as McpContext;
const cityAnswering = (getVehicleDetail: () => Promise<AppVehicleDetail>) => ({ detail: { getVehicleDetail } }) as unknown as CityUseCases;

describe('handleGetVehicleDetail', () => {
    it('reports an unknown trip as not found, not as an outage', async () => {
        const city = cityAnswering(() => Promise.reject(new ApiError('The data provider returned an error (HTTP 404).', 404)));
        const result = await handleGetVehicleDetail({ trip_id: 'nope' }, ctx, city, 'prague');
        expect(result).toEqual({ error: expect.stringContaining("No trip 'nope' found in prague") });
    });

    it('lets an upstream failure through as an error', async () => {
        const city = cityAnswering(() => Promise.reject(new ApiError('upstream down', 502)));
        await expect(handleGetVehicleDetail({ trip_id: 't' }, ctx, city, 'prague')).rejects.toThrow('upstream down');
    });

    it('asks for a trip id when none is given', async () => {
        const city = cityAnswering(() => Promise.reject(new Error('not called')));
        expect(await handleGetVehicleDetail({}, ctx, city, 'brno')).toEqual({ error: expect.stringContaining('trip_id') });
    });
});
