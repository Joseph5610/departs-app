import type React from 'react';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, BellOff, Check, Footprints } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Item } from '@/components/ui/item';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { FilterChip } from '@/components/FilterChip';
import { JourneyRow } from '@/components/JourneyRow';
import { LineBadge } from '@/components/LineBadge';
import { MetroExitHint } from '@/components/MetroExitHint';
import { MY_TRIP_CONFIG } from '@/config/transit';
import { expectedDepartureMs, sheetSelection, tripFromSheet, type TripDraft } from '@/domain/rides';
import { useMyTripSheet } from '@/hooks/derived/useMyTripSheet';
import { useMinutesCountdown } from '@/hooks/derived/useMinutesCountdown';
import { useMetroExitAdvice } from '@/hooks/derived/useMetroExitAdvice';
import { useMyTripActions } from '@/hooks/features/useMyTripActions';
import { navigate } from '@/lib/history';
import { paths } from '@/lib/routes';
import { useSelectionStore } from '@/state/selectionStore';
import { useUiStore } from '@/state/uiStore';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { MyTripTarget } from '@/types';
import { useRouteParams } from '@/hooks/useRouteParams';

/** My trip on desktop: "I'm taking this trip", from a stop (with an alert before it leaves) and/or to an exit (with an alert before it). Phones show it as a card in the sheet. */
export const MyTripSheet = memo(() => {
    const target = useUiStore(s => s.myTripTarget);
    const { closeMyTrip } = useUiStore(s => s.actions);
    const isMobile = useIsMobile();
    return (
        <Dialog open={!!target && !isMobile} onOpenChange={(open) => { if (!open) closeMyTrip(); }}>
            <DialogContent
                finalFocus={false}
               
                className="h-auto max-h-[85dvh] max-w-105 gap-4 p-5"
            >
                {target && <MyTripSheetBody key={target.tripId} target={target} onClose={closeMyTrip} />}
            </DialogContent>
        </Dialog>
    );
});

/** My trip as the phone's sheet card, replacing what the sheet showed. */
export const MyTripCardContent = () => {
    const target = useUiStore(s => s.myTripTarget);
    const { closeMyTrip } = useUiStore(s => s.actions);
    if (!target) return null;
    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-(--panel-gutter) pt-1.5 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] [--stop-list-max:none]">
            <MyTripSheetBody key={target.tripId} target={target} onClose={closeMyTrip} inCard />
        </div>
    );
};

MyTripSheet.displayName = 'MyTripSheet';

type Section = 'board' | 'exit' | null;

/** The sheet edits a draft of the trip; nothing changes until the user saves it. `undefined` keeps the default. */
const MyTripSheetBody = ({ target, onClose, inCard = false }: { target: MyTripTarget; onClose: () => void; inCard?: boolean }) => {
    const { t } = useTranslation();
    const { detail, isLoading, boardings, openedAt, exits, isRunning, lastStop, existing } = useMyTripSheet(target);
    const { save, end } = useMyTripActions();
    const { setBoardingStop } = useSelectionStore(s => s.actions);
    // Showing the trip that is already open would only close the sheet, which its close button does.
    const isTripShown = useRouteParams().tripId === target.tripId;
    const [open, setOpen] = useState<Section>(target.section ?? null);
    const [draft, setDraft] = useState<TripDraft>({});
    const [isChoosingBoard, setIsChoosingBoard] = useState(false);

    const line = detail?.route_short_name ?? '';
    const selection = sheetSelection({ draft, existing, openedAt, isRunning, boardings, exits, lastStop });
    const { boarding, lead, exit, exits: exitsAfterBoard, boardings: boardsBeforeExit } = selection;
    const metroExit = useMetroExitAdvice(target.city, detail?.route_type, detail?.stop_times?.features, exit?.sequence ?? lastStop?.sequence ?? null);
    const toggle = (section: Section) => setOpen(current => (current === section ? null : section));

    const pickBoarding = (sequence: number | null) => {
        setDraft(current => ({ ...current, board: sequence, lead: undefined }));
        setIsChoosingBoard(false);
        if (sequence === null) setOpen('exit');
    };

    const pickExit = (sequence: number) => {
        setDraft(current => ({ ...current, exit: sequence }));
        setOpen(null);
    };

    /** Picking the chosen lead again turns the alert off. */
    const pickLead = (minutes: number | null) => setDraft(current => ({ ...current, lead: minutes === lead ? null : minutes }));

    const saveTrip = () => {
        if (!lastStop) return;
        const trip = tripFromSheet({ target, existing, selection, draft, openedAt, lastStop });
        const saved = save(trip, line, trip.exitStopName ?? lastStop.stopName);
        if (saved) onClose();
    };

    const endTrip = () => {
        end(target.tripId);
        onClose();
    };

    const openTrip = () => {
        if (target.stopId) setBoardingStop(target.tripId, target.stopId);
        navigate(paths.trip(target.city, target.tripId, target.vehicleId));
        onClose();
    };

    const boardTitle = boarding ? boarding.stopName : isLoading ? t('myTrip.loading') : t('myTrip.onBoard');
    const isAboard = !boarding && !isLoading;
    const canBoardLater = !isAboard || boardsBeforeExit.length > 0;
    const boardMs = boarding ? expectedDepartureMs(boarding.scheduledMs, boarding.delaySecs) : null;
    const exitTime = exit ? exit.time : exits.find(e => e.sequence === lastStop?.sequence)?.time;

    return (
        <>
            {!inCard && (
                <DialogHeader className="pr-8 text-left">
                    <DialogTitle className="type-title">{t('myTrip.title')}</DialogTitle>
                    <DialogDescription className="sr-only">{detail?.trip_headsign ?? ''}</DialogDescription>
                </DialogHeader>
            )}
            <CardScroller inCard={inCard}>
                    <div className="flex shrink-0 items-center gap-3 px-1">
                        {line && <LineBadge name={line} routeColor={detail?.route_color} size="lg" />}
                        <span className="min-w-0 flex-1 type-headsign text-foreground">{detail?.trip_headsign ?? ''}</span>
                    </div>

                <Card size="none" className={cn(inCard ? "shrink-0" : "min-h-0 shrink overflow-y-auto overscroll-contain")}>
                    <JourneyRow leg="board" kind={canBoardLater ? 'toggle' : 'static'} kicker={isAboard ? undefined : boardMs === null ? t('myTrip.boardTitle') : <BoardKicker timestamp={new Date(boardMs).toISOString()} />} title={boardTitle}
                        aside={boarding && <StopFacts time={boarding.time} alert={lead !== null ? t('myTrip.leadShort', { count: lead }) : null} alertText={lead !== null ? `${lead} min` : undefined} />}
                        isOpen={open === 'board'} onClick={() => toggle('board')} />
                    {open === 'board' && canBoardLater && (isChoosingBoard || !boarding ? (
                            <>
                                {isAboard && <p className="pr-3.5 pl-11.5 type-note text-muted-foreground">{t('myTrip.boardLater')}</p>}
                                <StopList stops={boardsBeforeExit} selected={boarding?.sequence ?? null} onPick={pickBoarding} />
                            </>
                        ) : (
                            <div className="flex flex-col gap-2.5 pt-1 pr-3.5 pb-3 pl-11.5">
                                {boarding.leads.length === 0 && boarding.walkLead === null ? (
                                    <span className="type-note text-muted-foreground">{t('myTrip.tooLate')}</span>
                                ) : (
                                    <>
                                        <span className="type-note text-muted-foreground">{t('myTrip.leadLabel')}</span>
                                        <div role="group" aria-label={t('myTrip.leadLabel')} className="flex flex-wrap gap-x-1.5 gap-y-2">
                                            <FilterChip label={t('myTrip.leadOff')} isActive={lead === null} onClick={() => pickLead(null)} />
                                            {boarding.walkLead !== null && (
                                                <FilterChip
                                                    icon={Footprints}
                                                    label={t('myTrip.walkOption', { count: boarding.walkLead })}
                                                    isActive={lead === boarding.walkLead}
                                                    onClick={() => pickLead(boarding.walkLead)}
                                                />
                                            )}
                                            {MY_TRIP_CONFIG.LEAD_MINUTES.filter(m => m !== boarding.walkLead && (boarding.leads.includes(m) || lead === m)).map(minutes => (
                                                <FilterChip
                                                    key={minutes}
                                                    label={t('myTrip.leadOption', { count: minutes })}
                                                    isActive={lead === minutes}
                                                    onClick={() => pickLead(minutes)}
                                                />
                                            ))}
                                        </div>
                                    </>
                                )}
                                <div className="flex flex-wrap gap-x-5 gap-y-2">
                                    <Button variant="link" size="inline" onClick={() => setIsChoosingBoard(true)}>{t('myTrip.changeStop')}</Button>
                                    {isRunning && <Button variant="link" size="inline" onClick={() => pickBoarding(null)}>{t('myTrip.imOnBoard')}</Button>}
                                </div>
                            </div>
                    ))}
                    <Separator variant="hairline" className="ml-11.5 data-horizontal:w-auto" />
                    <JourneyRow leg="exit" kind="toggle" title={exit?.stopName ?? lastStop?.stopName ?? t('myTrip.loading')} kicker={t('myTrip.exitTitle')}
                        aside={lastStop && <StopFacts time={exitTime ?? null} alert={exit ? t('myTrip.exitAlert') : null} />}
                        isOpen={open === 'exit'} onClick={() => toggle('exit')} />
                    {open === 'exit' && (
                        <StopList
                            terminus={lastStop?.sequence}
                            stops={exitsAfterBoard}
                            selected={exit?.sequence ?? lastStop?.sequence ?? null}
                            onPick={pickExit}
                        />
                    )}
                    {metroExit && open !== 'exit' && <MetroExitHint advice={metroExit} />}
                </Card>
            </CardScroller>

            <div className="flex shrink-0 flex-col items-center gap-1 pt-1">
                <Button size="lg" onClick={saveTrip} disabled={!lastStop} className="w-full" data-testid="my-trip-save">{existing ? t('myTrip.save') : t('myTrip.take')}</Button>
                {existing
                    ? <Button variant="link" size="inline" onClick={endTrip} className="h-control-lg text-tint-red">{t('myTrip.end')}</Button>
                    : !isTripShown && <Button variant="link" size="inline" onClick={openTrip} className="h-control-lg">{t('myTrip.showTrip')}</Button>}
            </div>
        </>
    );
};

/** In the phone's card the trip scrolls on its own, so the buttons under it stay on screen; the dialog's card scrolls itself. */
const CardScroller = ({ inCard, children }: { inCard: boolean; children: React.ReactNode }) => (
    inCard
        ? <div data-fit-scroller className="min-h-0 shrink overflow-y-auto overscroll-contain scroll-edge"><div className="flex flex-col gap-3">{children}</div></div>
        : <>{children}</>
);

/** The stops a section picks from, with their times; the picked one checked, the trip's `terminus` named as such. */
const StopList = ({ stops, terminus, selected, onPick }: {
    stops: { sequence: number; stopName: string; time: string | null }[];
    terminus?: number;
    selected: number | null;
    onPick: (sequence: number) => void;
}) => (
    <div className="max-h-(--stop-list-max,32dvh) overflow-y-auto overscroll-contain">
        <ul className="flex flex-col py-1">
            {stops.map(stop => (
                <li key={stop.sequence}>
                    <StopChoice label={stop.stopName} isTerminus={stop.sequence === terminus} time={stop.time} isSelected={stop.sequence === selected} onClick={() => onPick(stop.sequence)} />
                </li>
            ))}
        </ul>
    </div>
);

/** The boarding row's kicker, counting down to the departure while it is near; its clock time stands at the row's end. */
const BoardKicker = ({ timestamp }: { timestamp: string }) => {
    const { t } = useTranslation();
    const { countdown } = useMinutesCountdown(timestamp);
    if (countdown.kind === 'now') return t('myTrip.boardNow');
    return countdown.kind === 'minutes' ? t('myTrip.boardIn', { min: countdown.minutes }) : t('myTrip.boardTitle');
};

/** A picked stop's time, over its alert: how long before it comes, or a struck bell for none. */
const StopFacts = ({ time, alert, alertText }: { time: string | null; alert: string | null; alertText?: string }) => {
    const { t } = useTranslation();
    const Icon = alert ? Bell : BellOff;
    return (
        <span className="flex shrink-0 flex-col items-end tabular-nums">
            {time && <span className="type-row">{time}</span>}
            <span className="flex h-4 items-center gap-1 type-note text-muted-foreground">
                <Icon size={12} strokeWidth={2} aria-hidden="true" />
                {alertText && <span aria-hidden="true">{alertText}</span>}
                <span className="sr-only">{alert ?? t('myTrip.noAlertShort')}</span>
            </span>
        </span>
    );
};

const TerminusNote = () => {
    const { t } = useTranslation();
    return <Badge variant="tag">{t('myTrip.terminus')}</Badge>;
};

const StopChoice = ({ label, time, isSelected, onClick, isTerminus = false }: { label: string; time: string | null; isSelected: boolean; onClick: () => void; isTerminus?: boolean }) => (
    <Item
        render={<button type="button" onClick={onClick} aria-pressed={isSelected} />}
        className="gap-2 pl-11.5 type-row aria-pressed:font-semibold aria-pressed:text-tint-mint"
    >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="truncate">{label}</span>
            {isTerminus && <TerminusNote />}
        </span>
        {isSelected && <Check size={15} strokeWidth={2.25} className="shrink-0" />}
        {time && <span className="shrink-0 type-note tabular-nums text-muted-foreground">{time}</span>}
    </Item>
);
