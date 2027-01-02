import { useTranslation } from 'react-i18next';
import { SectionHeading } from '@/components/SectionHeading';

/** The timeline's heading, with a note when no timetable trip was found for the vehicle. */
export const RouteScheduleHeading = ({ isFullTimetable }: { isFullTimetable: boolean }) => {
    const { t } = useTranslation();
    return (
        <>
            <SectionHeading className="-mb-1">{t('map.vehicleDetails.routeSchedule')}</SectionHeading>
            {!isFullTimetable && (
                <p className="type-meta text-muted-foreground">{t('map.vehicleDetails.incompleteRoute')}</p>
            )}
        </>
    );
};
