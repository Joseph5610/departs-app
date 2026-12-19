import { describe, expect, it } from 'vitest';
import { validateToolArgs } from './validation';

describe('validateToolArgs', () => {
    it('accepts the arguments a tool declares', () => {
        expect(validateToolArgs('get_next_departures', { city: 'brno', stop_id: 'U1146Z2', limit: 3 })).toMatchObject({ city: 'brno', stop_id: 'U1146Z2', limit: 3 });
    });

    it('rejects a city outside the enum', () => {
        expect(() => validateToolArgs('get_next_departures', { city: 'wien', stop_id: 'x' })).toThrow();
    });

    it('rejects a limit that is not a positive integer', () => {
        expect(() => validateToolArgs('get_next_departures', { stop_id: 'x', limit: -5 })).toThrow();
    });

    it('requires trip_id for the vehicle detail', () => {
        expect(() => validateToolArgs('get_vehicle_detail', {})).toThrow();
    });
});
