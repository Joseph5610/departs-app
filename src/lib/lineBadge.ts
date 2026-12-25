import type React from 'react';

/** Line badge sizes: height and type classes, the minimum width from which badges grow past two characters, and the narrowest column of them. */
export const LINE_BADGE_SIZES = {
    /** Next to a text line: in lists, cards and section titles. */
    row: { baseWidth: 22, columnWidth: 22, charWidth: 6, classes: 'h-4.5 rounded-badge px-1.5 text-label font-bold voice-signal' },
    /** Leading a row, and the filters above it. */
    lg: { baseWidth: 32, columnWidth: 36, charWidth: 7, classes: 'h-6 rounded-badge px-2 text-caption font-extrabold voice-signal' },
    /** The full-screen board: fills its column and scales with the screen. */
    xl: { baseWidth: 30, columnWidth: 30, charWidth: 8, classes: 'h-board-badge w-full rounded-badge-fluid px-2.5 text-board-badge font-extrabold voice-signal' },
} as const;

export type LineBadgeSize = keyof typeof LINE_BADGE_SIZES;

/** The minimum width in px of a badge for `name`, so columns of badges can be sized to their widest. */
export const lineBadgeWidth = (name: string, size: LineBadgeSize): number => {
    const config = LINE_BADGE_SIZES[size];
    return config.baseWidth + Math.max(0, name.length - 2) * config.charWidth;
};

/** The width in px of a character of the label under a badge (`text-label`). */
const LABEL_CHAR_WIDTH = 6;

/**
 * A `--badge-col` style as wide as the widest of `lines`' badges, or of the `labels` under them, so rows sharing it
 * align; a single badge's width at least.
 */
export const badgeColumnStyle = (lines: readonly string[], size: LineBadgeSize = 'lg', labels: readonly string[] = []): React.CSSProperties => ({
    '--badge-col': `${Math.ceil(Math.max(LINE_BADGE_SIZES[size].columnWidth, ...lines.map(line => lineBadgeWidth(line, size)), ...labels.map(label => label.length * LABEL_CHAR_WIDTH)))}px`,
}) satisfies React.CSSProperties;
