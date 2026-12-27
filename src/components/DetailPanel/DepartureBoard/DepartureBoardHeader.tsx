import React, { useMemo, memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Snowflake, Accessibility, Network } from 'lucide-react';
import { useSelectionStore } from '@/state/selectionStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { useSelectedStop } from '@/hooks/derived/useSelectedStop';
import { useRouteParams } from '@/hooks/useRouteParams';
import { useStopDepartures } from '@/hooks/derived/useStopDepartures';
import { useLineRules } from '@/hooks/data/useCities';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { departureLines, lineChips, lineFilterKey, type LineChip } from '@/domain/departures';
import { useRouteMetadata } from '@/hooks/data/useRouteMetadata';
import { cn } from '@/lib/cn';
import { LineBadge } from '@/components/LineBadge';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { NavigatePill } from '@/components/DetailPanel/NavigatePill';
import { networkLabelOf } from '@/domain/cities';
import { Pressable } from '@/components/Pressable';
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChipStrip } from '@/components/ChipStrip';
import { Toggle } from '@/components/ui/toggle';
import { TapHint } from '@/components/TapHint';

/** Sticky subheader of a stop's board: distance and delay, stop actions and filters, then the line chips. */
export const DepartureBoardHeader = memo(() => {
    const { t } = useTranslation();

    const requireAirConditioned = usePreferencesStore(s => s.requireAirConditioned);
    const requireWheelchairAccessible = usePreferencesStore(s => s.requireWheelchairAccessible);
    const { toggleRequireAirConditioned, toggleRequireWheelchairAccessible } = usePreferencesStore(s => s.actions);

    const selectedLine = useSelectionStore(s => s.selectedLine);
    const { toggleLineFilter, setBoardNetwork } = useSelectionStore(s => s.actions);

    const selectedStop = useSelectedStop();
    const { tripId } = useRouteParams();

    const { liveDepartures, networks, boardNetwork, delayStats, isError, hasAirConditioningData, hasAccessibilityData } = useStopDepartures();

    const sharedBoard = networks.length > 1;
    const openedCity = useOpenedCity();
    const lineRules = useLineRules(openedCity);
    const { byShortName } = useRouteMetadata(openedCity);
    const { byShortName: neighbourRoutes } = useRouteMetadata(networks[1] ?? null);

    const showHeader = !!selectedStop && !tripId && !isError;

    const uniqueLines = useMemo(() => {
        const routesOf = (city?: string) => (city ? neighbourRoutes : byShortName);
        const source: LineChip[] | undefined = sharedBoard ? departureLines(liveDepartures, routesOf) : selectedStop?.board?.lines;
        return source ? lineChips(source, lineRules) : [];
    }, [selectedStop, lineRules, sharedBoard, liveDepartures, byShortName, neighbourRoutes]);

    const hasVehicleFilters = hasAirConditioningData || hasAccessibilityData;

    if (!showHeader) {
        return null;
    }

    return (
        <div className="px-(--panel-gutter) pb-0 shrink-0 flex flex-col gap-2.5">
            <div className="flex w-full min-h-8 items-center gap-3">
                <div className="-my-1.5 flex min-w-0 flex-1 items-center gap-3 overflow-x-auto py-1.5 no-scrollbar type-meta text-muted-foreground">
                    <NavigatePill />

                    {delayStats && delayStats.sampleSize >= 2 && (
                        <TapHint side="bottom" className="hit-target gap-1.5 whitespace-nowrap rounded-badge" hint={t('map.departures.delayStatsTooltip', { count: delayStats.sampleSize })}>
                                <Activity size={14} strokeWidth={1.75} className={cn(
                                    delayStats.trend === 'worsening' ? "text-destructive" :
                                    delayStats.trend === 'improving' || delayStats.averageDelayMin === 0 ? "text-tint-mint" :
                                    "text-muted-foreground"
                                )} />
                                {delayStats.averageDelayMin === 0
                                    ? t('map.departures.onTime')
                                    : `~${delayStats.averageDelayMin > 0 ? '+' : ''}${t('map.departures.minutes', { count: delayStats.averageDelayMin })}`}
                        </TapHint>
                    )}

                </div>
            </div>

            {(uniqueLines.length > 0 || hasVehicleFilters || sharedBoard) && (
                // One scrolling strip: the vehicle filters lead, then the line chips.
                <ChipStrip bleed>
                        {sharedBoard && <NetworkFilter networks={networks} value={boardNetwork} onChange={setBoardNetwork} />}
                        {hasVehicleFilters && (
                            <div role="group" aria-label={t('map.departures.vehicleFilters')} className="flex items-center gap-1.5">
                                {hasAirConditioningData && (
                                    <PropertyToggle
                                        isActive={requireAirConditioned}
                                        onToggle={toggleRequireAirConditioned}
                                        label={t('amenities.airConditioned')}
                                        testId="filter-ac"
                                    >
                                        <Snowflake size={14} strokeWidth={1.75} />
                                    </PropertyToggle>
                                )}
                                {hasAccessibilityData && (
                                    <PropertyToggle
                                        isActive={requireWheelchairAccessible}
                                        onToggle={toggleRequireWheelchairAccessible}
                                        label={t('amenities.wheelchairAccessible')}
                                        testId="filter-accessible"
                                    >
                                        <Accessibility size={14} strokeWidth={1.75} />
                                    </PropertyToggle>
                                )}
                            </div>
                        )}
                        {uniqueLines.length > 0 && (
                            <div role="group" aria-label={t('map.departures.lineFilters')} className="flex items-center gap-1.5">
                                {uniqueLines.map((line) => {
                                    const name = String(line.name || '');
                                    if (!name) return null;
                                    const key = lineFilterKey(name, line.city);
                                    const isActive = selectedLine === key;
                                    const isDimmed = !!selectedLine && !isActive;
                                    return (
                                        <Pressable
                                            key={key}
                                            onClick={() => toggleLineFilter(key)}
                                            aria-pressed={isActive}
                                            aria-label={t('map.departures.onlyLine', { line: line.city ? `${name}, ${networkLabelOf(line.city)}` : name })}
                                            data-testid={`line-chip-${key}`}
                                            className={cn(
                                                "hit-target flex select-none rounded-badge",
                                                isDimmed && "opacity-30",
                                                isActive && "z-10 ring-2 ring-primary/40"
                                            )}
                                        >
                                            <LineBadge name={name} routeColor={line.route_color} size="lg" />
                                        </Pressable>
                                    );
                                })}
                            </div>
                        )}
                </ChipStrip>
            )}
        </div>
    );
});

DepartureBoardHeader.displayName = 'DepartureBoardHeader';

const ALL_NETWORKS = 'all';

/** The filter of a board that networks share: an icon among the other filters, named once it shows one network only. */
const NetworkFilter = ({ networks, value, onChange }: { networks: string[]; value: string | null; onChange: (city: string | null) => void }) => {
    const { t } = useTranslation();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger render={
                <Toggle size={value ? 'badge' : 'icon'} pressed={!!value} aria-label={t('map.departures.networkFilters')} data-testid="filter-network">
                    <Network size={14} strokeWidth={1.75} />
                    {value && networkLabelOf(value)}
                </Toggle>
            } />
            <DropdownMenuContent className="w-60">
                <DropdownMenuRadioGroup value={value ?? ALL_NETWORKS} onValueChange={(city: string) => onChange(city === ALL_NETWORKS ? null : city)}>
                    <DropdownMenuRadioItem value={ALL_NETWORKS} closeOnClick data-testid="filter-network-all">{t('map.departures.allNetworks')}</DropdownMenuRadioItem>
                    {networks.map(city => (
                        <DropdownMenuRadioItem key={city} value={city} closeOnClick data-testid={`filter-network-${city}`}>{networkLabelOf(city)}</DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

/** One vehicle-property filter, shaped like the line chips it leads; the line chips filter by line instead. */
const PropertyToggle = ({ isActive, onToggle, label, testId, children }: {
    isActive: boolean;
    onToggle: () => void;
    label: string;
    testId: string;
    children: React.ReactNode;
}) => (
    <ButtonTooltip label={label}>
        <Toggle size="icon" pressed={isActive} onPressedChange={onToggle} aria-label={label} data-testid={testId}>
            {children}
        </Toggle>
    </ButtonTooltip>
);
