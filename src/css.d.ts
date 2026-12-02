import 'react';

declare module 'react' {
    /** Custom properties (`--line`, `--badge-col`…) set inline, so styles that only pass them need no cast. */
    interface CSSProperties {
        [property: `--${string}`]: string | number | undefined;
    }
}
