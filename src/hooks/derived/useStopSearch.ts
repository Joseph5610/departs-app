import { useState, useMemo, useDeferredValue } from 'react';
import type { Stop } from '@/types';
import { createSearchIndex, searchStops } from '@/domain/stops';

/** The search box's text and the stops it finds among `stops`. */
export const useStopSearch = (stops: readonly Stop[]) => {
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);

    const searchIndex = useMemo(() => createSearchIndex(stops), [stops]);

    const results = useMemo(() => {
        return searchStops(searchIndex, deferredQuery);
    }, [searchIndex, deferredQuery]);

    return {
        query,
        setQuery,
        results,
        searchIndex
    };
};
