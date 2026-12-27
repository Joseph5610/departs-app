import { memo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Card } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from '@/components/ui/item';
import { secondsUntilRefresh, useSystemStatus } from '@/hooks/derived/useSystemStatus';
import { useCityConfig } from '@/hooks/data/useCities';
import { networkVehiclesReaderOptions } from '@/hooks/data/useVehicles';
import { useProminentNetworks } from '@/hooks/derived/useNetworksInView';
import { useNow } from '@/hooks/useNow';
import { usePreferencesStore } from '@/state/preferencesStore';
import { RefreshIntervalPicker } from '@/components/RefreshIntervalPicker';
import { cn } from '@/lib/cn';
import { formatStartDate, secondsSince } from '@/domain/time';
import type { DataBuildFailure } from '@shared/staticData';
import { ExternalLinkIcon } from '@/components/ExternalLinkIcon';
import { 
    Wifi, 
    WifiOff, 
    Database, 
    Activity, 
    Info, 
    CheckCircle2, 
    AlertTriangle, 
    XCircle,
    RefreshCw,
    Timer
} from 'lucide-react';

interface SystemStatusModalProps {
    isOpen: boolean;
    onClose: () => void;
}

/** The modal's body; mounted only while the dialog is open, so its clock and subscriptions stop when closed. */
interface StatusRowProps {
    icon: React.ReactNode;
    title: string;
    valueClassName: string;
    /** Makes the whole row a link, such as to the data provider. */
    render?: React.ReactElement;
    children: React.ReactNode;
}

/** One fact about the live data: its icon and name, the value on the right. */
const StatusRow = ({ icon, title, valueClassName, render, children }: StatusRowProps) => (
    <Item render={render}>
        <ItemMedia variant="icon">{icon}</ItemMedia>
        <ItemContent className="flex-none">
            <ItemTitle className="type-row text-foreground whitespace-nowrap">{title}</ItemTitle>
        </ItemContent>
        <ItemActions className={valueClassName}>{children}</ItemActions>
    </Item>
);

/** One network on the map: its name, linking to its data, and whether its vehicles are live. */
const NetworkRow = ({ city, isOnline }: { city: string; isOnline: boolean }) => {
    const { t } = useTranslation();
    const { networkName, dataProviderUrl } = useCityConfig(city);
    const { data, isError, isPending } = useQuery(networkVehiclesReaderOptions(city));
    const isDown = isError || data?.status === 'upstream_offline';
    const isWarned = isDown || data?.status === 'stale' || !!data?.missing_sources?.length;
    const label = !isOnline ? 'offline' : isPending ? 'refreshing' : isDown ? 'upstreamError' : data?.status === 'stale' ? 'stale' : isWarned ? 'partial' : 'live';
    return (
        <Item render={<a href={dataProviderUrl} target="_blank" rel="noopener noreferrer" />} data-testid={`status-network-${city}`}>
            <ItemMedia variant="icon"><Database strokeWidth={1.5} /></ItemMedia>
            <ItemContent className="min-w-0">
                <ItemTitle className="block w-full truncate type-row text-foreground">{networkName}</ItemTitle>
            </ItemContent>
            <ItemActions className={cn('shrink-0 type-row', !isOnline || isPending ? 'text-muted-foreground' : isWarned ? 'text-tint-amber' : 'text-tint-mint')}>
                {t(`liveStatus.${label}`)}
                <ExternalLinkIcon />
            </ItemActions>
        </Item>
    );
};

interface TimetableFailureDetailsProps {
    failure: DataBuildFailure;
    timeZone: string;
}

/** The missing-timetables banner's body: why in the rider's words, since when, and the build's own line. */
const TimetableFailureDetails = ({ failure, timeZone }: TimetableFailureDetailsProps) => {
    const { t, i18n } = useTranslation();
    return (
        <div data-testid="timetable-failure" className="flex flex-col gap-1.5">
            <p className="type-note text-muted-foreground">
                {t(`liveStatus.timetableFailure.${failure.code}`)} {t('liveStatus.timetableMissingDesc')}
            </p>
            <p className="type-note text-muted-foreground">
                {t('liveStatus.timetableFailureSince', { since: formatStartDate(failure.since, i18n.resolvedLanguage, timeZone) })}
            </p>
            {failure.detail && (
                <div className="flex flex-col gap-0.5 pt-1">
                    <span className="type-note font-semibold text-foreground">{t('liveStatus.technicalDetail')}</span>
                    <p className="type-note text-muted-foreground font-mono break-words">{failure.detail}</p>
                </div>
            )}
        </div>
    );
};

const SystemStatusDetails = () => {
    const { t } = useTranslation();
    const cityConfig = useCityConfig();
    const neighbours = useProminentNetworks();
    const status = useSystemStatus();
    const now = useNow();
    const refreshIntervalS = usePreferencesStore(s => s.refreshIntervalS);
    const nextRefreshIn = secondsUntilRefresh(status.dataUpdatedAt, now, refreshIntervalS);

    const age = status.dataUpdatedAt ? secondsSince(status.dataUpdatedAt, now) : null;
    const freshnessText = age === null ? '-'
        : age < 5 ? t('liveStatus.justNow')
        : age < 60 ? t('liveStatus.secondsAgo', { seconds: age })
        : t('liveStatus.minutesAgo', { minutes: Math.floor(age / 60) });

    const getStatusDetails = () => {
        switch (status.type) {
            case 'offline':
                return {
                    label: t('liveStatus.offline'),
                    description: t('liveStatus.offlineDesc'),
                    color: 'text-muted-foreground bg-fill',
                    icon: <WifiOff className="w-5 h-5 text-muted-foreground" strokeWidth={1.5} />
                };
            case 'app_error':
                return {
                    label: t('liveStatus.appError'),
                    description: t('liveStatus.statusErrorDesc'),
                    color: 'text-destructive bg-destructive/10',
                    icon: <XCircle className="w-5 h-5 text-destructive" strokeWidth={1.5} />
                };
            case 'upstream_offline':
                return {
                    label: t('liveStatus.upstreamError'),
                    description: t('liveStatus.upstreamErrorDesc'),
                    color: 'text-tint-amber bg-tint-amber/10',
                    icon: <AlertTriangle className="w-5 h-5 text-tint-amber" strokeWidth={1.5} />
                };
            case 'stale':
                return {
                    label: t('liveStatus.stale'),
                    description: t('liveStatus.statusStaleDesc'),
                    color: 'text-tint-amber bg-tint-amber/10',
                    icon: <AlertTriangle className="w-5 h-5 text-tint-amber" strokeWidth={1.5} />
                };
            case 'partial':
                return {
                    label: t('liveStatus.partial'),
                    description: t('liveStatus.partialDesc', { sources: status.missingSources.map(key => t(`liveStatus.sources.${key}`)).join(', ') }),
                    color: 'text-tint-amber bg-tint-amber/10',
                    icon: <AlertTriangle className="w-5 h-5 text-tint-amber" strokeWidth={1.5} />
                };
            case 'timetable_missing':
                return {
                    label: t('liveStatus.timetableMissing'),
                    description: t('liveStatus.timetableMissingDesc'),
                    color: 'text-destructive bg-destructive/10',
                    icon: <XCircle className="w-5 h-5 text-destructive" strokeWidth={1.5} />
                };
            case 'refreshing':
                return {
                    label: t('liveStatus.refreshing'),
                    description: t('liveStatus.refreshingDesc'),
                    color: 'text-tint-amber bg-tint-amber/10',
                    icon: <RefreshCw className="w-5 h-5 text-tint-amber animate-spin" strokeWidth={1.5} />
                };
            case 'healthy':
            default:
                return {
                    label: t('liveStatus.statusOk'),
                    description: t('liveStatus.statusOkDesc'),
                    color: 'text-tint-mint bg-tint-mint/10',
                    icon: <CheckCircle2 className="w-5 h-5 text-tint-mint" strokeWidth={1.5} />
                };
        }
    };

    const statusDetails = getStatusDetails();

    return (
        <>
            <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                    <Activity className="w-5 h-5 text-tint-mint" strokeWidth={1.5} />
                    {t('liveStatus.modalTitle')}
                </DialogTitle>
            </DialogHeader>

            <div className="flex flex-col gap-3">
                <div className={cn("flex items-start gap-3 p-3.5 rounded-surface", statusDetails.color)}>
                    <span className="shrink-0 pt-0.5">{statusDetails.icon}</span>
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                        <span className="type-row text-foreground">{statusDetails.label}</span>
                        {status.type === 'timetable_missing' && status.timetableFailure
                            ? <TimetableFailureDetails failure={status.timetableFailure} timeZone={cityConfig.timezone} />
                            : <p className="type-note text-muted-foreground">{statusDetails.description}</p>}
                    </div>
                </div>

                <Card size="none">
                        <StatusRow icon={status.isOnline ? <Wifi strokeWidth={1.5} /> : <WifiOff strokeWidth={1.5} />} title={t('liveStatus.connection')} valueClassName={cn("ml-auto type-row", status.isOnline ? "text-tint-mint" : "text-destructive")}>
                            {status.isOnline ? t('liveStatus.online') : t('liveStatus.offline')}
                        </StatusRow>

                        {[cityConfig.slug, ...neighbours].map(city => <NetworkRow key={city} city={city} isOnline={status.isOnline} />)}

                        <StatusRow icon={<RefreshCw strokeWidth={1.5} />} title={t('liveStatus.dataFreshness')} valueClassName="ml-auto type-row tabular-nums flex-col items-end gap-0 whitespace-nowrap">
                            <span className="font-semibold">{freshnessText}</span>
                            {!status.isFetching && (
                                <span className="type-note text-muted-foreground">
                                    {t('liveStatus.nextRefreshIn', { seconds: nextRefreshIn })}
                                </span>
                            )}
                        </StatusRow>

                        <StatusRow icon={<Timer strokeWidth={1.5} />} title={t('liveStatus.refreshInterval')} valueClassName="ml-auto">
                            <RefreshIntervalPicker />
                        </StatusRow>
                    </Card>

                <p className="flex gap-2 px-1 type-note text-muted-foreground">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-px" strokeWidth={1.5} />
                    {t('liveStatus.explanationText', { seconds: refreshIntervalS })}
                </p>
            </div>
        </>
    );
};

export const SystemStatusModal = memo(({ isOpen, onClose }: SystemStatusModalProps) => (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent aria-describedby={undefined} size="sm">
            <SystemStatusDetails />
        </DialogContent>
    </Dialog>
));

SystemStatusModal.displayName = 'SystemStatusModal';
