import { Card } from '@/components/ui/card';
import { useOpenStop } from '@/hooks/features/useOpenStop';
import { FavoriteLineRow } from './FavoriteLineRow';
import { FavoriteStopHeader } from './FavoriteStopHeader';
import type { BoardStop, Departure, FavoriteLine } from '@/types';

interface FavoriteLineSectionProps {
    lines: FavoriteLine[];
    stop: BoardStop | undefined;
    departures: Departure[];
}

/** The lines pinned at one stop: the stop's header, as for a pinned stop, over a board of just those lines. */
export const FavoriteLineSection = ({ lines, stop, departures }: FavoriteLineSectionProps) => {
    const openStop = useOpenStop();
    return (
        <section className="flex flex-col gap-2">
            {stop && <FavoriteStopHeader stop={stop} onOpen={() => openStop(stop.id, { pos: stop.pos, city: lines[0].city })} />}
            <Card size="none" className="px-3.5">
                {lines.map((fav, idx) => (
                    <FavoriteLineRow key={`${fav.line}|${fav.headsign}`} favorite={fav} stop={stop} departures={departures} isFirst={idx === 0} />
                ))}
            </Card>
        </section>
    );
};
