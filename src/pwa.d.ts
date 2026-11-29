/// <reference types="vite-plugin-pwa/react" />
/// <reference types="vite/client" />

/** Chromium-only event (Android Chrome, Edge, Samsung Internet); absent from lib.dom. */
interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** The Network Information API; only Chromium exposes it, Safari and Firefox have no `navigator.connection`. */
interface NetworkInformation extends EventTarget {
    type?: string;
    saveData?: boolean;
}

interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
}

interface Navigator {
    readonly connection?: NetworkInformation;
}
