import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BarChart3, LocateFixed, MapPin, MessageSquare, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';
import { useGeolocationStore } from '@/state/geolocationStore';
import { useFavorites } from '@/hooks/derived/useFavorites';
import { useNearbyStops } from '@/hooks/derived/useNearbyStops';
import { useFavoriteDepartures } from '@/hooks/data/useFavoriteDepartures';
import { useAlerts } from '@/hooks/data/useAlerts';
import { useLocate } from '@/hooks/features/useGeolocation';
import { countIncidents, incidentsOnLines } from '@/domain/alerts';
import { favoriteLineNames } from '@/domain/departures';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { NearbyStopRow } from './NearbyStopRow';
import { HomeFavoriteLineRow, HomeFavoriteStopRow } from './HomeFavoriteRows';
import { Badge } from '@/components/ui/badge';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { RowChevron } from '@/components/Chevrons';
import type React from 'react';
import { SectionTitle } from '@/components/SectionTitle';

interface HomeSectionsProps {
    /** The list scrolls only at full height, so at the lower heights a drag anywhere moves the sheet. */
    isFull: boolean;
    /** At the peek only the search row shows, so the departures refresh rarely. */
    isPeek: boolean;
}

interface HomeSectionProps {
    title: string;
    /** Makes the title a link, marked by a chevron next to it. */
    onOpen?: () => void;
    children: React.ReactNode;
}

/** A titled group on the mobile home sheet. */
const HomeSection = ({ title, onOpen, children }: HomeSectionProps) => (
    <section className="flex flex-col gap-2">
        <SectionTitle onOpen={onOpen}>{title}</SectionTitle>
        {children}
    </section>
);

/** The mobile home under the search button: disruptions, favourites, nearby stops and the network links. */
export const HomeSections = ({ isFull, isPeek }: HomeSectionsProps) => {
    const { t } = useTranslation();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const userLocation = useGeolocationStore(s => s.userLocation);
    const { setIsAlertsOpen, setIsFeedbackOpen, openAlert } = useUiStore(s => s.actions);
    const onLocate = useLocate();
    const { alerts, hasAlerts } = useAlerts();
    const incidentsCount = useMemo(() => countIncidents(alerts), [alerts]);

    const { allLines, allStops, lineStops } = useFavorites();
    const { nearby, hasLocation } = useNearbyStops();

    const stopIds = useMemo(() => {
        const ids = new Set<string>();
        for (const pin of allStops) ids.add(pin.stop.id);
        for (const fav of allLines) ids.add(fav.stopId);
        for (const n of nearby) ids.add(n.stop.id);
        return [...ids];
    }, [allStops, allLines, nearby]);

    const { departuresByStop, isLoading } = useFavoriteDepartures(stopIds, isPeek);
    const myIncidents = useMemo(
        () => incidentsOnLines(alerts, favoriteLineNames(allLines, allStops.map(pin => pin.stop))),
        [alerts, allLines, allStops],
    );
    const hasFavorites = allStops.length > 0 || allLines.length > 0;
    const homeFavorites = useMemo(() => [
        ...allLines.map(line => ({ kind: 'line' as const, line })),
        ...allStops.map(pin => ({ kind: 'stop' as const, stop: pin.stop })),
    ].slice(0, DEPARTURES_CONFIG.HOME_FAVORITES_LIMIT), [allLines, allStops]);

    return (
        <div
            className={cn("flex-1 min-h-0 select-none overscroll-contain scroll-edge px-(--panel-gutter) pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+2.5rem)] flex flex-col gap-5", isFull ? "overflow-y-auto" : "overflow-hidden")}
            data-testid="home-sections"
        >
            {myIncidents.length > 0 && (
                <Card size="none" className="shrink-0 bg-tint-red/16">
                <Item
                    className="py-3"
                    render={<button type="button" onClick={() => myIncidents[0].guid ? openAlert(myIncidents[0].guid) : setIsAlertsOpen(true)} data-testid="home-disruptions" />}
                >
                    <ItemMedia variant="icon" className="text-destructive"><AlertTriangle size={20} strokeWidth={1.75} /></ItemMedia>
                    <ItemContent className="min-w-0 gap-0.5">
                        <ItemTitle className="type-row text-foreground">{t('home.disruptionsOnYourLines', { count: myIncidents.length })}</ItemTitle>
                        <ItemDescription className="type-meta line-clamp-1">{myIncidents[0].title}</ItemDescription>
                    </ItemContent>
                    <ItemActions><RowChevron /></ItemActions>
                </Item>
                </Card>
            )}

            {!hasFavorites && (
                <HomeSection title={t('favorites.title')}>
                    <Card size="none">
                        <Item >
                            <ItemMedia variant="icon" className="text-favorite"><Star size={20} strokeWidth={1.75} /></ItemMedia>
                            <ItemContent className="min-w-0">
                                <ItemDescription className="type-meta">{t('favorites.emptySub')}</ItemDescription>
                            </ItemContent>
                        </Item>
                    </Card>
                </HomeSection>
            )}

            {hasFavorites && (
                <HomeSection title={t('favorites.title')} onOpen={() => navigate(paths.favorites(selectedCity))}>
                    <Card size="none">
                        {homeFavorites.map(fav => fav.kind === 'line' ? (
                            <HomeFavoriteLineRow
                                key={`${fav.line.stopId}|${fav.line.line}|${fav.line.headsign}`}
                                favorite={fav.line}
                                stop={lineStops.get(fav.line.stopId)}
                                departures={departuresByStop.get(fav.line.stopId) ?? []}
                                isLoading={isLoading}
                            />
                        ) : (
                            <HomeFavoriteStopRow
                                key={fav.stop.id}
                                stop={fav.stop}
                                departures={departuresByStop.get(fav.stop.id) ?? []}
                                isLoading={isLoading}
                            />
                        ))}
                    </Card>
                </HomeSection>
            )}

            <HomeSection title={t('home.nearby')}>
                {!hasLocation ? (
                    <Card size="none">
                        <Item >
                            <ItemMedia variant="icon"><MapPin size={20} strokeWidth={1.75} /></ItemMedia>
                            <ItemContent className="min-w-0">
                                <ItemDescription className="type-meta">{t('home.locationNeeded')}</ItemDescription>
                            </ItemContent>
                            <ItemActions>
                                <Button variant="secondary" size="sm" onClick={(e) => onLocate(e)}>
                                    <LocateFixed size={15} strokeWidth={1.75} />
                                    {t('home.useLocationShort')}
                                </Button>
                            </ItemActions>
                        </Item>
                    </Card>
                ) : nearby.length === 0 ? (
                    <Card size="none">
                        <Item >
                            <ItemMedia variant="icon"><MapPin size={20} strokeWidth={1.75} /></ItemMedia>
                            <ItemContent className="min-w-0">
                                <ItemDescription className="type-meta">{t('home.noNearby')}</ItemDescription>
                            </ItemContent>
                        </Item>
                    </Card>
                ) : (
                    <Card size="none" className="overflow-hidden">
                        {nearby.map(n => (
                            <NearbyStopRow
                                key={n.stop.id}
                                nearby={n}
                                location={userLocation}
                                departures={departuresByStop.get(n.stop.id) ?? []}
                            />
                        ))}
                    </Card>
                )}
            </HomeSection>

            <HomeSection title={t('home.network')}>
                <Card size="none" className="overflow-hidden">
                    {hasAlerts && (
                        <Item render={<button type="button" onClick={() => setIsAlertsOpen(true)} data-testid="home-alerts-row" />}>
                            <ItemMedia variant="icon" className={cn(incidentsCount > 0 && "text-destructive")}><AlertTriangle size={20} strokeWidth={1.75} /></ItemMedia>
                            <ItemContent><ItemTitle className="type-row text-foreground">{t('alerts.title')}</ItemTitle></ItemContent>
                            <ItemActions>
                                {incidentsCount > 0 && (
                                    <Badge variant="alert">{incidentsCount}</Badge>
                                )}
                                <RowChevron />
                            </ItemActions>
                        </Item>
                    )}
                    <Item render={<button type="button" onClick={() => navigate(paths.stats(selectedCity))} />}>
                        <ItemMedia variant="icon"><BarChart3 size={20} strokeWidth={1.75} /></ItemMedia>
                        <ItemContent><ItemTitle className="type-row text-foreground">{t('stats.title')}</ItemTitle></ItemContent>
                        <ItemActions><RowChevron /></ItemActions>
                    </Item>
                    <Item render={<button type="button" onClick={() => setIsFeedbackOpen(true)} />}>
                        <ItemMedia variant="icon"><MessageSquare size={20} strokeWidth={1.75} /></ItemMedia>
                        <ItemContent><ItemTitle className="type-row text-foreground">{t('feedback.title')}</ItemTitle></ItemContent>
                        <ItemActions><RowChevron /></ItemActions>
                    </Item>
                </Card>
            </HomeSection>
        </div>
    );
};
