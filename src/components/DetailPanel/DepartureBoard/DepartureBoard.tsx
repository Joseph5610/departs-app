import { memo, useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Train, MoonStar } from 'lucide-react';
import type { DepartureClickHandler, Platform, SelectedStop } from '@/types';
import { useStopDepartures } from '@/hooks/derived/useStopDepartures';
import { InfoTexts } from './InfoTexts';
import { VehicleFilterNotice } from './VehicleFilterNotice';
import { DirectionRow } from './DirectionRow';
import { DepartureBoardSkeleton } from './DepartureBoardSkeleton';
import { ErrorState } from '@/components/ErrorState';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { FALLBACK_ROUTE_COLOR } from '@/config/ui';
import { groupsHidingTrips, isMetroClosed, lineOfFilter, sectionGroupId, sectionPreview, sectionsHidingTrips, stationBoardSections, type DepartureLineGroup, type PlatformSection, lineSharedWith } from '@/domain/departures';
import { Button } from '@/components/ui/button';
import { networkLabelOf } from '@/domain/cities';
import { isStationBoard, sectionStopId, servesMode } from '@/domain/stops';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { useCityConfig, useLineRules } from '@/hooks/data/useCities';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { safeHexColor } from '@/lib/color';
import { badgeColumnStyle } from '@/lib/lineBadge';
import { SectionTitle } from '@/components/SectionTitle';
import { PlatformCircle } from '@/components/PlatformCircle';
import { LineBadge } from '@/components/LineBadge';
import { useSelectionStore } from '@/state/selectionStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useRideStore } from '@/state/rideStore';
import { useNowEvery } from '@/hooks/useNow';
import { EmptyState } from '@/components/EmptyState';
import { ExpandChevron } from '@/components/Chevrons';

const NO_PLATFORMS: Platform[] = [];

interface DepartureBoardProps {
    selectedStop: SelectedStop;
    onDepartureClick: DepartureClickHandler;
    onLeave: () => void;
}

/**
 * DepartureBoard
 *
 * Renders the upcoming departures of a selected stop as one row per line and headsign, a line's
 * headsigns following each other without a divider.
 */
export const DepartureBoard = ({ selectedStop, onDepartureClick, onLeave }: DepartureBoardProps) => {
    const { t } = useTranslation();
    const { isLoading, isError, error, refetch, groupedDepartures, favoriteKeys, isFiltered, selectedLine, hiddenByVehicleFilters, ownNetwork } = useStopDepartures();
    const city = useOpenedCity();
    const lineRules = useLineRules(city);
    const { timezone } = useCityConfig(city);
    const highlightedTripId = useSelectionStore(s => s.highlightedTripId);
    const { board } = selectedStop;
    const boardStopId = board?.id ?? selectedStop.id;
    const departureSort = usePreferencesStore(s => s.departureSort);
    const onStation = !!board && isStationBoard(board);
    const sections = useMemo(
        () => onStation ? stationBoardSections(groupedDepartures, departureSort, favoriteKeys) : null,
        [onStation, groupedDepartures, departureSort, favoriteKeys]);
    const platforms = board?.platforms ?? NO_PLATFORMS;
    const sectionStopIds = useMemo(
        () => new Map(sections?.map(section => [section.key, sectionStopId(platforms, section, boardStopId)])),
        [sections, platforms, boardStopId]);
    const shownGroups = useMemo(() => sections?.flatMap(section => section.groups) ?? groupedDepartures, [sections, groupedDepartures]);
    const trips = useRideStore(s => s.trips);
    const followedTripId = useRideStore(s => s.followed?.tripId ?? null);
    const marked = useMemo(
        () => new Set([highlightedTripId, followedTripId, ...trips.map(trip => trip.tripId)].filter((id): id is string => !!id)),
        [highlightedTripId, followedTripId, trips]);
    const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(() => new Set());
    /** Groups and sections whose viewed or ridden trip sits below the folded rows open once, then follow the user's toggle. */
    const autoExpanded = useRef(new Set<string>());
    useEffect(() => {
        if (marked.size === 0) return;
        const hiding = [...groupsHidingTrips(shownGroups, marked), ...sectionsHidingTrips(sections ?? [], DEPARTURES_CONFIG.SECTION_PREVIEW_LINES, marked)];
        const toOpen = hiding.filter(id => !autoExpanded.current.has(id));
        if (toOpen.length === 0) return;
        for (const id of toOpen) autoExpanded.current.add(id);
        setExpandedGroups(prev => new Set([...prev, ...toOpen]));
    }, [shownGroups, sections, marked]);

    // Re-runs on expansion: a highlighted trip in a collapsed group only has a row once its group opens.
    const scrolledTo = useRef<string | null>(null);
    useEffect(() => {
        if (!highlightedTripId || scrolledTo.current === highlightedTripId) return;
        const row = document.querySelector(`[data-testid="departure-item-${CSS.escape(highlightedTripId)}"]`);
        if (!row) return;
        scrolledTo.current = highlightedTripId;
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [highlightedTripId, groupedDepartures, expandedGroups]);

    const onToggleGroup = useCallback((group: string) => {
        setExpandedGroups(prev => {
            const next = new Set(prev);
            if (next.has(group)) next.delete(group);
            else next.add(group);
            return next;
        });
    }, []);


    // One badge column for the whole board, as wide as its widest badge, or the network named under it, so headsigns align and sit close.
    const badgeColumn = useMemo(() => badgeColumnStyle(
        groupedDepartures.map(group => String(group.line)), 'lg',
        ownNetwork ? groupedDepartures.flatMap(group => [group.city ?? ownNetwork, lineSharedWith(group) ?? ownNetwork].map(networkLabelOf)) : []), [groupedDepartures, ownNetwork]);

    const rowProps = useMemo(
        () => ({ isFiltered, expandedGroups, onToggleGroup, boardStopId, timeZone: timezone, highlightedTripId, onDepartureClick, ownNetwork }),
        [isFiltered, expandedGroups, onToggleGroup, boardStopId, timezone, highlightedTripId, onDepartureClick, ownNetwork]);

    if (isLoading && groupedDepartures.length === 0) {
        return <DepartureBoardSkeleton sections={onStation} />;
    }

    if (isError && groupedDepartures.length === 0) {
        return <ErrorState error={error} onRetry={refetch} onLeave={onLeave} />;
    }

    return (
        <div className="flex flex-col gap-5 pt-1.5">
            <VehicleFilterNotice hiddenCount={hiddenByVehicleFilters} />
            <InfoTexts selectedStop={selectedStop} />
            
            {groupedDepartures.length === 0 ? (
                <MetroClosedOr show={!isFiltered && !!board && servesMode(board, 'metro')} timeZone={timezone} closedHours={lineRules.metroClosedHours}>
                    <EmptyState
                        icon={Train}
                        title={selectedLine ? t('map.departures.noUpcomingForLine', { line: lineOfFilter(selectedLine) }) : t('map.departures.noUpcoming')}
                        description={t('map.departures.noUpcomingDescription')}
                    />
                </MetroClosedOr>
            ) : (
                sections ? (
                    <div className="@container first:mt-3.5">
                        <div className="grid grid-cols-1 items-start gap-5 @2xl:grid-cols-2">
                            {sections.map(section => (
                                <PlatformSectionView
                                    key={section.key}
                                    section={section}
                                    platformStopId={sectionStopIds.get(section.key) ?? null}
                                    badgeColumn={badgeColumn}
                                    rowProps={rowProps}
                                />
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="not-first:-mt-3" style={badgeColumn}>
                        <DirectionRows groups={groupedDepartures} inPlatformSection={false} {...rowProps} />
                    </div>
                )
            )}
        </div>
    );
};

/** The metro's closed-hours message on an empty metro board while the metro sleeps, else `children`; only it follows the clock. */
const MetroClosedOr = ({ show, timeZone, closedHours, children }: { show: boolean; timeZone: string; closedHours: [number, number] | null; children: React.ReactNode }) => {
    const { t } = useTranslation();
    const now = useNowEvery(DEPARTURES_CONFIG.METRO_CLOSED_CHECK_MS);
    if (!show || !isMetroClosed(now, timeZone, closedHours)) return children;
    return (
        <EmptyState
            icon={MoonStar}
            title={t('map.departures.metroNight.title')}
            description={t('map.departures.metroNight.description')}
            className="flex-none justify-start"
        />
    );
};

interface DirectionRowsProps {
    groups: DepartureLineGroup[];
    inPlatformSection: boolean;
    isFiltered: boolean;
    expandedGroups: ReadonlySet<string>;
    onToggleGroup: (groupId: string) => void;
    boardStopId: string;
    timeZone: string;
    highlightedTripId: string | null;
    onDepartureClick: DepartureClickHandler;
    ownNetwork?: string;
}

/** The board's rows, one per line and headsign, a line's headsigns following each other without a divider. */
const DirectionRows = ({ groups, inPlatformSection, isFiltered, expandedGroups, onToggleGroup, boardStopId, timeZone, highlightedTripId, onDepartureClick, ownNetwork }: DirectionRowsProps) =>
    groups.map((lineGroup, groupIdx) => {
        const sharedNetwork = lineSharedWith(lineGroup);
        return lineGroup.subGroups.map((subGroup, subIdx) => {
            const first = subGroup.departures[0];
            return (
                <DirectionRow
                    key={subGroup.groupId}
                    groupId={subGroup.groupId}
                    line={String(lineGroup.line)}
                    headsign={subGroup.headsign}
                    departures={subGroup.departures}
                    routeColor={safeHexColor(first.route_color) || FALLBACK_ROUTE_COLOR}
                    startsLine={subIdx === 0}
                    isFirst={groupIdx === 0 && subIdx === 0}
                    isExpanded={isFiltered || expandedGroups.has(subGroup.groupId)}
                    isFiltered={isFiltered}
                    onToggleGroup={onToggleGroup}
                    boardStopId={boardStopId}
                    inPlatformSection={inPlatformSection}
                    timeZone={timeZone}
                    highlightedTripId={highlightedTripId}
                    onDepartureClick={onDepartureClick}
                    ownNetwork={ownNetwork}
                    sharedNetwork={sharedNetwork}
                />
            );
        });
    });

interface PlatformSectionViewProps {
    section: PlatformSection;
    platformStopId: string | null;
    badgeColumn: React.CSSProperties;
    rowProps: Omit<DirectionRowsProps, 'groups' | 'inPlatformSection'>;
}

/** One platform's section of a station board: its first lines, the rest behind a button. */
const PlatformSectionView = memo(({ section, platformStopId, badgeColumn, rowProps }: PlatformSectionViewProps) => {
    const { t } = useTranslation();
    const sectionId = sectionGroupId(section.key);
    const showAll = rowProps.expandedGroups.has(sectionId);
    const { shown, hidden } = useMemo(() => sectionPreview(section.groups, DEPARTURES_CONFIG.SECTION_PREVIEW_LINES), [section.groups]);
    const groups = showAll ? section.groups : shown;
    return (
        <section className="flex flex-col">
            {section.key ? <PlatformHeader section={section} platformStopId={platformStopId} /> : <OtherDeparturesHeader />}
            <div style={badgeColumn}>
                {/* A metro line's rows name their track, which is the line's own. */}
                <DirectionRows groups={groups} inPlatformSection={!section.metroLine} {...rowProps} />
                {hidden > 0 && (
                    <div className="flex justify-center py-2.5">
                        <Button variant="pill" size="chip" aria-expanded={showAll} onClick={() => rowProps.onToggleGroup(sectionId)}>
                            {showAll ? t('map.departures.fewerLines') : t('map.departures.moreLines', { count: hidden })}
                            <ExpandChevron isOpen={showAll} inline />
                        </Button>
                    </div>
                )}
            </div>
        </section>
    );
});
PlatformSectionView.displayName = 'PlatformSectionView';

interface PlatformHeaderProps {
    section: PlatformSection;
    /** The platform's own board; null when the stop list does not know the platform. */
    platformStopId: string | null;
}

/** The title of a station board's departures whose platform the feed does not name, after the sections that have one. */
const OtherDeparturesHeader = () => {
    const { t } = useTranslation();
    return <div className="mb-2 flex min-h-6 items-center"><SectionTitle>{t('map.departures.otherSection')}</SectionTitle></div>;
};

/** A station board's platform section title, opening that platform's own board. */
const PlatformHeader = ({ section, platformStopId }: PlatformHeaderProps) => {
    const { t } = useTranslation();
    const openStop = useOpenStop();
    const onOpen = platformStopId ? () => openStop(platformStopId) : undefined;
    const title = section.metroLine ? (
        <SectionTitle onOpen={onOpen} lead={<LineBadge name={section.metroLine} routeColor={section.metroColor} />}>
            {t('map.departures.metroSection', { line: section.metroLine })}
        </SectionTitle>
    ) : section.platform ? (
        <SectionTitle onOpen={onOpen} lead={<PlatformCircle code={section.platform} size="section" />}>
            {t('map.departures.platformSection', { code: section.platform })}
        </SectionTitle>
    ) : (
        <SectionTitle onOpen={onOpen} lead={<ArrowRight size={16} strokeWidth={2} className="shrink-0 text-muted-foreground" aria-hidden="true" />}>
            {t('map.departures.towardsSection', { stop: section.direction })}
        </SectionTitle>
    );
    return <div className="mb-2 flex min-h-6 items-center">{title}</div>;
};
