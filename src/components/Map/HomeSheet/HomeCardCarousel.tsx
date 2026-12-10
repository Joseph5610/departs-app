import { Carousel, CarouselContent, CarouselItem } from '@/components/ui/carousel';
import { HomeStopCard, type HomeCard } from './HomeStopCard';

/** The home sheet's stop cards side by side, swiped through with the next one peeking in; a lone card takes the width. */
export const HomeCardCarousel = ({ cards }: { cards: HomeCard[] }) => {
    if (cards.length === 1) return <HomeStopCard {...cards[0]} />;
    return (
        // The drawer takes every touch move on the sheet but cross-axis ones on an element marked so;
        // Embla moves by transform, not a native scroll the drawer would recognise.
        <Carousel opts={{ align: 'start', containScroll: 'trimSnaps' }} className="-mx-(--panel-gutter)" data-base-ui-swipe-ignore="x">
            <CarouselContent className="ml-0 touch-pan-y touch-pinch-zoom">
                {cards.map(card => (
                    <CarouselItem key={card.key} className="flex basis-[88%] pl-(--panel-gutter)">
                        <HomeStopCard {...card} />
                    </CarouselItem>
                ))}
                {/* Embla ignores the container's padding, so the gutter after the last card is a slide of its own. */}
                <div className="w-(--panel-gutter) shrink-0" aria-hidden="true" />
            </CarouselContent>
        </Carousel>
    );
};
