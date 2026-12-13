import { describe, expect, it } from 'vitest';
import { toClosure, type JihlavaClosure } from '../../../_feeds/jihlava/jihlavaClosuresFeed';
import { closureAlerts, closureLines } from './closures';

const NOTICE = 'Vážení cestující, z důvodu kompletní rekonstrukce je uzavřena ulice 17. listopadu. Linky B a F vynechávají zastávku 17. listopadu a jsou vedeny odklonem ulicemi Jiráskova a Vrchlického. Linka H je vedena odkloněm ulicí Žižkovou před zastávky Fibichova, Žižkova a U Hřbitova. Linka H neobsluhuje zastávky 17. listopadu a Na Hliništi.';
const FROM = Date.UTC(2026, 6, 5, 22);
const TO = Date.UTC(2027, 6, 30, 22);

const closure = (patch: Partial<JihlavaClosure>): JihlavaClosure => ({
    id: '{A}', kind: 'uzavírka', title: 'UZAVÍRKA ULICE 17. LISTOPADU', text: null, from: FROM, to: TO, location: null, ...patch,
});

describe('closureLines', () => {
    it('reads the lines a notice lists after "linka" or "linky"', () => {
        expect(closureLines(NOTICE)).toEqual(['B', 'F', 'H']);
        expect(closureLines('Linky 3, 5 a C jedou odklonem.')).toEqual(['3', '5', 'C']);
    });

    it('names none without such a phrase', () => {
        expect(closureLines('Uzavírka ulice Jiráskova.')).toBeUndefined();
        expect(closureLines(null)).toBeUndefined();
    });
});

describe('closureAlerts', () => {
    // The city draws one closure as two points (one with the notice, one titled otherwise) and a line.
    it('joins the features of one closure into one alert', () => {
        const alerts = closureAlerts([
            closure({ id: '{P1}', title: 'UZAVÍRKA 17. LISTOPADU', text: NOTICE, location: { lat: 49.4, lon: 15.59 } }),
            closure({ id: '{P2}' }),
            closure({ id: '{L1}', text: NOTICE, location: { lat: 49.41, lon: 15.6 } }),
        ], 'https://example.test');

        expect(alerts).toEqual([{
            type: 'exclusion',
            title: 'UZAVÍRKA ULICE 17. LISTOPADU',
            description: NOTICE,
            link: 'https://example.test',
            valid_from: '2026-07-05T22:00:00.000Z',
            valid_to: '2027-07-30T22:00:00.000Z',
            guid: 'closure_{P1}',
            priority: 'normal',
            lines: ['B', 'F', 'H'],
            effect: '4',
            location: { lat: 49.4, lon: 15.59 },
        }]);
    });

    it('keeps closures of other dates apart', () => {
        const alerts = closureAlerts([closure({}), closure({ id: '{B}', to: TO + 86_400_000 })], 'https://example.test');
        expect(alerts.map(alert => alert.guid)).toEqual(['closure_{A}', 'closure_{B}']);
    });
});

describe('toClosure', () => {
    it('reads a point or a line feature, a line placed at its middle vertex', () => {
        const attributes = { typ: 'uzavírka', popis: ' UZAVÍRKA ', poznamka: '', datum_od: FROM, datum_do: null, globalid: '{X}' };
        expect(toClosure({ attributes, geometry: { x: 15.59, y: 49.4 } })).toEqual({ id: '{X}', kind: 'uzavírka', title: 'UZAVÍRKA', text: null, from: FROM, to: null, location: { lat: 49.4, lon: 15.59 } });
        expect(toClosure({ attributes, geometry: { paths: [[[15.5, 49.3], [15.6, 49.4], [15.7, 49.5]]] } })?.location).toEqual({ lat: 49.4, lon: 15.6 });
    });

    it('skips a feature without a title', () => {
        expect(toClosure({ attributes: { popis: null } })).toBeNull();
    });
});
