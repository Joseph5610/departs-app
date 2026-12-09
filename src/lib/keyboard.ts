import type React from 'react';

/** Enter or space on an element with the button role taps it, as on a button. */
export const activateOnKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.currentTarget.click();
};
