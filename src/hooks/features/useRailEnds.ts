import { useMemo, useState } from 'react';
import type { RefCallback } from 'react';

type SetHalf = (half: number) => void;

/** Reports half of a row's height, to each of `ends`, whenever it changes. */
const halfHeightTo = (...ends: SetHalf[]): RefCallback<HTMLDivElement> => row => {
    if (!row) return;
    const measure = () => ends.forEach(setHalf => setHalf(row.offsetHeight / 2));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
};

/**
 * How far from the list's ends its line starts and stops: the middle of the first and the last row, where their dots are.
 * Rows differ in height by their zones, wrapped names and labels. `rowRef` goes on those two rows.
 */
export const useRailEnds = () => {
    const [top, setTop] = useState(0);
    const [bottom, setBottom] = useState(0);
    const refs = useMemo(() => ({ first: halfHeightTo(setTop), last: halfHeightTo(setBottom), only: halfHeightTo(setTop, setBottom) }), []);
    const rowRef = (index: number, count: number) => (count === 1 ? refs.only : index === 0 ? refs.first : index === count - 1 ? refs.last : undefined);
    return { top, bottom, rowRef };
};
