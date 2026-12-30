import { memo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Share, MoreHorizontal, MessageSquareHeart, Star, Clock, ArrowDownAz, Monitor } from 'lucide-react';
import { paths } from '@/lib/routes';
import { useShare } from '@/hooks/features/useShare';
import { useQueryClient } from '@tanstack/react-query';
import type { DeparturesResponse } from '@/hooks/data/useDepartures';
import { upcomingDepartures } from '@/domain/departures';
import { useSelectedStop } from '@/hooks/derived/useSelectedStop';
import { useSelectedVehicle } from '@/hooks/derived/useSelectedVehicle';
import { useUiStore } from '@/state/uiStore';
import { usePreferencesStore } from '@/state/preferencesStore';
import { BOARD_CONFIG, PREFERENCES_LIMITS } from '@/config/ui';
import { DEPARTURES_CONFIG } from '@/config/transit';
import { cn } from '@/lib/cn';
import { minutesUntil } from '@/domain/time';
import { formatMinutes } from '@/hooks/derived/useMinutesCountdown';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useStops } from '@/hooks/data/useStops';
import { favoriteStopsIn, pinsOf, pinStopOf } from '@/domain/stops';
import { useOpenedCity } from '@/hooks/useOpenedCity';
import { useSelectionStore } from '@/state/selectionStore';
import { useShareOpenTrip } from '@/hooks/features/useShareOpenTrip';
import { usePinLine } from '@/hooks/features/usePinLine';
import type { OpenedLine } from '@/types';
import { queryKeys } from '@/lib/queryKeys';
import { ExternalLinkIcon } from '@/components/ExternalLinkIcon';

const TOOLBAR_FOLD = 'duration-400 ease-[cubic-bezier(.32,.72,0,1)]';

interface ToolbarButtonProps extends React.ComponentProps<typeof Button> {
    label: string;
    /** Folded away while the list scrolls; the menu then offers what it did. */
    isFolded?: boolean;
}

/** One round button of the panel toolbar, with its tooltip. */
const ToolbarButton = ({ label, isFolded, className, ...props }: ToolbarButtonProps) => (
    <ButtonTooltip label={label}>
        <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            {...(isFolded && { tabIndex: -1, 'aria-hidden': true })}
            className={cn(
                "relative mx-0.5 size-10 shrink-0 rounded-full text-foreground after:absolute after:-inset-0.5 transition-[width,margin,opacity,background-color] duration-200 [&_svg]:size-4.75",
                isFolded !== undefined && TOOLBAR_FOLD,
                isFolded && "mx-0 w-0 overflow-hidden opacity-0",
                className
            )}
            {...props}
        />
    </ButtonTooltip>
);

const FavoriteButton = ({ label, isActive, ...props }: ToolbarButtonProps & { isActive: boolean }) => (
    <ToolbarButton label={label} aria-pressed={isActive} className={cn(isActive && "text-favorite hover:text-favorite-hover")} {...props}>
        <Star fill={isActive ? 'currentColor' : 'none'} strokeWidth={1.75} />
    </ToolbarButton>
);

const FavoriteMenuItem = ({ label, isActive, onClick, testId }: { label: string; isActive: boolean; onClick: () => void; testId: string }) => (
    <DropdownMenuItem render={<div data-testid={testId} onClick={onClick} />}>
        <Star size={14} strokeWidth={1.75} fill={isActive ? 'currentColor' : 'none'} className={cn(isActive && "text-favorite")} />
        {label}
    </DropdownMenuItem>
);

/** Pins the open trip's line and direction at the stop it was opened from, as a toolbar button or a menu item. */
const PinLine = ({ opened, as, isFolded }: { opened: OpenedLine; as: 'button' | 'item'; isFolded?: boolean }) => {
    const city = useOpenedCity();
    const { model } = useStops(city);
    const stopId = usePreferencesStore(s => pinStopOf(model, s.favoriteLines, city, opened));
    const pin = usePinLine(city, stopId, opened.line, opened.headsign);
    return as === 'button'
        ? <FavoriteButton label={pin.label} isActive={pin.isPinned} isFolded={isFolded} onClick={pin.toggle} data-testid="pin-line-btn" />
        : <FavoriteMenuItem label={pin.menuLabel} isActive={pin.isPinned} onClick={pin.toggle} testId="menu-pin-line" />;
};

/**
 * The floating toolbar of a stop board or a trip, on every device: a favourite (the stop, or the trip's line), share and
 * the menu (departure sort, the official board, feedback). While the list scrolls the buttons fold into the menu.
 */
interface PanelActionsProps {
    /** Folded to its menu button while the list scrolls. */
    collapsed?: boolean;
}

export const PanelActions = memo(({ collapsed = false }: PanelActionsProps) => {
    const { t } = useTranslation();
    const toolbarRef = useRef<HTMLDivElement>(null);
    const { share } = useShare();
    const queryClient = useQueryClient();
    const selectedStop = useSelectedStop();
    const selectedVehicle = useSelectedVehicle();
    const { setIsFeedbackOpen } = useUiStore(s => s.actions);
    const favoriteStops = usePreferencesStore(s => s.favoriteStops);
    const departureSort = usePreferencesStore(s => s.departureSort);
    const { toggleFavorite, removeFavoriteStops, setDepartureSort } = usePreferencesStore(s => s.actions);
    const boardCity = useOpenedCity();
    const { model } = useStops(boardCity);

    const tripId = selectedVehicle?.gtfs_trip_id;
    const shareOpenTrip = useShareOpenTrip(selectedVehicle);
    const opened = useSelectionStore(s => (tripId && s.openedLine?.tripId === tripId ? s.openedLine : null));
    const stopId = tripId ? undefined : selectedStop?.board?.id ?? selectedStop?.id;
    const stopName = selectedStop?.board?.name;
    const departuresId = selectedStop?.departuresId ?? null;

    const handleShare = () => {
        if (tripId) {
            shareOpenTrip();
        } else if (stopId) {
            const now = Date.now();
            // Read at tap time, so the panel doesn't re-render with every departures refresh.
            const departures = queryClient.getQueryData<DeparturesResponse | null>(queryKeys.departures(boardCity, departuresId))?.departures ?? [];
            const next = upcomingDepartures(departures, now, DEPARTURES_CONFIG.SHARE_SUMMARY_COUNT)
                .map(dep => {
                    const mins = minutesUntil(dep.timestamp, now);
                    return mins < 1 ? t('share.stopNow', { line: dep.line }) : t('share.stopIn', { line: dep.line, time: formatMinutes(mins, t) });
                });
            share({
                title: t('map.departures.shareTitle', { name: stopName }),
                text: next.length > 0 ? t('share.stop', { name: stopName, list: next.join(', ') }) : t('map.departures.shareText', { name: stopName }),
                stopId
            });
        }
    };

    if (!tripId && !stopId) return null;

    // A stop pinned under an older id (an alias, a pre-stops.json PID id) counts as pinned, and unpinning drops every such id.
    const cityPins = favoriteStopsIn(favoriteStops, boardCity);
    const pins = stopId ? pinsOf(model, cityPins, stopId) : [];
    const isFavorite = pins.length > 0;
    const favoriteLabel = isFavorite ? t('map.departures.removeFromFavorites') : t('map.departures.addToFavorites');
    const handleToggleFavorite = () => {
        if (!stopId) return;
        if (isFavorite) {
            removeFavoriteStops(pins);
            return;
        }
        if (cityPins.length >= PREFERENCES_LIMITS.FAVORITE_STOPS) {
            toast.error(t('toasts.favoritesLimitReached'));
            return;
        }
        toggleFavorite({ city: boardCity, stopId });
    };

    return (
        <div
            ref={toolbarRef}
            data-testid="sheet-toolbar"
            className={cn(
                "glassy glassy-raised max-md:fixed! md:absolute! bottom-[max(1rem,calc(env(safe-area-inset-bottom,0px)-0.375rem))] z-20 flex h-12 items-center justify-end rounded-full px-0.5 transition-[width,right] duration-450 ease-[cubic-bezier(.32,.72,0,1)]",
                collapsed ? "right-4 w-12" : stopId || opened ? "right-[calc(50%-4.25rem)] w-34" : "right-[calc(50%-2.875rem)] w-23"
            )}
        >
            {stopId && (
                <FavoriteButton label={favoriteLabel} isActive={isFavorite} isFolded={collapsed} onClick={handleToggleFavorite} data-testid="favorite-btn" />
            )}
            {opened && <PinLine opened={opened} as="button" isFolded={collapsed} />}
            <ToolbarButton label={t('common.share')} isFolded={collapsed} onClick={handleShare} data-testid="share-btn">
                <Share strokeWidth={1.75} />
            </ToolbarButton>
            <DropdownMenu>
                <DropdownMenuTrigger render={
                    <ToolbarButton label={t('common.moreOptions')} data-testid="more-options-btn">
                        <MoreHorizontal strokeWidth={1.75} />
                    </ToolbarButton>
                } />
                <DropdownMenuContent align={collapsed ? 'end' : 'center'} sideOffset={8} anchor={toolbarRef} className="w-66">
                    {/* The folded toolbar shows only this menu, so it takes over the buttons that folded away. */}
                    {collapsed && (
                        <>
                            <DropdownMenuGroup>
                                {stopId && <FavoriteMenuItem label={favoriteLabel} isActive={isFavorite} onClick={handleToggleFavorite} testId="menu-favorite" />}
                                {opened && <PinLine opened={opened} as="item" />}
                                <DropdownMenuItem render={<div data-testid="menu-share" onClick={handleShare} />} closeOnClick={false}>
                                    <Share size={14} strokeWidth={1.75} />
                                    {t('common.share')}
                                </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                        </>
                    )}
                    {stopId && (
                        <>
                            <DropdownMenuGroup>
                                <DropdownMenuLabel>{t('map.departures.sort')}</DropdownMenuLabel>
                                <DropdownMenuRadioGroup value={departureSort} onValueChange={(value) => { if (value === 'line' || value === 'departure') setDepartureSort(value); }}>
                                    <DropdownMenuRadioItem value="departure">
                                        <Clock size={14} strokeWidth={1.75} />
                                        {t('map.departures.sortByDeparture')}
                                    </DropdownMenuRadioItem>
                                    <DropdownMenuRadioItem value="line">
                                        <ArrowDownAz size={14} strokeWidth={1.75} />
                                        {t('map.departures.sortByLine')}
                                    </DropdownMenuRadioItem>
                                </DropdownMenuRadioGroup>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger data-testid="board-btn">
                                    <Monitor size={14} strokeWidth={1.75} />
                                    {t('board.open')}
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                    {BOARD_CONFIG.WALK_OPTIONS_MIN.map(mins => (
                                        <DropdownMenuItem
                                            key={mins}
                                            data-testid={`board-walk-${mins}`}
                                            render={<a href={paths.board(boardCity, stopId, mins)} target="_blank" rel="noopener noreferrer" className="cursor-pointer" />}
                                        >
                                            {mins === 0 ? t('board.noWalk') : t('board.withWalk', { count: mins })}
                                            <ExternalLinkIcon variant="inline" className="ml-auto text-muted-foreground" />
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        </>
                    )}
                    <DropdownMenuItem render={<div onClick={() => setIsFeedbackOpen(true)} />}>
                        <MessageSquareHeart size={14} strokeWidth={1.75} />
                        {t('feedback.title')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
});

PanelActions.displayName = 'PanelActions';
