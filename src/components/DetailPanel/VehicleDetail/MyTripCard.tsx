import { useTranslation } from 'react-i18next';
import { Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { JourneyRow, type JourneyLeg } from '@/components/JourneyRow';
import type { MyTrip } from '@/types';
import { SectionHeading } from '@/components/SectionHeading';
import { CloseIcon } from '@/components/CloseIcon';
import { ButtonTooltip } from '@/components/ButtonTooltip';
import { MetroExitHint } from '@/components/MetroExitHint';
import type { MetroExitAdvice } from '@/domain/rides';

interface MyTripCardProps {
    /** The user's trip on this trip, if they take it. */
    trip: MyTrip | null;
    /** The picked exit's progress; null for a trip ridden to its end. */
    exit: { stopName: string; stopsLeft: number | null; arrivalTime: string | null } | null;
    /** Where a trip ridden to its end gets off. */
    lastStop: { stopName: string; arrivalTime: string | null };
    /** Which metro car to ride for the way out at the exit; null off the metro or where unknown. */
    metroExit: MetroExitAdvice | null;
    /** Opens the My trip sheet, on a section when given. */
    onOpen: (section?: JourneyLeg) => void;
    onEnd: () => void;
}

/** My trip on the trip's page: the offer to take it, or its boarding and exit, each opening the sheet on its section. */
export const MyTripCard = ({ trip, exit, lastStop, metroExit, onOpen, onEnd }: MyTripCardProps) => {
    const { t } = useTranslation();

    if (!trip) {
        return (
            <Button size="lg" className="w-full gap-1.75" onClick={() => onOpen()}>
                <Route size={16} strokeWidth={2.25} />
                {t('myTrip.take')}
            </Button>
        );
    }

    const board = trip.board;
    const arrivalTime = trip.toEnd ? lastStop.arrivalTime : exit?.arrivalTime;

    return (
        <Card size="none" className="overflow-hidden" data-testid="my-trip-card">
            <div className="flex h-10 items-center justify-between gap-2 pl-4 pr-2.5">
                <SectionHeading>{t('myTrip.title')}</SectionHeading>
                <ButtonTooltip label={t('myTrip.end')}>
                    <Button variant="secondary" size="icon-xs" onClick={onEnd} aria-label={t('myTrip.end')} className="text-muted-foreground hover:text-foreground">
                        <CloseIcon />
                    </Button>
                </ButtonTooltip>
            </div>
            <JourneyRow
                leg="board"
                kind="open"
                density="compact"
                title={board ? board.stopName : t('myTrip.onBoard')}
                summary={board ? (board.leadMin !== null ? t('myTrip.leadShort', { count: board.leadMin }) : t('myTrip.noAlertShort')) : t('myTrip.boardSummary')}
                onClick={() => onOpen('board')}
            />
            <JourneyRow
                leg="exit"
                kind="open"
                density="compact"
                title={trip.toEnd ? lastStop.stopName : exit?.stopName ?? trip.exitStopName ?? ''}
                summary={arrivalTime ? `${t('ride.arrivesAtLabel')} ${arrivalTime}` : t('myTrip.exitTitle')}
                onClick={() => onOpen('exit')}
            />
            {metroExit && <MetroExitHint advice={metroExit} />}
        </Card>
    );
};
