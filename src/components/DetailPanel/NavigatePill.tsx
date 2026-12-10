import { useTranslation } from 'react-i18next';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WalkDistance } from '@/components/WalkDistance';
import { useNavigate } from '@/hooks/features/useNavigate';

interface NavigatePillProps {
    /** Where the walking directions lead; the selected stop when omitted. */
    target?: [number, number];
}

/** The panel's directions pill: the stop's distance as everywhere else, "open in maps" without a location. */
export const NavigatePill = ({ target }: NavigatePillProps) => {
    const { t } = useTranslation();
    const { handleNavigate, stopDistanceInfo } = useNavigate(target);

    return (
        <Button
            variant="secondary"
            size="sm"
            onClick={handleNavigate}
            className="shrink-0 gap-1.5 pl-2.5"
            data-testid="board-walk"
        >
            {stopDistanceInfo ? (
                <WalkDistance info={stopDistanceInfo} className="gap-1.5 text-inherit [&_svg]:size-3.75" />
            ) : (
                <>
                    <MapPin strokeWidth={1.75} className="size-3.75" />
                    {t('map.departures.openInMaps')}
                </>
            )}
        </Button>
    );
};
