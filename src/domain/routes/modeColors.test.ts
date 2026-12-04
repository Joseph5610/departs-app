import { describe, expect, it } from 'vitest';
import type { RouteType } from '@/types';
import { networkModeColors } from './modeColors';

const DEFAULTS: Record<RouteType, string> = {
    metro: '#M', train: '#T', tram: '#R', trolleybus: '#Y', bus: '#B', ferry: '#F', funicular: '#L', unknown: '#U',
};

describe('networkModeColors', () => {
    it('lays the published colours over the defaults', () => {
        expect(networkModeColors(DEFAULTS, { train: '#6B4BA0', bus: '#102D69' })).toEqual({ ...DEFAULTS, train: '#6B4BA0', bus: '#102D69' });
    });

    it('ignores a key that names no mode', () => {
        expect(networkModeColors(DEFAULTS, { '2': '#000000' })).toEqual(DEFAULTS);
    });

    it('keeps the defaults themselves when the network publishes none', () => {
        expect(networkModeColors(DEFAULTS, undefined)).toBe(DEFAULTS);
    });
});
