import { HomeStopCard, type HomeCard } from './HomeStopCard';

/** Prop by prop, as React refuses a spread `key`. */
const CarouselCard = ({ card }: { card: HomeCard }) => (
    <HomeStopCard stop={card.stop} lines={card.lines} directions={card.directions} isWaiting={card.isWaiting} isError={card.isError} kind={card.kind} testId={card.testId} />
);

/** The home sheet's stop cards side by side, swiped through with the next one peeking in; a lone card takes the width. */
export const HomeCardCarousel = ({ cards }: { cards: HomeCard[] }) => {
    if (cards.length === 1) return <CarouselCard card={cards[0]} />;
    return (
        // A native scroller, so the swipe and its snap run on the platform's own momentum; the drawer leaves cross-axis scrollers be.
        // A press shows only once a touch stays put a moment, so a swipe starting on a row does not flash it, as in a native list.
        <div className="-mx-(--panel-gutter) flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [--press-delay:120ms]" data-base-ui-swipe-ignore="x" data-testid="home-card-carousel">
            {cards.map(card => (
                // The gutter is part of the snapped item, so a card stops one gutter from the edge.
                <div key={card.key} className="flex shrink-0 basis-[88%] snap-start pl-(--panel-gutter)">
                    <CarouselCard card={card} />
                </div>
            ))}
            <div className="w-(--panel-gutter) shrink-0" aria-hidden="true" />
        </div>
    );
};
