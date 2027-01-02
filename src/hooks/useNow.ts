import { useSyncExternalStore } from 'react';

interface SharedClock {
    listeners: Set<() => void>;
    timer: number | undefined;
    value: number;
    subscribe: (listener: () => void) => () => void;
    getSnapshot: () => number;
}

const clocks = new Map<number, SharedClock>();

const clockOf = (stepMs: number): SharedClock => {
    const held = clocks.get(stepMs);
    if (held) return held;
    const floored = () => Math.floor(Date.now() / stepMs) * stepMs;
    const clock: SharedClock = {
        listeners: new Set(),
        timer: undefined,
        value: 0,
        subscribe: (listener) => {
            clock.listeners.add(listener);
            if (clock.timer === undefined) {
                clock.value = floored();
                schedule();
            }
            return () => {
                clock.listeners.delete(listener);
                if (clock.listeners.size === 0) {
                    window.clearTimeout(clock.timer);
                    clock.timer = undefined;
                }
            };
        },
        getSnapshot: () => (clock.timer === undefined ? floored() : clock.value),
    };
    // Re-aligned to the wall-clock boundary on every tick, so `value` never trails real time by a full step.
    const schedule = () => {
        clock.timer = window.setTimeout(() => {
            clock.value = floored();
            schedule();
            clock.listeners.forEach(l => l());
        }, stepMs - (Date.now() % stepMs));
    };
    clocks.set(stepMs, clock);
    return clock;
};

/** The current time floored to `stepMs`, from a timer that fires once per step; a component using it re-renders only then. */
export const useNowEvery = (stepMs: number): number => {
    const clock = clockOf(stepMs);
    return useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot);
};

/**
 * The current time in milliseconds, floored to the second and advancing on each wall-clock second.
 * Every subscriber shares a single timer, which runs only while at least one component is mounted.
 */
export const useNow = (): number => useNowEvery(1000);
