import { SITE } from '@shared/site';

/** schema.org data for search engines: the open stop, or the app itself naming the cities it covers. */
export const structuredData = (stop: { name: string; pos: [number, number] } | null, url: string, cityNames: readonly string[]) => stop
    ? {
        '@context': 'https://schema.org',
        '@type': 'TransitStop',
        name: stop.name,
        url,
        geo: { '@type': 'GeoCoordinates', latitude: stop.pos[1], longitude: stop.pos[0] },
    }
    : {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: SITE.NAME,
        url: SITE.URL,
        description: `Real-time public transport for ${new Intl.ListFormat('en', { type: 'conjunction' }).format(cityNames)}. Track buses, trams and metro live.`,
        applicationCategory: 'TransportApplication',
        operatingSystem: 'All',
        image: `${SITE.URL}/icon.png`,
        author: { '@type': 'Organization', name: SITE.NAME },
    };
