import { cva } from 'class-variance-authority';

/** A dot on the trip timeline's rail; white on the line's colour reads on every line in both themes. */
export const timelineDot = cva('rounded-full', {
    variants: {
        tone: {
            stop: 'bg-white ring ring-black/40',
            past: 'bg-label-3',
            exit: 'bg-background ring-3 ring-(--line)',
            ownExit: 'bg-white ring-3 ring-(--line)',
            /** The trip's last stop, and the vehicle standing on the rail. */
            terminus: 'bg-white ring-3 ring-(--line) inset-ring inset-ring-black/40',
        },
    },
});
