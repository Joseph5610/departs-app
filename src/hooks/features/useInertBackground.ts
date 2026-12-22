import { useEffect, type RefObject } from 'react';

/** While `active`, everything on the page beside `overlay` (a direct child of the body) is out of reach of focus and screen readers, except live regions: toasts and their undo. */
export const useInertBackground = (overlay: RefObject<HTMLElement | null>, active: boolean) => {
    useEffect(() => {
        if (!active) return;
        const others = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== overlay.current && !el.inert && !el.matches('[aria-live]'));
        for (const el of others) el.inert = true;
        return () => {
            for (const el of others) el.inert = false;
        };
    }, [overlay, active]);
};
