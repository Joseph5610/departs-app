import { Fragment } from 'react';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DirectionRowSkeleton, NextDepartureRowSkeleton, SkeletonList } from '@/components/DetailPanel/DepartureBoard/DepartureBoardSkeleton';
import { RowSeparator } from '@/components/DetailPanel/DepartureBoard/RowSeparator';

interface FavoritesSkeletonProps {
    /** Pinned lines load as line rows, pinned stops as departure rows. */
    kind: 'lines' | 'stops';
    /** How many rows each stop's card holds. */
    cards: number[];
}

/** The favourites list while it loads, shaped like FavoriteStopSection and FavoriteLineSection: a stop header above a card of rows. */
export const FavoritesSkeleton = ({ kind, cards }: FavoritesSkeletonProps) => (
    <SkeletonList card={false} className="gap-5">
        {cards.map((rows, idx) => (
            <div key={idx} className="flex flex-col gap-2">
                <div className="flex min-h-7 items-center gap-2">
                    <Skeleton className="size-5.5 shrink-0 rounded-full" />
                    <Skeleton className={cn("h-4.5", idx % 2 ? "w-32" : "w-44")} />
                </div>
                <Card size="none" className="px-3.5">
                    {Array.from({ length: rows }, (_, row) => kind === 'lines'
                        ? <DirectionRowSkeleton key={row} headsignWidth={row % 2 ? 'w-28' : 'w-36'} chips={2} divider={row > 0} />
                        : (
                            <Fragment key={row}>
                                {row > 0 && <RowSeparator />}
                                <NextDepartureRowSkeleton headsignWidth={row % 2 ? 'w-24' : 'w-32'} />
                            </Fragment>
                        ))}
                </Card>
            </div>
        ))}
    </SkeletonList>
);
