/** How much larger than the browser's default 16px the root text is, so pixel heights can follow the user's text size. */
export const remScale = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
