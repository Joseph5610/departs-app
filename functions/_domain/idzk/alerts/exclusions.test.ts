import { describe, expect, it } from 'vitest';
import type { AppAlert } from '../../../_core/types';
import { readRssItems } from '../../../_core/utils/rssItems';
import { mapIdzkExclusions, withMissingExclusions } from './exclusions';

const rss = (description: string, categories = '') => `<rss><channel><title>Výluky</title><item>
<title>Omezení - Fryšták</title><link>https://www.idzk.cz/x</link><guid isPermaLink="false">vyluka-27</guid>${categories}
<description>${description}</description><content:encoded><![CDATA[<p>html</p>]]></content:encoded>
</item></channel></rss>`;
const map = (description: string, categories?: string) => mapIdzkExclusions(readRssItems(rss(description, categories)), 'Europe/Prague')[0];

describe('mapIdzkExclusions', () => {
    it('reads validity and lines from the closing rows and drops them from the text', () => {
        expect(map('Zastávka je přesunuta.\n\nLinky 442 a 443 jedou jinudy.\nPlatnost: 23. 3. 2026 – 31. 7. 2026\nDotčené linky: 150, 442')).toEqual({
            type: 'exclusion',
            title: 'Omezení - Fryšták',
            description: 'Zastávka je přesunuta.\n\nLinky 442 a 443 jedou jinudy.',
            link: 'https://www.idzk.cz/x',
            valid_from: '2026-03-22T23:00:00.000Z',
            // The last day counts whole, in summer time.
            valid_to: '2026-07-31T21:59:59.000Z',
            guid: 'vyluka-27',
            priority: 'normal',
            lines: ['150', '442'],
        });
    });

    it('leaves lines and dates out when the feed names none', () => {
        expect(map('Vlaky nahradí autobusy.')).toMatchObject({ lines: undefined, valid_from: null, valid_to: null });
    });

    it('keeps an exclusion without an end open', () => {
        expect(map('Text\nPlatnost: 13. 12. 2026 –')).toMatchObject({ valid_from: '2026-12-12T23:00:00.000Z', valid_to: null });
    });

    it('ends a one-day exclusion that day and reads a lone "do" as its end', () => {
        expect(map('Text\nPlatnost: 13. 12. 2026')).toMatchObject({ valid_from: '2026-12-12T23:00:00.000Z', valid_to: '2026-12-13T22:59:59.000Z' });
        expect(map('Text\nPlatnost: do 8. 2. 2027')).toMatchObject({ valid_from: null, valid_to: '2027-02-08T22:59:59.000Z' });
    });

    it('takes only the closing rows, leaving the same words higher up in the text', () => {
        expect(map('Platnost: dle výlukového řádu\nText\nPlatnost: 13. 12. 2026 – 8. 2. 2027')).toMatchObject({
            description: 'Platnost: dle výlukového řádu\nText',
            valid_from: '2026-12-12T23:00:00.000Z',
        });
    });

    it('tells planned works from incidents by category', () => {
        const typeOf = (...names: string[]) => map('Text', names.map(name => `<category>${name}</category>`).join('')).type;
        expect(typeOf('stavební práce', 'omezený provoz')).toBe('exclusion');
        expect(typeOf('nehoda', 'zpoždění')).toBe('incident');
        expect(typeOf('nehoda', 'objížďka')).toBe('exclusion');
        // An incident is pushed to riders, so a word the feed has not used yet must not make one.
        expect(typeOf('omezený provoz')).toBe('exclusion');
        expect(typeOf()).toBe('exclusion');
    });
});

describe('withMissingExclusions', () => {
    const alert = (guid: string, title: string) => ({ guid, title }) as AppAlert;

    it('adds only the exclusions the RT alerts lack, keeping the RT version of the rest', () => {
        const merged = withMissingExclusions([alert('a', 'rt')], [alert('a', 'rss'), alert('b', 'rss')]);
        expect(merged).toEqual([alert('a', 'rt'), alert('b', 'rss')]);
    });
});
