import { useMemo } from 'react';
import { useVisibleCities } from '@/hooks/data/useCities';
import { structuredData } from '@/lib/structuredData';

/** The page's canonical URL and its schema.org data, for the open stop (`stop`) or the app. */
export const useStructuredData = (stop: { name: string; pos: [number, number] } | null | undefined) => {
    const cities = useVisibleCities();
    const canonicalUrl = window.location.href.split('?')[0];
    const jsonLd = useMemo(
        () => JSON.stringify(structuredData(stop ?? null, canonicalUrl, cities.map(city => city.name))),
        [stop, canonicalUrl, cities],
    );
    return { canonicalUrl, jsonLd };
};
