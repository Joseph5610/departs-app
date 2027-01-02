import { describe, expect, it } from 'vitest';
import { indexLines, resolveLine } from './lines';

describe('resolveLine over indexLines', () => {
    const routes = { L99D99: { name: 'N99' }, L120D99: { name: 'x120' }, L4: { name: '4' }, L1264: { name: 'L4' } };
    const { byName, byKordisNumeric } = indexLines(routes);
    const resolve = (line: string) => resolveLine(line, new Map(Object.entries(routes)), byName, byKordisNumeric)?.name;

    it('takes a route id first, then a name in any case, then the KORDIS number', () => {
        expect(resolve('L4')).toBe('4');
        expect(resolve('n99')).toBe('N99');
        expect(resolve('99')).toBe('N99');
        expect(resolve('120')).toBe('x120');
        expect(resolve('7')).toBeUndefined();
    });
});
