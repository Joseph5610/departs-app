import { describe, expect, it } from 'vitest';
import en from './locales/en.json';
import cs from './locales/cs.json';
import sk from './locales/sk.json';

const keysOf = (value: unknown, prefix = ''): string[] =>
    value && typeof value === 'object'
        ? Object.entries(value).flatMap(([key, inner]) => keysOf(inner, prefix ? `${prefix}.${key}` : key))
        : [prefix];

const pluralBase = (key: string): string => key.replace(/_(zero|one|two|few|many|other)$/, '');

describe('locales', () => {
    // A supported language loads no fallback, so a key missing from it would render as the key.
    it('has every key in every language', () => {
        const all = new Set([en, cs, sk].flatMap(locale => keysOf(locale).map(pluralBase)));
        for (const locale of [en, cs, sk]) {
            const own = new Set(keysOf(locale).map(pluralBase));
            expect([...all].filter(key => !own.has(key))).toEqual([]);
        }
    });
});
