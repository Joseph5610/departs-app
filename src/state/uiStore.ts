import { create } from 'zustand';
import type { MyTripTarget } from '@/types';
import type { FeedbackPayload } from '@shared/feedback';
import { UI_TIMING_MS } from '@/config/ui';

/** What the feedback form opens with, when a screen asks for one particular report. */
export type FeedbackDraft = Pick<FeedbackPayload, 'type' | 'message' | 'includeDiagnostics'>;

interface UiState {
    isSettingsOpen: boolean;
    /** What the map shows: its filters and layers. */
    isMapOptionsOpen: boolean;
    isFeedbackOpen: boolean;
    feedbackDraft: FeedbackDraft | null;
    isAlertsOpen: boolean;
    /** Alert to scroll to and expand when the alerts modal opens. */
    focusedAlertGuid: string | null;
    /** The network whose alerts are open, when not the selected region's: an open trip's, or a neighbour picked in the alerts; null for the region's. */
    alertsCity: string | null;
    /** The network picked in the statistics; null for the selected region's. */
    statsNetwork: string | null;
    isMcpModalOpen: boolean;
    /** The phone's city picker, a card in the map sheet. */
    isCityPickerOpen: boolean;
    /** The trip the My trip sheet is open for. */
    myTripTarget: MyTripTarget | null;
    /** The favourites panel is being reordered; its header holds the toggle. */
    isReorderingFavorites: boolean;
}

interface UiActions {
    setIsSettingsOpen: (open: boolean) => void;
    setIsMapOptionsOpen: (open: boolean) => void;
    /** Closes settings, then opens a modal it links to once settings has animated out. */
    openFromSettings: (modal: 'feedback' | 'mcp') => void;
    setIsFeedbackOpen: (open: boolean) => void;
    /** Opens the form with a draft; the same draft again keeps what the rider has typed into it. */
    openFeedbackDraft: (draft: FeedbackDraft) => void;
    /** Closes the form after a report was sent, dropping its draft. */
    finishFeedback: () => void;
    setIsAlertsOpen: (open: boolean) => void;
    /** Opens the alerts at one of them, of `city` when it is not the selected region's. */
    openAlert: (guid: string, city?: string) => void;
    /** Shows another network's alerts in the open list. */
    setAlertsCity: (city: string) => void;
    setStatsNetwork: (city: string) => void;
    setIsMcpModalOpen: (open: boolean) => void;
    setIsCityPickerOpen: (open: boolean) => void;
    openMyTrip: (target: MyTripTarget) => void;
    closeMyTrip: () => void;
    setIsReorderingFavorites: (on: boolean) => void;
}

export interface UiStore extends UiState {
    actions: UiActions;
}

/** On a phone these share the sheet, one at a time: opening the map options closes the rest, and opening one of the rest closes them. */
const NO_CARD = { isSettingsOpen: false, isAlertsOpen: false, focusedAlertGuid: null, isCityPickerOpen: false, myTripTarget: null } satisfies Partial<UiState>;

/** Which app-level modals are open; per page load, never persisted. */
export const useUiStore = create<UiStore>()((set, get) => ({
    isSettingsOpen: false,
    isMapOptionsOpen: false,
    isFeedbackOpen: false,
    feedbackDraft: null,
    isAlertsOpen: false,
    focusedAlertGuid: null,
    alertsCity: null,
    statsNetwork: null,
    isMcpModalOpen: false,
    isCityPickerOpen: false,
    myTripTarget: null,
    isReorderingFavorites: false,

    actions: {
        setIsSettingsOpen: (open) => set(open ? { isSettingsOpen: true, isMapOptionsOpen: false } : { isSettingsOpen: false }),
        setIsMapOptionsOpen: (open) => set(open ? { ...NO_CARD, isMapOptionsOpen: true } : { isMapOptionsOpen: false }),
        openFromSettings: (modal) => {
            set({ isSettingsOpen: false });
            const { setIsFeedbackOpen, setIsMcpModalOpen } = get().actions;
            setTimeout(() => (modal === 'feedback' ? setIsFeedbackOpen(true) : setIsMcpModalOpen(true)), UI_TIMING_MS.MODAL_SWAP_DELAY);
        },
        setIsFeedbackOpen: (open) => set(open ? { isFeedbackOpen: true, feedbackDraft: null } : { isFeedbackOpen: false }),
        openFeedbackDraft: (draft) => set(s => ({
            isFeedbackOpen: true,
            feedbackDraft: s.feedbackDraft?.message === draft.message ? s.feedbackDraft : draft,
        })),
        finishFeedback: () => set({ isFeedbackOpen: false, feedbackDraft: null }),
        setIsAlertsOpen: (open) => set(open ? { isAlertsOpen: true, alertsCity: null, isMapOptionsOpen: false } : { isAlertsOpen: false, focusedAlertGuid: null }),
        openAlert: (guid, city) => set({ isAlertsOpen: true, focusedAlertGuid: guid, alertsCity: city ?? null, isMapOptionsOpen: false }),
        setAlertsCity: (city) => set({ alertsCity: city, focusedAlertGuid: null }),
        setStatsNetwork: (statsNetwork) => set({ statsNetwork }),
        setIsMcpModalOpen: (open) => set({ isMcpModalOpen: open }),
        setIsCityPickerOpen: (open) => set(open ? { isCityPickerOpen: true, isMapOptionsOpen: false } : { isCityPickerOpen: false }),
        openMyTrip: (target) => set({ myTripTarget: target, isMapOptionsOpen: false }),
        setIsReorderingFavorites: (isReorderingFavorites) => set({ isReorderingFavorites }),
        closeMyTrip: () => set({ myTripTarget: null }),
    },
}));
