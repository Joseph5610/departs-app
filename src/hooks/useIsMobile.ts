import { useSyncExternalStore } from 'react';
import { LAYOUT } from '@/config/ui';

/** Whether the viewport is below the mobile breakpoint. */
export const useIsMobile = () => {
    const query = `(max-width: ${LAYOUT.MOBILE_BREAKPOINT_PX - 1}px)`;

    return useSyncExternalStore(
        (callback) => {
            if (typeof window === 'undefined') return () => {};
            const mediaQuery = window.matchMedia(query);
            mediaQuery.addEventListener('change', callback);
            return () => mediaQuery.removeEventListener('change', callback);
        },
        () => typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
        () => false // Server-side fallback
    );
};
