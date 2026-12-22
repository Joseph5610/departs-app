import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useViewportStore } from '@/state/viewportStore';
import { secondsUntilRefresh, useLiveStatusYieldsToRides, useSystemStatus, type SystemStatus } from '@/hooks/derived/useSystemStatus';
import { useNow } from '@/hooks/useNow';
import { cn } from '@/lib/cn';
import { SystemStatusModal } from '@/components/Modals/SystemStatusModal';
import { usePreferencesStore } from '@/state/preferencesStore';
import { AlertTriangle, WifiOff } from 'lucide-react';
import { SignalMark } from '@/components/SignalMark';
import { Pressable } from '@/components/Pressable';

/** What a screen reader hears when live data stops or degrades; the routine states stay silent. */
const ANNOUNCED = {
    offline: 'liveStatus.offline',
    app_error: 'liveStatus.appError',
    upstream_offline: 'liveStatus.upstreamError',
    stale: 'liveStatus.stale',
    partial: 'liveStatus.partial',
    timetable_missing: 'liveStatus.timetableMissing',
    refreshing: null,
    healthy: null,
} as const satisfies Record<SystemStatus['type'], string | null>;

/** Always mounted, as a live region announces only what changes inside it, while the pill comes and goes. */
export const LiveStatusAnnouncer = () => {
    const { t } = useTranslation();
    const key = ANNOUNCED[useSystemStatus().type];
    return <div role="status" className="sr-only">{key && t(key)}</div>;
};

/**
 * Displays the real-time system connection status pill.
 */
export const LiveStatus = () => {
    const { t } = useTranslation();
    const bounds = useViewportStore(s => s.bounds);
    const status = useSystemStatus();
    const yieldsToRides = useLiveStatusYieldsToRides();

    const [isModalOpen, setIsModalOpen] = useState(false);
    const closeModal = useCallback(() => setIsModalOpen(false), []);
    const now = useNow();
    const refreshIntervalS = usePreferencesStore(s => s.refreshIntervalS);
    const nextRefreshIn = secondsUntilRefresh(status.dataUpdatedAt, now, refreshIntervalS);

    if (!bounds || yieldsToRides) return null;

    const getConfig = () => {
        if (status.type === 'offline') return { text: t('liveStatus.offline'), color: 'text-muted-foreground', icon: <WifiOff className="size-3 shrink-0" /> };
        if (status.type === 'app_error') return { text: t('liveStatus.appError'), color: 'text-destructive', icon: <AlertTriangle className="size-3 shrink-0" /> };
        if (status.type === 'upstream_offline') return { text: t('liveStatus.upstreamError'), color: 'text-tint-amber', icon: <AlertTriangle className="size-3 shrink-0" /> };
        if (status.type === 'partial') return { text: t('liveStatus.partial'), color: 'text-tint-amber', icon: <SignalMark />, showCountdown: true };
        if (status.type === 'stale') return { text: t('liveStatus.stale'), color: 'text-tint-amber', icon: <SignalMark /> };
        if (status.type === 'timetable_missing') return { text: t('liveStatus.timetableMissing'), color: 'text-destructive', icon: <AlertTriangle className="size-3 shrink-0" /> };
        if (status.type === 'refreshing') return { text: t('liveStatus.refreshing'), color: 'text-tint-amber', icon: <SignalMark className="animate-pulse" /> };
        return {
            text: t('liveStatus.live'),
            color: 'text-tint-mint',
            icon: <SignalMark />,
            showCountdown: true
        };
    };

    const config = getConfig();

    return (
        <div
            data-testid="live-status"
            className={cn(
                "absolute z-50 pointer-events-none -translate-x-1/2 left-1/2 top-0",
                "pt-[calc(var(--top-controls-gap)+env(safe-area-inset-top,0))] transition-all duration-300 ease-in-out md:p-0 md:top-[calc(var(--chrome-top)+4rem)]"
            )}
        >
            {/* The fill sits on the button over the glass: on the glass itself it would replace the solid material. */}
            <div className="glassy rounded-full pointer-events-auto animate-in fade-in slide-in-from-top-2 duration-300">
                <Pressable
                    onClick={() => setIsModalOpen(true)}
                    className="hit-target px-3 py-1.5 rounded-full hover:bg-fill-2 active:bg-fill-2 transition-colors focus-visible:ring-ring flex items-center"
                >
                    <div className={cn("flex items-center gap-1.5 h-3", config.color)}>
                        {config.icon}

                        <div className="flex items-center gap-1.5 pt-px">
                            <span className={cn("type-pill leading-none whitespace-nowrap", config.color)}>
                                {config.text}
                            </span>
                            {config.showCountdown && (
                                <span className="type-pill text-muted-foreground tabular-nums leading-none">
                                    {nextRefreshIn}s
                                </span>
                            )}
                        </div>
                    </div>
                </Pressable>
            </div>

            <SystemStatusModal isOpen={isModalOpen} onClose={closeModal} />
        </div>
    );
};
