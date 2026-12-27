import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BarChart3, LocateFixed, MapPin, MessageSquare, Settings, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { badgeColumnStyle } from '@/lib/lineBadge';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useUiStore } from '@/state/uiStore';
import { useFavorites } from '@/hooks/derived/useFavorites';
import { useNearbyStops } from '@/hooks/derived/useNearbyStops';
import { useFavoriteDepartures } from '@/hooks/data/useFavoriteDepartures';
import { useAlerts } from '@/hooks/data/useAlerts';
import { useLocate } from '@/hooks/features/useGeolocation';
import { countIncidents, incidentsOnLines } from '@/domain/alerts';
import { favoriteLineNames, favoriteLinesByStop, glanceDirections, homeFavoriteStops, nextByDirection } from '@/domain/departures';
import { nearbyNotIn } from '@/domain/stops';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { Badge } from '@/components/ui/badge';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { HOME_SECTION_TITLES } from '@/config/ui';
import { RowChevron } from '@/components/Chevrons';
import { SectionTitle } from '@/components/SectionTitle';
import { HomeCardCarousel } from './HomeCardCarousel';
import type { HomeCard } from './HomeStopCard';
import { HomeSectionsEditor } from './HomeSectionsEditor';
import type { FavoriteLine, HomeSectionId, StopGlance } from '@/types';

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

/** The app's own rows; no section of the layout, as hiding it would leave a phone no way to the settings. */
const AppSection = () => {
    const { t } = useTranslation();
    const { setIsSettingsOpen, setIsFeedbackOpen } = useUiStore(s => s.actions);
    return (
        <HomeSection title={t('home.app')}>
            <Card size="none" className="overflow-hidden">
                <Item render={<button type="button" onClick={() => setIsSettingsOpen(true)} data-testid="home-settings-row" />}>
                    <ItemMedia variant="icon"><Settings size={20} strokeWidth={1.75} /></ItemMedia>
                    <ItemContent><ItemTitle className="type-row text-foreground">{t('settings.title')}</ItemTitle></ItemContent>
                    <ItemActions><RowChevron /></ItemActions>
                </Item>
                <Item render={<button type="button" onClick={() => setIsFeedbackOpen(true)} />}>
                    <ItemMedia variant="icon"><MessageSquare size={20} strokeWidth={1.75} /></ItemMedia>
                    <ItemContent><ItemTitle className="type-row text-foreground">{t('feedback.title')}</ItemTitle></ItemContent>
                    <ItemActions><RowChevron /></ItemActions>
                </Item>
            </Card>
        </HomeSection>
    );
};

/** The mobile home under the search button: disruptions, favourites, nearby stops, the network links and the app's own. */
export const HomeSections = ({ isFull, isPeek }: HomeSectionsProps) => {
    const { t } = useTranslation();
    const selectedCity = usePreferencesStore(s => s.selectedCity);
    const layout = usePreferencesStore(s => s.homeSections);
    const shown = useMemo(() => new Set(layout.flatMap(section => (section.isHidden ? [] : [section.id]))), [layout]);
    const [isEditing, setIsEditing] = useState(false);
    // Below full height the list cannot scroll to its Done button, so lowering the sheet ends editing.
    if (isEditing && !isFull) setIsEditing(false);
    const { setIsAlertsOpen, openAlert } = useUiStore(s => s.actions);
    const onLocate = useLocate();
    const { alerts, hasAlerts } = useAlerts();
    const incidentsCount = useMemo(() => countIncidents(alerts), [alerts]);

    const { allLines, allStops, lineStops } = useFavorites();
    const { nearby, hasLocation } = useNearbyStops();

    const myIncidents = useMemo(
        () => incidentsOnLines(alerts, favoriteLineNames(allLines, allStops.map(pin => pin.stop))),
        [alerts, allLines, allStops],
    );
    const hasFavorites = allStops.length > 0 || allLines.length > 0;
    // A hidden section's stops are neither listed nor requested.
    const showsFavorites = shown.has('favorites');
    const showsNearby = shown.has('nearby');
    const homeFavorites = useMemo(
        () => (showsFavorites ? homeFavoriteStops(favoriteLinesByStop(allLines), lineStops, allStops.map(pin => pin.stop), DEPARTURES_CONFIG.HOME_FAVORITES_LIMIT) : []),
        [showsFavorites, allLines, lineStops, allStops],
    );
    const nearbyRows = useMemo(
        () => (showsNearby ? nearbyNotIn(nearby, homeFavorites.flatMap(row => row.stop ?? [])) : []),
        [showsNearby, nearby, homeFavorites],
    );
    const stopIds = useMemo(
        () => [...new Set([...homeFavorites.map(row => row.requestId), ...nearbyRows.map(n => n.stop.id)])],
        [homeFavorites, nearbyRows],
    );
    const { departuresByStop, isLoading, isError } = useFavoriteDepartures(stopIds, isPeek);
    const card = useCallback((key: string, stop: StopGlance | undefined, lines: FavoriteLine[] | null, requestId: string, nearby: boolean): HomeCard => {
        const departures = departuresByStop.get(requestId) ?? [];
        return {
            key, stop, lines, isError, kind: nearby ? 'nearby' : 'favorite',
            directions: nearby
                ? nextByDirection(departures, null, DEPARTURES_CONFIG.NEARBY_CARD_DIRECTIONS, DEPARTURES_CONFIG.NEARBY_CARD_PER_DIRECTION)
                : glanceDirections(departures, lines, DEPARTURES_CONFIG.HOME_CARD_ROWS),
            isWaiting: isLoading && departures.length === 0,
            testId: nearby ? `nearby-stop-${key}` : `favorite-mini-stop-${key}`,
        };
    }, [departuresByStop, isLoading, isError]);
    const favoriteCards = useMemo(() => homeFavorites.map(row => card(row.stop?.id ?? row.requestId, row.stop, row.lines, row.requestId, false)), [homeFavorites, card]);
    // A nearby stop with nothing leaving is no use to walk to, so once its departures are in, it drops out.
    const nearbyCards = useMemo(
        () => nearbyRows.map(n => card(n.stop.id, n.stop, null, n.stop.id, true)).filter(c => c.isWaiting || c.isError || c.directions.length > 0),
        [nearbyRows, card],
    );
    // All cards share one badge column as wide as the badges they show, so their rows align like a board's.
    const badgeColumn = useMemo(
        () => badgeColumnStyle([...favoriteCards, ...nearbyCards].flatMap(c => c.directions.map(dir => dir.line))),
        [favoriteCards, nearbyCards],
    );

    const sections: Record<HomeSectionId, React.ReactNode> = {
        disruptions: myIncidents.length > 0 && (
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
        ),
        favorites: !hasFavorites ? (
            <HomeSection title={t(HOME_SECTION_TITLES.favorites)}>
                <Card size="none">
                    <Item>
                        <ItemMedia variant="icon" className="text-favorite"><Star size={20} strokeWidth={1.75} /></ItemMedia>
                        <ItemContent className="min-w-0">
                            <ItemDescription className="type-meta">{t('favorites.emptySub')}</ItemDescription>
                        </ItemContent>
                    </Item>
                </Card>
            </HomeSection>
        ) : favoriteCards.length > 0 && (
            <HomeSection title={t(HOME_SECTION_TITLES.favorites)} onOpen={() => navigate(paths.favorites(selectedCity))}>
                <HomeCardCarousel cards={favoriteCards} />
            </HomeSection>
        ),
        nearby: (
            <HomeSection title={t(HOME_SECTION_TITLES.nearby)}>
                {!hasLocation ? (
                    <Card size="none">
                        <Item>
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
                ) : nearbyCards.length === 0 ? (
                    <Card size="none">
                        <Item>
                            <ItemMedia variant="icon"><MapPin size={20} strokeWidth={1.75} /></ItemMedia>
                            <ItemContent className="min-w-0">
                                <ItemDescription className="type-meta">{nearbyRows.length > 0 ? t('home.noNearbyDepartures') : t('home.noNearby')}</ItemDescription>
                            </ItemContent>
                        </Item>
                    </Card>
                ) : (
                    <HomeCardCarousel cards={nearbyCards} />
                )}
            </HomeSection>
        ),
        network: (
            <HomeSection title={t(HOME_SECTION_TITLES.network)}>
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
                </Card>
            </HomeSection>
        ),
    };

    return (
        <div
            className={cn("flex-1 min-h-0 select-none overscroll-contain scroll-edge px-(--panel-gutter) pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+2.5rem)] flex flex-col gap-5", isFull ? "overflow-y-auto" : "overflow-hidden")}
            style={badgeColumn}
            data-testid="home-sections"
        >
            {isEditing
                ? <HomeSectionsEditor />
                : layout.map(section => !section.isHidden && <div key={section.id} className="contents" data-testid={`home-section-${section.id}`}>{sections[section.id]}</div>)}
            {!isEditing && <AppSection />}
            <Button
                variant={isEditing ? 'secondary' : 'ghost'}
                size="sm"
                className={cn("self-center", !isEditing && "text-muted-foreground")}
                onClick={() => setIsEditing(!isEditing)}
                data-testid="home-customize"
            >
                {isEditing ? t('home.customizeDone') : t('home.customize')}
            </Button>
        </div>
    );
};
