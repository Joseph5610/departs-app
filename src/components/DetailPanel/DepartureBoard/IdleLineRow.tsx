import { useTranslation } from 'react-i18next';
import { LineBadge } from '@/components/LineBadge';
import { BoardRow, RowHeadsign, RowTimeLine, type RowAction } from './BoardRow';

interface IdleLineRowProps {
    line: string;
    headsign: string;
    routeColor: string;
    action?: RowAction;
}

/** A line and direction with nothing coming, laid out like its row on a board. */
export const IdleLineRow = ({ line, headsign, routeColor, action }: IdleLineRowProps) => {
    const { t } = useTranslation();
    return (
        <BoardRow action={action}>
            <LineBadge name={line} routeColor={routeColor} size="lg" className="justify-self-start" />
            <RowHeadsign headsign={headsign} />
            <RowTimeLine>{t('map.departures.noUpcoming')}</RowTimeLine>
        </BoardRow>
    );
};
